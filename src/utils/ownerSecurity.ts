import {generatePinSalt, hashStaffPin, verifyStaffPin} from './pinCrypto';

export interface OwnerPinRecord {
  pinHash: string;
  pinSalt: string;
  updatedAt: number;
}

export interface OwnerPinAttemptState {
  failedCount: number;
  lockedUntil: number | null;
}

export const MAX_OWNER_PIN_ATTEMPTS = 5;
export const OWNER_PIN_LOCKOUT_MS = 5 * 60 * 1000;

const OWNER_PIN_PREFIX = 'kasir_esefha_owner_pin_v1_';
const OWNER_PIN_ATTEMPTS_PREFIX = 'kasir_esefha_owner_pin_attempts_v1_';
const CASHIER_DEVICE_MODE_PREFIX = 'kasir_esefha_cashier_device_mode_v1_';

function isValidUid(ownerUid: string | null | undefined): ownerUid is string {
  return typeof ownerUid === 'string' && ownerUid.trim().length > 0;
}

export function isValidOwnerPinFormat(pin: string): boolean {
  const clean = pin.trim();
  return /^\d{4,6}$/.test(clean);
}

export function loadOwnerPinRecord(ownerUid: string | null | undefined): OwnerPinRecord | null {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return null;
  try {
    const raw = window.localStorage.getItem(`${OWNER_PIN_PREFIX}${ownerUid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OwnerPinRecord>;
    if (
      typeof parsed.pinHash !== 'string' ||
      !parsed.pinHash ||
      typeof parsed.pinSalt !== 'string' ||
      !parsed.pinSalt
    ) {
      return null;
    }
    return {
      pinHash: parsed.pinHash,
      pinSalt: parsed.pinSalt,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function hasOwnerPin(ownerUid: string | null | undefined): boolean {
  return loadOwnerPinRecord(ownerUid) !== null;
}

export async function saveOwnerPin(
  ownerUid: string | null | undefined,
  pin: string,
): Promise<OwnerPinRecord> {
  if (!isValidUid(ownerUid)) {
    throw new Error('Akun Owner belum terhubung.');
  }
  const clean = pin.trim();
  if (!isValidOwnerPinFormat(clean)) {
    throw new Error('PIN Owner harus berupa 4 sampai 6 digit angka.');
  }
  const pinSalt = generatePinSalt();
  const pinHash = await hashStaffPin(clean, pinSalt);
  const record: OwnerPinRecord = {
    pinHash,
    pinSalt,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${OWNER_PIN_PREFIX}${ownerUid}`, JSON.stringify(record));
    } catch {
      throw new Error('Gagal menyimpan PIN Owner di perangkat ini.');
    }
  }
  resetOwnerPinLockout(ownerUid);
  return record;
}

export function clearOwnerPin(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.removeItem(`${OWNER_PIN_PREFIX}${ownerUid}`);
  } catch {
    // ignore
  }
  resetOwnerPinLockout(ownerUid);
}

