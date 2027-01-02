import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  type AccountTier,
  getKodeAkun,
  normalizeAccountTier,
} from '../config/lisensi';
import {db, handleFirestoreError, OperationType} from '../firebase';

declare const __MEJANOTA_BUILD_ID__: string | undefined;

export const APP_RATING_COLLECTION = 'app_ratings';
export const APP_RATING_MAX_COMMENT_LENGTH = 500;
export const RATING_PROMPT_STORAGE_PREFIX = 'kasir_esefha_rating_prompt_v1_';
export const RATING_PROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
export const RATING_PROMPT_MIN_TX = 10;
export const RATING_PROMPT_MIN_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function getAppVersionLabel(): string {
  return typeof __MEJANOTA_BUILD_ID__ === 'string' && __MEJANOTA_BUILD_ID__.trim()
    ? __MEJANOTA_BUILD_ID__.trim().slice(0, 64)
    : 'dev';
}

export interface AppRatingRecord {
  ownerId: string;
  kodeAkun: string;
  namaUsaha: string;
  tier: AccountTier;
  rating: number;
  comment: string;
  appVersion: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export interface SubmitAppRatingInput {
  ownerId: string;
  namaUsaha: string;
  tier: AccountTier;
  rating: number;
  comment: string;
  appVersion?: string;
}

export interface RatingPromptState {
  submitted?: boolean;
  dismissed?: boolean;
  snoozedUntil?: number;
}

function getStorageKey(uid: string): string {
  return `${RATING_PROMPT_STORAGE_PREFIX}${uid}`;
}

export function readRatingPromptState(uid: string | null | undefined): RatingPromptState {
  if (!uid || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const obj = parsed as Record<string, unknown>;
    return {
      submitted: obj.submitted === true,
      dismissed: obj.dismissed === true,
      snoozedUntil:
        typeof obj.snoozedUntil === 'number' && Number.isFinite(obj.snoozedUntil)
          ? obj.snoozedUntil
          : undefined,
    };
  } catch {
    return {};
  }
}

function writeRatingPromptState(uid: string | null | undefined, next: RatingPromptState): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
  } catch {
    // Abaikan kegagalan storage (misal mode privat penuh).
  }
}

export function snoozeRatingPrompt(
  uid: string | null | undefined,
  durationMs: number = RATING_PROMPT_SNOOZE_MS,
): void {
  if (!uid) return;
  const prev = readRatingPromptState(uid);
  writeRatingPromptState(uid, {
    ...prev,
    snoozedUntil: Date.now() + Math.max(0, durationMs),
  });
}

export function dismissRatingPromptPermanently(uid: string | null | undefined): void {
  if (!uid) return;
  const prev = readRatingPromptState(uid);
  writeRatingPromptState(uid, {
    ...prev,
    dismissed: true,
  });
}

export function markRatingSubmittedLocally(uid: string | null | undefined): void {
  if (!uid) return;
  const prev = readRatingPromptState(uid);
  writeRatingPromptState(uid, {
    ...prev,
    submitted: true,
    snoozedUntil: undefined,
  });
}

export interface RatingPromptEligibilityInput {
  uid: string | null | undefined;
  isStaffSession: boolean;
  isOnline: boolean;
  hasActiveTransaction: boolean;
  showOnboarding: boolean;
  transactionCount: number;
  firstLoginAtMs: number | null;
  nowMs?: number;
}

export function shouldShowBerandaRatingPrompt(input: RatingPromptEligibilityInput): boolean {
  const {
    uid,
    isStaffSession,
    isOnline,
    hasActiveTransaction,
    showOnboarding,
    transactionCount,
    firstLoginAtMs,
    nowMs = Date.now(),
  } = input;

  if (!uid || isStaffSession || !isOnline || hasActiveTransaction || showOnboarding) {
    return false;
  }

  const state = readRatingPromptState(uid);
  if (state.submitted || state.dismissed) {
    return false;
  }
  if (state.snoozedUntil && state.snoozedUntil > nowMs) {
    return false;
  }

  const meetsTxThreshold = transactionCount >= RATING_PROMPT_MIN_TX;
  const meetsTimeThreshold =
    firstLoginAtMs !== null &&
    Number.isFinite(firstLoginAtMs) &&
    nowMs - firstLoginAtMs >= RATING_PROMPT_MIN_DAYS_MS;

  return meetsTxThreshold || meetsTimeThreshold;
}

