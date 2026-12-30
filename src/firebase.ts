import {initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {getFirestore, initializeFirestore} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const CUSTOM_AUTH_DOMAINS = new Set(['mejanota.web.id']);
const resolvedFirebaseConfig = {
  ...firebaseConfig,
  authDomain:
    typeof window !== 'undefined' && CUSTOM_AUTH_DOMAINS.has(window.location.hostname)
      ? window.location.hostname
      : firebaseConfig.authDomain,
};

const app = initializeApp(resolvedFirebaseConfig);
const hasCustomDatabaseId =
  Boolean(firebaseConfig.firestoreDatabaseId) && firebaseConfig.firestoreDatabaseId !== '(default)';
export const db = (() => {
  try {
    return hasCustomDatabaseId
      ? initializeFirestore(
          app,
          {experimentalAutoDetectLongPolling: true},
          firebaseConfig.firestoreDatabaseId,
        )
      : initializeFirestore(app, {experimentalAutoDetectLongPolling: true});
  } catch {
    return hasCustomDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
})();
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
    }[];
  };
}

export function isTransientAuthOrNetworkError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as {code?: unknown}).code ?? '')
      : '';
  const combined = `${code} ${msg}`.toLowerCase();
  return (
    combined.includes('dbtimeout') ||
    combined.includes('timeout') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('unavailable') ||
    combined.includes('network-request-failed') ||
    combined.includes('client is offline') ||
    combined.includes('internal-error') ||
    combined.includes('an internal error') ||
    combined.includes('failed to get document') ||
    combined.includes('aborted') ||
    combined.includes('cancelled') ||
    combined.includes('canceled')
  );
}

export function isPermissionDeniedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as {code?: unknown}).code ?? '')
      : '';
  const combined = `${code} ${msg}`.toLowerCase();
  return (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions')
  );
}

export function isUserCancelledPopup(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as {code?: unknown}).code ?? '')
      : '';
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled'
  );
}

/**
 * Mengubah error teknis Firebase/Firestore/Auth/IndexedDB menjadi pesan ramah bahasa Indonesia.
 * Tidak pernah menampilkan JSON authInfo, DBTimeout, atau kode internal ke layar pengguna.
 */
export function getUserFriendlyErrorMessage(
  error: unknown,
  fallback = 'Terjadi kendala sementara. Data lokal di perangkat tetap aman.',
): string {
  if (isUserCancelledPopup(error)) {
    return '';
  }
  if (isTransientAuthOrNetworkError(error)) {
    return '';
  }
  if (isPermissionDeniedError(error)) {
    return '';
  }
  if (error instanceof Error) {
    const raw = error.message.trim();
    if (
      !raw ||
      raw.startsWith('{') ||
      raw.includes('authInfo') ||
      raw.includes('Firebase:') ||
      raw.includes('firebase') ||
      raw.includes('DBTimeout') ||
      raw.includes('Firestore Error')
    ) {
      return fallback;
    }
    return raw;
  }
  return fallback;
}

export interface CloudFriendlyError extends Error {
  operationType?: OperationType;
  errorCode?: string;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const rawCode =
    error && typeof error === 'object' && 'code' in error
      ? String((error as {code?: unknown}).code ?? '')
      : undefined;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
        })) || [],
    },
    operationType,
    path,
  };
  if (import.meta.env.DEV) {
    console.warn('Cloud diagnostic:', JSON.stringify(errInfo));
  }
  const friendly: CloudFriendlyError = new Error(
    'Sinkronisasi cloud sedang menunggu izin atau koneksi stabil.',
  );
  friendly.name = isPermissionDeniedError(error) ? 'CloudPermissionError' : 'CloudSyncError';
  friendly.operationType = operationType;
  if (rawCode) {
    friendly.errorCode = rawCode;
  }
  throw friendly;
}

export const OWNER_REAUTH_MAX_AGE_MS = 5 * 60 * 1000;