function loadAttemptState(ownerUid: string | null | undefined): OwnerPinAttemptState {
  const empty: OwnerPinAttemptState = {failedCount: 0, lockedUntil: null};
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return empty;
  try {
    const raw = window.localStorage.getItem(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<OwnerPinAttemptState>;
    const failedCount =
      typeof parsed.failedCount === 'number' && Number.isFinite(parsed.failedCount)
        ? Math.max(0, Math.floor(parsed.failedCount))
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
        ? parsed.lockedUntil
        : null;
    if (lockedUntil !== null && lockedUntil <= Date.now()) {
      return empty;
    }
    return {failedCount, lockedUntil};
  } catch {
    return empty;
  }
}

function saveAttemptState(ownerUid: string, state: OwnerPinAttemptState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function resetOwnerPinLockout(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.removeItem(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`);
  } catch {
    // ignore
  }
}

export function getOwnerPinLockoutStatus(ownerUid: string | null | undefined): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
} {
  const state = loadAttemptState(ownerUid);
  const now = Date.now();
  if (state.lockedUntil && state.lockedUntil > now) {
    return {
      isLocked: true,
      lockedUntil: state.lockedUntil,
      remainingSeconds: Math.ceil((state.lockedUntil - now) / 1000),
      failedCount: state.failedCount,
    };
  }
  return {
    isLocked: false,
    lockedUntil: null,
    remainingSeconds: 0,
    failedCount: state.failedCount,
  };
}

export function formatLockoutRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export async function verifyOwnerPinWithLockout(
  ownerUid: string | null | undefined,
  pin: string,
): Promise<{
  ok: boolean;
  error?: string;
  lockedUntil?: number | null;
  remainingAttempts?: number;
}> {
  if (!isValidUid(ownerUid)) {
    return {ok: false, error: 'Akun Owner belum terhubung.'};
  }

  const lockout = getOwnerPinLockoutStatus(ownerUid);
  if (lockout.isLocked) {
    return {
      ok: false,
      lockedUntil: lockout.lockedUntil,
      remainingAttempts: 0,
      error: `Terlalu banyak percobaan salah. Coba lagi dalam ${formatLockoutRemaining(lockout.remainingSeconds)}.`,
    };
  }

  const record = loadOwnerPinRecord(ownerUid);
  if (!record) {
    return {ok: false, error: 'PIN Owner belum diatur di perangkat ini.'};
  }

  const clean = pin.trim();
  if (!isValidOwnerPinFormat(clean)) {
    return {ok: false, error: 'Masukkan 4 sampai 6 digit PIN Owner.'};
  }

  const match = await verifyStaffPin(clean, record.pinSalt, record.pinHash);
  if (match) {
    resetOwnerPinLockout(ownerUid);
    return {ok: true};
  }

  const nextFailed = lockout.failedCount + 1;
  if (nextFailed >= MAX_OWNER_PIN_ATTEMPTS) {
    const lockedUntil = Date.now() + OWNER_PIN_LOCKOUT_MS;
    saveAttemptState(ownerUid, {failedCount: nextFailed, lockedUntil});
    return {
      ok: false,
      lockedUntil,
      remainingAttempts: 0,
      error: 'Terlalu banyak percobaan salah. Akses PIN Owner dikunci sementara selama 5 menit.',
    };
  }

  const remaining = MAX_OWNER_PIN_ATTEMPTS - nextFailed;
  saveAttemptState(ownerUid, {failedCount: nextFailed, lockedUntil: null});
  return {
    ok: false,
    lockedUntil: null,
    remainingAttempts: remaining,
    error: `PIN Owner salah. Sisa percobaan: ${remaining} kali.`,
  };
}

export function isCashierDeviceModeEnabled(ownerUid: string | null | undefined): boolean {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return false;
  try {
    return window.localStorage.getItem(`${CASHIER_DEVICE_MODE_PREFIX}${ownerUid}`) === '1';
  } catch {
    return false;
  }
}

export function setCashierDeviceMode(ownerUid: string | null | undefined, enabled: boolean): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.setItem(
      `${CASHIER_DEVICE_MODE_PREFIX}${ownerUid}`,
      enabled ? '1' : '0',
    );
  } catch {
    // ignore
  }
}

const OWNER_RECOVERY_PREFIX = 'kasir_esefha_owner_recovery_v1_';
const OWNER_RECOVERY_ATTEMPTS_PREFIX = 'kasir_esefha_owner_recovery_attempts_v1_';
const RECOVERY_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface OwnerRecoveryRecord {
  keyHash: string;
  keySalt: string;
  updatedAt: number;
}

export function normalizeOwnerRecoveryKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatOwnerRecoveryKeyInput(raw: string): string {
  const clean = normalizeOwnerRecoveryKey(raw).slice(0, 16);
  const parts: string[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    parts.push(clean.slice(i, i + 4));
  }
  return parts.join('-');
}

export function isValidOwnerRecoveryKeyFormat(raw: string): boolean {
  const clean = normalizeOwnerRecoveryKey(raw);
  return /^[A-Z0-9]{16}$/.test(clean);
}

export function generateOwnerRecoveryKey(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < bytes.length; i += 1) {
    raw += RECOVERY_CHARSET[bytes[i] % RECOVERY_CHARSET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

export function loadOwnerRecoveryRecord(
  ownerUid: string | null | undefined,
): OwnerRecoveryRecord | null {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return null;
  try {
    const raw = window.localStorage.getItem(`${OWNER_RECOVERY_PREFIX}${ownerUid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OwnerRecoveryRecord>;
    if (
      typeof parsed.keyHash !== 'string' ||
      !parsed.keyHash ||
      typeof parsed.keySalt !== 'string' ||
      !parsed.keySalt
    ) {
      return null;
    }
    return {
      keyHash: parsed.keyHash,
      keySalt: parsed.keySalt,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function hasOwnerRecoveryKey(ownerUid: string | null | undefined): boolean {
  return loadOwnerRecoveryRecord(ownerUid) !== null;
}

export async function saveOwnerRecoveryKey(
  ownerUid: string | null | undefined,
  rawKey: string,
): Promise<OwnerRecoveryRecord> {
  if (!isValidUid(ownerUid)) {
    throw new Error('Akun Owner belum terhubung.');
  }
  const normalized = normalizeOwnerRecoveryKey(rawKey);
  if (!/^[A-Z0-9]{16}$/.test(normalized)) {
    throw new Error('Format Kode Pemulihan tidak valid.');
  }
  const keySalt = generatePinSalt();
  const keyHash = await hashStaffPin(normalized, keySalt);
  const record: OwnerRecoveryRecord = {
    keyHash,
    keySalt,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${OWNER_RECOVERY_PREFIX}${ownerUid}`, JSON.stringify(record));
    } catch {
      throw new Error('Gagal menyimpan Kode Pemulihan di perangkat ini.');
    }
  }
  resetOwnerRecoveryLockout(ownerUid);
  return record;
}

export async function issueNewOwnerRecoveryKey(
  ownerUid: string | null | undefined,
): Promise<string> {
  const newKey = generateOwnerRecoveryKey();
  await saveOwnerRecoveryKey(ownerUid, newKey);
  return newKey;
}

function loadRecoveryAttemptState(ownerUid: string | null | undefined): OwnerPinAttemptState {
  const empty: OwnerPinAttemptState = {failedCount: 0, lockedUntil: null};
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return empty;
  try {
    const raw = window.localStorage.getItem(`${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<OwnerPinAttemptState>;
    const failedCount =
      typeof parsed.failedCount === 'number' && Number.isFinite(parsed.failedCount)
        ? Math.max(0, Math.floor(parsed.failedCount))
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
        ? parsed.lockedUntil
        : null;
    if (lockedUntil !== null && lockedUntil <= Date.now()) {
      return empty;
    }
    return {failedCount, lockedUntil};
  } catch {
    return empty;
  }
}

function saveRecoveryAttemptState(ownerUid: string, state: OwnerPinAttemptState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`,
      JSON.stringify(state),
    );
  } catch {
    // ignore
  }
}

export function resetOwnerRecoveryLockout(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.removeItem(`${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`);
  } catch {
    // ignore
  }
}

export function getOwnerRecoveryLockoutStatus(ownerUid: string | null | undefined): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
} {
  const state = loadRecoveryAttemptState(ownerUid);
  const now = Date.now();
  if (state.lockedUntil && state.lockedUntil > now) {
    return {
      isLocked: true,
      lockedUntil: state.lockedUntil,
      remainingSeconds: Math.ceil((state.lockedUntil - now) / 1000),
      failedCount: state.failedCount,
    };
  }
  return {
    isLocked: false,
    lockedUntil: null,
    remainingSeconds: 0,
    failedCount: state.failedCount,
  };
}

export async function verifyOwnerRecoveryKeyWithLockout(
  ownerUid: string | null | undefined,
  rawKey: string,
): Promise<{
  ok: boolean;
  error?: string;
  lockedUntil?: number | null;
  remainingAttempts?: number;
}> {
  if (!isValidUid(ownerUid)) {
    return {ok: false, error: 'Akun Owner belum terhubung.'};
  }

  const lockout = getOwnerRecoveryLockoutStatus(ownerUid);
  if (lockout.isLocked) {
    return {
      ok: false,
      lockedUntil: lockout.lockedUntil,
      remainingAttempts: 0,
      error: `Terlalu banyak percobaan salah. Coba lagi dalam ${formatLockoutRemaining(lockout.remainingSeconds)}.`,
    };
  }

  const record = loadOwnerRecoveryRecord(ownerUid);
  if (!record) {
    return {ok: false, error: 'Kode Pemulihan belum dibuat di perangkat ini.'};
  }

  const normalized = normalizeOwnerRecoveryKey(rawKey);
  if (!/^[A-Z0-9]{16}$/.test(normalized)) {
    return {ok: false, error: 'Masukkan Kode Pemulihan 16 karakter (contoh: ABCD-EFGH-JKLM-NPQR).'};
  }

  const match = await verifyStaffPin(normalized, record.keySalt, record.keyHash);
  if (match) {
    resetOwnerRecoveryLockout(ownerUid);
    return {ok: true};
  }

  const nextFailed = lockout.failedCount + 1;
  if (nextFailed >= MAX_OWNER_PIN_ATTEMPTS) {
    const lockedUntil = Date.now() + OWNER_PIN_LOCKOUT_MS;
    saveRecoveryAttemptState(ownerUid, {failedCount: nextFailed, lockedUntil});
    return {
      ok: false,
      lockedUntil,
      remainingAttempts: 0,
      error: 'Terlalu banyak percobaan salah. Pemulihan dikunci sementara selama 5 menit.',
    };
  }

  const remaining = MAX_OWNER_PIN_ATTEMPTS - nextFailed;
  saveRecoveryAttemptState(ownerUid, {failedCount: nextFailed, lockedUntil: null});
  return {
    ok: false,
    lockedUntil: null,
    remainingAttempts: remaining,
    error: `Kode Pemulihan salah. Sisa percobaan: ${remaining} kali.`,
  };
}

