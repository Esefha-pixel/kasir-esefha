import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import {THEMES, type ThemeId} from '../themes';
import {
  DEFAULT_STORE_SETTINGS,
  exportAllDataSnapshot,
  mergeCloudSnapshotIntoLocal,
  type AllDatabaseSnapshot,
  type LocalChangeEvent,
  type ProductItem,
  type ResetMode,
  type StoreSettings,
  type TransactionRecord,
} from './indexedDb';

const OUTBOX_STORAGE_KEY = 'kasir_esefha_cloud_outbox_v1';
const LAST_SYNC_STORAGE_KEY = 'kasir_esefha_cloud_last_sync_v1';
const VALID_THEME_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface CloudOutbox {
  settingsDirty: boolean;
  upsertProductIds: string[];
  deleteProductIds: string[];
  upsertTransactionIds: string[];
  pendingResetMode: ResetMode | null;
  pendingFullUpload: boolean;
}

export interface CloudSyncSummary {
  syncedAt: number;
  uploadedProducts: number;
  downloadedProducts: number;
  uploadedTransactions: number;
  downloadedTransactions: number;
  updatedSettings: StoreSettings | null;
}

const EMPTY_OUTBOX: CloudOutbox = {
  settingsDirty: false,
  upsertProductIds: [],
  deleteProductIds: [],
  upsertTransactionIds: [],
  pendingResetMode: null,
  pendingFullUpload: false,
};

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as {code?: unknown}).code) : '';
  const message = 'message' in error ? String((error as {message?: unknown}).message) : '';
  return (
    code === 'permission-denied' ||
    code === 'PERMISSION_DENIED' ||
    message.includes('Missing or insufficient permissions')
  );
}

function sanitizeSafeId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return SAFE_ID_REGEX.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

function readOutbox(): CloudOutbox {
  if (typeof window === 'undefined') return {...EMPTY_OUTBOX};
  try {
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return {...EMPTY_OUTBOX};
    const parsed = JSON.parse(raw) as Partial<CloudOutbox>;
    return {
      settingsDirty: Boolean(parsed.settingsDirty),
      upsertProductIds: Array.isArray(parsed.upsertProductIds)
        ? parsed.upsertProductIds.filter((v): v is string => typeof v === 'string')
        : [],
      deleteProductIds: Array.isArray(parsed.deleteProductIds)
        ? parsed.deleteProductIds.filter((v): v is string => typeof v === 'string')
        : [],
      upsertTransactionIds: Array.isArray(parsed.upsertTransactionIds)
        ? parsed.upsertTransactionIds.filter((v): v is string => typeof v === 'string')
        : [],
      pendingResetMode:
        parsed.pendingResetMode === 'transactions_only' ||
        parsed.pendingResetMode === 'transactions_and_products'
          ? parsed.pendingResetMode
          : null,
      pendingFullUpload: Boolean(parsed.pendingFullUpload),
    };
  } catch {
    return {...EMPTY_OUTBOX};
  }
}

function writeOutbox(outbox: CloudOutbox): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(outbox));
  } catch {
    // ignore storage quota errors
  }
}

export function getLastCloudSyncAt(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_SYNC_STORAGE_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function setLastCloudSyncAt(ts: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, String(ts));
  } catch {
    // ignore
  }
}

export function hasPendingCloudChanges(): boolean {
  const ob = readOutbox();
  return (
    ob.settingsDirty ||
    ob.upsertProductIds.length > 0 ||
    ob.deleteProductIds.length > 0 ||
    ob.upsertTransactionIds.length > 0 ||
    ob.pendingResetMode !== null ||
    ob.pendingFullUpload
  );
}

function getAuthenticatedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user.uid;
}

