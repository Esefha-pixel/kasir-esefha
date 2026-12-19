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