function readTimestampMs(val: unknown): number | null {
  if (!val || typeof val !== 'object') return null;
  const obj = val as {toMillis?: () => number; seconds?: number};
  if (typeof obj.toMillis === 'function') {
    const ms = obj.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
    return obj.seconds * 1000;
  }
  return null;
}

function normalizeStoreName(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ');
  return (clean || 'MejaNota').slice(0, 80);
}

function normalizeKodeAkun(uid: string, raw?: unknown): string {
  const candidate =
    typeof raw === 'string' && raw.trim() && raw.trim() !== '-'
      ? raw.trim().toUpperCase()
      : getKodeAkun(uid);
  return (candidate && candidate !== '-' ? candidate : 'USER').slice(0, 16);
}

function normalizeRating(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num);
  return Math.max(1, Math.min(5, rounded));
}

function parseAppRatingDoc(docId: string, data: Record<string, unknown>): AppRatingRecord {
  return {
    ownerId: typeof data.ownerId === 'string' && data.ownerId ? data.ownerId : docId,
    kodeAkun: normalizeKodeAkun(docId, data.kodeAkun),
    namaUsaha: normalizeStoreName(typeof data.namaUsaha === 'string' ? data.namaUsaha : 'MejaNota'),
    tier: normalizeAccountTier(data.tier),
    rating: normalizeRating(data.rating),
    comment:
      typeof data.comment === 'string' ? data.comment.slice(0, APP_RATING_MAX_COMMENT_LENGTH) : '',
    appVersion:
      typeof data.appVersion === 'string' && data.appVersion.trim()
        ? data.appVersion.trim().slice(0, 64)
        : 'dev',
    createdAtMs: readTimestampMs(data.createdAt),
    updatedAtMs: readTimestampMs(data.updatedAt),
  };
}

export async function loadMyAppRating(uid: string): Promise<AppRatingRecord | null> {
  if (!uid) return null;
  const path = `${APP_RATING_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, APP_RATING_COLLECTION, uid));
    if (!snap.exists()) return null;
    const record = parseAppRatingDoc(snap.id, snap.data() as Record<string, unknown>);
    markRatingSubmittedLocally(uid);
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function submitAppRating(input: SubmitAppRatingInput): Promise<AppRatingRecord> {
  const uid = input.ownerId.trim();
  const rating = Math.round(input.rating);
  if (!uid) {
    throw new Error('Akun pengguna tidak ditemukan. Silakan masuk ulang dengan Google.');
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Pilih nilai antara 1 sampai 5 bintang terlebih dahulu.');
  }

  const kodeAkun = normalizeKodeAkun(uid);
  const namaUsaha = normalizeStoreName(input.namaUsaha);
  const tier = normalizeAccountTier(input.tier);
  const comment = input.comment.trim().slice(0, APP_RATING_MAX_COMMENT_LENGTH);
  const appVersion = (input.appVersion || getAppVersionLabel()).trim().slice(0, 64) || 'dev';

  const path = `${APP_RATING_COLLECTION}/${uid}`;
  const docRef = doc(db, APP_RATING_COLLECTION, uid);

  let alreadyExists = false;
  try {
    const existingSnap = await getDoc(docRef);
    alreadyExists = existingSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (alreadyExists) {
      await updateDoc(docRef, {
        kodeAkun,
        namaUsaha,
        tier,
        rating,
        comment,
        appVersion,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        kodeAkun,
        namaUsaha,
        tier,
        rating,
        comment,
        appVersion,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      alreadyExists ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }

  markRatingSubmittedLocally(uid);
  const now = Date.now();
  return {
    ownerId: uid,
    kodeAkun,
    namaUsaha,
    tier,
    rating,
    comment,
    appVersion,
    createdAtMs: alreadyExists ? null : now,
    updatedAtMs: now,
  };
}

export async function listAppRatingsForAdmin(limitCount: number = 50): Promise<AppRatingRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limitCount)));
  try {
    const q = query(
      collection(db, APP_RATING_COLLECTION),
      orderBy('updatedAt', 'desc'),
      limit(safeLimit),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) =>
      parseAppRatingDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, APP_RATING_COLLECTION);
  }
}