function buildStorePayload(uid: string, settings: StoreSettings) {
  const themeId: ThemeId = VALID_THEME_IDS.has(settings.themeId)
    ? settings.themeId
    : DEFAULT_STORE_SETTINGS.themeId;
  const logo =
    typeof settings.logoDataUrl === 'string' && settings.logoDataUrl.length <= 350000
      ? settings.logoDataUrl
      : null;

  return {
    ownerId: uid,
    namaUsaha: (settings.namaUsaha.trim() || DEFAULT_STORE_SETTINGS.namaUsaha).slice(0, 80),
    logoDataUrl: logo,
    alamat: (settings.alamat || '').slice(0, 240),
    whatsapp: (settings.whatsapp || '').slice(0, 30),
    themeId,
    cashierLayout: (settings.cashierLayout === 'kotak' ? 'kotak' : 'daftar') as 'daftar' | 'kotak',
    clientUpdatedAt: Math.max(0, Math.round(settings.updatedAt || Date.now())),
  };
}

function buildProductPayload(uid: string, product: ProductItem) {
  const safeId = sanitizeSafeId(product.id);
  const jenis = product.jenis === 'jasa' ? 'jasa' : 'produk';
  return {
    id: safeId,
    ownerId: uid,
    jenis,
    nama: (product.nama.trim() || 'Produk').slice(0, 120),
    kode: (product.kode ?? '').slice(0, 64),
    barcode: (product.barcode ?? '').slice(0, 80),
    favorit: Boolean(product.favorit),
    hargaJual: Math.max(0, Math.round(product.hargaJual)),
    hargaModal:
      product.hargaModal !== null && Number.isFinite(product.hargaModal)
        ? Math.max(0, Math.round(product.hargaModal))
        : null,
    kategori: (product.kategori ?? '').slice(0, 64),
    satuan: (product.satuan ?? '').slice(0, 40),
    stok:
      jenis === 'jasa'
        ? null
        : product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.round(product.stok))
          : null,
    clientCreatedAt: Math.max(0, Math.round(product.createdAt)),
    clientUpdatedAt: Math.max(0, Math.round(product.updatedAt)),
  };
}

function buildTransactionPayload(uid: string, record: TransactionRecord) {
  const safeId = sanitizeSafeId(record.id);
  const items = record.items.slice(0, 50).map((line) => ({
    productId: sanitizeSafeId(line.productId),
    jenis: line.jenis === 'jasa' ? ('jasa' as const) : ('produk' as const),
    namaSaatDijual: (line.namaSaatDijual.trim() || 'Item').slice(0, 120),
    satuanSaatDijual: (line.satuanSaatDijual ?? '').slice(0, 40),
    hargaJualSaatDijual: Math.max(0, Math.round(line.hargaJualSaatDijual)),
    hargaModalSaatDijual:
      line.hargaModalSaatDijual !== null && Number.isFinite(line.hargaModalSaatDijual)
        ? Math.max(0, Math.round(line.hargaModalSaatDijual))
        : null,
    qty: Math.max(1, Math.min(100000, Math.trunc(line.qty))),
    subtotal: Math.max(0, Math.round(line.subtotal)),
  }));

  const subtotal = Math.max(0, Math.round(record.subtotal));
  const diskon = Math.max(0, Math.min(subtotal, Math.round(record.diskon)));
  const total = Math.max(0, subtotal - diskon);
  const status = record.status === 'dibatalkan' ? 'dibatalkan' : 'selesai';
  const rawReason = typeof record.cancelReason === 'string' ? record.cancelReason.trim() : '';
  const cancelReason =
    status === 'dibatalkan' ? (rawReason || 'Dibatalkan').slice(0, 250) : null;
  const canceledAt =
    status === 'dibatalkan'
      ? Math.max(0, Math.round(record.canceledAt ?? record.createdAt))
      : null;

  return {
    id: safeId,
    ownerId: uid,
    clientCreatedAt: Math.max(0, Math.round(record.createdAt)),
    items,
    subtotal,
    diskon,
    total,
    metodePembayaran:
      record.metodePembayaran === 'transfer' || record.metodePembayaran === 'qris'
        ? record.metodePembayaran
        : 'tunai',
    jumlahBayar: Math.max(0, Math.round(record.jumlahBayar)),
    kembalian: Math.max(0, Math.round(record.kembalian)),
    status,
    canceledAt,
    cancelReason,
    stockRestored: Boolean(record.stockRestored),
  };
}

