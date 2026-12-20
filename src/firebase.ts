import {initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';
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
export const db =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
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
  const friendly = new Error('Sinkronisasi cloud sedang menunggu izin atau koneksi stabil.');
  friendly.name = isPermissionDeniedError(error) ? 'CloudPermissionError' : 'CloudSyncError';
  throw friendly;
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      import.meta.env.DEV &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.warn('Koneksi cloud sedang offline.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}

export async function reauthenticateOwnerWithGoogle(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {ok: false, error: 'Sesi Google Owner tidak ditemukan.'};
  }
  try {
    await reauthenticateWithPopup(currentUser, googleProvider);
    return {ok: true};
  } catch (error) {
    if (isUserCancelledPopup(error)) {
      return {ok: false};
    }
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as {code?: unknown}).code ?? '')
        : '';
    if (code === 'auth/user-mismatch') {
      return {
        ok: false,
        error: 'Akun Google yang dipilih tidak cocok dengan Owner perangkat ini.',
      };
    }
    if (isTransientAuthOrNetworkError(error)) {
      return {
        ok: false,
        error: 'Gagal terhubung ke Google. Pastikan perangkat terhubung ke internet.',
      };
    }
    return {
      ok: false,
      error: 'Verifikasi ulang Google gagal. Silakan coba lagi.',
    };
  }
}
