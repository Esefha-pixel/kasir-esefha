import {generatePinSalt, hashStaffPin, verifyStaffPin} from './pinCrypto';

export interface OwnerPinRecord {
  pinHash: string;
  pinSalt: string;
  updatedAt: number;
  pinLength?: number;
}

export interface OwnerPinAttemptState {
  failedCount: number;
  lockLevel: number;
  lockedUntil: number | null;
}

export const MAX_OWNER_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATIONS_MS = [
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
] as const;
export const OWNER_PIN_LOCKOUT_MS = LOCKOUT_DURATIONS_MS[0];

const OWNER_PIN_PREFIX = 'kasir_esefha_owner_pin_v1_';
const OWNER_PIN_ATTEMPTS_PREFIX = 'kasir_esefha_owner_pin_attempts_v1_';
const STAFF_PIN_ATTEMPTS_PREFIX = 'kasir_esefha_staff_pin_attempts_v1_';
const CASHIER_DEVICE_MODE_PREFIX = 'kasir_esefha_cashier_device_mode_v1_';
const OWNER_SECURITY_DIRTY_PREFIX = 'kasir_esefha_owner_security_dirty_v1_';
const OWNER_ALLOW_PIN_SETUP_PREFIX = 'kasir_esefha_allow_pin_setup_v1_';

function isValidUid(ownerUid: string | null | undefined): ownerUid is string {
  return typeof ownerUid === 'string' && ownerUid.trim().length > 0;
}

function getLockoutDurationMs(lockLevel: number): number {
  const idx = Math.max(0, Math.min(LOCKOUT_DURATIONS_MS.length - 1, lockLevel - 1));
  return LOCKOUT_DURATIONS_MS[idx];
}

function formatDurationMinutes(ms: number): string {
  return `${Math.round(ms / 60_000)} menit`;
}

function loadKeyedAttemptState(storageKey: string): OwnerPinAttemptState {
  const empty: OwnerPinAttemptState = {failedCount: 0, lockLevel: 0, lockedUntil: null};
  if (typeof window === 'undefined' || !storageKey) return empty;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<OwnerPinAttemptState>;
    const failedCount =
      typeof parsed.failedCount === 'number' && Number.isFinite(parsed.failedCount)
        ? Math.max(0, Math.floor(parsed.failedCount))
        : 0;
    const lockLevel =
      typeof parsed.lockLevel === 'number' && Number.isFinite(parsed.lockLevel)
        ? Math.max(0, Math.floor(parsed.lockLevel))
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
        ? parsed.lockedUntil
        : null;
    if (lockedUntil !== null && lockedUntil <= Date.now()) {
      // Pertahankan lockLevel agar kunci berikutnya naik bertahap (5 -> 15 -> 60 menit)
      const nextState: OwnerPinAttemptState = {
        failedCount: 0,
        lockLevel: lockLevel > 0 ? lockLevel : 1,
        lockedUntil: null,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(nextState));
      return nextState;
    }
    return {failedCount, lockLevel, lockedUntil};
  } catch {
    return empty;
  }
}

function saveKeyedAttemptState(storageKey: string, state: OwnerPinAttemptState): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function resetKeyedAttemptState(storageKey: string): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
}

function getKeyedLockoutStatus(storageKey: string): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
  lockLevel: number;
} {
  const state = loadKeyedAttemptState(storageKey);
  const now = Date.now();
  if (state.lockedUntil && state.lockedUntil > now) {
    return {
      isLocked: true,
      lockedUntil: state.lockedUntil,
      remainingSeconds: Math.ceil((state.lockedUntil - now) / 1000),
      failedCount: state.failedCount,
      lockLevel: state.lockLevel,
    };
  }
  return {
    isLocked: false,
    lockedUntil: null,
    remainingSeconds: 0,
    failedCount: state.failedCount,
    lockLevel: state.lockLevel,
  };
}

function recordKeyedFailure(
  storageKey: string,
  subjectLabel: string,
): {
  lockedUntil: number | null;
  remainingAttempts: number;
  durationLabel: string | null;
  error: string;
} {
  const state = loadKeyedAttemptState(storageKey);
  const nextFailed = state.failedCount + 1;
  if (nextFailed >= MAX_OWNER_PIN_ATTEMPTS) {
    const nextLevel = state.lockLevel + 1;
    const durationMs = getLockoutDurationMs(nextLevel);
    const durationLabel = formatDurationMinutes(durationMs);
    const lockedUntil = Date.now() + durationMs;
    saveKeyedAttemptState(storageKey, {
      failedCount: 0,
      lockLevel: nextLevel,
      lockedUntil,
    });
    return {
      lockedUntil,
      remainingAttempts: 0,
      durationLabel,
      error: `Terlalu banyak percobaan salah. ${subjectLabel} dikunci sementara selama ${durationLabel}.`,
    };
  }

  const remaining = MAX_OWNER_PIN_ATTEMPTS - nextFailed;
  saveKeyedAttemptState(storageKey, {
    failedCount: nextFailed,
    lockLevel: state.lockLevel,
    lockedUntil: null,
  });
  return {
    lockedUntil: null,
    remainingAttempts: remaining,
    durationLabel: null,
    error: `${subjectLabel} salah. Sisa percobaan: ${remaining} kali.`,
  };
}