function parseCloudProduct(data: Record<string, unknown>): ProductItem | null {
  if (typeof data.id !== 'string' || typeof data.nama !== 'string') return null;
  const jenis = data.jenis === 'jasa' ? 'jasa' : 'produk';
  const kode = typeof data.kode === 'string' && data.kode.trim() ? data.kode.trim() : undefined;
  const barcode =
    typeof data.barcode === 'string' && data.barcode.trim() ? data.barcode.trim() : undefined;

  return {
    id: data.id,
    jenis,
    nama: data.nama,
    ...(kode ? {kode} : {}),
    ...(barcode ? {barcode} : {}),
    ...(data.favorit === true ? {favorit: true} : {}),
    hargaJual: typeof data.hargaJual === 'number' ? data.hargaJual : 0,
    hargaModal: typeof data.hargaModal === 'number' ? data.hargaModal : null,
    kategori: typeof data.kategori === 'string' ? data.kategori : '',
    satuan: typeof data.satuan === 'string' ? data.satuan : '',
    stok: jenis === 'jasa' ? null : typeof data.stok === 'number' ? data.stok : null,
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
    updatedAt: typeof data.clientUpdatedAt === 'number' ? data.clientUpdatedAt : Date.now(),
  };
}

function parseCloudTransaction(data: Record<string, unknown>): TransactionRecord | null {
  if (typeof data.id !== 'string' || !Array.isArray(data.items)) return null;
  return {
    id: data.id,
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
    items: data.items as TransactionRecord['items'],
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    diskon: typeof data.diskon === 'number' ? data.diskon : 0,
    total: typeof data.total === 'number' ? data.total : 0,
    metodePembayaran:
      data.metodePembayaran === 'transfer' || data.metodePembayaran === 'qris'
        ? data.metodePembayaran
        : 'tunai',
    jumlahBayar: typeof data.jumlahBayar === 'number' ? data.jumlahBayar : 0,
    kembalian: typeof data.kembalian === 'number' ? data.kembalian : 0,
    status: data.status === 'dibatalkan' ? 'dibatalkan' : 'selesai',
    canceledAt: typeof data.canceledAt === 'number' ? data.canceledAt : null,
    cancelReason: typeof data.cancelReason === 'string' ? data.cancelReason : null,
    stockRestored: Boolean(data.stockRestored),
  };
}

function parseCloudStoreSettings(data: Record<string, unknown>): StoreSettings {
  const rawTheme = typeof data.themeId === 'string' ? (data.themeId as ThemeId) : 'zamrud';
  return {
    id: 'store_profile',
    namaUsaha:
      typeof data.namaUsaha === 'string' && data.namaUsaha.trim()
        ? data.namaUsaha
        : DEFAULT_STORE_SETTINGS.namaUsaha,
    logoDataUrl: typeof data.logoDataUrl === 'string' ? data.logoDataUrl : null,
    alamat: typeof data.alamat === 'string' ? data.alamat : '',
    whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
    themeId: VALID_THEME_IDS.has(rawTheme) ? rawTheme : DEFAULT_STORE_SETTINGS.themeId,
    cashierLayout: data.cashierLayout === 'kotak' ? 'kotak' : 'daftar',
    updatedAt: typeof data.clientUpdatedAt === 'number' ? data.clientUpdatedAt : Date.now(),
  };
}

export interface TrialStatusInfo {
  isExpired: boolean;
  trialStartedAt: number | null;
  trialEndsAt: number | null;
  isLifetimeLicensed: boolean;
  isClockTampered: boolean;
  isOfflineExpired: boolean;
  isWriteLocked: boolean;
  lockReason: string | null;
}

const TRIAL_STARTED_AT_KEY = 'kasir_esefha_trial_started_at_v2';
const LIFETIME_KEY = 'kasir_esefha_is_lifetime_v2';
const LAST_APP_OPENED_KEY = 'kasir_esefha_last_app_opened_at_v1';
const LAST_ONLINE_CHECK_KEY = 'kasir_esefha_last_online_check_at_v1';
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const CLOUD_WRITE_BATCH_CHUNK_SIZE = 8;