export interface OwnerReauthResult {
  ok: boolean;
  verifiedAt?: number;
  error?: string;
}

function readAuthTimeMs(tokenResult: {
  authTime: string;
  claims: Record<string, unknown>;
}): number {
  const claim = Number(tokenResult.claims.auth_time);
  if (Number.isFinite(claim) && claim > 0) {
    return claim * 1000;
  }
  return Date.parse(tokenResult.authTime);
}

/**
 * Verifikasi ulang akun Google Owner dengan memaksa masuk ulang (prompt=login).
 * Ketuk satu kali akun tersimpan tidak cukup: UID wajib sama dengan akun aktif,
 * auth_time wajib lebih baru dari sebelumnya, dan terjadi dalam 5 menit terakhir.
 */
export async function reauthenticateOwnerWithGooglePassword(
  expectedUid: string,
): Promise<OwnerReauthResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      error: 'Sesi akun Google Owner tidak ditemukan. Silakan masuk ulang dengan Google.',
    };
  }
  if (!currentUser.emailVerified) {
    return {ok: false, error: 'Email akun Google belum terverifikasi.'};
  }
  if (!expectedUid || currentUser.uid !== expectedUid) {
    return {ok: false, error: 'Akun Google aktif tidak cocok dengan akun toko ini.'};
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Koneksi internet terputus. Internet dibutuhkan untuk verifikasi ulang akun Google.',
    };
  }

  let previousAuthTimeMs = NaN;
  try {
    const prevToken = await currentUser.getIdTokenResult(false);
    previousAuthTimeMs = readAuthTimeMs(prevToken);
  } catch {
    previousAuthTimeMs = NaN;
  }

  const reauthProvider = new GoogleAuthProvider();
  reauthProvider.setCustomParameters({
    prompt: 'login',
    ...(currentUser.email ? {login_hint: currentUser.email} : {}),
  });

  try {
    const result = await reauthenticateWithPopup(currentUser, reauthProvider);
    if (result.user.uid !== expectedUid) {
      return {
        ok: false,
        error: 'Akun Google yang diverifikasi tidak sama dengan akun toko yang aktif.',
      };
    }

    const tokenResult = await result.user.getIdTokenResult(true);
    const authTimeMs = readAuthTimeMs(tokenResult);
    const now = Date.now();
    if (!Number.isFinite(authTimeMs)) {
      return {
        ok: false,
        error: 'Waktu verifikasi Google tidak dapat dipastikan. Silakan coba lagi.',
      };
    }
    if (now - authTimeMs > OWNER_REAUTH_MAX_AGE_MS || authTimeMs > now + 60 * 1000) {
      return {
        ok: false,
        error:
          'Verifikasi Google belum baru (lebih dari 5 menit). Masukkan kata sandi Google Anda kembali.',
      };
    }
    if (Number.isFinite(previousAuthTimeMs) && authTimeMs <= previousAuthTimeMs) {
      return {
        ok: false,
        error:
          'Verifikasi ulang tidak memperbarui sesi masuk. Pastikan Anda memasukkan kata sandi Google saat diminta.',
      };
    }

    return {ok: true, verifiedAt: Math.min(authTimeMs, now)};
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as {code?: unknown}).code ?? '')
        : '';
    if (code === 'auth/user-mismatch') {
      return {
        ok: false,
        error: 'Akun Google yang dipilih tidak sama dengan akun toko yang aktif.',
      };
    }
    if (isUserCancelledPopup(error)) {
      return {
        ok: false,
        error: 'Verifikasi Google dibatalkan. Masukkan kata sandi Google untuk melanjutkan.',
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        ok: false,
        error: 'Jendela verifikasi diblokir browser. Izinkan pop-up lalu coba lagi.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        ok: false,
        error:
          'Koneksi internet terputus saat verifikasi. Pastikan perangkat terhubung ke internet.',
      };
    }
    return {
      ok: false,
      error: 'Gagal memverifikasi ulang akun Google. Silakan coba lagi.',
    };
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}