export function isValidOwnerPinFormat(pin: string): boolean {
  const clean = pin.trim();
  return /^\d{4,6}$/.test(clean);
}

export function isValidNewOwnerPinFormat(pin: string): boolean {
  const clean = pin.trim();
  return /^\d{6}$/.test(clean);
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
      pinLength:
        typeof parsed.pinLength === 'number' && Number.isFinite(parsed.pinLength)
          ? Math.floor(parsed.pinLength)
          : undefined,
    };
  } catch {
    return null;
  }
}

export function hasOwnerPin(ownerUid: string | null | undefined): boolean {
  return loadOwnerPinRecord(ownerUid) !== null;
}

export function shouldUpgradeOwnerPin(ownerUid: string | null | undefined): boolean {
  const record = loadOwnerPinRecord(ownerUid);
  return record !== null && record.pinLength !== 6;
}

export async function saveOwnerPin(
  ownerUid: string | null | undefined,
  pin: string,
): Promise<OwnerPinRecord> {
  if (!isValidUid(ownerUid)) {
    throw new Error('Akun Owner belum terhubung.');
  }
  const clean = pin.trim();
  if (!isValidNewOwnerPinFormat(clean)) {
    throw new Error('PIN Owner baru harus berupa 6 digit angka.');
  }
  const pinSalt = generatePinSalt();
  const pinHash = await hashStaffPin(clean, pinSalt);
  const record: OwnerPinRecord = {
    pinHash,
    pinSalt,
    updatedAt: Date.now(),
    pinLength: 6,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${OWNER_PIN_PREFIX}${ownerUid}`, JSON.stringify(record));
    } catch {
      throw new Error('Gagal menyimpan PIN Owner di perangkat ini.');
    }
  }
  setOwnerPinSetupAllowed(ownerUid, false);
  markOwnerSecurityDirty(ownerUid);
  resetOwnerPinLockout(ownerUid);
  return record;
}

export function isOwnerPinSetupAllowed(ownerUid: string | null | undefined): boolean {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return false;
  try {
    return window.localStorage.getItem(`${OWNER_ALLOW_PIN_SETUP_PREFIX}${ownerUid}`) === '1';
  } catch {
    return false;
  }
}

export function setOwnerPinSetupAllowed(
  ownerUid: string | null | undefined,
  allowed: boolean,
): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    if (allowed) {
      window.localStorage.setItem(`${OWNER_ALLOW_PIN_SETUP_PREFIX}${ownerUid}`, '1');
    } else {
      window.localStorage.removeItem(`${OWNER_ALLOW_PIN_SETUP_PREFIX}${ownerUid}`);
    }
  } catch {
    // ignore
  }
}

export function clearLocalOwnerSecurity(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.removeItem(`${OWNER_PIN_PREFIX}${ownerUid}`);
    window.localStorage.removeItem(`${OWNER_RECOVERY_PREFIX}${ownerUid}`);
    window.localStorage.removeItem(`${OWNER_SECURITY_DIRTY_PREFIX}${ownerUid}`);
  } catch {
    // ignore
  }
  resetOwnerPinLockout(ownerUid);
  resetOwnerRecoveryLockout(ownerUid);
}

export function isOwnerSecurityDirty(ownerUid: string | null | undefined): boolean {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return false;
  try {
    return window.localStorage.getItem(`${OWNER_SECURITY_DIRTY_PREFIX}${ownerUid}`) === '1';
  } catch {
    return false;
  }
}

export function markOwnerSecurityDirty(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.setItem(`${OWNER_SECURITY_DIRTY_PREFIX}${ownerUid}`, '1');
  } catch {
    // ignore
  }
}

export function clearOwnerSecurityDirty(ownerUid: string | null | undefined): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  try {
    window.localStorage.removeItem(`${OWNER_SECURITY_DIRTY_PREFIX}${ownerUid}`);
  } catch {
    // ignore
  }
}

export function applyCloudOwnerPinRecord(
  ownerUid: string | null | undefined,
  record: OwnerPinRecord,
): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  if (!record.pinHash || !record.pinSalt) return;
  try {
    window.localStorage.setItem(
      `${OWNER_PIN_PREFIX}${ownerUid}`,
      JSON.stringify({
        pinHash: record.pinHash,
        pinSalt: record.pinSalt,
        updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : Date.now(),
        ...(typeof record.pinLength === 'number' ? {pinLength: Math.floor(record.pinLength)} : {}),
      }),
    );
  } catch {
    // ignore storage quota errors
  }
  resetOwnerPinLockout(ownerUid);
}

export function resetOwnerPinLockout(ownerUid: string | null | undefined): void {
  if (!isValidUid(ownerUid)) return;
  resetKeyedAttemptState(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`);
}