function readStorageTimestamp(key: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function markOnlineVerified(): void {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    window.localStorage.setItem(LAST_ONLINE_CHECK_KEY, String(now));
    window.localStorage.setItem(LAST_APP_OPENED_KEY, String(now));
  } catch {
    // ignore
  }
}

export function cacheTrialStatusLocally(trialStartedAtMs: number, isLifetime: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    // Hapus penyimpanan trial_ends_at lama dari klien
    window.localStorage.removeItem('kasir_esefha_trial_info_v1');
    window.localStorage.setItem(TRIAL_STARTED_AT_KEY, String(trialStartedAtMs));
    window.localStorage.setItem(LIFETIME_KEY, isLifetime ? '1' : '0');
    markOnlineVerified();
  } catch {
    // ignore
  }
}

export function getTrialStatus(): TrialStatusInfo {
  const empty: TrialStatusInfo = {
    isExpired: false,
    trialStartedAt: null,
    trialEndsAt: null,
    isLifetimeLicensed: false,
    isClockTampered: false,
    isOfflineExpired: false,
    isWriteLocked: false,
    lockReason: null,
  };

  if (typeof window === 'undefined') return empty;

  const now = Date.now();

  // 1. Cek Integritas Jam (Clock Tamper / Rollback)
  const lastOpened = readStorageTimestamp(LAST_APP_OPENED_KEY);
  let isClockTampered = false;
  if (lastOpened !== null && now < lastOpened - 60000) {
    // Jam perangkat lebih mundur dari waktu terakhir app dibuka
    isClockTampered = true;
  } else {
    try {
      window.localStorage.setItem(LAST_APP_OPENED_KEY, String(now));
    } catch {
      // ignore
    }
  }

  // 2. Cek Mode Demo (belum login)
  const user = auth.currentUser;
  let hasLoggedIn = false;
  try {
    hasLoggedIn = window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
  } catch {
    hasLoggedIn = false;
  }

  if (!user && !hasLoggedIn) {
    if (isClockTampered) {
      return {
        ...empty,
        isClockTampered: true,
        isWriteLocked: true,
        lockReason:
          'Jam perangkat terdeteksi tidak wajar (mundur). Harap atur jam perangkat dengan benar.',
      };
    }
    return empty;
  }

  // 3. Cek Batas Maksimal 14 Hari Offline Tanpa Cek Online
  const lastOnline = readStorageTimestamp(LAST_ONLINE_CHECK_KEY);
  let isOfflineExpired = false;
  if (lastOnline !== null) {
    const elapsed = now - lastOnline;
    if (elapsed > FOURTEEN_DAYS_MS) {
      isOfflineExpired = true;
    }
  }

  // 4. Hitung Akhir Trial = trial_started_at + 14 hari
  const trialStartedAt = readStorageTimestamp(TRIAL_STARTED_AT_KEY);
  let isLifetimeLicensed = false;
  try {
    isLifetimeLicensed = window.localStorage.getItem(LIFETIME_KEY) === '1';
  } catch {
    isLifetimeLicensed = false;
  }

  const trialEndsAt = trialStartedAt ? trialStartedAt + FOURTEEN_DAYS_MS : null;
  const isExpired = !isLifetimeLicensed && trialEndsAt !== null ? now > trialEndsAt : false;

  let lockReason: string | null = null;
  if (isClockTampered) {
    lockReason =
      '⚠️ Jam perangkat terdeteksi mundur. Perbaiki jam perangkat Anda dan hubungkan internet untuk verifikasi.';
  } else if (isOfflineExpired) {
    lockReason =
      '⚠️ Anda telah offline lebih dari 14 hari. Harap hubungkan internet untuk memverifikasi lisensi dan melanjutkan transaksi.';
  } else if (isExpired) {
    lockReason = '⚠️ Masa trial berakhir. Buka halaman Lisensi untuk mengaktifkan Lisensi Permanen.';
  }

  const isWriteLocked = isClockTampered || isOfflineExpired || isExpired;

  return {
    isExpired,
    trialStartedAt,
    trialEndsAt,
    isLifetimeLicensed,
    isClockTampered,
    isOfflineExpired,
    isWriteLocked,
    lockReason,
  };
}

export function getTrialDaysRemaining(): number {
  const status = getTrialStatus();
  if (status.isLifetimeLicensed) return -1;
  if (!status.trialEndsAt) return 14;
  const diffMs = status.trialEndsAt - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export async function ensureUserRootDocument(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
    throw error;
  }

  const email = (user.email ?? '').slice(0, 320);
  const displayName = (user.displayName ?? '').slice(0, 120);

  if (!snap.exists()) {
    try {
      // 1. Dokumen users saat dibuat HANYA boleh berisi field yang benar-benar dikirim aplikasi (hasOnly):
      // ['uid', 'email', 'displayName', 'trial_started_at', 'is_lifetime_licensed', 'createdAt', 'updatedAt']
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        trial_started_at: serverTimestamp(),
        is_lifetime_licensed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cacheTrialStatusLocally(Date.now(), false);
      markOnlineVerified();
    } catch (error) {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
      throw error;
    }
  } else {
    const existing = snap.data();
    const trialStartedMs = existing.trial_started_at?.toMillis
      ? existing.trial_started_at.toMillis()
      : existing.trial_started_at?.seconds
        ? existing.trial_started_at.seconds * 1000
        : (existing.createdAt?.toMillis ? existing.createdAt.toMillis() : Date.now());
    const isLifetimeLicensed = Boolean(existing.is_lifetime_licensed);
    cacheTrialStatusLocally(trialStartedMs, isLifetimeLicensed);
    markOnlineVerified();

    // 3. Pengguna biasa TIDAK boleh mengubah trial_started_at, is_lifetime_licensed, atau email.
    // Hanya perbarui displayName jika berubah:
    if (existing.displayName !== displayName) {
      try {
        await updateDoc(userRef, {
          displayName,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isPermissionError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
        throw error;
      }
    }
  }
}

async function upsertStoreProfileDoc(uid: string, settings: StoreSettings): Promise<void> {
  const path = `users/${uid}/store/profile`;
  const ref = doc(db, 'users', uid, 'store', 'profile');
  const payload = buildStorePayload(uid, settings);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, path);
    throw error;
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  } else {
    try {
      await updateDoc(ref, {
        namaUsaha: payload.namaUsaha,
        logoDataUrl: payload.logoDataUrl,
        alamat: payload.alamat,
        whatsapp: payload.whatsapp,
        themeId: payload.themeId,
        cashierLayout: payload.cashierLayout,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

async function upsertProductDoc(uid: string, product: ProductItem): Promise<void> {
  const payload = buildProductPayload(uid, product);
  const path = `users/${uid}/products/${payload.id}`;
  const ref = doc(db, 'users', uid, 'products', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, path);
    throw error;
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  } else {
    try {
      await updateDoc(ref, {
        jenis: payload.jenis,
        nama: payload.nama,
        kode: payload.kode,
        barcode: payload.barcode,
        favorit: payload.favorit,
        hargaJual: payload.hargaJual,
        hargaModal: payload.hargaModal,
        kategori: payload.kategori,
        satuan: payload.satuan,
        stok: payload.stok,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

async function deleteProductDoc(uid: string, productId: string): Promise<void> {
  const safeId = sanitizeSafeId(productId);
  const path = `users/${uid}/products/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'products', safeId));
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

async function upsertTransactionDoc(uid: string, record: TransactionRecord): Promise<void> {
  const payload = buildTransactionPayload(uid, record);
  if (payload.items.length === 0) return;

  const path = `users/${uid}/transactions/${payload.id}`;
  const ref = doc(db, 'users', uid, 'transactions', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, path);
    throw error;
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  } else if (snap.data().status === 'selesai' && payload.status === 'dibatalkan') {
    try {
      await updateDoc(ref, {
        status: 'dibatalkan',
        canceledAt: payload.canceledAt,
        cancelReason: payload.cancelReason,
        stockRestored: payload.stockRestored,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

async function listUserSubcollection(
  uid: string,
  subcollection: 'products' | 'transactions',
): Promise<Map<string, Record<string, unknown>>> {
  const path = `users/${uid}/${subcollection}`;
  const colRef = collection(db, 'users', uid, subcollection);
  const result = new Map<string, Record<string, unknown>>();

  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = 500;
  const maxPages = 20;

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query<DocumentData> = lastDoc
      ? query(
          colRef,
          orderBy(documentId()),
          startAfter(lastDoc),
          limit(pageSize),
        )
      : query(
          colRef,
          orderBy(documentId()),
          limit(pageSize),
        );

    let snap;
    try {
      snap = await getDocs(q);
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.LIST, path);
      throw error;
    }

    for (const docSnap of snap.docs) {
      result.set(docSnap.id, docSnap.data());
    }

    if (snap.docs.length < pageSize) {
      break;
    }
    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return result;
}

async function deleteAllCloudDocsInCollection(
  uid: string,
  subcollection: 'products' | 'transactions',
): Promise<void> {
  const existingMap = await listUserSubcollection(uid, subcollection);
  const ids = Array.from(existingMap.keys());
  const path = `users/${uid}/${subcollection}`;

  for (let i = 0; i < ids.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'users', uid, subcollection, id));
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.DELETE, path);
      throw error;
    }
  }
}

async function mirrorRestoredSnapshotToCloud(
  uid: string,
  snapshot: AllDatabaseSnapshot,
): Promise<void> {
  await upsertStoreProfileDoc(uid, snapshot.settings);
  await deleteAllCloudDocsInCollection(uid, 'products');
  await deleteAllCloudDocsInCollection(uid, 'transactions');

  const productsPath = `users/${uid}/products`;
  for (let i = 0; i < snapshot.products.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
    const chunk = snapshot.products.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const product of chunk) {
      const payload = buildProductPayload(uid, product);
      batch.set(doc(db, 'users', uid, 'products', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, productsPath);
      throw error;
    }
  }

  const txPath = `users/${uid}/transactions`;
  for (let i = 0; i < snapshot.transactions.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
    const chunk = snapshot.transactions.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const record of chunk) {
      const payload = buildTransactionPayload(uid, record);
      if (payload.items.length === 0) continue;
      batch.set(doc(db, 'users', uid, 'transactions', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, txPath);
      throw error;
    }
  }
}

function enqueueLocalEvent(event: LocalChangeEvent): void {
  const ob = readOutbox();
  switch (event.type) {
    case 'settings':
      ob.settingsDirty = true;
      break;
    case 'product_upsert': {
      const id = event.product.id;
      ob.deleteProductIds = ob.deleteProductIds.filter((d) => d !== id);
      if (!ob.upsertProductIds.includes(id)) ob.upsertProductIds.push(id);
      break;
    }
    case 'product_delete': {
      const id = event.productId;
      ob.upsertProductIds = ob.upsertProductIds.filter((u) => u !== id);
      if (!ob.deleteProductIds.includes(id)) ob.deleteProductIds.push(id);
      break;
    }
    case 'transaction_create':
    case 'transaction_cancel': {
      const txId = event.transaction.id;
      if (!ob.upsertTransactionIds.includes(txId)) ob.upsertTransactionIds.push(txId);
      for (const p of event.updatedProducts) {
        if (!ob.upsertProductIds.includes(p.id)) ob.upsertProductIds.push(p.id);
      }
      break;
    }
    case 'restore':
      ob.pendingFullUpload = true;
      ob.settingsDirty = true;
      ob.upsertProductIds = [];
      ob.deleteProductIds = [];
      ob.upsertTransactionIds = [];
      ob.pendingResetMode = null;
      break;
    case 'reset':
      ob.pendingResetMode = event.mode;
      ob.upsertTransactionIds = [];
      if (event.mode === 'transactions_and_products') {
        ob.upsertProductIds = [];
        ob.deleteProductIds = [];
      }
      ob.pendingFullUpload = false;
      break;
  }
  writeOutbox(ob);
}

let activeSyncPromise: Promise<CloudSyncSummary> | null = null;

export async function flushPendingCloudChanges(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!hasPendingCloudChanges()) return;

  await ensureUserRootDocument(user);
  const uid = user.uid;
  const ob = readOutbox();

  if (ob.pendingResetMode) {
    await deleteAllCloudDocsInCollection(uid, 'transactions');
    if (ob.pendingResetMode === 'transactions_and_products') {
      await deleteAllCloudDocsInCollection(uid, 'products');
    }
    ob.pendingResetMode = null;
    writeOutbox(ob);
  }

  const snapshot = await exportAllDataSnapshot();

  if (ob.pendingFullUpload) {
    await mirrorRestoredSnapshotToCloud(uid, snapshot);
    writeOutbox({...EMPTY_OUTBOX});
    setLastCloudSyncAt(Date.now());
    return;
  }

  if (ob.settingsDirty) {
    await upsertStoreProfileDoc(uid, snapshot.settings);
    ob.settingsDirty = false;
    writeOutbox(ob);
  }

  if (ob.deleteProductIds.length > 0) {
    const toDelete = [...ob.deleteProductIds];
    for (const id of toDelete) {
      await deleteProductDoc(uid, id);
      ob.deleteProductIds = ob.deleteProductIds.filter((d) => d !== id);
      writeOutbox(ob);
    }
  }

  if (ob.upsertProductIds.length > 0) {
    const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
    const toUpsert = [...ob.upsertProductIds];
    for (const id of toUpsert) {
      const product = productMap.get(id);
      if (product) {
        await upsertProductDoc(uid, product);
      }
      ob.upsertProductIds = ob.upsertProductIds.filter((u) => u !== id);
      writeOutbox(ob);
    }
  }

  if (ob.upsertTransactionIds.length > 0) {
    const txMap = new Map(snapshot.transactions.map((t) => [t.id, t]));
    const toUpsert = [...ob.upsertTransactionIds];
    for (const id of toUpsert) {
      const record = txMap.get(id);
      if (record) {
        await upsertTransactionDoc(uid, record);
      }
      ob.upsertTransactionIds = ob.upsertTransactionIds.filter((u) => u !== id);
      writeOutbox(ob);
    }
  }

  setLastCloudSyncAt(Date.now());
}

export async function syncAllWithCloud(): Promise<CloudSyncSummary> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
    }
    if (!user.emailVerified) {
      throw new Error('Email akun Google belum terverifikasi.');
    }

    await ensureUserRootDocument(user);
    await flushPendingCloudChanges();

    const uid = user.uid;
    const localSnapshot = await exportAllDataSnapshot();

    const storePath = `users/${uid}/store/profile`;
    let storeSnap;
    try {
      storeSnap = await getDoc(doc(db, 'users', uid, 'store', 'profile'));
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, storePath);
      throw error;
    }

    const cloudProductMap = await listUserSubcollection(uid, 'products');
    const cloudTxMap = await listUserSubcollection(uid, 'transactions');

    let settingsToApplyLocally: StoreSettings | null = null;
    if (!storeSnap.exists()) {
      await upsertStoreProfileDoc(uid, localSnapshot.settings);
    } else {
      const cloudSettings = parseCloudStoreSettings(storeSnap.data());
      if (localSnapshot.settings.updatedAt === 0 || cloudSettings.updatedAt > localSnapshot.settings.updatedAt) {
        settingsToApplyLocally = cloudSettings;
      } else if (localSnapshot.settings.updatedAt > cloudSettings.updatedAt) {
        await upsertStoreProfileDoc(uid, localSnapshot.settings);
      }
    }

    const productsToDownload: ProductItem[] = [];
    const productsToUpload: Array<{item: ProductItem; isNew: boolean}> = [];
    const localProductById = new Map<string, ProductItem>();

    for (const localProduct of localSnapshot.products) {
      const safeId = sanitizeSafeId(localProduct.id);
      localProductById.set(safeId, localProduct);
      const cloudRaw = cloudProductMap.get(safeId);
      if (!cloudRaw) {
        productsToUpload.push({item: localProduct, isNew: true});
      } else {
        const cloudUpdated =
          typeof cloudRaw.clientUpdatedAt === 'number' ? cloudRaw.clientUpdatedAt : 0;
        if (localProduct.updatedAt > cloudUpdated) {
          productsToUpload.push({item: localProduct, isNew: false});
        } else if (cloudUpdated > localProduct.updatedAt) {
          const parsed = parseCloudProduct(cloudRaw);
          if (parsed) productsToDownload.push(parsed);
        }
      }
    }

    for (const [cloudId, cloudRaw] of cloudProductMap.entries()) {
      if (!localProductById.has(cloudId)) {
        const parsed = parseCloudProduct(cloudRaw);
        if (parsed) productsToDownload.push(parsed);
      }
    }

    const txToDownload: TransactionRecord[] = [];
    const txToUpload: Array<{item: TransactionRecord; isNew: boolean}> = [];
    const localTxById = new Map<string, TransactionRecord>();

    for (const localTx of localSnapshot.transactions) {
      const safeId = sanitizeSafeId(localTx.id);
      localTxById.set(safeId, localTx);
      const cloudRaw = cloudTxMap.get(safeId);
      if (!cloudRaw) {
        txToUpload.push({item: localTx, isNew: true});
      } else if (localTx.status === 'dibatalkan' && cloudRaw.status !== 'dibatalkan') {
        txToUpload.push({item: localTx, isNew: false});
      } else if (cloudRaw.status === 'dibatalkan' && localTx.status !== 'dibatalkan') {
        const parsed = parseCloudTransaction(cloudRaw);
        if (parsed) txToDownload.push(parsed);
      }
    }

    for (const [cloudId, cloudRaw] of cloudTxMap.entries()) {
      if (!localTxById.has(cloudId)) {
        const parsed = parseCloudTransaction(cloudRaw);
        if (parsed) txToDownload.push(parsed);
      }
    }

    if (settingsToApplyLocally || productsToDownload.length > 0 || txToDownload.length > 0) {
      await mergeCloudSnapshotIntoLocal(settingsToApplyLocally, productsToDownload, txToDownload);
    }

    const productsPath = `users/${uid}/products`;
    for (let i = 0; i < productsToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = productsToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const payload = buildProductPayload(uid, entry.item);
        const ref = doc(db, 'users', uid, 'products', payload.id);
        if (entry.isNew) {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            jenis: payload.jenis,
            nama: payload.nama,
            kode: payload.kode,
            barcode: payload.barcode,
            favorit: payload.favorit,
            hargaJual: payload.hargaJual,
            hargaModal: payload.hargaModal,
            kategori: payload.kategori,
            satuan: payload.satuan,
            stok: payload.stok,
            clientUpdatedAt: payload.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        if (isPermissionError(error)) {
          handleFirestoreError(error, OperationType.WRITE, productsPath);
        }
        throw error;
      }
    }

    const txPath = `users/${uid}/transactions`;
    for (let i = 0; i < txToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = txToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const payload = buildTransactionPayload(uid, entry.item);
        if (payload.items.length === 0) continue;
        const ref = doc(db, 'users', uid, 'transactions', payload.id);
        if (entry.isNew) {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            status: 'dibatalkan',
            canceledAt: payload.canceledAt,
            cancelReason: payload.cancelReason,
            stockRestored: payload.stockRestored,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        if (isPermissionError(error)) {
          handleFirestoreError(error, OperationType.WRITE, txPath);
        }
        throw error;
      }
    }

    const syncedAt = Date.now();
    setLastCloudSyncAt(syncedAt);
    markOnlineVerified();

    return {
      syncedAt,
      uploadedProducts: productsToUpload.length,
      downloadedProducts: productsToDownload.length,
      uploadedTransactions: txToUpload.length,
      downloadedTransactions: txToDownload.length,
      updatedSettings: settingsToApplyLocally,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export async function processLocalChangeForCloud(event: LocalChangeEvent): Promise<boolean> {
  const uid = getAuthenticatedUid();
  if (!uid) return false;

  enqueueLocalEvent(event);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  try {
    await flushPendingCloudChanges();
    return true;
  } catch (error) {
    if (isPermissionError(error)) {
      throw error;
    }
    // Keep queued in outbox for retry when network recovers
    return false;
  }
}

export async function checkIsAdmin(uid: string | null | undefined): Promise<boolean> {
  if (!uid) return false;
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