export function getOwnerPinLockoutStatus(ownerUid: string | null | undefined): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
  lockLevel: number;
} {
  if (!isValidUid(ownerUid)) {
    return {isLocked: false, lockedUntil: null, remainingSeconds: 0, failedCount: 0, lockLevel: 0};
  }
  return getKeyedLockoutStatus(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`);
}

function getStaffAttemptStorageKey(
  ownerUid: string | null | undefined,
  username: string | null | undefined,
): string {
  if (!isValidUid(ownerUid)) return '';
  const cleanUser = (username ?? '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!cleanUser) return '';
  return `${STAFF_PIN_ATTEMPTS_PREFIX}${ownerUid}_${cleanUser}`;
}

export function getStaffPinLockoutStatus(
  ownerUid: string | null | undefined,
  username: string | null | undefined,
): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
  lockLevel: number;
} {
  const key = getStaffAttemptStorageKey(ownerUid, username);
  if (!key) {
    return {isLocked: false, lockedUntil: null, remainingSeconds: 0, failedCount: 0, lockLevel: 0};
  }
  return getKeyedLockoutStatus(key);
}

export function recordStaffPinFailure(
  ownerUid: string | null | undefined,
  username: string | null | undefined,
): {
  lockedUntil: number | null;
  remainingAttempts: number;
  durationLabel: string | null;
  error: string;
} {
  const key = getStaffAttemptStorageKey(ownerUid, username);
  if (!key) {
    return {
      lockedUntil: null,
      remainingAttempts: 0,
      durationLabel: null,
      error: 'PIN salah. Silakan periksa kembali.',
    };
  }
  return recordKeyedFailure(key, 'Akses PIN Staff');
}

export function resetStaffPinLockout(
  ownerUid: string | null | undefined,
  username: string | null | undefined,
): void {
  const key = getStaffAttemptStorageKey(ownerUid, username);
  if (key) {
    resetKeyedAttemptState(key);
  }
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
    return {ok: false, error: 'Masukkan PIN Owner (4 sampai 6 digit angka).'};
  }

  const match = await verifyStaffPin(clean, record.pinSalt, record.pinHash);
  if (match) {
    if (record.pinLength !== clean.length && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          `${OWNER_PIN_PREFIX}${ownerUid}`,
          JSON.stringify({...record, pinLength: clean.length}),
        );
      } catch {
        // ignore
      }
    }
    resetOwnerPinLockout(ownerUid);
    return {ok: true};
  }

  const failure = recordKeyedFailure(`${OWNER_PIN_ATTEMPTS_PREFIX}${ownerUid}`, 'Akses PIN Owner');
  return {
    ok: false,
    lockedUntil: failure.lockedUntil,
    remainingAttempts: failure.remainingAttempts,
    error: failure.error,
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
  markOwnerSecurityDirty(ownerUid);
  resetOwnerRecoveryLockout(ownerUid);
  return record;
}

export function applyCloudOwnerRecoveryRecord(
  ownerUid: string | null | undefined,
  record: OwnerRecoveryRecord,
): void {
  if (typeof window === 'undefined' || !isValidUid(ownerUid)) return;
  if (!record.keyHash || !record.keySalt) return;
  try {
    window.localStorage.setItem(
      `${OWNER_RECOVERY_PREFIX}${ownerUid}`,
      JSON.stringify({
        keyHash: record.keyHash,
        keySalt: record.keySalt,
        updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : Date.now(),
      }),
    );
  } catch {
    // ignore storage quota errors
  }
  resetOwnerRecoveryLockout(ownerUid);
}

export async function issueNewOwnerRecoveryKey(
  ownerUid: string | null | undefined,
): Promise<string> {
  const newKey = generateOwnerRecoveryKey();
  await saveOwnerRecoveryKey(ownerUid, newKey);
  return newKey;
}

export function resetOwnerRecoveryLockout(ownerUid: string | null | undefined): void {
  if (!isValidUid(ownerUid)) return;
  resetKeyedAttemptState(`${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`);
}

export function getOwnerRecoveryLockoutStatus(ownerUid: string | null | undefined): {
  isLocked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  failedCount: number;
  lockLevel: number;
} {
  if (!isValidUid(ownerUid)) {
    return {isLocked: false, lockedUntil: null, remainingSeconds: 0, failedCount: 0, lockLevel: 0};
  }
  return getKeyedLockoutStatus(`${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`);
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

  const failure = recordKeyedFailure(`${OWNER_RECOVERY_ATTEMPTS_PREFIX}${ownerUid}`, 'Pemulihan');
  return {
    ok: false,
    lockedUntil: failure.lockedUntil,
    remainingAttempts: failure.remainingAttempts,
    error: failure.error,
  };
}

