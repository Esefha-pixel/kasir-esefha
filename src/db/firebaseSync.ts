import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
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
import {
  auth,
  db,
  handleFirestoreError,
  isTransientAuthOrNetworkError,
  OperationType,
  type CloudFriendlyError,
} from '../firebase';
import {
  type AccountTier,
  MAX_BUSINESS_STAFF,
  MAX_REGULAR_STAFF,
  normalizeAccountTier,
} from '../config/lisensi';
import {type BusinessType, normalizeBusinessType} from '../config/jenisUsaha';
import {THEMES, type ThemeId} from '../themes';
import {
  loadCachedStaffList,
  saveCachedStaffList,
  type StaffMemberRecord,
} from '../utils/staffAndBranding';
import {
  applyCloudOwnerPinRecord,
  applyCloudOwnerRecoveryRecord,
  clearLocalOwnerSecurity,
  clearOwnerSecurityDirty,
  isOwnerSecurityDirty,
  loadOwnerPinRecord,
  loadOwnerRecoveryRecord,
  setOwnerPinSetupAllowed,
} from '../utils/ownerSecurity';
import {
  cacheRegularBindingOk,
  clearRegularBindingCache,
  getCurrentDeviceLabel,
  getOrCreateDeviceId,
  isRegularBindingCachedOk,
} from '../utils/deviceIdentity';
import {
  DEFAULT_STORE_SETTINGS,
  deleteLocalProductsByIds,
  exportAllDataSnapshot,
  FREE_LOCAL_UID,
  getDataCounts,
  hasCustomStoreProfileData,
  loadStoreSettings,
  markLocalProductsCloudSeen,
  mergeCloudSnapshotIntoLocal,
  replaceAllLocalProducts,
  type AllDatabaseSnapshot,
  type KasbonItem,
  type KasbonPayment,
  type LocalChangeEvent,
  type ProductItem,
  type ResetMode,
  type StockMovementItem,
  type StockMovementType,
  type StoreSettings,
  type SupplierItem,
  type TransactionRecord,
} from './indexedDb';

const OUTBOX_STORAGE_PREFIX = 'kasir_esefha_cloud_outbox_v2_';
const LAST_SYNC_STORAGE_PREFIX = 'kasir_esefha_cloud_last_sync_v2_';
const LAST_DELTA_SYNC_STORAGE_PREFIX = 'kasir_esefha_cloud_delta_sync_v1_';
const LAST_STAFF_DELTA_STORAGE_PREFIX = 'kasir_esefha_cloud_staff_delta_v1_';
const LAST_PROFILE_CHECK_STORAGE_PREFIX = 'kasir_esefha_cloud_profile_check_v1_';
const LAST_TX_DELTA_STORAGE_PREFIX = 'kasir_esefha_cloud_tx_delta_v1_';
const LAST_PRODUCT_DELTA_STORAGE_PREFIX = 'kasir_esefha_cloud_product_delta_v1_';
const LAST_PRODUCT_DELTA_SUCCESS_AT_PREFIX = 'kasir_esefha_cloud_product_delta_ok_at_v1_';
const DELTA_LOCK_STORAGE_PREFIX = 'kasir_esefha_delta_lock_v1_';
const DAILY_READS_STORAGE_PREFIX = 'kasir_esefha_firestore_reads_v1_';
const STOCK_REVIEW_ALERTS_PREFIX = 'kasir_esefha_stock_review_alerts_v1_';
const TX_REVIEW_ALERTS_PREFIX = 'kasir_esefha_tx_review_alerts_v1_';
const SYNC_ISSUE_ALERTS_PREFIX = 'kasir_esefha_sync_issue_alerts_v1_';
const SYNC_ISSUE_BUILD_VERSION_PREFIX = 'kasir_esefha_sync_issue_build_v1_';
declare const __MEJANOTA_BUILD_ID__: string | undefined;
const CURRENT_APP_BUILD_ID =
  typeof __MEJANOTA_BUILD_ID__ === 'string' && __MEJANOTA_BUILD_ID__.trim()
    ? __MEJANOTA_BUILD_ID__.trim()
    : 'dev';

export const SYNC_ISSUE_RETRY_BACKOFF_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  3 * 60 * 60_000,
] as const;
export const SYNC_ISSUE_MAX_AUTO_RETRIES = SYNC_ISSUE_RETRY_BACKOFF_MS.length;

export const DELTA_OVERLAP_MS = 2 * 60 * 1000;
export const PRODUCT_DELTA_OVERLAP_MS = 5 * 60 * 1000;
// Tanda hapus produk (isDeleted: true) wajib tersimpan di cloud minimal 90 hari
// dan TIDAK BOLEH dihapus otomatis oleh aplikasi.
export const TOMBSTONE_RETENTION_DAYS = 90;
// Perangkat yang tidak berhasil menarik perubahan produk lebih dari 60 hari
// otomatis menjalankan penyegaran katalog lengkap (dengan seluruh pengaman Segarkan Katalog).
export const STALE_PRODUCT_CURSOR_DAYS = 60;
export const STALE_PRODUCT_CURSOR_MS = STALE_PRODUCT_CURSOR_DAYS * 24 * 60 * 60 * 1000;
export const PROFILE_STAFF_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const DELTA_MIN_AUTO_GAP_MS = 5 * 1000;
const DELTA_LOCK_TTL_MS = 15 * 1000;
export const FULL_SYNC_TX_LOOKBACK_DAYS = 90;
export const FULL_SYNC_TX_LOOKBACK_MS = FULL_SYNC_TX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;

const VALID_THEME_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));
const VALID_MOVEMENT_TYPES = new Set<StockMovementType>([
  'masuk',
  'opname',
  'rusak',
  'retur',
  'penjualan',
  'batal_penjualan',
]);
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export const PRODUCT_EDITABLE_KEYS = [
  'jenis',
  'nama',
  'kode',
  'barcode',
  'favorit',
  'hargaJual',
  'hargaModal',
  'kategori',
  'satuan',
  'stok',
  'stokMinimum',
] as const;

export type ProductEditableKey = (typeof PRODUCT_EDITABLE_KEYS)[number];
const PRODUCT_EDITABLE_KEY_SET = new Set<string>(PRODUCT_EDITABLE_KEYS);

export interface StockDeltaEntry {
  delta: number;
  productName: string;
}

export interface StockReviewAlert {
  productId: string;
  productName: string;
  cloudStockBefore: number;
  deltaApplied: number;
  detectedAt: number;
  reason: string;
}

export interface TransactionReviewAlert {
  txId: string;
  localCreatedAt: number;
  cloudCreatedAt: number;
  localTotal: number;
  cloudTotal: number;
  detectedAt: number;
  reason: string;
}

export type SyncIssueKind =
  | 'settings'
  | 'product'
  | 'product_delete'
  | 'product_patch'
  | 'product_stock'
  | 'transaction'
  | 'supplier'
  | 'supplier_delete'
  | 'kasbon'
  | 'kasbon_delete'
  | 'stock_movement';

export interface SyncIssueTxMeta {
  createdAt: number;
  total: number;
  status: 'selesai' | 'dibatalkan';
  itemCount: number;
}

export interface SyncIssueAlert {
  key: string;
  kind: SyncIssueKind;
  itemId: string;
  label: string;
  reason: string;
  detailCode?: string;
  txMeta?: SyncIssueTxMeta;
  detectedAt: number;
  patchKeys?: ProductEditableKey[];
  stockDelta?: StockDeltaEntry;
  attemptCount?: number;
  maxAttempts?: number;
  nextRetryAt?: number | null;
  lastAttemptAt?: number | null;
  retryExhausted?: boolean;
}

export interface DeletedCloudProductInfo {
  id: string;
  nama: string;
}

export interface ProductTombstoneEvent {
  discardedLocalEdits: DeletedCloudProductInfo[];
  deferredDeletedProducts: DeletedCloudProductInfo[];
  deletedLocalProductIds: string[];
}

export interface FlushCloudResult {
  hadFailures: boolean;
  quarantinedCount: number;
  quarantinedKeys: string[];
  lastError: Error | null;
  discardedLocalEdits?: DeletedCloudProductInfo[];
  deferredDeletedProducts?: DeletedCloudProductInfo[];
  deletedLocalProductIds?: string[];
}

interface CloudOutbox {
  settingsDirty: boolean;
  upsertProductIds: string[];
  deleteProductIds: string[];
  upsertTransactionIds: string[];
  upsertSupplierIds: string[];
  deleteSupplierIds: string[];
  upsertKasbonIds: string[];
  deleteKasbonIds: string[];
  upsertStockMovementIds: string[];
  pendingProductStockDeltas: Record<string, StockDeltaEntry>;
  pendingProductPatches: Record<string, ProductEditableKey[]>;
  pendingResetMode: ResetMode | null;
  pendingFullUpload: boolean;
}

export interface CloudSyncSummary {
  syncedAt: number;
  uploadedProducts: number;
  downloadedProducts: number;
  deletedLocalProducts?: number;
  untrackedLegacyProducts?: number;
  productsReadIncomplete?: boolean;
  discardedLocalEdits?: DeletedCloudProductInfo[];
  deferredDeletedProducts?: DeletedCloudProductInfo[];
  uploadedTransactions: number;
  downloadedTransactions: number;
  updatedSettings: StoreSettings | null;
  partialIssuesCount?: number;
}

export interface RefreshCatalogConfirmContext {
  localCount: number;
  cloudCount: number;
}

export interface RefreshCatalogOptions {
  confirmReplace?: (context: RefreshCatalogConfirmContext) => Promise<boolean>;
}

export interface RefreshCatalogSummary {
  beforeCount: number;
  afterCount: number;
  syncedAt: number;
  cancelled?: boolean;
  incompleteCloudRead?: boolean;
  warningMessage?: string;
  discardedLocalEdits?: DeletedCloudProductInfo[];
}

export interface DeltaSyncSummary {
  syncedAt: number;
  downloadedProducts: number;
  deletedLocalProducts?: number;
  discardedLocalEdits?: DeletedCloudProductInfo[];
  deferredDeletedProducts?: DeletedCloudProductInfo[];
  downloadedTransactions: number;
  updatedSettings: StoreSettings | null;
  staffList: StaffMemberRecord[] | null;
  priceChangedCount: number;
  priceChangedProducts: Array<{id: string; nama: string; oldPrice: number; newPrice: number}>;
  skipped?: boolean;
  partialIssuesCount?: number;
  needsCatalogRefreshReason?: 'missing_cursor' | 'stale_cursor';
}

function createEmptyOutbox(): CloudOutbox {
  return {
    settingsDirty: false,
    upsertProductIds: [],
    deleteProductIds: [],
    upsertTransactionIds: [],
    upsertSupplierIds: [],
    deleteSupplierIds: [],
    upsertKasbonIds: [],
    deleteKasbonIds: [],
    upsertStockMovementIds: [],
    pendingProductStockDeltas: {},
    pendingProductPatches: {},
    pendingResetMode: null,
    pendingFullUpload: false,
  };
}

const EMPTY_OUTBOX: CloudOutbox = createEmptyOutbox();

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = 'name' in error ? String((error as {name?: unknown}).name) : '';
  const code = 'code' in error ? String((error as {code?: unknown}).code) : '';
  const message = 'message' in error ? String((error as {message?: unknown}).message) : '';
  return (
    name === 'CloudPermissionError' ||
    code === 'permission-denied' ||
    code === 'PERMISSION_DENIED' ||
    message.includes('Missing or insufficient permissions')
  );
}

function isCloudValidationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return 'name' in error && String((error as {name?: unknown}).name) === 'CloudValidationError';
}

function createCloudValidationError(message: string, detailCode: string): Error {
  const err = new Error(message) as Error & {detailCode?: string};
  err.name = 'CloudValidationError';
  err.detailCode = detailCode;
  return err;
}

function toSafeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
}

function extractTxIssueMeta(record: TransactionRecord): SyncIssueTxMeta {
  return {
    createdAt: toSafeNonNegativeInt(record.createdAt, 0),
    total: toSafeNonNegativeInt(record.total, 0),
    status: record.status === 'dibatalkan' ? 'dibatalkan' : 'selesai',
    itemCount: Array.isArray(record.items) ? record.items.length : 0,
  };
}

function buildSyncIssueDiagnostic(
  error: unknown,
  kind: SyncIssueKind,
  fallbackReason: string,
): {reason: string; detailCode: string} {
  if (isCloudValidationError(error)) {
    const code =
      error && typeof error === 'object' && 'detailCode' in error
        ? String((error as {detailCode?: unknown}).detailCode ?? 'DT-INVALID')
        : 'DT-INVALID';
    const message = error instanceof Error && error.message.trim() ? error.message.trim() : fallbackReason;
    return {reason: message, detailCode: code};
  }

  const op =
    error && typeof error === 'object' && 'operationType' in error
      ? (error as CloudFriendlyError).operationType
      : undefined;

  if (kind === 'transaction') {
    if (op === OperationType.CREATE) {
      return {
        reason:
          'Nota baru belum diizinkan masuk ke cloud. Data lokal tetap aman. Pastikan akun Bisnis aktif; aplikasi akan mencoba mengirim ulang otomatis.',
        detailCode: 'CR-IZIN',
      };
    }
    if (op === OperationType.UPDATE) {
      return {
        reason:
          'Perubahan status nota (misal pembatalan) belum diterima cloud. Data lokal tetap aman dan akan dicoba kirim ulang otomatis.',
        detailCode: 'UP-IZIN',
      };
    }
    if (op === OperationType.GET) {
      return {
        reason:
          'Belum bisa memeriksa status nota di cloud. Data lokal tetap aman, silakan coba beberapa saat lagi.',
        detailCode: 'RD-IZIN',
      };
    }
  }

  if (op === OperationType.CREATE) return {reason: fallbackReason, detailCode: 'CR-IZIN'};
  if (op === OperationType.UPDATE) return {reason: fallbackReason, detailCode: 'UP-IZIN'};
  if (op === OperationType.DELETE) return {reason: fallbackReason, detailCode: 'DL-IZIN'};
  if (op === OperationType.GET || op === OperationType.LIST) {
    return {reason: fallbackReason, detailCode: 'RD-IZIN'};
  }
  return {reason: fallbackReason, detailCode: 'SY-IZIN'};
}

function sanitizeSafeId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return SAFE_ID_REGEX.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

function getActiveStorageUid(): string | null {
  if (auth.currentUser?.uid) return auth.currentUser.uid;
  if (typeof window === 'undefined') return null;
  try {
    const uid = window.localStorage.getItem('kasir_esefha_active_uid');
    return uid && uid !== 'demo' && uid !== FREE_LOCAL_UID && uid.trim() ? uid.trim() : null;
  } catch {
    return null;
  }
}

function parseOutboxJson(raw: string | null): CloudOutbox {
  if (!raw) return createEmptyOutbox();
  try {
    const parsed = JSON.parse(raw) as Partial<CloudOutbox>;
    const rawDeltas = parsed.pendingProductStockDeltas;
    const pendingProductStockDeltas: Record<string, StockDeltaEntry> = {};
    if (rawDeltas && typeof rawDeltas === 'object' && !Array.isArray(rawDeltas)) {
      for (const [key, val] of Object.entries(rawDeltas)) {
        if (
          val &&
          typeof val === 'object' &&
          typeof (val as StockDeltaEntry).delta === 'number' &&
          Number.isFinite((val as StockDeltaEntry).delta) &&
          (val as StockDeltaEntry).delta !== 0
        ) {
          pendingProductStockDeltas[key] = {
            delta: Math.round((val as StockDeltaEntry).delta),
            productName:
              typeof (val as StockDeltaEntry).productName === 'string' &&
              (val as StockDeltaEntry).productName.trim()
                ? (val as StockDeltaEntry).productName.trim()
                : 'Produk',
          };
        }
      }
    }

    const rawPatches = parsed.pendingProductPatches;
    const pendingProductPatches: Record<string, ProductEditableKey[]> = {};
    if (rawPatches && typeof rawPatches === 'object' && !Array.isArray(rawPatches)) {
      for (const [key, val] of Object.entries(rawPatches)) {
        if (Array.isArray(val)) {
          const validKeys = Array.from(
            new Set(
              val.filter(
                (k): k is ProductEditableKey =>
                  typeof k === 'string' && PRODUCT_EDITABLE_KEY_SET.has(k),
              ),
            ),
          );
          if (validKeys.length > 0) {
            pendingProductPatches[key] = validKeys;
          }
        }
      }
    }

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
      upsertSupplierIds: Array.isArray(parsed.upsertSupplierIds)
        ? parsed.upsertSupplierIds.filter((v): v is string => typeof v === 'string')
        : [],
      deleteSupplierIds: Array.isArray(parsed.deleteSupplierIds)
        ? parsed.deleteSupplierIds.filter((v): v is string => typeof v === 'string')
        : [],
      upsertKasbonIds: Array.isArray(parsed.upsertKasbonIds)
        ? parsed.upsertKasbonIds.filter((v): v is string => typeof v === 'string')
        : [],
      deleteKasbonIds: Array.isArray(parsed.deleteKasbonIds)
        ? parsed.deleteKasbonIds.filter((v): v is string => typeof v === 'string')
        : [],
      upsertStockMovementIds: Array.isArray(parsed.upsertStockMovementIds)
        ? parsed.upsertStockMovementIds.filter((v): v is string => typeof v === 'string')
        : [],
      pendingProductStockDeltas,
      pendingProductPatches,
      pendingResetMode:
        parsed.pendingResetMode === 'transactions_only' ||
        parsed.pendingResetMode === 'transactions_and_products'
          ? parsed.pendingResetMode
          : null,
      pendingFullUpload: Boolean(parsed.pendingFullUpload),
    };
  } catch {
    return createEmptyOutbox();
  }
}

function readOutbox(uidOverride?: string | null): CloudOutbox {
  if (typeof window === 'undefined') return createEmptyOutbox();
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return createEmptyOutbox();
  const scopedKey = `${OUTBOX_STORAGE_PREFIX}${uid}`;
  try {
    const raw = window.localStorage.getItem(scopedKey);
    if (raw) {
      return parseOutboxJson(raw);
    }
    return createEmptyOutbox();
  } catch {
    return createEmptyOutbox();
  }
}

function writeOutbox(outbox: CloudOutbox, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    window.localStorage.setItem(`${OUTBOX_STORAGE_PREFIX}${uid}`, JSON.stringify(outbox));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCurrentUserOutbox(uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  try {
    if (uid) {
      window.localStorage.removeItem(`${OUTBOX_STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // ignore
  }
}

export function getLastCloudSyncAt(uidOverride?: string | null): number | null {
  if (typeof window === 'undefined') return null;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_SYNC_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function setLastCloudSyncAt(ts: number, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    window.localStorage.setItem(`${LAST_SYNC_STORAGE_PREFIX}${uid}`, String(ts));
  } catch {
    // ignore
  }
}

export function getLastDeltaSyncAt(uidOverride?: string | null): number | null {
  if (typeof window === 'undefined') return null;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_DELTA_SYNC_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function setLastDeltaSyncAt(ts: number, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    window.localStorage.setItem(`${LAST_DELTA_SYNC_STORAGE_PREFIX}${uid}`, String(ts));
  } catch {
    // ignore
  }
}

function getScopedTimestamp(prefix: string, uidOverride?: string | null): number | null {
  if (typeof window === 'undefined') return null;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(`${prefix}${uid}`);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function setScopedTimestamp(prefix: string, ts: number, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    window.localStorage.setItem(`${prefix}${uid}`, String(ts));
  } catch {
    // ignore
  }
}

function getProductDeltaCursor(uidOverride?: string | null): number | null {
  if (typeof window === 'undefined') return null;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_PRODUCT_DELTA_STORAGE_PREFIX}${uid}`);
    if (raw === null || raw.trim() === '') return null;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : null;
  } catch {
    return null;
  }
}

function setProductDeltaCursor(cursorMs: number, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    const safe = Number.isFinite(cursorMs) && cursorMs >= 0 ? Math.floor(cursorMs) : 0;
    window.localStorage.setItem(`${LAST_PRODUCT_DELTA_STORAGE_PREFIX}${uid}`, String(safe));
  } catch {
    // ignore
  }
}

function extractMaxServerUpdatedAtMs(
  docsMap: Map<string, Record<string, unknown>>,
): number | null {
  let maxMs: number | null = null;
  for (const raw of docsMap.values()) {
    const serverMs = extractServerTimestampMs(raw, 'updatedAt');
    if (serverMs !== null && (maxMs === null || serverMs > maxMs)) {
      maxMs = serverMs;
    }
  }
  return maxMs;
}

function saveProductDeltaCursorFromMaxServerMs(
  uid: string,
  maxServerMs: number | null,
  existingCursor: number | null,
): void {
  if (maxServerMs !== null) {
    const nextCursor = Math.max(0, Math.floor(maxServerMs - PRODUCT_DELTA_OVERLAP_MS));
    const finalCursor =
      existingCursor !== null ? Math.max(existingCursor, nextCursor) : nextCursor;
    setProductDeltaCursor(finalCursor, uid);
  } else if (existingCursor === null) {
    // Cloud belum punya produk dengan stempel server updatedAt; simpan 0 agar migrasi tidak berulang.
    setProductDeltaCursor(0, uid);
  }
}

function getTodayLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayEstimatedFirestoreReads(
  uidOverride?: string | null,
): {date: string; reads: number} {
  const today = getTodayLocalDateKey();
  if (typeof window === 'undefined') return {date: today, reads: 0};
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return {date: today, reads: 0};
  try {
    const raw = window.localStorage.getItem(`${DAILY_READS_STORAGE_PREFIX}${uid}`);
    if (!raw) return {date: today, reads: 0};
    const parsed = JSON.parse(raw) as {date?: unknown; reads?: unknown};
    if (
      parsed &&
      parsed.date === today &&
      typeof parsed.reads === 'number' &&
      Number.isFinite(parsed.reads) &&
      parsed.reads >= 0
    ) {
      return {date: today, reads: Math.floor(parsed.reads)};
    }
    return {date: today, reads: 0};
  } catch {
    return {date: today, reads: 0};
  }
}

function recordEstimatedFirestoreReads(count: number, uidOverride?: string | null): void {
  if (typeof window === 'undefined') return;
  const delta = Math.max(0, Math.floor(count));
  if (delta === 0) return;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  try {
    const current = getTodayEstimatedFirestoreReads(uid);
    const next = {date: current.date, reads: current.reads + delta};
    window.localStorage.setItem(`${DAILY_READS_STORAGE_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

const DELTA_TAB_HOLDER_ID = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

function tryAcquireDeltaLock(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return true;
  const key = `${DELTA_LOCK_STORAGE_PREFIX}${uid}`;
  const now = Date.now();
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as {holder?: unknown; expiresAt?: unknown};
      if (
        parsed &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > now &&
        parsed.holder !== DELTA_TAB_HOLDER_ID
      ) {
        return false;
      }
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({holder: DELTA_TAB_HOLDER_ID, expiresAt: now + DELTA_LOCK_TTL_MS}),
    );
    return true;
  } catch {
    return true;
  }
}

function releaseDeltaLock(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  const key = `${DELTA_LOCK_STORAGE_PREFIX}${uid}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {holder?: unknown};
    if (parsed?.holder === DELTA_TAB_HOLDER_ID) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function loadStockReviewAlerts(uidOverride?: string | null): StockReviewAlert[] {
  if (typeof window === 'undefined') return [];
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(`${STOCK_REVIEW_ALERTS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StockReviewAlert =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StockReviewAlert).productId === 'string' &&
        typeof (item as StockReviewAlert).productName === 'string' &&
        typeof (item as StockReviewAlert).detectedAt === 'number',
    );
  } catch {
    return [];
  }
}

const syncIssueListeners = new Set<() => void>();

function emitSyncIssueChange(): void {
  for (const listener of syncIssueListeners) {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function registerSyncIssueListener(listener: () => void): () => void {
  syncIssueListeners.add(listener);
  return () => {
    syncIssueListeners.delete(listener);
  };
}

function saveStockReviewAlerts(uid: string, alerts: StockReviewAlert[]): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${STOCK_REVIEW_ALERTS_PREFIX}${uid}`, JSON.stringify(alerts));
  } catch {
    // ignore
  }
  emitSyncIssueChange();
}

function recordStockReviewAlert(uid: string, alert: StockReviewAlert): void {
  const existing = loadStockReviewAlerts(uid).filter((a) => a.productId !== alert.productId);
  const next = [alert, ...existing].slice(0, 50);
  saveStockReviewAlerts(uid, next);
}

export function dismissStockReviewAlert(productId: string, uidOverride?: string | null): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  const next = loadStockReviewAlerts(uid).filter((a) => a.productId !== productId);
  saveStockReviewAlerts(uid, next);
}

export function clearAllStockReviewAlerts(uidOverride?: string | null): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  saveStockReviewAlerts(uid, []);
}

export function loadTransactionReviewAlerts(
  uidOverride?: string | null,
): TransactionReviewAlert[] {
  if (typeof window === 'undefined') return [];
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(`${TX_REVIEW_ALERTS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TransactionReviewAlert =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as TransactionReviewAlert).txId === 'string' &&
        typeof (item as TransactionReviewAlert).detectedAt === 'number',
    );
  } catch {
    return [];
  }
}

function saveTransactionReviewAlerts(uid: string, alerts: TransactionReviewAlert[]): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${TX_REVIEW_ALERTS_PREFIX}${uid}`, JSON.stringify(alerts));
  } catch {
    // ignore storage quota errors
  }
  emitSyncIssueChange();
}

function recordTransactionReviewAlert(uid: string, alert: TransactionReviewAlert): void {
  const existing = loadTransactionReviewAlerts(uid).filter((a) => a.txId !== alert.txId);
  const next = [alert, ...existing].slice(0, 50);
  saveTransactionReviewAlerts(uid, next);
}

export function dismissTransactionReviewAlert(
  txId: string,
  uidOverride?: string | null,
): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  const next = loadTransactionReviewAlerts(uid).filter((a) => a.txId !== txId);
  saveTransactionReviewAlerts(uid, next);
}

export function clearAllTransactionReviewAlerts(uidOverride?: string | null): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  saveTransactionReviewAlerts(uid, []);
}

export function isAutoRetryableSyncIssue(
  alert: Pick<SyncIssueAlert, 'detailCode'>,
): boolean {
  const code = (alert.detailCode ?? '').trim().toUpperCase();
  if (code.startsWith('DT-')) return false;
  return !code || code.endsWith('-IZIN');
}

export function loadSyncIssueAlerts(uidOverride?: string | null): SyncIssueAlert[] {
  if (typeof window === 'undefined') return [];
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(`${SYNC_ISSUE_ALERTS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SyncIssueAlert =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SyncIssueAlert).key === 'string' &&
        typeof (item as SyncIssueAlert).kind === 'string' &&
        typeof (item as SyncIssueAlert).detectedAt === 'number',
    );
  } catch {
    return [];
  }
}

function saveSyncIssueAlerts(uid: string, alerts: SyncIssueAlert[]): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${SYNC_ISSUE_ALERTS_PREFIX}${uid}`, JSON.stringify(alerts));
  } catch {
    // ignore storage quota errors
  }
  emitSyncIssueChange();
}

function buildScheduledSyncIssueAlert(
  incoming: SyncIssueAlert,
  existing: SyncIssueAlert | undefined,
): SyncIssueAlert {
  const now = incoming.detectedAt || Date.now();
  if (!isAutoRetryableSyncIssue(incoming)) {
    return {
      ...incoming,
      detectedAt: now,
      attemptCount: 0,
      maxAttempts: 0,
      nextRetryAt: null,
      lastAttemptAt: now,
      retryExhausted: false,
    };
  }

  if (!existing) {
    return {
      ...incoming,
      detectedAt: now,
      attemptCount: 0,
      maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
      nextRetryAt: now + SYNC_ISSUE_RETRY_BACKOFF_MS[0],
      lastAttemptAt: now,
      retryExhausted: false,
    };
  }

  if (existing.retryExhausted) {
    return {
      ...incoming,
      detectedAt: existing.detectedAt || now,
      attemptCount: SYNC_ISSUE_MAX_AUTO_RETRIES,
      maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
      nextRetryAt: null,
      lastAttemptAt: now,
      retryExhausted: true,
    };
  }

  const prevAttemptCount =
    typeof existing.attemptCount === 'number' && Number.isFinite(existing.attemptCount)
      ? Math.max(0, Math.floor(existing.attemptCount))
      : 0;

  // Baru saja di-reset manual, oleh pembaruan aplikasi, atau aktivasi lisensi
  if (existing.nextRetryAt === null && prevAttemptCount === 0) {
    return {
      ...incoming,
      detectedAt: existing.detectedAt || now,
      attemptCount: 0,
      maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
      nextRetryAt: now + SYNC_ISSUE_RETRY_BACKOFF_MS[0],
      lastAttemptAt: now,
      retryExhausted: false,
    };
  }

  // Jika dicoba lebih awal lewat "Sinkronkan Sekarang" sebelum jadwal tiba, pertahankan sisa anggaran retry
  if (typeof existing.nextRetryAt === 'number' && now < existing.nextRetryAt) {
    return {
      ...incoming,
      detectedAt: existing.detectedAt || now,
      attemptCount: prevAttemptCount,
      maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
      nextRetryAt: existing.nextRetryAt,
      lastAttemptAt: now,
      retryExhausted: false,
    };
  }

  const nextAttempt = prevAttemptCount + 1;
  if (nextAttempt >= SYNC_ISSUE_MAX_AUTO_RETRIES) {
    return {
      ...incoming,
      detectedAt: existing.detectedAt || now,
      attemptCount: SYNC_ISSUE_MAX_AUTO_RETRIES,
      maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
      nextRetryAt: null,
      lastAttemptAt: now,
      retryExhausted: true,
    };
  }

  return {
    ...incoming,
    detectedAt: existing.detectedAt || now,
    attemptCount: nextAttempt,
    maxAttempts: SYNC_ISSUE_MAX_AUTO_RETRIES,
    nextRetryAt: now + SYNC_ISSUE_RETRY_BACKOFF_MS[nextAttempt],
    lastAttemptAt: now,
    retryExhausted: false,
  };
}

function recordSyncIssueAlert(uid: string, alert: SyncIssueAlert): void {
  const allExisting = loadSyncIssueAlerts(uid);
  const existing = allExisting.find((a) => a.key === alert.key);
  const scheduled = buildScheduledSyncIssueAlert(alert, existing);
  const next = [scheduled, ...allExisting.filter((a) => a.key !== alert.key)].slice(0, 30);
  saveSyncIssueAlerts(uid, next);
}

export function dismissSyncIssueAlert(key: string, uidOverride?: string | null): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  const next = loadSyncIssueAlerts(uid).filter((a) => a.key !== key);
  saveSyncIssueAlerts(uid, next);
}

export function clearAllSyncIssueAlerts(uidOverride?: string | null): void {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return;
  saveSyncIssueAlerts(uid, []);
}

type ProductTombstoneListener = (event: ProductTombstoneEvent) => void;
const productTombstoneListeners = new Set<ProductTombstoneListener>();
let protectedProductIdsGetter: (() => string[]) | null = null;

export function setProtectedProductIdsGetter(getter: (() => string[]) | null): void {
  protectedProductIdsGetter = getter;
}

export function registerProductTombstoneListener(
  listener: ProductTombstoneListener,
): () => void {
  productTombstoneListeners.add(listener);
  return () => {
    productTombstoneListeners.delete(listener);
  };
}

function getProtectedProductIdSet(): Set<string> {
  const out = new Set<string>();
  if (!protectedProductIdsGetter) return out;
  try {
    for (const id of protectedProductIdsGetter()) {
      if (!id) continue;
      out.add(id);
      out.add(sanitizeSafeId(id));
    }
  } catch {
    // abaikan kesalahan getter keranjang
  }
  return out;
}

function emitProductTombstoneEvent(event: ProductTombstoneEvent): void {
  if (
    event.discardedLocalEdits.length === 0 &&
    event.deferredDeletedProducts.length === 0 &&
    event.deletedLocalProductIds.length === 0
  ) {
    return;
  }
  for (const listener of productTombstoneListeners) {
    try {
      listener(event);
    } catch {
      // abaikan kesalahan listener
    }
  }
}

function isCloudDeletedProduct(data: Record<string, unknown>): boolean {
  return data.isDeleted === true;
}

function clearPendingProductEditsFromOutbox(
  uid: string,
  rawId: string,
  safeId: string,
): boolean {
  const latestOb = readOutbox(uid);
  const beforeUpsertLen = latestOb.upsertProductIds.length;
  latestOb.upsertProductIds = latestOb.upsertProductIds.filter(
    (id) => id !== rawId && id !== safeId,
  );
  let changed = latestOb.upsertProductIds.length !== beforeUpsertLen;
  if (Object.prototype.hasOwnProperty.call(latestOb.pendingProductPatches, rawId)) {
    delete latestOb.pendingProductPatches[rawId];
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(latestOb.pendingProductPatches, safeId)) {
    delete latestOb.pendingProductPatches[safeId];
    changed = true;
  }
  if (changed) {
    writeOutbox(latestOb, uid);
  }
  // Delta stok penjualan (pendingProductStockDeltas) sengaja dipertahankan agar tidak hilang.
  dismissSyncIssueAlert(`product:${rawId}`, uid);
  dismissSyncIssueAlert(`product:${safeId}`, uid);
  dismissSyncIssueAlert(`product_patch:${rawId}`, uid);
  dismissSyncIssueAlert(`product_patch:${safeId}`, uid);
  return changed;
}

function enqueueSyncIssueAlertToOutbox(ob: CloudOutbox, alert: SyncIssueAlert): boolean {
  switch (alert.kind) {
    case 'settings':
      if (ob.settingsDirty) return false;
      ob.settingsDirty = true;
      return true;
    case 'product':
      if (alert.itemId && !ob.upsertProductIds.includes(alert.itemId)) {
        ob.upsertProductIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'product_delete':
      if (alert.itemId && !ob.deleteProductIds.includes(alert.itemId)) {
        ob.deleteProductIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'product_patch':
      if (alert.itemId && alert.patchKeys && alert.patchKeys.length > 0) {
        const prev = ob.pendingProductPatches[alert.itemId] ?? [];
        const merged = Array.from(new Set([...prev, ...alert.patchKeys]));
        if (merged.length !== prev.length) {
          ob.pendingProductPatches[alert.itemId] = merged;
          return true;
        }
      }
      return false;
    case 'product_stock':
      if (alert.itemId && alert.stockDelta && alert.stockDelta.delta !== 0) {
        const prev = ob.pendingProductStockDeltas[alert.itemId];
        const nextDelta = (prev?.delta ?? 0) + alert.stockDelta.delta;
        if (nextDelta !== 0) {
          ob.pendingProductStockDeltas[alert.itemId] = {
            delta: nextDelta,
            productName: alert.stockDelta.productName || prev?.productName || 'Produk',
          };
          return true;
        }
      }
      return false;
    case 'transaction':
      if (alert.itemId && !ob.upsertTransactionIds.includes(alert.itemId)) {
        ob.upsertTransactionIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'supplier':
      if (alert.itemId && !ob.upsertSupplierIds.includes(alert.itemId)) {
        ob.upsertSupplierIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'supplier_delete':
      if (alert.itemId && !ob.deleteSupplierIds.includes(alert.itemId)) {
        ob.deleteSupplierIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'kasbon':
      if (alert.itemId && !ob.upsertKasbonIds.includes(alert.itemId)) {
        ob.upsertKasbonIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'kasbon_delete':
      if (alert.itemId && !ob.deleteKasbonIds.includes(alert.itemId)) {
        ob.deleteKasbonIds.push(alert.itemId);
        return true;
      }
      return false;
    case 'stock_movement':
      if (alert.itemId && !ob.upsertStockMovementIds.includes(alert.itemId)) {
        ob.upsertStockMovementIds.push(alert.itemId);
        return true;
      }
      return false;
  }
}

export function getNextSyncIssueRetryAt(uidOverride?: string | null): number | null {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return null;
  const alerts = loadSyncIssueAlerts(uid);
  let earliest: number | null = null;
  for (const alert of alerts) {
    if (!isAutoRetryableSyncIssue(alert)) continue;
    if (alert.retryExhausted) continue;
    const maxAttempts = alert.maxAttempts ?? SYNC_ISSUE_MAX_AUTO_RETRIES;
    const attempts = alert.attemptCount ?? 0;
    if (attempts >= maxAttempts) continue;
    // Alert lama sebelum fitur jadwal atau yang baru di-reset memiliki nextRetryAt === undefined -> segera coba
    if (alert.nextRetryAt === null) continue;
    const candidate = typeof alert.nextRetryAt === 'number' ? alert.nextRetryAt : Date.now();
    if (earliest === null || candidate < earliest) {
      earliest = candidate;
    }
  }
  return earliest;
}

export function requeueEligibleSyncIssueAlerts(
  uidOverride?: string | null,
  nowMs: number = Date.now(),
): number {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return 0;
  const alerts = loadSyncIssueAlerts(uid);
  if (alerts.length === 0) return 0;

  const ob = readOutbox(uid);
  let queuedCount = 0;
  for (const alert of alerts) {
    if (!isAutoRetryableSyncIssue(alert)) continue;
    if (alert.retryExhausted) continue;
    const maxAttempts = alert.maxAttempts ?? SYNC_ISSUE_MAX_AUTO_RETRIES;
    const attempts = alert.attemptCount ?? 0;
    if (attempts >= maxAttempts) continue;
    if (alert.nextRetryAt === null) continue;
    if (typeof alert.nextRetryAt === 'number' && nowMs < alert.nextRetryAt) continue;

    if (enqueueSyncIssueAlertToOutbox(ob, alert)) {
      queuedCount += 1;
    }
  }
  if (queuedCount > 0) {
    writeOutbox(ob, uid);
    emitSyncIssueChange();
  }
  return queuedCount;
}

export function requeueAllSyncIssueAlerts(
  uidOverride?: string | null,
  options?: {onlyAutoRetryable?: boolean},
): number {
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return 0;
  const alerts = loadSyncIssueAlerts(uid);
  if (alerts.length === 0) return 0;
  const onlyAutoRetryable = Boolean(options?.onlyAutoRetryable);
  const ob = readOutbox(uid);
  let targetedCount = 0;

  const updatedAlerts = alerts.map((alert) => {
    if (onlyAutoRetryable && !isAutoRetryableSyncIssue(alert)) {
      return alert;
    }
    enqueueSyncIssueAlertToOutbox(ob, alert);
    targetedCount += 1;
    return {
      ...alert,
      attemptCount: 0,
      maxAttempts: isAutoRetryableSyncIssue(alert) ? SYNC_ISSUE_MAX_AUTO_RETRIES : 0,
      nextRetryAt: null,
      retryExhausted: false,
    };
  });

  if (targetedCount === 0) return 0;
  writeOutbox(ob, uid);
  saveSyncIssueAlerts(uid, updatedAlerts);
  return targetedCount;
}

export function requeueSyncIssuesOnAppUpdateIfNeeded(uidOverride?: string | null): number {
  if (typeof window === 'undefined') return 0;
  const uid = uidOverride ?? getActiveStorageUid();
  if (!uid) return 0;
  const key = `${SYNC_ISSUE_BUILD_VERSION_PREFIX}${uid}`;
  try {
    const prevBuildId = window.localStorage.getItem(key);
    if (prevBuildId === CURRENT_APP_BUILD_ID) {
      return 0;
    }
    window.localStorage.setItem(key, CURRENT_APP_BUILD_ID);
    const alerts = loadSyncIssueAlerts(uid);
    if (alerts.length === 0) return 0;
    return requeueAllSyncIssueAlerts(uid, {onlyAutoRetryable: true});
  } catch {
    return 0;
  }
}

function getLocalTodayStartMs(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
}

function extractServerTimestampMs(raw: Record<string, unknown>, field: 'updatedAt' | 'createdAt' = 'updatedAt'): number | null {
  const val = raw[field];
  if (val instanceof Timestamp) {
    const ms = val.toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as {toMillis: unknown}).toMillis === 'function') {
    const ms = (val as {toMillis: () => number}).toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  return null;
}

export function hasPendingCloudChanges(uidOverride?: string | null): boolean {
  const ob = readOutbox(uidOverride);
  const targetUid = uidOverride ?? getActiveStorageUid();
  return (
    ob.settingsDirty ||
    ob.upsertProductIds.length > 0 ||
    ob.deleteProductIds.length > 0 ||
    ob.upsertTransactionIds.length > 0 ||
    ob.upsertSupplierIds.length > 0 ||
    ob.deleteSupplierIds.length > 0 ||
    ob.upsertKasbonIds.length > 0 ||
    ob.deleteKasbonIds.length > 0 ||
    ob.upsertStockMovementIds.length > 0 ||
    Object.keys(ob.pendingProductStockDeltas).length > 0 ||
    Object.keys(ob.pendingProductPatches).length > 0 ||
    ob.pendingResetMode !== null ||
    ob.pendingFullUpload ||
    isOwnerSecurityDirty(targetUid)
  );
}

function getAuthenticatedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user.uid;
}

const MAX_LOGO_DATA_URL_LEN = 350000;
const MAX_LOGIN_BG_DATA_URL_LEN = 250000;
const MAX_HEADER_BANNER_DATA_URL_LEN = 250000;

function isValidImageDataUrl(value: unknown, maxLen: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLen &&
    value.startsWith('data:image/')
  );
}

function hasConfiguredStoreSettings(settings: StoreSettings): boolean {
  if (hasCustomStoreProfileData(settings)) return true;
  if (settings.updatedAt > 0) return true;
  return false;
}

function buildStorePayload(uid: string, settings: StoreSettings) {
  const themeId: ThemeId = VALID_THEME_IDS.has(settings.themeId)
    ? settings.themeId
    : DEFAULT_STORE_SETTINGS.themeId;
  const logo = isValidImageDataUrl(settings.logoDataUrl, MAX_LOGO_DATA_URL_LEN)
    ? settings.logoDataUrl
    : null;
  const loginBg = isValidImageDataUrl(settings.loginBgDataUrl, MAX_LOGIN_BG_DATA_URL_LEN)
    ? settings.loginBgDataUrl
    : null;
  const headerBanner = isValidImageDataUrl(
    settings.headerBannerDataUrl,
    MAX_HEADER_BANNER_DATA_URL_LEN,
  )
    ? settings.headerBannerDataUrl
    : null;

  return {
    ownerId: uid,
    namaUsaha: (settings.namaUsaha.trim() || DEFAULT_STORE_SETTINGS.namaUsaha).slice(0, 80),
    logoDataUrl: logo,
    loginBgDataUrl: loginBg,
    headerBannerDataUrl: headerBanner,
    alamat: (settings.alamat || '').slice(0, 240),
    whatsapp: (settings.whatsapp || '').slice(0, 30),
    themeId,
    cashierLayout: (settings.cashierLayout === 'kotak' ? 'kotak' : 'daftar') as 'daftar' | 'kotak',
    jenisUsaha: normalizeBusinessType(settings.jenisUsaha),
    clientUpdatedAt: Math.max(0, Math.round(settings.updatedAt || 0)),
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
    stokMinimum:
      jenis === 'jasa'
        ? null
        : product.stokMinimum !== undefined &&
            product.stokMinimum !== null &&
            Number.isFinite(product.stokMinimum)
          ? Math.max(0, Math.round(product.stokMinimum))
          : null,
    clientCreatedAt: Math.max(0, Math.round(product.createdAt)),
    clientUpdatedAt: Math.max(0, Math.round(product.updatedAt)),
  };
}

function buildSupplierPayload(uid: string, supplier: SupplierItem) {
  const safeId = sanitizeSafeId(supplier.id);
  return {
    id: safeId,
    ownerId: uid,
    nama: (supplier.nama.trim() || 'Supplier').slice(0, 100),
    whatsapp: (supplier.whatsapp ?? '').trim().slice(0, 30),
    alamat: (supplier.alamat ?? '').trim().slice(0, 240),
    catatan: (supplier.catatan ?? '').trim().slice(0, 250),
    clientCreatedAt: Math.max(0, Math.round(supplier.createdAt)),
    clientUpdatedAt: Math.max(0, Math.round(supplier.updatedAt)),
  };
}

function buildKasbonPayload(uid: string, item: KasbonItem) {
  const safeId = sanitizeSafeId(item.id);
  const nominal = Math.max(1, Math.min(1_000_000_000, Math.round(item.nominal)));
  const payments = (Array.isArray(item.payments) ? item.payments : [])
    .slice(0, 50)
    .map((p) => ({
      id: sanitizeSafeId(p.id),
      amount: Math.max(1, Math.min(nominal, Math.round(p.amount))),
      note: (p.note ?? '').trim().slice(0, 120),
      paidAt: Math.max(0, Math.round(p.paidAt)),
    }));
  const totalDibayar = Math.min(
    nominal,
    payments.reduce((sum, p) => sum + p.amount, 0),
  );
  const sisa = Math.max(0, nominal - totalDibayar);
  const status = sisa === 0 ? 'lunas' : 'belum_lunas';
  return {
    id: safeId,
    ownerId: uid,
    namaPelanggan: (item.namaPelanggan.trim() || 'Pelanggan').slice(0, 100),
    whatsapp: (item.whatsapp ?? '').trim().slice(0, 30),
    nominal,
    totalDibayar,
    sisa,
    status,
    jatuhTempo: /^\d{4}-\d{2}-\d{2}$/.test((item.jatuhTempo ?? '').trim())
      ? item.jatuhTempo.trim()
      : '',
    catatan: (item.catatan ?? '').trim().slice(0, 250),
    payments,
    clientCreatedAt: Math.max(0, Math.round(item.createdAt)),
    clientUpdatedAt: Math.max(0, Math.round(item.updatedAt)),
  };
}

function buildStockMovementPayload(uid: string, movement: StockMovementItem) {
  const safeId = sanitizeSafeId(movement.id);
  const type: StockMovementType = VALID_MOVEMENT_TYPES.has(movement.type)
    ? movement.type
    : 'opname';
  return {
    id: safeId,
    ownerId: uid,
    productId: sanitizeSafeId(movement.productId),
    productName: (movement.productName.trim() || 'Produk').slice(0, 120),
    type,
    delta: Math.round(movement.delta),
    stokSebelum: Math.max(0, Math.round(movement.stokSebelum)),
    stokSesudah: Math.max(0, Math.round(movement.stokSesudah)),
    hargaModalBaru:
      movement.hargaModalBaru !== undefined &&
      movement.hargaModalBaru !== null &&
      Number.isFinite(movement.hargaModalBaru)
        ? Math.max(0, Math.round(movement.hargaModalBaru))
        : null,
    supplierId:
      typeof movement.supplierId === 'string' && movement.supplierId.trim()
        ? sanitizeSafeId(movement.supplierId.trim())
        : null,
    supplierName:
      typeof movement.supplierName === 'string' && movement.supplierName.trim()
        ? movement.supplierName.trim().slice(0, 100)
        : null,
    catatan: (movement.catatan ?? '').trim().slice(0, 200),
    clientCreatedAt: Math.max(0, Math.round(movement.createdAt)),
  };
}

export function buildTransactionPayload(uid: string, record: TransactionRecord) {
  const safeId = sanitizeSafeId(typeof record.id === 'string' && record.id.trim() ? record.id : `tx_${Date.now()}`);
  const rawItems = Array.isArray(record.items) ? record.items : [];
  const items = rawItems.slice(0, 50).map((line) => {
    const rawQty = typeof line.qty === 'number' && Number.isFinite(line.qty) ? Math.trunc(line.qty) : 1;
    const safeQty = Math.max(1, Math.min(100000, rawQty));
    const safeHargaJual = toSafeNonNegativeInt(line.hargaJualSaatDijual, 0);
    const safeSubtotal = toSafeNonNegativeInt(line.subtotal, safeHargaJual * safeQty);
    const rawNama = typeof line.namaSaatDijual === 'string' ? line.namaSaatDijual.trim() : '';
    const rawSatuan = typeof line.satuanSaatDijual === 'string' ? line.satuanSaatDijual : '';
    const rawProductId = typeof line.productId === 'string' && line.productId.trim() ? line.productId : 'item';
    return {
      productId: sanitizeSafeId(rawProductId),
      jenis: line.jenis === 'jasa' ? ('jasa' as const) : ('produk' as const),
      namaSaatDijual: (rawNama || 'Item').slice(0, 120),
      satuanSaatDijual: rawSatuan.slice(0, 40),
      hargaJualSaatDijual: safeHargaJual,
      hargaModalSaatDijual:
        line.hargaModalSaatDijual !== null &&
        line.hargaModalSaatDijual !== undefined &&
        Number.isFinite(line.hargaModalSaatDijual)
          ? Math.max(0, Math.round(line.hargaModalSaatDijual))
          : null,
      qty: safeQty,
      subtotal: safeSubtotal,
    };
  });

  const subtotal = toSafeNonNegativeInt(record.subtotal, 0);
  const diskon = Math.min(subtotal, toSafeNonNegativeInt(record.diskon, 0));
  const total = Math.max(0, subtotal - diskon);
  const status = record.status === 'dibatalkan' ? 'dibatalkan' : 'selesai';
  const rawReason = typeof record.cancelReason === 'string' ? record.cancelReason.trim() : '';
  const cancelReason =
    status === 'dibatalkan' ? (rawReason || 'Dibatalkan').slice(0, 250) : null;
  const safeCreatedAt = toSafeNonNegativeInt(record.createdAt, Date.now());
  const canceledAt =
    status === 'dibatalkan'
      ? toSafeNonNegativeInt(record.canceledAt, safeCreatedAt)
      : null;
  const safeStaffId =
    typeof record.staffId === 'string' && record.staffId.trim()
      ? sanitizeSafeId(record.staffId.trim())
      : null;
  const safeStaffName =
    typeof record.staffName === 'string' && record.staffName.trim()
      ? record.staffName.trim().slice(0, 80)
      : null;

  return {
    id: safeId,
    ownerId: uid,
    clientCreatedAt: safeCreatedAt,
    items,
    subtotal,
    diskon,
    total,
    metodePembayaran:
      record.metodePembayaran === 'transfer' || record.metodePembayaran === 'qris'
        ? record.metodePembayaran
        : 'tunai',
    jumlahBayar: toSafeNonNegativeInt(record.jumlahBayar, total),
    kembalian: toSafeNonNegativeInt(record.kembalian, 0),
    status,
    canceledAt,
    cancelReason,
    stockRestored: Boolean(record.stockRestored),
    // Sertakan staffId/staffName hanya saat transaksi dibuat akun staff agar transaksi Owner kompatibel dengan semua versi aturan.
    ...(safeStaffId ? {staffId: safeStaffId} : {}),
    ...(safeStaffId && safeStaffName ? {staffName: safeStaffName} : {}),
  };
}

export function validateTransactionPayloadForCloud(
  record: TransactionRecord,
  payload: ReturnType<typeof buildTransactionPayload>,
): void {
  const rawCount = Array.isArray(record.items) ? record.items.length : 0;
  if (rawCount === 0 || payload.items.length === 0) {
    throw createCloudValidationError(
      'Daftar item pada nota ini kosong atau tidak lengkap, sehingga belum bisa dikirim ke cloud. Data lokal tetap aman.',
      'DT-KOSONG',
    );
  }
  if (rawCount > 50) {
    throw createCloudValidationError(
      'Jumlah baris item pada nota melebihi batas maksimal 50 item untuk sinkronisasi cloud. Data lokal tetap aman.',
      'DT-BANYAK',
    );
  }
  if (
    !SAFE_ID_REGEX.test(payload.id) ||
    !SAFE_ID_REGEX.test(payload.ownerId) ||
    !Number.isFinite(payload.clientCreatedAt) ||
    payload.clientCreatedAt < 0 ||
    !Number.isFinite(payload.subtotal) ||
    payload.subtotal < 0 ||
    !Number.isFinite(payload.diskon) ||
    payload.diskon < 0 ||
    payload.diskon > payload.subtotal ||
    !Number.isFinite(payload.total) ||
    payload.total !== payload.subtotal - payload.diskon ||
    !Number.isFinite(payload.jumlahBayar) ||
    payload.jumlahBayar < 0 ||
    !Number.isFinite(payload.kembalian) ||
    payload.kembalian < 0
  ) {
    throw createCloudValidationError(
      'Nominal, diskon, atau nomor pada nota ini tidak sesuai format cloud. Data lokal tetap aman.',
      'DT-INVALID',
    );
  }
  if (payload.staffId !== undefined && !SAFE_ID_REGEX.test(payload.staffId)) {
    throw createCloudValidationError(
      'ID kasir pada nota tidak sesuai format cloud. Data lokal tetap aman.',
      'DT-INVALID',
    );
  }
  if (
    payload.status === 'dibatalkan' &&
    (!payload.cancelReason ||
      payload.cancelReason.length > 250 ||
      typeof payload.canceledAt !== 'number' ||
      !Number.isFinite(payload.canceledAt) ||
      payload.canceledAt < 0)
  ) {
    throw createCloudValidationError(
      'Data pembatalan pada nota ini tidak lengkap. Data lokal tetap aman.',
      'DT-INVALID',
    );
  }
  for (const item of payload.items) {
    if (
      !SAFE_ID_REGEX.test(item.productId) ||
      !item.namaSaatDijual ||
      item.namaSaatDijual.length > 120 ||
      item.satuanSaatDijual.length > 40 ||
      !Number.isInteger(item.qty) ||
      item.qty < 1 ||
      item.qty > 100000 ||
      !Number.isFinite(item.hargaJualSaatDijual) ||
      item.hargaJualSaatDijual < 0 ||
      !Number.isFinite(item.subtotal) ||
      item.subtotal < 0
    ) {
      throw createCloudValidationError(
        'Salah satu rincian item pada nota ini tidak sesuai format cloud. Data lokal tetap aman.',
        'DT-INVALID',
      );
    }
  }
}

function parseCloudProduct(
  data: Record<string, unknown>,
  cloudSeenAt: number = Date.now(),
): ProductItem | null {
  if (isCloudDeletedProduct(data)) return null;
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
    ...(jenis === 'produk' && typeof data.stokMinimum === 'number'
      ? {stokMinimum: data.stokMinimum}
      : {}),
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
    updatedAt:
      typeof data.clientUpdatedAt === 'number' &&
      Number.isFinite(data.clientUpdatedAt) &&
      data.clientUpdatedAt >= 0
        ? data.clientUpdatedAt
        : 0,
    cloudSeenAt,
  };
}

function parseCloudSupplier(data: Record<string, unknown>): SupplierItem | null {
  if (typeof data.id !== 'string' || typeof data.nama !== 'string') return null;
  return {
    id: data.id,
    nama: data.nama,
    whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
    alamat: typeof data.alamat === 'string' ? data.alamat : '',
    catatan: typeof data.catatan === 'string' ? data.catatan : '',
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
    updatedAt: typeof data.clientUpdatedAt === 'number' ? data.clientUpdatedAt : Date.now(),
  };
}

function parseCloudKasbon(data: Record<string, unknown>): KasbonItem | null {
  if (typeof data.id !== 'string' || typeof data.namaPelanggan !== 'string') return null;
  if (typeof data.nominal !== 'number' || !Number.isFinite(data.nominal) || data.nominal < 1) {
    return null;
  }
  const nominal = Math.min(1_000_000_000, Math.round(data.nominal));
  const rawPayments = Array.isArray(data.payments) ? data.payments.slice(0, 50) : [];
  const payments: KasbonPayment[] = [];
  for (const p of rawPayments) {
    if (!p || typeof p !== 'object') continue;
    const rec = p as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.amount !== 'number' || !Number.isFinite(rec.amount)) {
      continue;
    }
    if (rec.amount < 1) continue;
    payments.push({
      id: rec.id,
      amount: Math.min(nominal, Math.round(rec.amount)),
      note: typeof rec.note === 'string' ? rec.note.slice(0, 120) : '',
      paidAt: typeof rec.paidAt === 'number' ? Math.max(0, Math.round(rec.paidAt)) : Date.now(),
    });
  }
  const totalDibayar = Math.min(
    nominal,
    payments.reduce((sum, p) => sum + p.amount, 0),
  );
  const sisa = Math.max(0, nominal - totalDibayar);
  return {
    id: data.id,
    namaPelanggan: data.namaPelanggan.slice(0, 100),
    whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp.slice(0, 30) : '',
    nominal,
    totalDibayar,
    sisa,
    status: sisa === 0 ? 'lunas' : 'belum_lunas',
    jatuhTempo:
      typeof data.jatuhTempo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.jatuhTempo)
        ? data.jatuhTempo
        : '',
    catatan: typeof data.catatan === 'string' ? data.catatan.slice(0, 250) : '',
    payments,
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
    updatedAt: typeof data.clientUpdatedAt === 'number' ? data.clientUpdatedAt : Date.now(),
  };
}

function parseCloudStockMovement(data: Record<string, unknown>): StockMovementItem | null {
  if (typeof data.id !== 'string' || typeof data.productId !== 'string') return null;
  const type = VALID_MOVEMENT_TYPES.has(data.type as StockMovementType)
    ? (data.type as StockMovementType)
    : 'opname';
  return {
    id: data.id,
    productId: data.productId,
    productName: typeof data.productName === 'string' ? data.productName : 'Produk',
    type,
    delta: typeof data.delta === 'number' ? Math.round(data.delta) : 0,
    stokSebelum: typeof data.stokSebelum === 'number' ? Math.max(0, Math.round(data.stokSebelum)) : 0,
    stokSesudah: typeof data.stokSesudah === 'number' ? Math.max(0, Math.round(data.stokSesudah)) : 0,
    hargaModalBaru: typeof data.hargaModalBaru === 'number' ? data.hargaModalBaru : null,
    supplierId: typeof data.supplierId === 'string' && data.supplierId ? data.supplierId : null,
    supplierName: typeof data.supplierName === 'string' && data.supplierName ? data.supplierName : null,
    catatan: typeof data.catatan === 'string' ? data.catatan : '',
    createdAt: typeof data.clientCreatedAt === 'number' ? data.clientCreatedAt : Date.now(),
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
    staffId: typeof data.staffId === 'string' && data.staffId.trim() ? data.staffId : null,
    staffName: typeof data.staffName === 'string' && data.staffName.trim() ? data.staffName : null,
  };
}

function parseCloudStoreSettings(
  data: Record<string, unknown>,
  localFallback?: StoreSettings,
): StoreSettings {
  const rawTheme = typeof data.themeId === 'string' ? (data.themeId as ThemeId) : 'biru';
  const hasLogoField = Object.prototype.hasOwnProperty.call(data, 'logoDataUrl');
  const hasLoginBgField = Object.prototype.hasOwnProperty.call(data, 'loginBgDataUrl');
  const hasBannerField = Object.prototype.hasOwnProperty.call(data, 'headerBannerDataUrl');
  const parseImage = (val: unknown): string | null =>
    typeof val === 'string' && val.startsWith('data:image/') ? val : null;

  return {
    id: 'store_profile',
    namaUsaha:
      typeof data.namaUsaha === 'string' && data.namaUsaha.trim()
        ? data.namaUsaha
        : DEFAULT_STORE_SETTINGS.namaUsaha,
    logoDataUrl: hasLogoField ? parseImage(data.logoDataUrl) : (localFallback?.logoDataUrl ?? null),
    loginBgDataUrl: hasLoginBgField
      ? parseImage(data.loginBgDataUrl)
      : (localFallback?.loginBgDataUrl ?? null),
    headerBannerDataUrl: hasBannerField
      ? parseImage(data.headerBannerDataUrl)
      : (localFallback?.headerBannerDataUrl ?? null),
    alamat: typeof data.alamat === 'string' ? data.alamat : '',
    whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
    themeId: VALID_THEME_IDS.has(rawTheme) ? rawTheme : DEFAULT_STORE_SETTINGS.themeId,
    cashierLayout: data.cashierLayout === 'kotak' ? 'kotak' : 'daftar',
    jenisUsaha: normalizeBusinessType(data.jenisUsaha),
    updatedAt:
      typeof data.clientUpdatedAt === 'number' &&
      Number.isFinite(data.clientUpdatedAt) &&
      data.clientUpdatedAt >= 0
        ? data.clientUpdatedAt
        : 0,
  };
}

export interface TrialStatusInfo {
  accountTier: AccountTier;
  regularExpiresAt: number | null;
  businessExpiresAt: number | null;
  isBusinessActive: boolean;
  isRegularActive: boolean;
  isFreeActive: boolean;
  isDeveloper: boolean;
  hasCloudAccess: boolean;
  hasFullAccess: boolean;
  maxStaffCount: number;
  expiredFromTier: 'reguler' | 'bisnis' | null;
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
const ACCOUNT_TIER_KEY = 'kasir_esefha_account_tier_v1';
const REGULAR_EXPIRES_KEY = 'kasir_esefha_regular_expires_at_v1';
const BUSINESS_EXPIRES_KEY = 'kasir_esefha_business_expires_at_v1';
const LAST_APP_OPENED_KEY = 'kasir_esefha_last_app_opened_at_v1';
const LAST_ONLINE_CHECK_KEY = 'kasir_esefha_last_online_check_at_v1';
const IS_DEVELOPER_KEY = 'kasir_esefha_is_developer_v1';
const TIER_OWNER_UID_KEY = 'kasir_esefha_tier_owner_uid_v1';
const LEGACY_TRIAL_INFO_KEY = 'kasir_esefha_trial_info_v1';
const PENDING_ORDER_KEY = 'kasir_esefha_pending_order_v1';
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const CLOUD_WRITE_BATCH_CHUNK_SIZE = 8;

function readCachedTierOwnerUid(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TIER_OWNER_UID_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function isDeveloperCached(): boolean {
  if (typeof window === 'undefined') return false;
  const currentUid = auth.currentUser?.uid ?? null;
  if (!currentUid) return false;
  const cachedOwnerUid = readCachedTierOwnerUid();
  if (cachedOwnerUid && cachedOwnerUid !== currentUid) {
    return false;
  }
  try {
    return (
      cachedOwnerUid === currentUid &&
      window.localStorage.getItem(IS_DEVELOPER_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function setDeveloperAccessCached(isDev: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (isDev && auth.currentUser?.uid) {
      window.localStorage.setItem(TIER_OWNER_UID_KEY, auth.currentUser.uid);
      window.localStorage.setItem(IS_DEVELOPER_KEY, '1');
    } else {
      window.localStorage.removeItem(IS_DEVELOPER_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearCloudLocalState(): void {
  if (typeof window === 'undefined') return;
  try {
    // Pertahankan outbox per-UID agar perubahan offline/belum tersinkron tidak hilang saat logout atau pindah akun.
    window.localStorage.removeItem(TRIAL_STARTED_AT_KEY);
    window.localStorage.removeItem(LIFETIME_KEY);
    window.localStorage.removeItem(ACCOUNT_TIER_KEY);
    window.localStorage.removeItem(REGULAR_EXPIRES_KEY);
    window.localStorage.removeItem(BUSINESS_EXPIRES_KEY);
    window.localStorage.removeItem(IS_DEVELOPER_KEY);
    window.localStorage.removeItem(TIER_OWNER_UID_KEY);
    window.localStorage.removeItem(LEGACY_TRIAL_INFO_KEY);
    window.localStorage.removeItem(PENDING_ORDER_KEY);
  } catch {
    // ignore
  }
}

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

export function cacheTrialStatusLocally(
  trialStartedAtMs: number,
  isLifetime: boolean,
  accountTier: AccountTier = 'gratis',
  businessExpiresAtMs: number | null = null,
  regularExpiresAtMs: number | null = null,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_TRIAL_INFO_KEY);
    if (auth.currentUser?.uid) {
      window.localStorage.setItem(TIER_OWNER_UID_KEY, auth.currentUser.uid);
    }
    window.localStorage.setItem(TRIAL_STARTED_AT_KEY, String(trialStartedAtMs));
    window.localStorage.setItem(LIFETIME_KEY, isLifetime ? '1' : '0');
    window.localStorage.setItem(ACCOUNT_TIER_KEY, accountTier);
    if (regularExpiresAtMs && Number.isFinite(regularExpiresAtMs)) {
      window.localStorage.setItem(REGULAR_EXPIRES_KEY, String(regularExpiresAtMs));
    } else {
      window.localStorage.removeItem(REGULAR_EXPIRES_KEY);
    }
    if (businessExpiresAtMs && Number.isFinite(businessExpiresAtMs)) {
      window.localStorage.setItem(BUSINESS_EXPIRES_KEY, String(businessExpiresAtMs));
    } else {
      window.localStorage.removeItem(BUSINESS_EXPIRES_KEY);
    }
    markOnlineVerified();
  } catch {
    // ignore
  }
}

export function getTrialStatus(): TrialStatusInfo {
  const empty: TrialStatusInfo = {
    accountTier: 'gratis',
    regularExpiresAt: null,
    businessExpiresAt: null,
    isBusinessActive: false,
    isRegularActive: false,
    isFreeActive: true,
    isDeveloper: false,
    hasCloudAccess: false,
    hasFullAccess: false,
    maxStaffCount: 0,
    expiredFromTier: null,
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

  const lastOpened = readStorageTimestamp(LAST_APP_OPENED_KEY);
  let isClockTampered = false;
  if (lastOpened !== null && now < lastOpened - 60000) {
    isClockTampered = true;
  } else {
    try {
      window.localStorage.setItem(LAST_APP_OPENED_KEY, String(now));
    } catch {
      // ignore
    }
  }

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

  const cachedOwnerUid = readCachedTierOwnerUid();
  const isMismatchedOwner =
    Boolean(user?.uid) && Boolean(cachedOwnerUid) && cachedOwnerUid !== user?.uid;

  if (isMismatchedOwner) {
    clearCloudLocalState();
  }

  const trialStartedAt = isMismatchedOwner ? null : readStorageTimestamp(TRIAL_STARTED_AT_KEY);
  let rawTier: string | null = null;
  if (!isMismatchedOwner) {
    try {
      rawTier = window.localStorage.getItem(ACCOUNT_TIER_KEY);
    } catch {
      rawTier = null;
    }
  }

  const regularExpiresAt = isMismatchedOwner ? null : readStorageTimestamp(REGULAR_EXPIRES_KEY);
  const businessExpiresAt = isMismatchedOwner ? null : readStorageTimestamp(BUSINESS_EXPIRES_KEY);
  const accountTier: AccountTier = normalizeAccountTier(rawTier);

  const isDeveloper = !isMismatchedOwner && isDeveloperCached();
  if (isDeveloper) {
    return {
      accountTier,
      regularExpiresAt: null,
      businessExpiresAt: null,
      isBusinessActive: false,
      isRegularActive: false,
      isFreeActive: false,
      isDeveloper: true,
      hasCloudAccess: true,
      hasFullAccess: true,
      maxStaffCount: MAX_BUSINESS_STAFF,
      expiredFromTier: null,
      isExpired: false,
      trialStartedAt,
      trialEndsAt: null,
      isLifetimeLicensed: false,
      isClockTampered: false,
      isOfflineExpired: false,
      isWriteLocked: false,
      lockReason: null,
    };
  }

  const isBusinessActive =
    accountTier === 'bisnis' && businessExpiresAt !== null && businessExpiresAt > now;
  const isRegularActive =
    accountTier === 'reguler' && regularExpiresAt !== null && regularExpiresAt > now;
  const expiredFromTier: 'reguler' | 'bisnis' | null =
    accountTier === 'bisnis' && !isBusinessActive
      ? 'bisnis'
      : accountTier === 'reguler' && !isRegularActive
        ? 'reguler'
        : null;

  const hasCloudAccess = isBusinessActive || isRegularActive;
  const hasFullAccess = isBusinessActive;
  const isFreeActive = !hasCloudAccess;
  const maxStaffCount = isBusinessActive
    ? MAX_BUSINESS_STAFF
    : isRegularActive
      ? MAX_REGULAR_STAFF
      : 0;

  let lockReason: string | null = null;
  if (isClockTampered) {
    lockReason =
      'Jam perangkat terdeteksi mundur. Perbaiki jam perangkatmu untuk menjaga akurasi waktu transaksi.';
  }

  // Akun Gratis berlaku selamanya secara offline tanpa kunci trial.
  // Jika Akun Reguler atau Bisnis habis, akun otomatis turun ke Akun Gratis
  // (data cloud & staff tetap tersimpan, hanya tidak dapat diakses sampai diperpanjang).
  return {
    accountTier,
    regularExpiresAt,
    businessExpiresAt,
    isBusinessActive,
    isRegularActive,
    isFreeActive,
    isDeveloper: false,
    hasCloudAccess,
    hasFullAccess,
    maxStaffCount,
    expiredFromTier,
    isExpired: false,
    trialStartedAt,
    trialEndsAt: null,
    isLifetimeLicensed: false,
    isClockTampered,
    isOfflineExpired: false,
    isWriteLocked: isClockTampered,
    lockReason,
  };
}

export function getTrialDaysRemaining(): number {
  const status = getTrialStatus();
  if (status.isDeveloper) return -1;
  if (status.isBusinessActive && status.businessExpiresAt) {
    return Math.max(0, Math.ceil((status.businessExpiresAt - Date.now()) / (1000 * 60 * 60 * 24)));
  }
  if (status.isRegularActive && status.regularExpiresAt) {
    return Math.max(0, Math.ceil((status.regularExpiresAt - Date.now()) / (1000 * 60 * 60 * 24)));
  }
  return -1;
}

export async function ensureUserRootDocument(user: User): Promise<TrialStatusInfo> {
  const prevHadCloudAccess = getTrialStatus().hasCloudAccess;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
    recordEstimatedFirestoreReads(1, user.uid);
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
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        trial_started_at: serverTimestamp(),
        is_lifetime_licensed: false,
        account_tier: 'gratis',
        staff_count: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cacheTrialStatusLocally(Date.now(), false, 'gratis', null, null);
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
    const regularExpiresMs = existing.regular_expires_at?.toMillis
      ? existing.regular_expires_at.toMillis()
      : existing.regular_expires_at?.seconds
        ? existing.regular_expires_at.seconds * 1000
        : null;
    const businessExpiresMs = existing.business_expires_at?.toMillis
      ? existing.business_expires_at.toMillis()
      : existing.business_expires_at?.seconds
        ? existing.business_expires_at.seconds * 1000
        : null;
    const accountTier: AccountTier = normalizeAccountTier(existing.account_tier);

    cacheTrialStatusLocally(trialStartedMs, false, accountTier, businessExpiresMs, regularExpiresMs);
    markOnlineVerified();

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

  if (user.emailVerified && !isDeveloperCached()) {
    try {
      await checkIsAdmin(user.uid);
    } catch {
      // keep existing state if admin check cannot complete
    }
  }

  const nextStatus = getTrialStatus();
  if (!prevHadCloudAccess && nextStatus.hasCloudAccess) {
    requeueAllSyncIssueAlerts(user.uid, {onlyAutoRetryable: true});
  }
  return nextStatus;
}

async function upsertStoreProfileDoc(uid: string, settings: StoreSettings): Promise<void> {
  const path = `users/${uid}/store/profile`;
  const ref = doc(db, 'users', uid, 'store', 'profile');
  const payload = buildStorePayload(uid, settings);

  const logoOversized =
    typeof settings.logoDataUrl === 'string' && settings.logoDataUrl.length > MAX_LOGO_DATA_URL_LEN;
  const loginBgOversized =
    typeof settings.loginBgDataUrl === 'string' &&
    settings.loginBgDataUrl.length > MAX_LOGIN_BG_DATA_URL_LEN;
  const bannerOversized =
    typeof settings.headerBannerDataUrl === 'string' &&
    settings.headerBannerDataUrl.length > MAX_HEADER_BANNER_DATA_URL_LEN;

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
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
  const existing = snap.data() as Record<string, unknown>;
    const nextLogo = logoOversized
      ? (typeof existing.logoDataUrl === 'string' ? existing.logoDataUrl : null)
      : payload.logoDataUrl;
    const nextLoginBg = loginBgOversized
      ? (typeof existing.loginBgDataUrl === 'string' ? existing.loginBgDataUrl : null)
      : payload.loginBgDataUrl;
    const nextBanner = bannerOversized
      ? (typeof existing.headerBannerDataUrl === 'string' ? existing.headerBannerDataUrl : null)
      : payload.headerBannerDataUrl;

    const allowedKeys = new Set([
      'ownerId',
      'namaUsaha',
      'logoDataUrl',
      'loginBgDataUrl',
      'headerBannerDataUrl',
      'alamat',
      'whatsapp',
      'themeId',
      'cashierLayout',
      'jenisUsaha',
      'clientUpdatedAt',
      'createdAt',
      'updatedAt',
    ]);
    const hasUnexpectedKeys = Object.keys(existing).some((k) => !allowedKeys.has(k));
    const hasImmutableOwnerAndCreatedAt =
      existing.ownerId === uid && existing.createdAt instanceof Timestamp;

    try {
      if (hasImmutableOwnerAndCreatedAt && !hasUnexpectedKeys) {
        await updateDoc(ref, {
          namaUsaha: payload.namaUsaha,
          logoDataUrl: nextLogo,
          loginBgDataUrl: nextLoginBg,
          headerBannerDataUrl: nextBanner,
          alamat: payload.alamat,
          whatsapp: payload.whatsapp,
          themeId: payload.themeId,
          cashierLayout: payload.cashierLayout,
          jenisUsaha: payload.jenisUsaha,
          clientUpdatedAt: payload.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          logoDataUrl: nextLogo,
          loginBgDataUrl: nextLoginBg,
          headerBannerDataUrl: nextBanner,
          createdAt: Object.prototype.hasOwnProperty.call(existing, 'createdAt')
            ? existing.createdAt
            : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

function normalizeEditableProductValue(
  key: ProductEditableKey,
  value: unknown,
): string | number | boolean | null {
  switch (key) {
    case 'jenis':
      return value === 'jasa' ? 'jasa' : 'produk';
    case 'nama':
      return (typeof value === 'string' ? value.trim() : '') || 'Produk';
    case 'kode':
      return typeof value === 'string' ? value.slice(0, 64) : '';
    case 'barcode':
      return typeof value === 'string' ? value.slice(0, 80) : '';
    case 'favorit':
      return Boolean(value);
    case 'hargaJual':
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.round(value))
        : 0;
    case 'hargaModal':
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.round(value))
        : null;
    case 'kategori':
      return typeof value === 'string' ? value.slice(0, 64) : '';
    case 'satuan':
      return typeof value === 'string' ? value.slice(0, 40) : '';
    case 'stok':
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.round(value))
        : null;
    case 'stokMinimum':
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.round(value))
        : null;
  }
}

function computeChangedProductKeys(
  next: ProductItem,
  previous: ProductItem,
): ProductEditableKey[] {
  const changed: ProductEditableKey[] = [];
  for (const key of PRODUCT_EDITABLE_KEYS) {
    const prevVal =
      key === 'stok' || key === 'stokMinimum'
        ? previous.jenis === 'jasa'
          ? null
          : normalizeEditableProductValue(key, previous[key])
        : normalizeEditableProductValue(key, previous[key]);
    const nextVal =
      key === 'stok' || key === 'stokMinimum'
        ? next.jenis === 'jasa'
          ? null
          : normalizeEditableProductValue(key, next[key])
        : normalizeEditableProductValue(key, next[key]);
    if (prevVal !== nextVal) {
      changed.push(key);
    }
  }
  return changed;
}

function buildProductDiffPatch(
  payload: ReturnType<typeof buildProductPayload>,
  existingData: Record<string, unknown>,
  restrictToKeys?: ProductEditableKey[],
): Record<string, unknown> {
  const keys = restrictToKeys && restrictToKeys.length > 0 ? restrictToKeys : PRODUCT_EDITABLE_KEYS;
  const patch: Record<string, unknown> = {};
  for (const key of keys) {
    const nextVal = payload[key];
    const existingVal =
      key === 'stok' || key === 'stokMinimum'
        ? existingData.jenis === 'jasa'
          ? null
          : normalizeEditableProductValue(key, existingData[key])
        : normalizeEditableProductValue(key, existingData[key]);
    if (nextVal !== existingVal) {
      patch[key] = nextVal;
    }
  }
  return patch;
}

async function applyProductStockDeltaDoc(
  uid: string,
  productId: string,
  productName: string,
  delta: number,
): Promise<void> {
  const cleanDelta = Math.round(delta);
  if (cleanDelta === 0) return;

  const safeId = sanitizeSafeId(productId);
  const path = `users/${uid}/products/${safeId}`;
  const ref = doc(db, 'users', uid, 'products', safeId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      recordEstimatedFirestoreReads(1, uid);
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      if (data.jenis === 'jasa') return;
      if (typeof data.stok !== 'number' || !Number.isFinite(data.stok)) return;

      const currentStock = Math.max(0, Math.round(data.stok));
      const nowMs = Date.now();
      const resulting = currentStock + cleanDelta;

      if (resulting < 0) {
        tx.update(ref, {
          stok: 0,
          clientUpdatedAt: nowMs,
          updatedAt: serverTimestamp(),
        });
        recordStockReviewAlert(uid, {
          productId: safeId,
          productName:
            (typeof data.nama === 'string' && data.nama.trim()) || productName || 'Produk',
          cloudStockBefore: currentStock,
          deltaApplied: cleanDelta,
          detectedAt: nowMs,
          reason: `Pengurangan stok (${cleanDelta}) melebihi stok cloud (${currentStock}). Stok cloud disimpan sebagai 0 untuk dicek.`,
        });
      } else {
        tx.update(ref, {
          stok: increment(cleanDelta),
          clientUpdatedAt: nowMs,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

async function upsertProductDoc(
  uid: string,
  product: ProductItem,
  onlyChangedKeys?: ProductEditableKey[],
): Promise<{discardedAsDeleted: boolean; deletedName?: string}> {
  const payload = buildProductPayload(uid, product);
  const path = `users/${uid}/products/${payload.id}`;
  const ref = doc(db, 'users', uid, 'products', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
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
    return {discardedAsDeleted: false};
  } else {
    const existingData = snap.data() as Record<string, unknown>;
    if (isCloudDeletedProduct(existingData)) {
      const deletedName =
        (typeof existingData.nama === 'string' && existingData.nama.trim()) ||
        product.nama ||
        'Produk';
      return {discardedAsDeleted: true, deletedName};
    }
    const patch = buildProductDiffPatch(payload, existingData, onlyChangedKeys);
    if (Object.keys(patch).length === 0) {
      return {discardedAsDeleted: false};
    }
    try {
      await updateDoc(ref, {
        ...patch,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
    return {discardedAsDeleted: false};
  }
}

async function upsertSupplierDoc(uid: string, supplier: SupplierItem): Promise<void> {
  const payload = buildSupplierPayload(uid, supplier);
  const path = `users/${uid}/suppliers/${payload.id}`;
  const ref = doc(db, 'users', uid, 'suppliers', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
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
        nama: payload.nama,
        whatsapp: payload.whatsapp,
        alamat: payload.alamat,
        catatan: payload.catatan,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

async function deleteSupplierDoc(uid: string, supplierId: string): Promise<void> {
  const safeId = sanitizeSafeId(supplierId);
  const path = `users/${uid}/suppliers/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'suppliers', safeId));
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

async function upsertKasbonDoc(uid: string, item: KasbonItem): Promise<void> {
  const payload = buildKasbonPayload(uid, item);
  const path = `users/${uid}/kasbon/${payload.id}`;
  const ref = doc(db, 'users', uid, 'kasbon', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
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
        namaPelanggan: payload.namaPelanggan,
        whatsapp: payload.whatsapp,
        nominal: payload.nominal,
        totalDibayar: payload.totalDibayar,
        sisa: payload.sisa,
        status: payload.status,
        jatuhTempo: payload.jatuhTempo,
        catatan: payload.catatan,
        payments: payload.payments,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.UPDATE, path);
      throw error;
    }
  }
}

async function deleteKasbonDoc(uid: string, kasbonId: string): Promise<void> {
  const safeId = sanitizeSafeId(kasbonId);
  const path = `users/${uid}/kasbon/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'kasbon', safeId));
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

async function createStockMovementDoc(uid: string, movement: StockMovementItem): Promise<void> {
  const payload = buildStockMovementPayload(uid, movement);
  const path = `users/${uid}/stock_movements/${payload.id}`;
  const ref = doc(db, 'users', uid, 'stock_movements', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, path);
    throw error;
  }
  if (snap.exists()) return;

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

async function deleteProductDoc(uid: string, productId: string): Promise<void> {
  const safeId = sanitizeSafeId(productId);
  const path = `users/${uid}/products/${safeId}`;
  const ref = doc(db, 'users', uid, 'products', safeId);
  const nowMs = Date.now();
  try {
    await updateDoc(ref, {
      isDeleted: true,
      deletedAt: nowMs,
      clientUpdatedAt: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as {code?: unknown}).code ?? '')
        : '';
    // Dokumen cloud sudah terhapus permanen sebelumnya -> anggap berhasil.
    if (code === 'not-found') {
      return;
    }
    if (isPermissionError(error)) {
      try {
        const check = await getDoc(ref);
        recordEstimatedFirestoreReads(1, uid);
        if (!check.exists()) {
          return;
        }
      } catch {
        // lanjut ke penanganan error standar
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

function isSameCloudTransaction(
  cloudData: Record<string, unknown>,
  payload: ReturnType<typeof buildTransactionPayload>,
): boolean {
  const cloudCreatedAt =
    typeof cloudData.clientCreatedAt === 'number' && Number.isFinite(cloudData.clientCreatedAt)
      ? Math.round(cloudData.clientCreatedAt)
      : null;
  if (cloudCreatedAt !== null && cloudCreatedAt !== payload.clientCreatedAt) {
    return false;
  }

  const cloudTotal =
    typeof cloudData.total === 'number' && Number.isFinite(cloudData.total)
      ? Math.round(cloudData.total)
      : -1;
  const cloudSubtotal =
    typeof cloudData.subtotal === 'number' && Number.isFinite(cloudData.subtotal)
      ? Math.round(cloudData.subtotal)
      : -1;
  const cloudDiskon =
    typeof cloudData.diskon === 'number' && Number.isFinite(cloudData.diskon)
      ? Math.round(cloudData.diskon)
      : -1;

  if (cloudTotal !== payload.total) return false;
  if (cloudSubtotal !== payload.subtotal) return false;
  if (cloudDiskon !== payload.diskon) return false;
  if (cloudData.metodePembayaran !== payload.metodePembayaran) return false;

  const cloudItems = Array.isArray(cloudData.items) ? cloudData.items : [];
  if (cloudItems.length !== payload.items.length) return false;

  const cloudMap = new Map<string, {qty: number; subtotal: number}>();
  for (const raw of cloudItems) {
    if (!raw || typeof raw !== 'object') return false;
    const item = raw as Record<string, unknown>;
    if (typeof item.productId !== 'string') return false;
    const qty = typeof item.qty === 'number' && Number.isFinite(item.qty) ? Math.trunc(item.qty) : 0;
    const sub =
      typeof item.subtotal === 'number' && Number.isFinite(item.subtotal)
        ? Math.round(item.subtotal)
        : 0;
    const prev = cloudMap.get(item.productId) ?? {qty: 0, subtotal: 0};
    cloudMap.set(item.productId, {qty: prev.qty + qty, subtotal: prev.subtotal + sub});
  }

  const localMap = new Map<string, {qty: number; subtotal: number}>();
  for (const item of payload.items) {
    const prev = localMap.get(item.productId) ?? {qty: 0, subtotal: 0};
    localMap.set(item.productId, {
      qty: prev.qty + Math.trunc(item.qty),
      subtotal: prev.subtotal + Math.round(item.subtotal),
    });
  }

  if (cloudMap.size !== localMap.size) return false;
  for (const [productId, localVal] of localMap.entries()) {
    const cloudVal = cloudMap.get(productId);
    if (!cloudVal || cloudVal.qty !== localVal.qty || cloudVal.subtotal !== localVal.subtotal) {
      return false;
    }
  }
  return true;
}

interface AuthRefreshGuard {
  attempted: boolean;
}

async function runWithPermissionRetry<T>(
  user: User,
  guard: AuthRefreshGuard,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (
      !guard.attempted &&
      isPermissionError(error) &&
      !isTransientAuthOrNetworkError(error)
    ) {
      guard.attempted = true;
      try {
        await user.getIdToken(true);
        await ensureUserRootDocument(user);
      } catch {
        throw error;
      }
      return await fn();
    }
    throw error;
  }
}

async function upsertTransactionDoc(uid: string, record: TransactionRecord): Promise<void> {
  const payload = buildTransactionPayload(uid, record);
  validateTransactionPayloadForCloud(record, payload);

  const path = `users/${uid}/transactions/${payload.id}`;
  const ref = doc(db, 'users', uid, 'transactions', payload.id);

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, uid);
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
    const existingData = snap.data() as Record<string, unknown>;
    const sameTransaction = isSameCloudTransaction(existingData, payload);

    if (!sameTransaction) {
      const cloudCreatedAt =
        typeof existingData.clientCreatedAt === 'number' &&
        Number.isFinite(existingData.clientCreatedAt)
          ? Math.round(existingData.clientCreatedAt)
          : 0;
      const cloudTotal =
        typeof existingData.total === 'number' && Number.isFinite(existingData.total)
          ? Math.round(existingData.total)
          : 0;

      recordTransactionReviewAlert(uid, {
        txId: payload.id,
        localCreatedAt: payload.clientCreatedAt,
        cloudCreatedAt,
        localTotal: payload.total,
        cloudTotal,
        detectedAt: Date.now(),
        reason:
          'Isi nota di perangkat ini berbeda dengan data yang sudah tersimpan. Penjualan tidak ditimpa otomatis, silakan periksa.',
      });
      return;
    }

    if (existingData.status === 'selesai' && payload.status === 'dibatalkan') {
      try {
        await updateDoc(ref, {
          status: 'dibatalkan',
          canceledAt: payload.canceledAt,
          cancelReason: payload.cancelReason,
          stockRestored: payload.stockRestored,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isPermissionError(error)) {
          // Periksa ulang: bila perangkat lain baru saja membatalkan nota yang sama, anggap selesai.
          try {
            const recheck = await getDoc(ref);
            recordEstimatedFirestoreReads(1, uid);
            if (recheck.exists() && recheck.data().status === 'dibatalkan') {
              return;
            }
          } catch {
            // abaikan gagal cek ulang
          }
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
        throw error;
      }
    }
  }
}

async function listTransactionsDelta(
  uid: string,
  sinceServerMs: number | null,
  todayStartMs: number,
): Promise<{map: Map<string, Record<string, unknown>>; maxServerUpdatedAtMs: number | null}> {
  const path = `users/${uid}/transactions`;
  const colRef = collection(db, 'users', uid, 'transactions');
  const map = new Map<string, Record<string, unknown>>();
  let maxServerUpdatedAtMs: number | null = sinceServerMs;

  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = 200;
  const maxPages = 10;

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query<DocumentData> =
      sinceServerMs !== null
        ? lastDoc
          ? query(
              colRef,
              where('updatedAt', '>', Timestamp.fromMillis(sinceServerMs)),
              orderBy('updatedAt'),
              startAfter(lastDoc),
              limit(pageSize),
            )
          : query(
              colRef,
              where('updatedAt', '>', Timestamp.fromMillis(sinceServerMs)),
              orderBy('updatedAt'),
              limit(pageSize),
            )
        : lastDoc
          ? query(
              colRef,
              where('clientCreatedAt', '>=', todayStartMs),
              orderBy('clientCreatedAt'),
              startAfter(lastDoc),
              limit(pageSize),
            )
          : query(
              colRef,
              where('clientCreatedAt', '>=', todayStartMs),
              orderBy('clientCreatedAt'),
              limit(pageSize),
            );

    let snap;
    try {
      snap = await getDocs(q);
      recordEstimatedFirestoreReads(Math.max(1, snap.docs.length), uid);
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.LIST, path);
      throw error;
    }

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      map.set(docSnap.id, data);
      const serverMs = extractServerTimestampMs(data, 'updatedAt');
      if (serverMs !== null && (maxServerUpdatedAtMs === null || serverMs > maxServerUpdatedAtMs)) {
        maxServerUpdatedAtMs = serverMs;
      }
    }

    if (snap.docs.length < pageSize) break;
    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return {map, maxServerUpdatedAtMs};
}

async function listProductsDelta(
  uid: string,
  sinceServerMs: number,
): Promise<{
  map: Map<string, Record<string, unknown>>;
  maxServerUpdatedAtMs: number | null;
  reachedMaxPages: boolean;
}> {
  const path = `users/${uid}/products`;
  const colRef = collection(db, 'users', uid, 'products');
  const map = new Map<string, Record<string, unknown>>();
  let maxServerUpdatedAtMs: number | null = null;

  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = 200;
  const maxPages = 20;
  let reachedMaxPages = false;
  const safeSinceMs = Number.isFinite(sinceServerMs) && sinceServerMs >= 0 ? Math.floor(sinceServerMs) : 0;

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query<DocumentData> = lastDoc
      ? query(
          colRef,
          where('updatedAt', '>', Timestamp.fromMillis(safeSinceMs)),
          orderBy('updatedAt'),
          startAfter(lastDoc),
          limit(pageSize),
        )
      : query(
          colRef,
          where('updatedAt', '>', Timestamp.fromMillis(safeSinceMs)),
          orderBy('updatedAt'),
          limit(pageSize),
        );

    let snap;
    try {
      snap = await getDocs(q);
      recordEstimatedFirestoreReads(Math.max(1, snap.docs.length), uid);
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.LIST, path);
      throw error;
    }

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      map.set(docSnap.id, data);
      const serverMs = extractServerTimestampMs(data, 'updatedAt');
      if (serverMs !== null && (maxServerUpdatedAtMs === null || serverMs > maxServerUpdatedAtMs)) {
        maxServerUpdatedAtMs = serverMs;
      }
    }

    if (snap.docs.length < pageSize) {
      break;
    }
    if (page === maxPages - 1) {
      reachedMaxPages = true;
    } else {
      lastDoc = snap.docs[snap.docs.length - 1];
    }
  }

  return {map, maxServerUpdatedAtMs, reachedMaxPages};
}

async function listUserSubcollectionWithMeta(
  uid: string,
  subcollection: 'products' | 'transactions' | 'suppliers' | 'stock_movements' | 'kasbon',
  options?: {sinceField?: 'clientUpdatedAt' | 'clientCreatedAt'; sinceMs?: number; exclusive?: boolean; beforeMs?: number},
): Promise<{map: Map<string, Record<string, unknown>>; reachedMaxPages: boolean}> {
  const path = `users/${uid}/${subcollection}`;
  const colRef = collection(db, 'users', uid, subcollection);
  const result = new Map<string, Record<string, unknown>>();

  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = 500;
  const maxPages = 20;
  let reachedMaxPages = false;

  for (let page = 0; page < maxPages; page += 1) {
    let q: Query<DocumentData>;
    if (options?.sinceField && typeof options.sinceMs === 'number') {
      const op = options.exclusive ? '>' : '>=';
      q = lastDoc
        ? query(
            colRef,
            where(options.sinceField, op, options.sinceMs),
            orderBy(options.sinceField),
            startAfter(lastDoc),
            limit(pageSize),
          )
        : query(
            colRef,
            where(options.sinceField, op, options.sinceMs),
            orderBy(options.sinceField),
            limit(pageSize),
          );
    } else if (options?.sinceField && typeof options.beforeMs === 'number') {
      q = lastDoc
        ? query(
            colRef,
            where(options.sinceField, '<', options.beforeMs),
            orderBy(options.sinceField),
            startAfter(lastDoc),
            limit(pageSize),
          )
        : query(
            colRef,
            where(options.sinceField, '<', options.beforeMs),
            orderBy(options.sinceField),
            limit(pageSize),
          );
    } else {
      q = lastDoc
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
    }

    let snap;
    try {
      snap = await getDocs(q);
      recordEstimatedFirestoreReads(Math.max(1, snap.docs.length), uid);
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
    if (page === maxPages - 1) {
      reachedMaxPages = true;
      break;
    }
    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return {map: result, reachedMaxPages};
}

async function listUserSubcollection(
  uid: string,
  subcollection: 'products' | 'transactions' | 'suppliers' | 'stock_movements' | 'kasbon',
  options?: {sinceField?: 'clientUpdatedAt' | 'clientCreatedAt'; sinceMs?: number; exclusive?: boolean; beforeMs?: number},
): Promise<Map<string, Record<string, unknown>>> {
  const {map} = await listUserSubcollectionWithMeta(uid, subcollection, options);
  return map;
}

async function deleteAllCloudDocsInCollection(
  uid: string,
  subcollection: 'products' | 'transactions' | 'suppliers' | 'stock_movements',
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
      try {
        validateTransactionPayloadForCloud(record, payload);
      } catch {
        continue;
      }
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
  const suppliersPath = `users/${uid}/suppliers`;
  await deleteAllCloudDocsInCollection(uid, 'suppliers');
  const suppliers = snapshot.suppliers ?? [];
  for (let i = 0; i < suppliers.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
    const chunk = suppliers.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const supplier of chunk) {
      const payload = buildSupplierPayload(uid, supplier);
      batch.set(doc(db, 'users', uid, 'suppliers', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, suppliersPath);
      throw error;
    }
  }

  const movementsPath = `users/${uid}/stock_movements`;
  await deleteAllCloudDocsInCollection(uid, 'stock_movements');
  const movements = snapshot.stockMovements ?? [];
  for (let i = 0; i < movements.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
    const chunk = movements.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const movement of chunk) {
      const payload = buildStockMovementPayload(uid, movement);
      batch.set(doc(db, 'users', uid, 'stock_movements', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.CREATE, movementsPath);
      throw error;
    }
  }
}

function mergePatchKeys(
  ob: CloudOutbox,
  productId: string,
  keys: ProductEditableKey[],
): void {
  if (keys.length === 0) return;
  const existing = ob.pendingProductPatches[productId] ?? [];
  const merged = Array.from(new Set([...existing, ...keys]));
  ob.pendingProductPatches[productId] = merged;
}

function addStockDelta(
  ob: CloudOutbox,
  productId: string,
  delta: number,
  productName: string,
): void {
  const cleanDelta = Math.round(delta);
  if (cleanDelta === 0) return;
  const prev = ob.pendingProductStockDeltas[productId];
  const nextDelta = (prev?.delta ?? 0) + cleanDelta;
  if (nextDelta === 0) {
    delete ob.pendingProductStockDeltas[productId];
  } else {
    ob.pendingProductStockDeltas[productId] = {
      delta: nextDelta,
      productName: productName.trim() || prev?.productName || 'Produk',
    };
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
      if (event.previousProduct) {
        const changedKeys = computeChangedProductKeys(event.product, event.previousProduct);
        if (changedKeys.length > 0) {
          if (changedKeys.includes('stok')) {
            // Jika stok diubah manual via form edit produk, selaraskan dengan menghapus delta lama produk tsb.
            delete ob.pendingProductStockDeltas[id];
          }
          mergePatchKeys(ob, id, changedKeys);
        }
      } else {
        if (!ob.upsertProductIds.includes(id)) ob.upsertProductIds.push(id);
        delete ob.pendingProductPatches[id];
      }
      break;
    }
    case 'product_delete': {
      const id = event.productId;
      ob.upsertProductIds = ob.upsertProductIds.filter((u) => u !== id);
      delete ob.pendingProductPatches[id];
      delete ob.pendingProductStockDeltas[id];
      if (!ob.deleteProductIds.includes(id)) ob.deleteProductIds.push(id);
      break;
    }
    case 'supplier_upsert': {
      const id = event.supplier.id;
      ob.deleteSupplierIds = ob.deleteSupplierIds.filter((d) => d !== id);
      if (!ob.upsertSupplierIds.includes(id)) ob.upsertSupplierIds.push(id);
      break;
    }
    case 'supplier_delete': {
      const id = event.supplierId;
      ob.upsertSupplierIds = ob.upsertSupplierIds.filter((u) => u !== id);
      if (!ob.deleteSupplierIds.includes(id)) ob.deleteSupplierIds.push(id);
      break;
    }
    case 'kasbon_upsert': {
      const id = event.kasbon.id;
      ob.deleteKasbonIds = ob.deleteKasbonIds.filter((d) => d !== id);
      if (!ob.upsertKasbonIds.includes(id)) ob.upsertKasbonIds.push(id);
      break;
    }
    case 'kasbon_delete': {
      const id = event.kasbonId;
      ob.upsertKasbonIds = ob.upsertKasbonIds.filter((u) => u !== id);
      if (!ob.deleteKasbonIds.includes(id)) ob.deleteKasbonIds.push(id);
      break;
    }
    case 'stock_batch': {
      for (const m of event.stockMovements) {
        if (!ob.upsertStockMovementIds.includes(m.id)) ob.upsertStockMovementIds.push(m.id);
        addStockDelta(ob, m.productId, m.delta, m.productName);
        if (m.hargaModalBaru !== undefined && m.hargaModalBaru !== null) {
          mergePatchKeys(ob, m.productId, ['hargaModal']);
        }
      }
      break;
    }
    case 'products_batch': {
      for (const p of event.products) {
        ob.deleteProductIds = ob.deleteProductIds.filter((d) => d !== p.id);
        if (!ob.upsertProductIds.includes(p.id)) ob.upsertProductIds.push(p.id);
        delete ob.pendingProductPatches[p.id];
      }
      break;
    }
    case 'transaction_create':
    case 'transaction_cancel': {
      const txId = event.transaction.id;
      if (!ob.upsertTransactionIds.includes(txId)) ob.upsertTransactionIds.push(txId);
      // Transaksi TIDAK boleh menulis hargaJual/hargaModal/nama produk; hanya kirim delta stok via increment().
      for (const m of event.stockMovements ?? []) {
        if (!ob.upsertStockMovementIds.includes(m.id)) ob.upsertStockMovementIds.push(m.id);
        addStockDelta(ob, m.productId, m.delta, m.productName);
      }
      break;
    }
    case 'restore':
      ob.pendingFullUpload = true;
      ob.settingsDirty = true;
      ob.upsertProductIds = [];
      ob.deleteProductIds = [];
      ob.upsertTransactionIds = [];
      ob.upsertSupplierIds = [];
      ob.deleteSupplierIds = [];
      ob.upsertKasbonIds = [];
      ob.deleteKasbonIds = [];
      ob.upsertStockMovementIds = [];
      ob.pendingProductStockDeltas = {};
      ob.pendingProductPatches = {};
      ob.pendingResetMode = null;
      break;
    case 'reset':
      ob.pendingResetMode = event.mode;
      ob.upsertTransactionIds = [];
      if (event.mode === 'transactions_and_products') {
        ob.upsertProductIds = [];
        ob.deleteProductIds = [];
        ob.upsertStockMovementIds = [];
        ob.pendingProductStockDeltas = {};
        ob.pendingProductPatches = {};
      }
      ob.pendingFullUpload = false;
      break;
  }
  writeOutbox(ob);
}

let activeSyncPromise: Promise<CloudSyncSummary> | null = null;
let activeFlushPromise: Promise<FlushCloudResult> | null = null;

function toFlushError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error ?? 'Sinkronisasi tertunda.'));
}

export async function flushPendingCloudChanges(): Promise<FlushCloudResult> {
  while (activeFlushPromise) {
    await activeFlushPromise;
  }

  let finalResult: FlushCloudResult = {
    hadFailures: false,
    quarantinedCount: 0,
    quarantinedKeys: [],
    lastError: null,
  };

  activeFlushPromise = (async () => {
    const result: FlushCloudResult = {
      hadFailures: false,
      quarantinedCount: 0,
      quarantinedKeys: [],
      lastError: null,
      discardedLocalEdits: [],
      deferredDeletedProducts: [],
      deletedLocalProductIds: [],
    };
    const discardedEditMap = new Map<string, DeletedCloudProductInfo>();
    const deferredDeleteMap = new Map<string, DeletedCloudProductInfo>();
    const immediateDeleteIdSet = new Set<string>();
    const protectedIds = getProtectedProductIdSet();
    const quarantinedKeySet = new Set<string>();
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return result;
    requeueSyncIssuesOnAppUpdateIfNeeded(user.uid);
    requeueEligibleSyncIssueAlerts(user.uid);
    if (!hasPendingCloudChanges(user.uid)) return result;

    let status: TrialStatusInfo;
    try {
      status = await ensureUserRootDocument(user);
    } catch (error) {
      result.hadFailures = true;
      result.lastError = toFlushError(error);
      return result;
    }

    // Sinkronisasi data cloud aktif untuk Akun Reguler aktif, Akun Bisnis aktif, dan Developer
    if (!status.hasCloudAccess) {
      return result;
    }
    const uid = user.uid;
    const authRefreshGuard: AuthRefreshGuard = {attempted: false};

    const handleItemFailure = (
      error: unknown,
      quarantineInfo: Omit<SyncIssueAlert, 'detectedAt'>,
      clearFromOutbox: () => void,
    ) => {
      result.lastError = toFlushError(error);
      if (
        (isPermissionError(error) || isCloudValidationError(error)) &&
        !isTransientAuthOrNetworkError(error)
      ) {
        const diag = buildSyncIssueDiagnostic(error, quarantineInfo.kind, quarantineInfo.reason);
        // Karantina item yang ditolak aturan agar tidak menyumbat transaksi lain di antrean.
        recordSyncIssueAlert(uid, {
          ...quarantineInfo,
          reason: diag.reason,
          detailCode: diag.detailCode,
          detectedAt: Date.now(),
        });
        clearFromOutbox();
        quarantinedKeySet.add(quarantineInfo.key);
        result.quarantinedKeys = Array.from(quarantinedKeySet);
        result.quarantinedCount = quarantinedKeySet.size;
        return;
      }
      result.hadFailures = true;
    };

    const isOfflineNow = () => typeof navigator !== 'undefined' && !navigator.onLine;

    for (let pass = 0; pass < 2; pass += 1) {
      if (!hasPendingCloudChanges(uid) || isOfflineNow()) break;
      const ob = readOutbox(uid);
      const quarantinedBeforePass = result.quarantinedCount;
      let progressedInPass = false;

      if (ob.pendingResetMode) {
        try {
          await deleteAllCloudDocsInCollection(uid, 'transactions');
          if (ob.pendingResetMode === 'transactions_and_products') {
            await deleteAllCloudDocsInCollection(uid, 'products');
            await deleteAllCloudDocsInCollection(uid, 'stock_movements');
          }
          const latestOb = readOutbox(uid);
          latestOb.pendingResetMode = null;
          writeOutbox(latestOb, uid);
          progressedInPass = true;
        } catch (error) {
          result.hadFailures = true;
          result.lastError = toFlushError(error);
          return result;
        }
      }

      const snapshot = await exportAllDataSnapshot();

      if (ob.pendingFullUpload) {
        try {
          await mirrorRestoredSnapshotToCloud(uid, snapshot);
          writeOutbox(createEmptyOutbox(), uid);
          const ts = Date.now();
          await markLocalProductsCloudSeen(
            snapshot.products.map((p) => p.id),
            ts,
          );
          setLastCloudSyncAt(ts, uid);
          setLastDeltaSyncAt(ts, uid);
          progressedInPass = true;
          continue;
        } catch (error) {
          result.hadFailures = true;
          result.lastError = toFlushError(error);
          return result;
        }
      }

      if (ob.settingsDirty && !isOfflineNow()) {
        try {
          await upsertStoreProfileDoc(uid, snapshot.settings);
          const latestOutbox = readOutbox(uid);
          latestOutbox.settingsDirty = false;
          writeOutbox(latestOutbox, uid);
          ob.settingsDirty = false;
          dismissSyncIssueAlert('settings:store_profile', uid);
          progressedInPass = true;
        } catch (error) {
          handleItemFailure(
            error,
            {
              key: 'settings:store_profile',
              kind: 'settings',
              itemId: 'store_profile',
              label: 'Profil & tampilan toko',
              reason:
                'Pengaturan toko belum bisa diunggah. Coba simpan ulang atau periksa ukuran logo/banner.',
            },
            () => {
              const latestOutbox = readOutbox(uid);
              latestOutbox.settingsDirty = false;
              writeOutbox(latestOutbox, uid);
            },
          );
        }
      }

      if (ob.deleteProductIds.length > 0 && !isOfflineNow()) {
        const toDelete = [...ob.deleteProductIds];
        for (const id of toDelete) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.deleteProductIds = latestOb.deleteProductIds.filter((d) => d !== id);
            writeOutbox(latestOb, uid);
          };
          try {
            await deleteProductDoc(uid, id);
            clearItem();
            dismissSyncIssueAlert(`product_delete:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `product_delete:${id}`,
                kind: 'product_delete',
                itemId: id,
                label: `Hapus produk (${id})`,
                reason: 'Penghapusan produk belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (ob.upsertProductIds.length > 0 && !isOfflineNow()) {
        const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
        const toUpsert = [...ob.upsertProductIds];
        for (const id of toUpsert) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.upsertProductIds = latestOb.upsertProductIds.filter((u) => u !== id);
            writeOutbox(latestOb, uid);
          };
          const product = productMap.get(id);
          if (!product) {
            clearItem();
            progressedInPass = true;
            continue;
          }
          try {
            const upsertRes = await upsertProductDoc(uid, product);
            if (upsertRes.discardedAsDeleted) {
              const safeId = sanitizeSafeId(id);
              clearPendingProductEditsFromOutbox(uid, id, safeId);
              const labelName = upsertRes.deletedName || product.nama || 'Produk';
              discardedEditMap.set(id, {id, nama: labelName});
              if (protectedIds.has(id) || protectedIds.has(safeId)) {
                deferredDeleteMap.set(id, {id, nama: labelName});
              } else {
                immediateDeleteIdSet.add(id);
              }
              progressedInPass = true;
              continue;
            }
            clearItem();
            await markLocalProductsCloudSeen([id], Date.now());
            dismissSyncIssueAlert(`product:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `product:${id}`,
                kind: 'product',
                itemId: id,
                label: `Produk: ${product.nama}`,
                reason: 'Data produk ini belum berhasil dikirim. Periksa isi produk lalu coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      const patchEntries = Object.entries(ob.pendingProductPatches);
      if (patchEntries.length > 0 && !isOfflineNow()) {
        const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
        for (const [id, keys] of patchEntries) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            const remaining = (latestOb.pendingProductPatches[id] ?? []).filter(
              (k) => !keys.includes(k),
            );
            if (remaining.length > 0) {
              latestOb.pendingProductPatches[id] = remaining;
            } else {
              delete latestOb.pendingProductPatches[id];
            }
            writeOutbox(latestOb, uid);
          };
          const product = productMap.get(id);
          if (!product || keys.length === 0) {
            clearItem();
            progressedInPass = true;
            continue;
          }
          try {
            const upsertRes = await upsertProductDoc(uid, product, keys);
            if (upsertRes.discardedAsDeleted) {
              const safeId = sanitizeSafeId(id);
              clearPendingProductEditsFromOutbox(uid, id, safeId);
              const labelName = upsertRes.deletedName || product.nama || 'Produk';
              discardedEditMap.set(id, {id, nama: labelName});
              if (protectedIds.has(id) || protectedIds.has(safeId)) {
                deferredDeleteMap.set(id, {id, nama: labelName});
              } else {
                immediateDeleteIdSet.add(id);
              }
              progressedInPass = true;
              continue;
            }
            clearItem();
            await markLocalProductsCloudSeen([id], Date.now());
            dismissSyncIssueAlert(`product_patch:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `product_patch:${id}`,
                kind: 'product_patch',
                itemId: id,
                label: `Perubahan produk: ${product.nama}`,
                reason: 'Perubahan produk ini belum berhasil dikirim. Silakan coba ulang.',
                patchKeys: keys,
              },
              clearItem,
            );
          }
        }
      }

      if (ob.upsertTransactionIds.length > 0 && !isOfflineNow()) {
        const txMap = new Map(snapshot.transactions.map((t) => [t.id, t]));
        const toUpsert = [...ob.upsertTransactionIds];
        for (const id of toUpsert) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.upsertTransactionIds = latestOb.upsertTransactionIds.filter((u) => u !== id);
            writeOutbox(latestOb, uid);
          };
          const record = txMap.get(id);
          if (!record) {
            clearItem();
            dismissSyncIssueAlert(`transaction:${id}`, uid);
            progressedInPass = true;
            continue;
          }
          try {
            await runWithPermissionRetry(user, authRefreshGuard, () =>
              upsertTransactionDoc(uid, record),
            );
            clearItem();
            dismissSyncIssueAlert(`transaction:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `transaction:${id}`,
                kind: 'transaction',
                itemId: id,
                label: `Nota: ${id}`,
                reason:
                  'Nota ini belum berhasil terkirim ke cloud. Data lokal tetap aman, silakan coba ulang.',
                txMeta: extractTxIssueMeta(record),
              },
              clearItem,
            );
          }
        }
      }

      const deltaEntries = Object.entries(ob.pendingProductStockDeltas);
      if (deltaEntries.length > 0 && !isOfflineNow()) {
        for (const [productId, entry] of deltaEntries) {
          if (isOfflineNow()) break;
          const deltaToFlush = entry.delta;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            const current = latestOb.pendingProductStockDeltas[productId];
            if (current) {
              const remainingDelta = current.delta - deltaToFlush;
              if (remainingDelta === 0) {
                delete latestOb.pendingProductStockDeltas[productId];
              } else {
                latestOb.pendingProductStockDeltas[productId] = {
                  ...current,
                  delta: remainingDelta,
                };
              }
            }
            writeOutbox(latestOb, uid);
          };
          try {
            await runWithPermissionRetry(user, authRefreshGuard, () =>
              applyProductStockDeltaDoc(uid, productId, entry.productName, deltaToFlush),
            );
            clearItem();
            await markLocalProductsCloudSeen([productId], Date.now());
            dismissSyncIssueAlert(`product_stock:${productId}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `product_stock:${productId}`,
                kind: 'product_stock',
                itemId: productId,
                label: `Stok produk: ${entry.productName}`,
                reason: 'Perubahan stok belum berhasil dikirim. Silakan cek stok lalu coba ulang.',
                stockDelta: {delta: deltaToFlush, productName: entry.productName},
              },
              clearItem,
            );
          }
        }
      }

      if (ob.deleteSupplierIds.length > 0 && !isOfflineNow()) {
        const toDelete = [...ob.deleteSupplierIds];
        for (const id of toDelete) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.deleteSupplierIds = latestOb.deleteSupplierIds.filter((d) => d !== id);
            writeOutbox(latestOb, uid);
          };
          try {
            await deleteSupplierDoc(uid, id);
            clearItem();
            dismissSyncIssueAlert(`supplier_delete:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `supplier_delete:${id}`,
                kind: 'supplier_delete',
                itemId: id,
                label: `Hapus supplier (${id})`,
                reason: 'Penghapusan supplier belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (ob.upsertSupplierIds.length > 0 && !isOfflineNow()) {
        const supplierMap = new Map((snapshot.suppliers ?? []).map((s) => [s.id, s]));
        const toUpsert = [...ob.upsertSupplierIds];
        for (const id of toUpsert) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.upsertSupplierIds = latestOb.upsertSupplierIds.filter((u) => u !== id);
            writeOutbox(latestOb, uid);
          };
          const supplier = supplierMap.get(id);
          if (!supplier) {
            clearItem();
            progressedInPass = true;
            continue;
          }
          try {
            await upsertSupplierDoc(uid, supplier);
            clearItem();
            dismissSyncIssueAlert(`supplier:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `supplier:${id}`,
                kind: 'supplier',
                itemId: id,
                label: `Supplier: ${supplier.nama}`,
                reason: 'Data supplier belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (ob.deleteKasbonIds.length > 0 && !isOfflineNow()) {
        const toDelete = [...ob.deleteKasbonIds];
        for (const id of toDelete) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.deleteKasbonIds = latestOb.deleteKasbonIds.filter((d) => d !== id);
            writeOutbox(latestOb, uid);
          };
          try {
            await deleteKasbonDoc(uid, id);
            clearItem();
            dismissSyncIssueAlert(`kasbon_delete:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `kasbon_delete:${id}`,
                kind: 'kasbon_delete',
                itemId: id,
                label: `Hapus kasbon (${id})`,
                reason: 'Penghapusan kasbon belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (ob.upsertKasbonIds.length > 0 && !isOfflineNow()) {
        const kasbonMap = new Map((snapshot.kasbon ?? []).map((k) => [k.id, k]));
        const toUpsert = [...ob.upsertKasbonIds];
        for (const id of toUpsert) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.upsertKasbonIds = latestOb.upsertKasbonIds.filter((u) => u !== id);
            writeOutbox(latestOb, uid);
          };
          const kasbonItem = kasbonMap.get(id);
          if (!kasbonItem) {
            clearItem();
            progressedInPass = true;
            continue;
          }
          try {
            await upsertKasbonDoc(uid, kasbonItem);
            clearItem();
            dismissSyncIssueAlert(`kasbon:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `kasbon:${id}`,
                kind: 'kasbon',
                itemId: id,
                label: `Kasbon: ${kasbonItem.namaPelanggan}`,
                reason: 'Data kasbon belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (ob.upsertStockMovementIds.length > 0 && !isOfflineNow()) {
        const movementMap = new Map((snapshot.stockMovements ?? []).map((m) => [m.id, m]));
        const toUpsert = [...ob.upsertStockMovementIds];
        for (const id of toUpsert) {
          if (isOfflineNow()) break;
          const clearItem = () => {
            const latestOb = readOutbox(uid);
            latestOb.upsertStockMovementIds = latestOb.upsertStockMovementIds.filter((u) => u !== id);
            writeOutbox(latestOb, uid);
          };
          const movement = movementMap.get(id);
          if (!movement) {
            clearItem();
            progressedInPass = true;
            continue;
          }
          try {
            await createStockMovementDoc(uid, movement);
            clearItem();
            dismissSyncIssueAlert(`stock_movement:${id}`, uid);
            progressedInPass = true;
          } catch (error) {
            handleItemFailure(
              error,
              {
                key: `stock_movement:${id}`,
                kind: 'stock_movement',
                itemId: id,
                label: `Riwayat stok: ${movement.productName}`,
                reason: 'Catatan riwayat stok belum berhasil dikirim. Silakan coba ulang.',
              },
              clearItem,
            );
          }
        }
      }

      if (isOwnerSecurityDirty(uid) && !isOfflineNow()) {
        try {
          await syncOwnerSecurityWithCloud(uid);
        } catch {
          // Keep dirty flag so next sync retries
        }
      }

      // Hindari loop kedua yang sia-sia bila tidak ada item berhasil di pass ini.
      if (!progressedInPass && result.quarantinedCount === quarantinedBeforePass) {
        break;
      }
    }

    const immediateDeleteIds = Array.from(immediateDeleteIdSet);
    if (immediateDeleteIds.length > 0) {
      await deleteLocalProductsByIds(immediateDeleteIds);
    }
    result.discardedLocalEdits = Array.from(discardedEditMap.values());
    result.deferredDeletedProducts = Array.from(deferredDeleteMap.values());
    result.deletedLocalProductIds = immediateDeleteIds;
    emitProductTombstoneEvent({
      discardedLocalEdits: result.discardedLocalEdits,
      deferredDeletedProducts: result.deferredDeletedProducts,
      deletedLocalProductIds: result.deletedLocalProductIds,
    });

    return result;
  })();

  try {
    finalResult = await activeFlushPromise;
    return finalResult;
  } finally {
    activeFlushPromise = null;
  }
}

let activeDeltaPromise: Promise<DeltaSyncSummary> | null = null;

export interface SyncDeltaOptions {
  forceProfileAndStaffCheck?: boolean;
  isManual?: boolean;
}

export async function syncDeltaWithCloud(
  options?: SyncDeltaOptions,
): Promise<DeltaSyncSummary> {
  if (activeDeltaPromise) return activeDeltaPromise;

  const userCheck = auth.currentUser;
  if (!userCheck || !userCheck.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }

  const statusCheck = getTrialStatus();
  if (!statusCheck.hasCloudAccess) {
    return {
      syncedAt: Date.now(),
      downloadedProducts: 0,
      downloadedTransactions: 0,
      updatedSettings: null,
      staffList: null,
      priceChangedCount: 0,
      priceChangedProducts: [],
      skipped: true,
    };
  }

  const uidCheck = userCheck.uid;
  const lastDeltaBeforeRun = getLastDeltaSyncAt(uidCheck);
  const nowBeforeRun = Date.now();
  if (
    !options?.isManual &&
    lastDeltaBeforeRun !== null &&
    nowBeforeRun - lastDeltaBeforeRun < DELTA_MIN_AUTO_GAP_MS
  ) {
    return {
      syncedAt: lastDeltaBeforeRun,
      downloadedProducts: 0,
      downloadedTransactions: 0,
      updatedSettings: null,
      staffList: null,
      priceChangedCount: 0,
      priceChangedProducts: [],
      skipped: true,
    };
  }

  if (!tryAcquireDeltaLock(uidCheck)) {
    return {
      syncedAt: lastDeltaBeforeRun ?? nowBeforeRun,
      downloadedProducts: 0,
      downloadedTransactions: 0,
      updatedSettings: null,
      staffList: null,
      priceChangedCount: 0,
      priceChangedProducts: [],
      skipped: true,
    };
  }

  activeDeltaPromise = (async () => {
    const uid = uidCheck;
    const requeuedCount =
      requeueSyncIssuesOnAppUpdateIfNeeded(uid) + requeueEligibleSyncIssueAlerts(uid);
    let flushTombstoneEdits: DeletedCloudProductInfo[] = [];
    let flushDeferredDeletes: DeletedCloudProductInfo[] = [];
    let flushDeletedIds: string[] = [];
    if (requeuedCount > 0 || hasPendingCloudChanges(uid)) {
      const flushRes = await flushPendingCloudChanges();
      flushTombstoneEdits = flushRes.discardedLocalEdits ?? [];
      flushDeferredDeletes = flushRes.deferredDeletedProducts ?? [];
      flushDeletedIds = flushRes.deletedLocalProductIds ?? [];
    }
    const partialIssuesCount = loadSyncIssueAlerts(uid).length;

    const syncStartedAt = Date.now();
    const productCursor = getProductDeltaCursor(uid);
    const lastProductDeltaSuccessAt = getScopedTimestamp(
      LAST_PRODUCT_DELTA_SUCCESS_AT_PREFIX,
      uid,
    );
    const needsCatalogRefreshReason: 'missing_cursor' | 'stale_cursor' | undefined =
      productCursor === null
        ? 'missing_cursor'
        : lastProductDeltaSuccessAt === null ||
            syncStartedAt - lastProductDeltaSuccessAt > STALE_PRODUCT_CURSOR_MS
          ? 'stale_cursor'
          : undefined;

    const lastStaffDeltaAt = getScopedTimestamp(LAST_STAFF_DELTA_STORAGE_PREFIX, uid);
    const lastProfileCheckAt = getScopedTimestamp(LAST_PROFILE_CHECK_STORAGE_PREFIX, uid);
    const lastTxServerUpdatedAt = getScopedTimestamp(LAST_TX_DELTA_STORAGE_PREFIX, uid);
    const txSinceServerMs =
      lastTxServerUpdatedAt !== null ? Math.max(0, lastTxServerUpdatedAt - 2000) : null;
    const todayStartMs = getLocalTodayStartMs();

    const cachedStaff = loadCachedStaffList(uid);
    const shouldFullStaffFetch = lastStaffDeltaAt === null;
    const shouldCheckProfileAndStaffCount =
      Boolean(options?.forceProfileAndStaffCheck) ||
      lastProfileCheckAt === null ||
      syncStartedAt - lastProfileCheckAt >= PROFILE_STAFF_CHECK_INTERVAL_MS;

    // Tarik delta produk berdasarkan stempel server updatedAt (> penanda terakhir yang sudah
    // dikurangi jendela tumpang-tindih 5 menit). Jika penanda belum ada (migrasi sekali jalan)
    // atau perangkat >60 hari tidak menarik perubahan, lewati query produk dan minta
    // penyegaran katalog lengkap memakai pengaman Segarkan Katalog.
    const productPromise =
      needsCatalogRefreshReason !== undefined
        ? Promise.resolve(null)
        : listProductsDelta(uid, productCursor as number);

    const txDeltaPromise = listTransactionsDelta(uid, txSinceServerMs, todayStartMs).catch(
      () => null,
    );

    const staffPromise: Promise<{mode: 'full' | 'delta'; list: StaffMemberRecord[]} | null> =
      shouldFullStaffFetch
        ? listCloudStaff(uid)
            .then((list) => ({mode: 'full' as const, list}))
            .catch(() => null)
        : listCloudStaffDelta(uid, Math.max(0, lastStaffDeltaAt - DELTA_OVERLAP_MS))
            .then((list) => ({mode: 'delta' as const, list}))
            .catch(() => null);

    const storePromise = shouldCheckProfileAndStaffCount
      ? getDoc(doc(db, 'users', uid, 'store', 'profile'))
          .then((snap) => {
            recordEstimatedFirestoreReads(1, uid);
            return snap;
          })
          .catch((error) => {
            if (isPermissionError(error)) {
              handleFirestoreError(error, OperationType.GET, `users/${uid}/store/profile`);
            }
            throw error;
          })
      : Promise.resolve(null);

    const userRootPromise = shouldCheckProfileAndStaffCount
      ? getDoc(doc(db, 'users', uid))
          .then((snap) => {
            recordEstimatedFirestoreReads(1, uid);
            return snap;
          })
          .catch(() => null)
      : Promise.resolve(null);

    const [productDeltaResult, txDeltaResult, staffResult, storeSnap, userRootSnap] =
      await Promise.all([
        productPromise,
        txDeltaPromise,
        staffPromise,
        storePromise,
        userRootPromise,
      ]);

    const deltaProductMap = productDeltaResult?.map ?? new Map<string, Record<string, unknown>>();
    if (productDeltaResult !== null && !productDeltaResult.reachedMaxPages) {
      saveProductDeltaCursorFromMaxServerMs(
        uid,
        productDeltaResult.maxServerUpdatedAtMs,
        productCursor,
      );
      setScopedTimestamp(LAST_PRODUCT_DELTA_SUCCESS_AT_PREFIX, syncStartedAt, uid);
    }

    if (shouldCheckProfileAndStaffCount) {
      setScopedTimestamp(LAST_PROFILE_CHECK_STORAGE_PREFIX, syncStartedAt, uid);
    }

    // Rekonsiliasi staff (hemat: hanya tulis cache lokal bila ada perubahan atau jumlah staff berubah)
    let nextStaffList: StaffMemberRecord[] | null = null;
    let workingStaff = cachedStaff;
    let staffChanged = false;

    if (staffResult) {
      if (staffResult.mode === 'full') {
        workingStaff = staffResult.list;
        nextStaffList = staffResult.list;
        staffChanged = true;
      } else if (staffResult.list.length > 0) {
        const byId = new Map<string, StaffMemberRecord>();
        for (const s of cachedStaff) {
          byId.set(s.id, s);
        }
        for (const s of staffResult.list) {
          const prev = byId.get(s.id);
          if (
            !prev ||
            s.clientUpdatedAt !== prev.clientUpdatedAt ||
            s.isActive !== prev.isActive ||
            s.pinHash !== prev.pinHash ||
            s.displayName !== prev.displayName ||
            s.username !== prev.username
          ) {
            staffChanged = true;
          }
          byId.set(s.id, s);
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => a.clientCreatedAt - b.clientCreatedAt,
        );
        workingStaff = merged;
        if (staffChanged) {
          saveCachedStaffList(uid, merged);
          nextStaffList = merged;
        }
      }
      setScopedTimestamp(LAST_STAFF_DELTA_STORAGE_PREFIX, syncStartedAt, uid);
    }

    // Cek penghapusan staff lewat users/{uid}.staff_count tanpa membaca seluruh koleksi staff tiap 2 menit
    if (userRootSnap && userRootSnap.exists()) {
      const rootData = userRootSnap.data() as Record<string, unknown>;
      const remoteStaffCount =
        typeof rootData.staff_count === 'number' && Number.isFinite(rootData.staff_count)
          ? Math.max(0, Math.floor(rootData.staff_count))
          : null;
      if (
        remoteStaffCount !== null &&
        staffResult?.mode !== 'full' &&
        remoteStaffCount !== workingStaff.length
      ) {
        try {
          const fullStaff = await listCloudStaff(uid);
          nextStaffList = fullStaff;
          staffChanged = true;
        } catch {
          // biarkan cache lama bila gagal sementara
        }
      }
    }

    const deltaTxMap = txDeltaResult?.map ?? null;
    if (txDeltaResult && txDeltaResult.maxServerUpdatedAtMs !== null) {
      setScopedTimestamp(LAST_TX_DELTA_STORAGE_PREFIX, txDeltaResult.maxServerUpdatedAtMs, uid);
    }

    // Hentikan lebih awal bila tidak ada perubahan produk, transaksi, dan tidak ada profil toko yang perlu dicek
    const hasStoreSnapToCheck = Boolean(storeSnap && storeSnap.exists());
    const hasDeltaTx = Boolean(deltaTxMap && deltaTxMap.size > 0);
    if (deltaProductMap.size === 0 && !hasDeltaTx && !hasStoreSnapToCheck) {
      setLastDeltaSyncAt(syncStartedAt, uid);
      return {
        syncedAt: syncStartedAt,
        downloadedProducts: 0,
        deletedLocalProducts: flushDeletedIds.length,
        discardedLocalEdits: flushTombstoneEdits,
        deferredDeletedProducts: flushDeferredDeletes,
        downloadedTransactions: 0,
        updatedSettings: null,
        staffList: staffChanged ? nextStaffList : null,
        priceChangedCount: 0,
        priceChangedProducts: [],
        partialIssuesCount,
        ...(needsCatalogRefreshReason ? {needsCatalogRefreshReason} : {}),
      };
    }

    const outboxAfterFlush = readOutbox(uid);
    let settingsToApplyLocally: StoreSettings | null = null;
    if (storeSnap && storeSnap.exists() && !outboxAfterFlush.settingsDirty) {
      const latestLocalSettings = await loadStoreSettings();
      const cloudSettings = parseCloudStoreSettings(storeSnap.data(), latestLocalSettings);
      if (
        (latestLocalSettings.updatedAt === 0 && cloudSettings.updatedAt > 0) ||
        cloudSettings.updatedAt > latestLocalSettings.updatedAt
      ) {
        settingsToApplyLocally = cloudSettings;
      }
    }

    // Hentikan lebih awal bila tidak ada perubahan produk maupun transaksi
    if (deltaProductMap.size === 0 && !hasDeltaTx) {
      if (settingsToApplyLocally) {
        await mergeCloudSnapshotIntoLocal(settingsToApplyLocally, [], [], [], []);
      }
      setLastDeltaSyncAt(syncStartedAt, uid);
      return {
        syncedAt: syncStartedAt,
        downloadedProducts: 0,
        deletedLocalProducts: flushDeletedIds.length,
        discardedLocalEdits: flushTombstoneEdits,
        deferredDeletedProducts: flushDeferredDeletes,
        downloadedTransactions: 0,
        updatedSettings: settingsToApplyLocally,
        staffList: staffChanged ? nextStaffList : null,
        priceChangedCount: 0,
        priceChangedProducts: [],
        partialIssuesCount,
        ...(needsCatalogRefreshReason ? {needsCatalogRefreshReason} : {}),
      };
    }

    const localSnapshot = await exportAllDataSnapshot();
    const pendingDeleteProductIds = new Set<string>(outboxAfterFlush.deleteProductIds);
    const dirtyProductIds = new Set<string>([
      ...outboxAfterFlush.upsertProductIds,
      ...outboxAfterFlush.deleteProductIds,
      ...Object.keys(outboxAfterFlush.pendingProductPatches),
      ...Object.keys(outboxAfterFlush.pendingProductStockDeltas),
    ]);
    const dirtyTxIds = new Set<string>(outboxAfterFlush.upsertTransactionIds);

    const localProductById = new Map<string, ProductItem>();
    for (const p of localSnapshot.products) {
      localProductById.set(sanitizeSafeId(p.id), p);
    }

    const protectedIds = getProtectedProductIdSet();
    const productsToDownload: ProductItem[] = [];
    const seenOnlyDeltaProductIds: string[] = [];
    const deltaDeletedLocalProductIds: string[] = [];
    const deltaDeferredDeletedProducts: DeletedCloudProductInfo[] = [];
    const deltaDiscardedLocalEdits: DeletedCloudProductInfo[] = [];
    const priceChangedProducts: Array<{
      id: string;
      nama: string;
      oldPrice: number;
      newPrice: number;
    }> = [];

    for (const [cloudId, cloudRaw] of deltaProductMap.entries()) {
      if (pendingDeleteProductIds.has(cloudId)) continue;
      if (isCloudDeletedProduct(cloudRaw)) {
        const local = localProductById.get(cloudId);
        const rawId =
          typeof cloudRaw.id === 'string' && cloudRaw.id.trim().length > 0
            ? cloudRaw.id.trim()
            : cloudId;
        const cleared = clearPendingProductEditsFromOutbox(
          uid,
          local?.id ?? rawId,
          cloudId,
        );
        const deletedName =
          local?.nama ||
          (typeof cloudRaw.nama === 'string' && cloudRaw.nama.trim().length > 0
            ? cloudRaw.nama.trim()
            : rawId);
        if (cleared) {
          deltaDiscardedLocalEdits.push({
            id: local?.id ?? rawId,
            nama: deletedName,
          });
        }
        if (local) {
          if (protectedIds.has(local.id) || protectedIds.has(cloudId)) {
            deltaDeferredDeletedProducts.push({id: local.id, nama: local.nama});
          } else {
            deltaDeletedLocalProductIds.push(local.id);
          }
        }
        continue;
      }

      if (dirtyProductIds.has(cloudId)) continue;
      const parsed = parseCloudProduct(cloudRaw, syncStartedAt);
      if (!parsed) continue;
      if (dirtyProductIds.has(parsed.id)) continue;

      const local = localProductById.get(cloudId);
      if (!local) {
        productsToDownload.push(parsed);
        continue;
      }

      if (parsed.updatedAt > local.updatedAt) {
        if (Math.round(parsed.hargaJual) !== Math.round(local.hargaJual)) {
          priceChangedProducts.push({
            id: parsed.id,
            nama: parsed.nama,
            oldPrice: Math.round(local.hargaJual),
            newPrice: Math.round(parsed.hargaJual),
          });
        }
        productsToDownload.push(parsed);
      } else if (!local.cloudSeenAt) {
        seenOnlyDeltaProductIds.push(local.id);
      }
    }

    const txToDownload: TransactionRecord[] = [];
    if (deltaTxMap && deltaTxMap.size > 0) {
      const localTxById = new Map<string, TransactionRecord>();
      for (const tx of localSnapshot.transactions) {
        localTxById.set(sanitizeSafeId(tx.id), tx);
      }

      for (const [cloudId, cloudRaw] of deltaTxMap.entries()) {
        const localTx = localTxById.get(cloudId);
        if (!localTx) {
          const parsed = parseCloudTransaction(cloudRaw);
          if (parsed) txToDownload.push(parsed);
          continue;
        }
        if (dirtyTxIds.has(localTx.id) || dirtyTxIds.has(cloudId)) continue;

        if (cloudRaw.status === 'dibatalkan' && localTx.status !== 'dibatalkan') {
          const parsed = parseCloudTransaction(cloudRaw);
          if (parsed) txToDownload.push(parsed);
          continue;
        }

        if (localTx.status === 'selesai' && cloudRaw.status === 'selesai') {
          const localPayload = buildTransactionPayload(uid, localTx);
          if (!isSameCloudTransaction(cloudRaw, localPayload)) {
            const cloudCreatedAt =
              typeof cloudRaw.clientCreatedAt === 'number' &&
              Number.isFinite(cloudRaw.clientCreatedAt)
                ? Math.round(cloudRaw.clientCreatedAt)
                : 0;
            const cloudTotal =
              typeof cloudRaw.total === 'number' && Number.isFinite(cloudRaw.total)
                ? Math.round(cloudRaw.total)
                : 0;
            recordTransactionReviewAlert(uid, {
              txId: localPayload.id,
              localCreatedAt: localPayload.clientCreatedAt,
              cloudCreatedAt,
              localTotal: localPayload.total,
              cloudTotal,
              detectedAt: Date.now(),
              reason:
                'Isi nota di perangkat ini berbeda dengan data yang sudah tersimpan. Penjualan tidak ditimpa otomatis, silakan periksa.',
            });
          }
        }
      }
    }

    if (settingsToApplyLocally || productsToDownload.length > 0 || txToDownload.length > 0) {
      await mergeCloudSnapshotIntoLocal(
        settingsToApplyLocally,
        productsToDownload,
        txToDownload,
        [],
        [],
      );
    }
    if (seenOnlyDeltaProductIds.length > 0) {
      await markLocalProductsCloudSeen(seenOnlyDeltaProductIds, syncStartedAt);
    }
    if (deltaDeletedLocalProductIds.length > 0) {
      await deleteLocalProductsByIds(deltaDeletedLocalProductIds);
    }
    emitProductTombstoneEvent({
      discardedLocalEdits: deltaDiscardedLocalEdits,
      deferredDeletedProducts: deltaDeferredDeletedProducts,
      deletedLocalProductIds: deltaDeletedLocalProductIds,
    });

    setLastDeltaSyncAt(syncStartedAt, uid);

    return {
      syncedAt: syncStartedAt,
      downloadedProducts: productsToDownload.length,
      deletedLocalProducts: flushDeletedIds.length + deltaDeletedLocalProductIds.length,
      discardedLocalEdits: [...flushTombstoneEdits, ...deltaDiscardedLocalEdits],
      deferredDeletedProducts: [...flushDeferredDeletes, ...deltaDeferredDeletedProducts],
      downloadedTransactions: txToDownload.length,
      updatedSettings: settingsToApplyLocally,
      staffList: staffChanged ? nextStaffList : null,
      priceChangedCount: priceChangedProducts.length,
      priceChangedProducts,
      partialIssuesCount: loadSyncIssueAlerts(uid).length,
      ...(needsCatalogRefreshReason ? {needsCatalogRefreshReason} : {}),
    };
  })();

  try {
    return await activeDeltaPromise;
  } finally {
    activeDeltaPromise = null;
    releaseDeltaLock(uidCheck);
  }
}

export async function loadOlderTransactionsFromCloud(): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const status = getTrialStatus();
  if (!status.hasCloudAccess) return 0;

  const uid = user.uid;
  const cutoff90Ms = Date.now() - FULL_SYNC_TX_LOOKBACK_MS;
  const cloudTxMap = await listUserSubcollection(uid, 'transactions', {
    sinceField: 'clientCreatedAt',
    beforeMs: cutoff90Ms,
  });
  if (cloudTxMap.size === 0) return 0;

  const localSnapshot = await exportAllDataSnapshot();
  const localTxById = new Map<string, TransactionRecord>();
  for (const tx of localSnapshot.transactions) {
    localTxById.set(sanitizeSafeId(tx.id), tx);
  }

  const txToDownload: TransactionRecord[] = [];
  for (const [cloudId, cloudRaw] of cloudTxMap.entries()) {
    const localTx = localTxById.get(cloudId);
    if (!localTx || (cloudRaw.status === 'dibatalkan' && localTx.status !== 'dibatalkan')) {
      const parsed = parseCloudTransaction(cloudRaw);
      if (parsed) txToDownload.push(parsed);
    }
  }

  if (txToDownload.length > 0) {
    await mergeCloudSnapshotIntoLocal(null, [], txToDownload, [], []);
  }
  return txToDownload.length;
}

export async function syncAllWithCloud(options?: {
  includeOlderTransactions?: boolean;
}): Promise<CloudSyncSummary> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
    }
    if (!user.emailVerified) {
      throw new Error('Email akun Google belum terverifikasi.');
    }

    const status = await ensureUserRootDocument(user);
    if (!status.hasCloudAccess) {
      const localOnly = await exportAllDataSnapshot();
      return {
        syncedAt: Date.now(),
        uploadedProducts: 0,
        downloadedProducts: 0,
        uploadedTransactions: 0,
        downloadedTransactions: 0,
        updatedSettings: localOnly.settings,
      };
    }

    const uid = user.uid;
    const authRefreshGuard: AuthRefreshGuard = {attempted: false};
    const flushResult = await flushPendingCloudChanges();
    const issueKeys = new Set<string>(flushResult.quarantinedKeys);
    const recordSyncIssueOnce = (alert: Omit<SyncIssueAlert, 'detectedAt'>) => {
      recordSyncIssueAlert(uid, {
        ...alert,
        detectedAt: Date.now(),
      });
      issueKeys.add(alert.key);
    };

    const syncStartedAt = Date.now();
    const includeOlderTx = Boolean(options?.includeOlderTransactions);
    const txCutoffMs = syncStartedAt - FULL_SYNC_TX_LOOKBACK_MS;
    const localSnapshot = await exportAllDataSnapshot();

    const storePath = `users/${uid}/store/profile`;
    let storeSnap;
    try {
      storeSnap = await getDoc(doc(db, 'users', uid, 'store', 'profile'));
      recordEstimatedFirestoreReads(1, uid);
    } catch (error) {
      if (isPermissionError(error)) handleFirestoreError(error, OperationType.GET, storePath);
      throw error;
    }

    const {
      map: cloudProductMap,
      reachedMaxPages: productsReachedMaxPages,
    } = await listUserSubcollectionWithMeta(uid, 'products');
    const cloudTxMap = includeOlderTx
      ? await listUserSubcollection(uid, 'transactions')
      : await listUserSubcollection(uid, 'transactions', {
          sinceField: 'clientCreatedAt',
          sinceMs: txCutoffMs,
        });
    const cloudSupplierMap = await listUserSubcollection(uid, 'suppliers');
    const cloudKasbonMap = await listUserSubcollection(uid, 'kasbon');
    const cloudMovementMap = includeOlderTx
      ? await listUserSubcollection(uid, 'stock_movements')
      : await listUserSubcollection(uid, 'stock_movements', {
          sinceField: 'clientCreatedAt',
          sinceMs: txCutoffMs,
        });

    const latestLocalSettings = await loadStoreSettings();
    const outboxAfterFlush = readOutbox(uid);
    let settingsToApplyLocally: StoreSettings | null = null;
    if (!storeSnap.exists()) {
      if (hasConfiguredStoreSettings(latestLocalSettings) && !issueKeys.has('settings:store_profile')) {
        try {
          await upsertStoreProfileDoc(uid, latestLocalSettings);
        } catch (error) {
          if (isPermissionError(error) && !isTransientAuthOrNetworkError(error)) {
            const diag = buildSyncIssueDiagnostic(
              error,
              'settings',
              'Pengaturan toko belum bisa diunggah. Coba simpan ulang atau periksa ukuran logo/banner.',
            );
            recordSyncIssueOnce({
              key: 'settings:store_profile',
              kind: 'settings',
              itemId: 'store_profile',
              label: 'Profil & tampilan toko',
              reason: diag.reason,
              detailCode: diag.detailCode,
            });
          } else {
            throw error;
          }
        }
      }
    } else if (!outboxAfterFlush.settingsDirty && !issueKeys.has('settings:store_profile')) {
      const cloudSettings = parseCloudStoreSettings(storeSnap.data(), latestLocalSettings);
      const localHasData = hasConfiguredStoreSettings(latestLocalSettings);
      const cloudHasData = hasConfiguredStoreSettings(cloudSettings);
      const localHasCustomization = hasCustomStoreProfileData(latestLocalSettings);
      const cloudHasCustomization = hasCustomStoreProfileData(cloudSettings);

      const tryUploadSettings = async () => {
        try {
          await upsertStoreProfileDoc(uid, latestLocalSettings);
        } catch (error) {
          if (isPermissionError(error) && !isTransientAuthOrNetworkError(error)) {
            const diag = buildSyncIssueDiagnostic(
              error,
              'settings',
              'Pengaturan toko belum bisa diunggah. Coba simpan ulang atau periksa ukuran logo/banner.',
            );
            recordSyncIssueOnce({
              key: 'settings:store_profile',
              kind: 'settings',
              itemId: 'store_profile',
              label: 'Profil & tampilan toko',
              reason: diag.reason,
              detailCode: diag.detailCode,
            });
          } else {
            throw error;
          }
        }
      };

      if (localHasCustomization && !cloudHasCustomization) {
        await tryUploadSettings();
      } else if (!localHasData && cloudHasData) {
        settingsToApplyLocally = cloudSettings;
      } else if (localHasData && !cloudHasData) {
        await tryUploadSettings();
      } else if (
        (latestLocalSettings.updatedAt === 0 && cloudSettings.updatedAt > 0) ||
        cloudSettings.updatedAt > latestLocalSettings.updatedAt
      ) {
        settingsToApplyLocally = cloudSettings;
      } else if (latestLocalSettings.updatedAt > cloudSettings.updatedAt) {
        await tryUploadSettings();
      }
    }

    try {
      await syncOwnerSecurityWithCloud(uid);
    } catch {
      // Non-blocking: local cache remains authoritative offline
    }

    const pendingDeleteProductIds = new Set<string>(
      outboxAfterFlush.deleteProductIds.flatMap((id) => [id, sanitizeSafeId(id)]),
    );
    const pendingProductQueueIds = new Set<string>(
      [
        ...outboxAfterFlush.upsertProductIds,
        ...Object.keys(outboxAfterFlush.pendingProductPatches),
        ...Object.keys(outboxAfterFlush.pendingProductStockDeltas),
      ].flatMap((id) => [id, sanitizeSafeId(id)]),
    );

    const flushDiscardedEdits = flushResult.discardedLocalEdits ?? [];
    const flushDeferredDeletes = flushResult.deferredDeletedProducts ?? [];
    const flushDeletedIds = flushResult.deletedLocalProductIds ?? [];
    const protectedIds = getProtectedProductIdSet();

    const productsToDownload: ProductItem[] = [];
    const productsToDeleteLocally: string[] = [];
    const syncDiscardedLocalEdits: DeletedCloudProductInfo[] = [];
    const syncDeferredDeletedProducts: DeletedCloudProductInfo[] = [];
    const seenOnlyProductIds: string[] = [];
    let untrackedLegacyProductsCount = 0;
    const productsToUpload: Array<{
      item: ProductItem;
      isNew: boolean;
      patch?: Record<string, unknown>;
    }> = [];
    const localProductById = new Map<string, ProductItem>();

    for (const localProduct of localSnapshot.products) {
      const safeId = sanitizeSafeId(localProduct.id);
      localProductById.set(safeId, localProduct);
      if (
        pendingDeleteProductIds.has(localProduct.id) ||
        pendingDeleteProductIds.has(safeId)
      ) {
        continue;
      }
      const cloudRaw = cloudProductMap.get(safeId);
      if (cloudRaw && isCloudDeletedProduct(cloudRaw)) {
        // Tombstone di cloud: aturan hapus-menang. Buang edit/harga lokal tertunda, pertahankan delta stok.
        if (clearPendingProductEditsFromOutbox(uid, localProduct.id, safeId)) {
          syncDiscardedLocalEdits.push({id: localProduct.id, nama: localProduct.nama});
        }
        if (protectedIds.has(localProduct.id) || protectedIds.has(safeId)) {
          syncDeferredDeletedProducts.push({id: localProduct.id, nama: localProduct.nama});
        } else {
          productsToDeleteLocally.push(localProduct.id);
        }
        continue;
      }
      if (
        issueKeys.has(`product:${localProduct.id}`) ||
        issueKeys.has(`product_patch:${localProduct.id}`) ||
        issueKeys.has(`product_stock:${localProduct.id}`)
      ) {
        continue;
      }
      if (!cloudRaw) {
        const inLocalQueue =
          pendingProductQueueIds.has(localProduct.id) ||
          pendingProductQueueIds.has(safeId);
        if (inLocalQueue) {
          productsToUpload.push({item: localProduct, isNew: true});
        } else if (
          typeof localProduct.cloudSeenAt === 'number' &&
          localProduct.cloudSeenAt > 0
        ) {
          // Produk pernah tercatat ada di cloud, kini tidak ada di cloud dan tidak di antrean:
          // berarti dihapus di perangkat lain -> hapus lokal, jangan diunggah ulang.
          // Pengaman: jika pembacaan produk dari cloud mencapai batas halaman maksimum,
          // hasil mungkin tidak lengkap sehingga produk lokal tidak dihapus otomatis.
          if (!productsReachedMaxPages) {
            if (protectedIds.has(localProduct.id) || protectedIds.has(safeId)) {
              syncDeferredDeletedProducts.push({id: localProduct.id, nama: localProduct.nama});
            } else {
              productsToDeleteLocally.push(localProduct.id);
            }
          }
        } else {
          // Produk lama tanpa penanda cloudSeenAt dan tidak ada di antrean:
          // jangan dihapus otomatis dan jangan diunggah ulang; tawarkan "Segarkan Katalog".
          if (!productsReachedMaxPages) {
            untrackedLegacyProductsCount += 1;
          }
        }
      } else {
        const cloudUpdated =
          typeof cloudRaw.clientUpdatedAt === 'number' ? cloudRaw.clientUpdatedAt : 0;
        if (localProduct.updatedAt > cloudUpdated) {
          const payload = buildProductPayload(uid, localProduct);
          const patch = buildProductDiffPatch(payload, cloudRaw);
          if (Object.keys(patch).length > 0) {
            productsToUpload.push({item: localProduct, isNew: false, patch});
          } else if (!localProduct.cloudSeenAt) {
            seenOnlyProductIds.push(localProduct.id);
          }
        } else if (cloudUpdated > localProduct.updatedAt) {
          const parsed = parseCloudProduct(cloudRaw, syncStartedAt);
          if (parsed) productsToDownload.push(parsed);
        } else if (!localProduct.cloudSeenAt) {
          seenOnlyProductIds.push(localProduct.id);
        }
      }
    }

    for (const [cloudId, cloudRaw] of cloudProductMap.entries()) {
      if (pendingDeleteProductIds.has(cloudId)) continue;
      if (isCloudDeletedProduct(cloudRaw)) continue;
      if (!localProductById.has(cloudId)) {
        const parsed = parseCloudProduct(cloudRaw, syncStartedAt);
        if (parsed) productsToDownload.push(parsed);
      }
    }

    const txToDownload: TransactionRecord[] = [];
    const txToUpload: Array<{item: TransactionRecord; isNew: boolean}> = [];
    const localTxById = new Map<string, TransactionRecord>();

    let maxTxServerUpdatedAtMs = getScopedTimestamp(LAST_TX_DELTA_STORAGE_PREFIX, uid);
    for (const cloudRaw of cloudTxMap.values()) {
      const serverMs = extractServerTimestampMs(cloudRaw, 'updatedAt');
      if (serverMs !== null && (maxTxServerUpdatedAtMs === null || serverMs > maxTxServerUpdatedAtMs)) {
        maxTxServerUpdatedAtMs = serverMs;
      }
    }

    for (const localTx of localSnapshot.transactions) {
      const safeId = sanitizeSafeId(localTx.id);
      localTxById.set(safeId, localTx);
      // Jangan upload ulang transaksi lama di luar rentang 90 hari saat penarikan terbatas.
      if (!includeOlderTx && localTx.createdAt < txCutoffMs) continue;
      // Jangan coba ulang transaksi yang baru saja dikarantina pada putaran yang sama.
      if (issueKeys.has(`transaction:${localTx.id}`) || issueKeys.has(`transaction:${safeId}`)) {
        continue;
      }
      const cloudRaw = cloudTxMap.get(safeId);
      if (!cloudRaw) {
        txToUpload.push({item: localTx, isNew: true});
      } else if (localTx.status === 'dibatalkan' && cloudRaw.status !== 'dibatalkan') {
        txToUpload.push({item: localTx, isNew: false});
      } else if (cloudRaw.status === 'dibatalkan' && localTx.status !== 'dibatalkan') {
        const parsed = parseCloudTransaction(cloudRaw);
        if (parsed) txToDownload.push(parsed);
      } else if (localTx.status === 'selesai' && cloudRaw.status === 'selesai') {
        const localPayload = buildTransactionPayload(uid, localTx);
        if (!isSameCloudTransaction(cloudRaw, localPayload)) {
          const cloudCreatedAt =
            typeof cloudRaw.clientCreatedAt === 'number' &&
            Number.isFinite(cloudRaw.clientCreatedAt)
              ? Math.round(cloudRaw.clientCreatedAt)
              : 0;
          const cloudTotal =
            typeof cloudRaw.total === 'number' && Number.isFinite(cloudRaw.total)
              ? Math.round(cloudRaw.total)
              : 0;
          recordTransactionReviewAlert(uid, {
            txId: localPayload.id,
            localCreatedAt: localPayload.clientCreatedAt,
            cloudCreatedAt,
            localTotal: localPayload.total,
            cloudTotal,
            detectedAt: Date.now(),
            reason:
              'Isi nota di perangkat ini berbeda dengan data yang sudah tersimpan. Penjualan tidak ditimpa otomatis, silakan periksa.',
          });
        }
      }
    }

    for (const [cloudId, cloudRaw] of cloudTxMap.entries()) {
      if (!localTxById.has(cloudId)) {
        const parsed = parseCloudTransaction(cloudRaw);
        if (parsed) txToDownload.push(parsed);
      }
    }

    const suppliersToDownload: SupplierItem[] = [];
    const suppliersToUpload: Array<{item: SupplierItem; isNew: boolean}> = [];
    const localSupplierById = new Map<string, SupplierItem>();

    for (const localSupplier of localSnapshot.suppliers ?? []) {
      const safeId = sanitizeSafeId(localSupplier.id);
      localSupplierById.set(safeId, localSupplier);
      if (issueKeys.has(`supplier:${localSupplier.id}`)) continue;
      const cloudRaw = cloudSupplierMap.get(safeId);
      if (!cloudRaw) {
        suppliersToUpload.push({item: localSupplier, isNew: true});
      } else {
        const cloudUpdated =
          typeof cloudRaw.clientUpdatedAt === 'number' ? cloudRaw.clientUpdatedAt : 0;
        if (localSupplier.updatedAt > cloudUpdated) {
          suppliersToUpload.push({item: localSupplier, isNew: false});
        } else if (cloudUpdated > localSupplier.updatedAt) {
          const parsed = parseCloudSupplier(cloudRaw);
          if (parsed) suppliersToDownload.push(parsed);
        }
      }
    }

    for (const [cloudId, cloudRaw] of cloudSupplierMap.entries()) {
      if (!localSupplierById.has(cloudId)) {
        const parsed = parseCloudSupplier(cloudRaw);
        if (parsed) suppliersToDownload.push(parsed);
      }
    }

    const kasbonToDownload: KasbonItem[] = [];
    const kasbonToUpload: Array<{item: KasbonItem; isNew: boolean}> = [];
    const localKasbonById = new Map<string, KasbonItem>();

    for (const localKasbon of localSnapshot.kasbon ?? []) {
      const safeId = sanitizeSafeId(localKasbon.id);
      localKasbonById.set(safeId, localKasbon);
      if (issueKeys.has(`kasbon:${localKasbon.id}`)) continue;
      const cloudRaw = cloudKasbonMap.get(safeId);
      if (!cloudRaw) {
        kasbonToUpload.push({item: localKasbon, isNew: true});
      } else {
        const cloudUpdated =
          typeof cloudRaw.clientUpdatedAt === 'number' ? cloudRaw.clientUpdatedAt : 0;
        if (localKasbon.updatedAt > cloudUpdated) {
          kasbonToUpload.push({item: localKasbon, isNew: false});
        } else if (cloudUpdated > localKasbon.updatedAt) {
          const parsed = parseCloudKasbon(cloudRaw);
          if (parsed) kasbonToDownload.push(parsed);
        }
      }
    }

    for (const [cloudId, cloudRaw] of cloudKasbonMap.entries()) {
      if (!localKasbonById.has(cloudId)) {
        const parsed = parseCloudKasbon(cloudRaw);
        if (parsed) kasbonToDownload.push(parsed);
      }
    }

    const movementsToDownload: StockMovementItem[] = [];
    const movementsToUpload: StockMovementItem[] = [];
    const localMovementById = new Map<string, StockMovementItem>();

    for (const localMovement of localSnapshot.stockMovements ?? []) {
      const safeId = sanitizeSafeId(localMovement.id);
      localMovementById.set(safeId, localMovement);
      if (!includeOlderTx && localMovement.createdAt < txCutoffMs) continue;
      if (issueKeys.has(`stock_movement:${localMovement.id}`)) continue;
      if (!cloudMovementMap.has(safeId)) {
        movementsToUpload.push(localMovement);
      }
    }

    for (const [cloudId, cloudRaw] of cloudMovementMap.entries()) {
      if (!localMovementById.has(cloudId)) {
        const parsed = parseCloudStockMovement(cloudRaw);
        if (parsed) movementsToDownload.push(parsed);
      }
    }

    if (settingsToApplyLocally) {
      const freshLocalSettings = await loadStoreSettings();
      if (freshLocalSettings.updatedAt > latestLocalSettings.updatedAt) {
        settingsToApplyLocally = null;
      }
    }

    if (
      settingsToApplyLocally ||
      productsToDownload.length > 0 ||
      txToDownload.length > 0 ||
      suppliersToDownload.length > 0 ||
      movementsToDownload.length > 0 ||
      kasbonToDownload.length > 0
    ) {
      await mergeCloudSnapshotIntoLocal(
        settingsToApplyLocally,
        productsToDownload,
        txToDownload,
        suppliersToDownload,
        movementsToDownload,
        kasbonToDownload,
      );
    }

    if (productsToDeleteLocally.length > 0) {
      await deleteLocalProductsByIds(productsToDeleteLocally);
    }
    if (seenOnlyProductIds.length > 0) {
      await markLocalProductsCloudSeen(seenOnlyProductIds, syncStartedAt);
    }

    let uploadedProductsCount = 0;
    const uploadedProductIds: string[] = [];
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
        } else if (entry.patch && Object.keys(entry.patch).length > 0) {
          batch.update(ref, {
            ...entry.patch,
            clientUpdatedAt: payload.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
        uploadedProductsCount += chunk.length;
        for (const entry of chunk) {
          uploadedProductIds.push(entry.item.id);
        }
      } catch (error) {
        if (!isPermissionError(error) && isTransientAuthOrNetworkError(error)) {
          throw error;
        }
        // Fallback satu per satu agar satu produk bermasalah tidak menghalangi yang lain.
        for (const entry of chunk) {
          try {
            const upsertRes = await upsertProductDoc(
              uid,
              entry.item,
              entry.isNew ? undefined : (Object.keys(entry.patch ?? {}) as ProductEditableKey[]),
            );
            if (upsertRes.discardedAsDeleted) {
              const safeId = sanitizeSafeId(entry.item.id);
              clearPendingProductEditsFromOutbox(uid, entry.item.id, safeId);
              const labelName = upsertRes.deletedName || entry.item.nama || 'Produk';
              syncDiscardedLocalEdits.push({id: entry.item.id, nama: labelName});
              if (protectedIds.has(entry.item.id) || protectedIds.has(safeId)) {
                syncDeferredDeletedProducts.push({id: entry.item.id, nama: labelName});
              } else {
                await deleteLocalProductsByIds([entry.item.id]);
                productsToDeleteLocally.push(entry.item.id);
              }
              continue;
            }
            uploadedProductsCount += 1;
            uploadedProductIds.push(entry.item.id);
          } catch (itemErr) {
            if (isPermissionError(itemErr) && !isTransientAuthOrNetworkError(itemErr)) {
              const diag = buildSyncIssueDiagnostic(
                itemErr,
                'product',
                'Data produk ini belum berhasil dikirim. Periksa isi produk lalu coba ulang.',
              );
              recordSyncIssueOnce({
                key: `product:${entry.item.id}`,
                kind: 'product',
                itemId: entry.item.id,
                label: `Produk: ${entry.item.nama}`,
                reason: diag.reason,
                detailCode: diag.detailCode,
              });
            } else {
              throw itemErr;
            }
          }
        }
      }
    }

    if (uploadedProductIds.length > 0) {
      await markLocalProductsCloudSeen(uploadedProductIds, Date.now());
    }

    let uploadedTxCount = 0;
    for (let i = 0; i < txToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = txToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const validChunk: Array<{item: TransactionRecord; isNew: boolean}> = [];
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const payload = buildTransactionPayload(uid, entry.item);
        try {
          validateTransactionPayloadForCloud(entry.item, payload);
        } catch (validationError) {
          const diag = buildSyncIssueDiagnostic(
            validationError,
            'transaction',
            'Nota ini belum sesuai format cloud, sehingga belum bisa dikirim. Data lokal tetap aman.',
          );
          recordSyncIssueOnce({
            key: `transaction:${entry.item.id}`,
            kind: 'transaction',
            itemId: entry.item.id,
            label: `Nota: ${entry.item.id}`,
            reason: diag.reason,
            detailCode: diag.detailCode,
            txMeta: extractTxIssueMeta(entry.item),
          });
          continue;
        }
        validChunk.push(entry);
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
      if (validChunk.length === 0) continue;
      try {
        await runWithPermissionRetry(user, authRefreshGuard, () => batch.commit());
        uploadedTxCount += validChunk.length;
        for (const entry of validChunk) {
          dismissSyncIssueAlert(`transaction:${entry.item.id}`, uid);
        }
      } catch (error) {
        if (!isPermissionError(error) && isTransientAuthOrNetworkError(error)) {
          throw error;
        }
        for (const entry of validChunk) {
          try {
            await runWithPermissionRetry(user, authRefreshGuard, () =>
              upsertTransactionDoc(uid, entry.item),
            );
            uploadedTxCount += 1;
            dismissSyncIssueAlert(`transaction:${entry.item.id}`, uid);
          } catch (itemErr) {
            if (
              (isPermissionError(itemErr) || isCloudValidationError(itemErr)) &&
              !isTransientAuthOrNetworkError(itemErr)
            ) {
              const diag = buildSyncIssueDiagnostic(
                itemErr,
                'transaction',
                'Nota ini belum berhasil terkirim ke cloud. Data lokal tetap aman, silakan coba ulang.',
              );
              recordSyncIssueOnce({
                key: `transaction:${entry.item.id}`,
                kind: 'transaction',
                itemId: entry.item.id,
                label: `Nota: ${entry.item.id}`,
                reason: diag.reason,
                detailCode: diag.detailCode,
                txMeta: extractTxIssueMeta(entry.item),
              });
            } else {
              throw itemErr;
            }
          }
        }
      }
    }

    for (let i = 0; i < suppliersToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = suppliersToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const payload = buildSupplierPayload(uid, entry.item);
        const ref = doc(db, 'users', uid, 'suppliers', payload.id);
        if (entry.isNew) {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            nama: payload.nama,
            whatsapp: payload.whatsapp,
            alamat: payload.alamat,
            catatan: payload.catatan,
            clientUpdatedAt: payload.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        if (!isPermissionError(error) && isTransientAuthOrNetworkError(error)) {
          throw error;
        }
        for (const entry of chunk) {
          try {
            await upsertSupplierDoc(uid, entry.item);
          } catch (itemErr) {
            if (isPermissionError(itemErr) && !isTransientAuthOrNetworkError(itemErr)) {
              const diag = buildSyncIssueDiagnostic(
                itemErr,
                'supplier',
                'Data supplier belum berhasil dikirim. Silakan coba ulang.',
              );
              recordSyncIssueOnce({
                key: `supplier:${entry.item.id}`,
                kind: 'supplier',
                itemId: entry.item.id,
                label: `Supplier: ${entry.item.nama}`,
                reason: diag.reason,
                detailCode: diag.detailCode,
              });
            } else {
              throw itemErr;
            }
          }
        }
      }
    }

    for (let i = 0; i < kasbonToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = kasbonToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const payload = buildKasbonPayload(uid, entry.item);
        const ref = doc(db, 'users', uid, 'kasbon', payload.id);
        if (entry.isNew) {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            namaPelanggan: payload.namaPelanggan,
            whatsapp: payload.whatsapp,
            nominal: payload.nominal,
            totalDibayar: payload.totalDibayar,
            sisa: payload.sisa,
            status: payload.status,
            jatuhTempo: payload.jatuhTempo,
            catatan: payload.catatan,
            payments: payload.payments,
            clientUpdatedAt: payload.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        if (!isPermissionError(error) && isTransientAuthOrNetworkError(error)) {
          throw error;
        }
        for (const entry of chunk) {
          try {
            await upsertKasbonDoc(uid, entry.item);
          } catch (itemErr) {
            if (isPermissionError(itemErr) && !isTransientAuthOrNetworkError(itemErr)) {
              const diag = buildSyncIssueDiagnostic(
                itemErr,
                'kasbon',
                'Data kasbon belum berhasil dikirim. Silakan coba ulang.',
              );
              recordSyncIssueOnce({
                key: `kasbon:${entry.item.id}`,
                kind: 'kasbon',
                itemId: entry.item.id,
                label: `Kasbon: ${entry.item.namaPelanggan}`,
                reason: diag.reason,
                detailCode: diag.detailCode,
              });
            } else {
              throw itemErr;
            }
          }
        }
      }
    }

    for (let i = 0; i < movementsToUpload.length; i += CLOUD_WRITE_BATCH_CHUNK_SIZE) {
      const chunk = movementsToUpload.slice(i, i + CLOUD_WRITE_BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const payload = buildStockMovementPayload(uid, item);
        batch.set(doc(db, 'users', uid, 'stock_movements', payload.id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        if (!isPermissionError(error) && isTransientAuthOrNetworkError(error)) {
          throw error;
        }
        for (const item of chunk) {
          try {
            await createStockMovementDoc(uid, item);
          } catch (itemErr) {
            if (isPermissionError(itemErr) && !isTransientAuthOrNetworkError(itemErr)) {
              const diag = buildSyncIssueDiagnostic(
                itemErr,
                'stock_movement',
                'Catatan riwayat stok belum berhasil dikirim. Silakan coba ulang.',
              );
              recordSyncIssueOnce({
                key: `stock_movement:${item.id}`,
                kind: 'stock_movement',
                itemId: item.id,
                label: `Riwayat stok: ${item.productName}`,
                reason: diag.reason,
                detailCode: diag.detailCode,
              });
            } else {
              throw itemErr;
            }
          }
        }
      }
    }

    const syncedAt = syncStartedAt;
    setLastCloudSyncAt(syncedAt, uid);
    setLastDeltaSyncAt(syncedAt, uid);
    if (!productsReachedMaxPages) {
      saveProductDeltaCursorFromMaxServerMs(
        uid,
        extractMaxServerUpdatedAtMs(cloudProductMap),
        getProductDeltaCursor(uid),
      );
      setScopedTimestamp(LAST_PRODUCT_DELTA_SUCCESS_AT_PREFIX, syncedAt, uid);
    }
    if (maxTxServerUpdatedAtMs !== null) {
      setScopedTimestamp(LAST_TX_DELTA_STORAGE_PREFIX, maxTxServerUpdatedAtMs, uid);
    }
    markOnlineVerified();

    emitProductTombstoneEvent({
      discardedLocalEdits: syncDiscardedLocalEdits,
      deferredDeletedProducts: syncDeferredDeletedProducts,
      deletedLocalProductIds: productsToDeleteLocally,
    });

    return {
      syncedAt,
      uploadedProducts: uploadedProductsCount,
      downloadedProducts: productsToDownload.length,
      deletedLocalProducts: productsToDeleteLocally.length + flushDeletedIds.length,
      untrackedLegacyProducts: untrackedLegacyProductsCount,
      productsReadIncomplete: productsReachedMaxPages,
      discardedLocalEdits: [...flushDiscardedEdits, ...syncDiscardedLocalEdits],
      deferredDeletedProducts: [...flushDeferredDeletes, ...syncDeferredDeletedProducts],
      uploadedTransactions: uploadedTxCount,
      downloadedTransactions: txToDownload.length,
      updatedSettings: settingsToApplyLocally,
      partialIssuesCount: loadSyncIssueAlerts(uid).length,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

let activeRefreshCatalogPromise: Promise<RefreshCatalogSummary> | null = null;

export async function refreshCatalogFromCloud(
  options?: RefreshCatalogOptions,
): Promise<RefreshCatalogSummary> {
  if (activeRefreshCatalogPromise) return activeRefreshCatalogPromise;

  activeRefreshCatalogPromise = (async () => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
    }
    if (!user.emailVerified) {
      throw new Error('Email akun Google belum terverifikasi.');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk menyegarkan katalog.',
      );
    }

    const status = await ensureUserRootDocument(user);
    if (!status.hasCloudAccess) {
      throw new Error('Sinkronisasi cloud belum aktif untuk akun ini.');
    }

    if (activeSyncPromise) {
      await activeSyncPromise;
    }

    const uid = user.uid;
    let refreshDiscardedLocalEdits: DeletedCloudProductInfo[] = [];
    if (hasPendingCloudChanges(uid)) {
      const flushResult = await flushPendingCloudChanges();
      refreshDiscardedLocalEdits = flushResult.discardedLocalEdits ?? [];
      if (
        flushResult.hadFailures ||
        flushResult.quarantinedCount > 0 ||
        hasPendingCloudChanges(uid)
      ) {
        const detail = flushResult.lastError?.message
          ? ` (${flushResult.lastError.message})`
          : '';
        throw new Error(
          `Penyegaran katalog dibatalkan karena masih ada perubahan lokal yang belum berhasil dikirim${detail}. Pastikan koneksi stabil lalu coba lagi.`,
        );
      }
    }

    const syncedAt = Date.now();
    const {
      map: cloudProductMap,
      reachedMaxPages: productsReachedMaxPages,
    } = await listUserSubcollectionWithMeta(uid, 'products');
    const localCounts = await getDataCounts();
    const localCount = localCounts.productCount;

    if (productsReachedMaxPages) {
      return {
        beforeCount: localCount,
        afterCount: localCount,
        syncedAt,
        incompleteCloudRead: true,
        discardedLocalEdits: refreshDiscardedLocalEdits,
        warningMessage:
          'Peringatan: pembacaan produk dari cloud mencapai batas halaman maksimum sehingga hasilnya mungkin tidak lengkap. Katalog lokal tidak diubah dan tidak ada produk lokal yang dihapus.',
      };
    }

    const parsedProducts: ProductItem[] = [];
    let activeCloudProductCount = 0;
    for (const cloudRaw of cloudProductMap.values()) {
      if (isCloudDeletedProduct(cloudRaw)) continue;
      activeCloudProductCount += 1;
      const parsed = parseCloudProduct(cloudRaw, syncedAt);
      if (parsed) parsedProducts.push(parsed);
    }

    if (activeCloudProductCount > 0 && parsedProducts.length === 0) {
      throw new Error(
        'Data produk dari cloud tidak dapat dibaca. Katalog lokal tidak diubah.',
      );
    }

    if (hasPendingCloudChanges(uid)) {
      throw new Error(
        'Terdeteksi perubahan lokal baru saat mengunduh katalog. Silakan tekan Segarkan Katalog lagi.',
      );
    }

    if (options?.confirmReplace) {
      const confirmed = await options.confirmReplace({
        localCount,
        cloudCount: parsedProducts.length,
      });
      if (!confirmed) {
        return {
          beforeCount: localCount,
          afterCount: localCount,
          syncedAt,
          cancelled: true,
          discardedLocalEdits: refreshDiscardedLocalEdits,
        };
      }
    }

    if (hasPendingCloudChanges(uid)) {
      throw new Error(
        'Terdeteksi perubahan lokal baru saat konfirmasi berlangsung. Silakan tekan Segarkan Katalog lagi.',
      );
    }

    const {beforeCount, afterCount} = await replaceAllLocalProducts(parsedProducts);
    saveProductDeltaCursorFromMaxServerMs(
      uid,
      extractMaxServerUpdatedAtMs(cloudProductMap),
      null,
    );
    setScopedTimestamp(LAST_PRODUCT_DELTA_SUCCESS_AT_PREFIX, syncedAt, uid);
    markOnlineVerified();

    return {
      beforeCount,
      afterCount,
      syncedAt,
      discardedLocalEdits: refreshDiscardedLocalEdits,
    };
  })();

  try {
    return await activeRefreshCatalogPromise;
  } finally {
    activeRefreshCatalogPromise = null;
  }
}

export async function processLocalChangeForCloud(event: LocalChangeEvent): Promise<boolean> {
  const uid = getAuthenticatedUid();
  if (!uid) return false;

  // Data cloud aktif untuk Akun Reguler aktif, Akun Bisnis aktif, dan Developer
  let status = getTrialStatus();
  if (!status.hasCloudAccess && typeof navigator !== 'undefined' && navigator.onLine && auth.currentUser) {
    try {
      status = await ensureUserRootDocument(auth.currentUser);
    } catch {
      status = getTrialStatus();
    }
  }
  if (!status.hasCloudAccess) {
    return false;
  }

  enqueueLocalEvent(event);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  try {
    const flushResult = await flushPendingCloudChanges();
    return !flushResult.hadFailures && flushResult.quarantinedCount === 0;
  } catch {
    // Tetap simpan dalam antrean outbox untuk dicoba ulang saat koneksi stabil
    return false;
  }
}

export async function enqueueMigratedDemoDataForCloud(
  migrated: {
    appliedSettings: StoreSettings | null;
    migratedProducts: ProductItem[];
    migratedTransactions: TransactionRecord[];
    migratedSuppliers: SupplierItem[];
    migratedMovements: StockMovementItem[];
  },
): Promise<void> {
  const uid = getAuthenticatedUid();
  if (!uid) return;
  const ob = readOutbox(uid);
  if (migrated.appliedSettings) {
    ob.settingsDirty = true;
  }
  for (const p of migrated.migratedProducts) {
    ob.deleteProductIds = ob.deleteProductIds.filter((d) => d !== p.id);
    if (!ob.upsertProductIds.includes(p.id)) ob.upsertProductIds.push(p.id);
  }
  for (const tx of migrated.migratedTransactions) {
    if (!ob.upsertTransactionIds.includes(tx.id)) ob.upsertTransactionIds.push(tx.id);
  }
  for (const s of migrated.migratedSuppliers) {
    ob.deleteSupplierIds = ob.deleteSupplierIds.filter((d) => d !== s.id);
    if (!ob.upsertSupplierIds.includes(s.id)) ob.upsertSupplierIds.push(s.id);
  }
  for (const m of migrated.migratedMovements) {
    if (!ob.upsertStockMovementIds.includes(m.id)) ob.upsertStockMovementIds.push(m.id);
  }
  writeOutbox(ob, uid);
}

export async function pushStoreSettingsToCloudNow(): Promise<{
  synced: boolean;
  pending: boolean;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {synced: false, pending: false};
  }

  let status = getTrialStatus();
  if (!status.hasCloudAccess && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      status = await ensureUserRootDocument(user);
    } catch {
      status = getTrialStatus();
    }
  }
  if (!status.hasCloudAccess) {
    return {synced: false, pending: false};
  }

  enqueueLocalEvent({type: 'settings', settings: await loadStoreSettings()});

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {synced: false, pending: true};
  }

  try {
    await flushPendingCloudChanges();
    const stillSettingsDirty = readOutbox(user.uid).settingsDirty;
    return {
      synced: !stillSettingsDirty,
      pending: hasPendingCloudChanges(user.uid),
      ...(stillSettingsDirty ? {error: 'Perubahan belum sempat terkirim ke cloud.'} : {}),
    };
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message.trim()
        : 'Gagal menyinkronkan profil usaha ke cloud.';
    return {synced: false, pending: true, error: message};
  }
}

async function listCloudStaffDelta(
  ownerUid: string,
  sinceMs: number,
): Promise<StaffMemberRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) return [];
  const path = `users/${ownerUid}/staff`;
  try {
    const q = query(
      collection(db, 'users', ownerUid, 'staff'),
      where('clientUpdatedAt', '>', sinceMs),
      orderBy('clientUpdatedAt'),
      limit(MAX_BUSINESS_STAFF),
    );
    const snap = await getDocs(q);
    recordEstimatedFirestoreReads(Math.max(1, snap.docs.length), ownerUid);
    const list: StaffMemberRecord[] = [];
    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      if (
        typeof d.id === 'string' &&
        typeof d.username === 'string' &&
        typeof d.displayName === 'string' &&
        typeof d.pinHash === 'string' &&
        typeof d.pinSalt === 'string'
      ) {
        list.push({
          id: d.id,
          ownerId: ownerUid,
          username: d.username,
          displayName: d.displayName,
          pinHash: d.pinHash,
          pinSalt: d.pinSalt,
          isActive: Boolean(d.isActive),
          clientCreatedAt: typeof d.clientCreatedAt === 'number' ? d.clientCreatedAt : Date.now(),
          clientUpdatedAt: typeof d.clientUpdatedAt === 'number' ? d.clientUpdatedAt : Date.now(),
        });
      }
    }
    return list;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function listCloudStaff(ownerUid: string): Promise<StaffMemberRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) return [];
  const path = `users/${ownerUid}/staff`;
  try {
    const q = query(collection(db, 'users', ownerUid, 'staff'), limit(MAX_BUSINESS_STAFF));
    const snap = await getDocs(q);
    recordEstimatedFirestoreReads(Math.max(1, snap.docs.length), ownerUid);
    const list: StaffMemberRecord[] = [];
    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      if (
        typeof d.id === 'string' &&
        typeof d.username === 'string' &&
        typeof d.displayName === 'string' &&
        typeof d.pinHash === 'string' &&
        typeof d.pinSalt === 'string'
      ) {
        list.push({
          id: d.id,
          ownerId: ownerUid,
          username: d.username,
          displayName: d.displayName,
          pinHash: d.pinHash,
          pinSalt: d.pinSalt,
          isActive: Boolean(d.isActive),
          clientCreatedAt: typeof d.clientCreatedAt === 'number' ? d.clientCreatedAt : Date.now(),
          clientUpdatedAt: typeof d.clientUpdatedAt === 'number' ? d.clientUpdatedAt : Date.now(),
        });
      }
    }
    list.sort((a, b) => a.clientCreatedAt - b.clientCreatedAt);
    saveCachedStaffList(ownerUid, list);
    setScopedTimestamp(LAST_STAFF_DELTA_STORAGE_PREFIX, Date.now(), ownerUid);
    return list;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

async function syncStaffCountToUserDoc(ownerUid: string, nextCount: number): Promise<void> {
  const status = getTrialStatus();
  const maxAllowed = status.maxStaffCount > 0 ? status.maxStaffCount : MAX_BUSINESS_STAFF;
  const clamped = Math.max(0, Math.min(maxAllowed, Math.trunc(nextCount)));
  try {
    await updateDoc(doc(db, 'users', ownerUid), {
      staff_count: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking counter update
  }
}

export async function upsertCloudStaff(
  ownerUid: string,
  staff: StaffMemberRecord,
  isNew: boolean,
  totalStaffCount: number,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) {
    throw new Error('Silakan masuk sebagai Owner Akun Reguler atau Bisnis terlebih dahulu.');
  }
  const safeId = sanitizeSafeId(staff.id);
  const path = `users/${ownerUid}/staff/${safeId}`;
  const ref = doc(db, 'users', ownerUid, 'staff', safeId);
  const cleanUsername = staff.username
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
  const cleanDisplayName = staff.displayName.trim().slice(0, 60) || 'Kasir';

  try {
    if (isNew) {
      await setDoc(ref, {
        id: safeId,
        ownerId: ownerUid,
        username: cleanUsername,
        displayName: cleanDisplayName,
        pinHash: staff.pinHash,
        pinSalt: staff.pinSalt,
        isActive: Boolean(staff.isActive),
        clientCreatedAt: Math.max(0, Math.round(staff.clientCreatedAt)),
        clientUpdatedAt: Math.max(0, Math.round(staff.clientUpdatedAt)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        username: cleanUsername,
        displayName: cleanDisplayName,
        pinHash: staff.pinHash,
        pinSalt: staff.pinSalt,
        isActive: Boolean(staff.isActive),
        clientUpdatedAt: Math.max(0, Math.round(staff.clientUpdatedAt)),
        updatedAt: serverTimestamp(),
      });
    }
    await syncStaffCountToUserDoc(ownerUid, totalStaffCount);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function deleteCloudStaff(
  ownerUid: string,
  staffId: string,
  remainingCount: number,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) {
    throw new Error('Silakan masuk sebagai Owner Akun Bisnis terlebih dahulu.');
  }
  const safeId = sanitizeSafeId(staffId);
  const path = `users/${ownerUid}/staff/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'staff', safeId));
    await syncStaffCountToUserDoc(ownerUid, remainingCount);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function checkIsAdmin(uid: string | null | undefined): Promise<boolean> {
  if (!uid) {
    setDeveloperAccessCached(false);
    return false;
  }
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) {
    setDeveloperAccessCached(false);
    return false;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    recordEstimatedFirestoreReads(1, uid);
    const allowed = snap.exists();
    setDeveloperAccessCached(allowed);
    return allowed;
  } catch (error) {
    if (isPermissionError(error)) {
      setDeveloperAccessCached(false);
      return false;
    }
    return isDeveloperCached();
  }
}

export type OwnerSecuritySyncReason =
  | 'ok'
  | 'unauthenticated'
  | 'offline'
  | 'subscription_inactive'
  | 'error';

export interface OwnerSecuritySyncResult {
  synced: boolean;
  downloadedPin: boolean;
  downloadedRecovery: boolean;
  uploaded: boolean;
  cloudHasPin?: boolean;
  cloudHasRecovery?: boolean;
  reason?: OwnerSecuritySyncReason;
  subscriptionInactive?: boolean;
  error?: string;
}

function isValidHashStr(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 32 && val.length <= 128;
}

function isValidSaltStr(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 16 && val.length <= 64;
}

function clampPinLen(val: unknown): number {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 4 && val <= 6) {
    return val;
  }
  return 6;
}

export async function syncOwnerSecurityWithCloud(
  ownerUid: string,
): Promise<OwnerSecuritySyncResult> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) {
    return {
      synced: false,
      downloadedPin: false,
      downloadedRecovery: false,
      uploaded: false,
      reason: 'unauthenticated',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      synced: false,
      downloadedPin: false,
      downloadedRecovery: false,
      uploaded: false,
      reason: 'offline',
      error: 'Koneksi internet dibutuhkan.',
    };
  }

  let status = getTrialStatus();
  if (!status.hasCloudAccess) {
    try {
      status = await ensureUserRootDocument(user);
    } catch (error) {
      return {
        synced: false,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: false,
        reason: 'error',
        error: error instanceof Error ? error.message : 'Gagal memeriksa status akun di cloud.',
      };
    }
  }
  if (!status.hasCloudAccess) {
    return {
      synced: false,
      downloadedPin: false,
      downloadedRecovery: false,
      uploaded: false,
      reason: 'subscription_inactive',
      subscriptionInactive: true,
      error: 'Langganan tidak aktif. Perpanjang atau hubungi admin.',
    };
  }

  const ref = doc(db, 'users', ownerUid, 'owner_security', 'config');

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, ownerUid);
  } catch (error) {
    if (isPermissionError(error)) {
      try {
        await ensureUserRootDocument(user);
      } catch {
        // ignore secondary check failure
      }
      return {
        synced: false,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: false,
        reason: 'subscription_inactive',
        subscriptionInactive: true,
        error: 'Langganan tidak aktif. Perpanjang atau hubungi admin.',
      };
    }
    return {
      synced: false,
      downloadedPin: false,
      downloadedRecovery: false,
      uploaded: false,
      reason: 'error',
      error: error instanceof Error ? error.message : 'Gagal membaca keamanan Owner dari cloud.',
    };
  }

  const localPin = loadOwnerPinRecord(ownerUid);
  const localRec = loadOwnerRecoveryRecord(ownerUid);

  if (!snap.exists()) {
    if (!localPin && !localRec) {
      clearOwnerSecurityDirty(ownerUid);
      return {
        synced: true,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: false,
        cloudHasPin: false,
        cloudHasRecovery: false,
        reason: 'ok',
      };
    }
    const payload = {
      ownerId: ownerUid,
      pinHash: localPin ? localPin.pinHash : null,
      pinSalt: localPin ? localPin.pinSalt : null,
      pinLength: localPin ? clampPinLen(localPin.pinLength) : null,
      pinUpdatedAt: localPin ? Math.max(0, Math.round(localPin.updatedAt)) : 0,
      recoveryHash: localRec ? localRec.keyHash : null,
      recoverySalt: localRec ? localRec.keySalt : null,
      recoveryUpdatedAt: localRec ? Math.max(0, Math.round(localRec.updatedAt)) : 0,
      allowPinSetup: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(ref, payload);
      setOwnerPinSetupAllowed(ownerUid, false);
      clearOwnerSecurityDirty(ownerUid);
      return {
        synced: true,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: true,
        cloudHasPin: Boolean(localPin),
        cloudHasRecovery: Boolean(localRec),
        reason: 'ok',
      };
    } catch (error) {
      if (isPermissionError(error)) {
        try {
          await ensureUserRootDocument(user);
        } catch {
          // ignore secondary check failure
        }
        return {
          synced: false,
          downloadedPin: false,
          downloadedRecovery: false,
          uploaded: false,
          reason: 'subscription_inactive',
          subscriptionInactive: true,
          error: 'Langganan tidak aktif. Perpanjang atau hubungi admin.',
        };
      }
      return {
        synced: false,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: false,
        reason: 'error',
        error: error instanceof Error ? error.message : 'Gagal menyimpan keamanan Owner ke cloud.',
      };
    }
  }

  const data = snap.data() as Record<string, unknown>;
  const cloudHasPin = isValidHashStr(data.pinHash) && isValidSaltStr(data.pinSalt);
  const cloudPinUpdatedAt =
    typeof data.pinUpdatedAt === 'number' && Number.isFinite(data.pinUpdatedAt)
      ? Math.max(0, Math.round(data.pinUpdatedAt))
      : 0;
  const cloudPinLength = clampPinLen(data.pinLength);

  const cloudHasRec = isValidHashStr(data.recoveryHash) && isValidSaltStr(data.recoverySalt);
  const cloudRecUpdatedAt =
    typeof data.recoveryUpdatedAt === 'number' && Number.isFinite(data.recoveryUpdatedAt)
      ? Math.max(0, Math.round(data.recoveryUpdatedAt))
      : 0;
  const cloudAllowPinSetup = data.allowPinSetup === true;

  // Kasus reset darurat oleh admin: hapus PIN & Kode Pemulihan lokal lama dan buka form buat PIN baru.
  if (cloudAllowPinSetup && !cloudHasPin && !cloudHasRec) {
    const localPinIsNewer = Boolean(localPin && localPin.updatedAt > cloudPinUpdatedAt);
    const localRecIsNewer = Boolean(localRec && localRec.updatedAt > cloudRecUpdatedAt);
    if (!localPinIsNewer && !localRecIsNewer) {
      const hadLocal = Boolean(localPin || localRec);
      clearLocalOwnerSecurity(ownerUid);
      setOwnerPinSetupAllowed(ownerUid, true);
      return {
        synced: true,
        downloadedPin: hadLocal || Boolean(cloudAllowPinSetup),
        downloadedRecovery: hadLocal,
        uploaded: false,
        cloudHasPin: false,
        cloudHasRecovery: false,
      };
    }
  }

  let nextPinHash = cloudHasPin ? (data.pinHash as string) : null;
  let nextPinSalt = cloudHasPin ? (data.pinSalt as string) : null;
  let nextPinLength: number | null = cloudHasPin ? cloudPinLength : null;
  let nextPinUpdatedAt = cloudHasPin ? cloudPinUpdatedAt : 0;

  let nextRecHash = cloudHasRec ? (data.recoveryHash as string) : null;
  let nextRecSalt = cloudHasRec ? (data.recoverySalt as string) : null;
  let nextRecUpdatedAt = cloudHasRec ? cloudRecUpdatedAt : 0;

  let downloadedPin = false;
  let downloadedRecovery = false;
  let needsUpload = false;

  // Aturan konflik: never wipe cloud from empty local; jika keduanya ada, updatedAt terbaru menang.
  if (cloudHasPin && (!localPin || cloudPinUpdatedAt > localPin.updatedAt)) {
    applyCloudOwnerPinRecord(ownerUid, {
      pinHash: data.pinHash as string,
      pinSalt: data.pinSalt as string,
      pinLength: cloudPinLength,
      updatedAt: cloudPinUpdatedAt || Date.now(),
    });
    setOwnerPinSetupAllowed(ownerUid, false);
    downloadedPin = true;
  } else if (localPin && (!cloudHasPin || localPin.updatedAt > cloudPinUpdatedAt)) {
    nextPinHash = localPin.pinHash;
    nextPinSalt = localPin.pinSalt;
    nextPinLength = clampPinLen(localPin.pinLength);
    nextPinUpdatedAt = Math.max(0, Math.round(localPin.updatedAt));
    needsUpload = true;
  }

  if (cloudHasRec && (!localRec || cloudRecUpdatedAt > localRec.updatedAt)) {
    applyCloudOwnerRecoveryRecord(ownerUid, {
      keyHash: data.recoveryHash as string,
      keySalt: data.recoverySalt as string,
      updatedAt: cloudRecUpdatedAt || Date.now(),
    });
    downloadedRecovery = true;
  } else if (localRec && (!cloudHasRec || localRec.updatedAt > cloudRecUpdatedAt)) {
    nextRecHash = localRec.keyHash;
    nextRecSalt = localRec.keySalt;
    nextRecUpdatedAt = Math.max(0, Math.round(localRec.updatedAt));
    needsUpload = true;
  }

  if (needsUpload) {
    try {
      await updateDoc(ref, {
        pinHash: nextPinHash,
        pinSalt: nextPinSalt,
        pinLength: nextPinLength,
        pinUpdatedAt: nextPinUpdatedAt,
        recoveryHash: nextRecHash,
        recoverySalt: nextRecSalt,
        recoveryUpdatedAt: nextRecUpdatedAt,
        allowPinSetup: false,
        updatedAt: serverTimestamp(),
      });
      setOwnerPinSetupAllowed(ownerUid, false);
      clearOwnerSecurityDirty(ownerUid);
      return {
        synced: true,
        downloadedPin,
        downloadedRecovery,
        uploaded: true,
        cloudHasPin: Boolean(nextPinHash && nextPinSalt),
        cloudHasRecovery: Boolean(nextRecHash && nextRecSalt),
      };
    } catch (error) {
      if (isPermissionError(error)) {
        try {
          await ensureUserRootDocument(user);
        } catch {
          // ignore secondary check failure
        }
        return {
          synced: false,
          downloadedPin,
          downloadedRecovery,
          uploaded: false,
          cloudHasPin,
          cloudHasRecovery: cloudHasRec,
          reason: 'subscription_inactive',
          subscriptionInactive: true,
          error: 'Langganan tidak aktif. Perpanjang atau hubungi admin.',
        };
      }
      return {
        synced: false,
        downloadedPin,
        downloadedRecovery,
        uploaded: false,
        cloudHasPin,
        cloudHasRecovery: cloudHasRec,
        reason: 'error',
        error: error instanceof Error ? error.message : 'Gagal menyinkronkan keamanan Owner ke cloud.',
      };
    }
  }

  if (cloudHasPin) {
    setOwnerPinSetupAllowed(ownerUid, false);
  }
  clearOwnerSecurityDirty(ownerUid);
  return {
    synced: true,
    downloadedPin,
    downloadedRecovery,
    uploaded: false,
    cloudHasPin,
    cloudHasRecovery: cloudHasRec,
    reason: 'ok',
  };
}

export async function resetOwnerSecurityAsAdmin(targetUid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Silakan masuk sebagai admin terlebih dahulu.');
  }
  const safeUid = sanitizeSafeId(targetUid);
  const path = `users/${safeUid}/owner_security/config`;
  const ref = doc(db, 'users', safeUid, 'owner_security', 'config');
  const nowMs = Date.now();
  const resetFields = {
    pinHash: null,
    pinSalt: null,
    pinLength: null,
    pinUpdatedAt: nowMs,
    recoveryHash: null,
    recoverySalt: null,
    recoveryUpdatedAt: nowMs,
    allowPinSetup: true,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, resetFields);
  } catch (error) {
    const code = (error as {code?: string})?.code;
    if (code === 'not-found') {
      try {
        await setDoc(ref, {
          ownerId: safeUid,
          ...resetFields,
          createdAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        if (isPermissionError(createErr)) {
          handleFirestoreError(createErr, OperationType.CREATE, path);
        }
        throw createErr;
      }
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export const REGULAR_TRANSFER_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export type RegularDeviceSlot = 'primary' | 'secondary';

export type RegularDeviceCheckResult =
  | {status: 'unlimited'}
  | {status: 'not_applicable'}
  | {status: 'allowed'; slot: RegularDeviceSlot}
  | {status: 'offline_unverified'}
  | {
      status: 'blocked_other_device';
      boundDeviceLabel: string;
      boundAtMs: number | null;
      secondaryDeviceLabel: string | null;
      secondaryBoundAtMs: number | null;
      lastTransferAtMs: number | null;
      nextTransferAtMs: number | null;
      canTransfer: boolean;
      transferCount: number;
    }
  | {status: 'error'; error: string};

function readFirestoreTimestampMs(val: unknown): number | null {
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

export async function checkRegularDeviceBinding(
  ownerUid: string,
): Promise<RegularDeviceCheckResult> {
  const status = getTrialStatus();
  // Akun Bisnis aktif dan Admin/Developer tidak dibatasi jumlah perangkat.
  if (status.isBusinessActive || status.hasFullAccess || status.isDeveloper) {
    return {status: 'unlimited'};
  }
  // Akun Gratis (offline lokal) tidak memakai device_binding cloud.
  if (!status.isRegularActive) {
    return {status: 'not_applicable'};
  }

  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) {
    return {status: 'not_applicable'};
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return isRegularBindingCachedOk(ownerUid)
      ? {status: 'allowed', slot: 'primary'}
      : {status: 'offline_unverified'};
  }

  const deviceId = getOrCreateDeviceId();
  const deviceLabel = getCurrentDeviceLabel();
  const path = `users/${ownerUid}/device_binding/reguler`;
  const ref = doc(db, 'users', ownerUid, 'device_binding', 'reguler');

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, ownerUid);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    if (isRegularBindingCachedOk(ownerUid)) {
      return {status: 'allowed', slot: 'primary'};
    }
    return {
      status: 'error',
      error: error instanceof Error ? error.message : 'Gagal memeriksa perangkat aktif.',
    };
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ownerId: ownerUid,
        activeDeviceId: deviceId,
        activeDeviceLabel: deviceLabel,
        transferCount: 0,
        boundAt: serverTimestamp(),
        lastTransferAt: null,
        updatedAt: serverTimestamp(),
      });
      cacheRegularBindingOk(ownerUid);
      return {status: 'allowed', slot: 'primary'};
    } catch (error) {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return {
        status: 'error',
        error: error instanceof Error ? error.message : 'Gagal mendaftarkan perangkat ini.',
      };
    }
  }

  const data = snap.data() as Record<string, unknown>;
  const boundId = typeof data.activeDeviceId === 'string' ? data.activeDeviceId : '';
  const secondaryId =
    typeof data.secondaryDeviceId === 'string' && data.secondaryDeviceId.trim()
      ? data.secondaryDeviceId.trim()
      : null;

  if (boundId === deviceId) {
    cacheRegularBindingOk(ownerUid);
    return {status: 'allowed', slot: 'primary'};
  }

  if (secondaryId === deviceId) {
    cacheRegularBindingOk(ownerUid);
    return {status: 'allowed', slot: 'secondary'};
  }

  // Slot 2 masih kosong → daftarkan perangkat kedua secara otomatis tanpa cooldown
  if (!secondaryId) {
    try {
      await updateDoc(ref, {
        secondaryDeviceId: deviceId,
        secondaryDeviceLabel: deviceLabel,
        secondaryBoundAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cacheRegularBindingOk(ownerUid);
      return {status: 'allowed', slot: 'secondary'};
    } catch (error) {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return {
        status: 'error',
        error: error instanceof Error ? error.message : 'Gagal mendaftarkan perangkat kedua.',
      };
    }
  }

  // Kedua slot sudah terisi oleh perangkat lain
  clearRegularBindingCache(ownerUid);
  const boundDeviceLabel =
    typeof data.activeDeviceLabel === 'string' && data.activeDeviceLabel.trim()
      ? data.activeDeviceLabel.trim()
      : 'Perangkat 1';
  const secondaryDeviceLabel =
    typeof data.secondaryDeviceLabel === 'string' && data.secondaryDeviceLabel.trim()
      ? data.secondaryDeviceLabel.trim()
      : 'Perangkat 2';
  const boundAtMs = readFirestoreTimestampMs(data.boundAt);
  const secondaryBoundAtMs = readFirestoreTimestampMs(data.secondaryBoundAt);
  const lastTransferAtMs = readFirestoreTimestampMs(data.lastTransferAt);
  const transferCount =
    typeof data.transferCount === 'number' && Number.isFinite(data.transferCount)
      ? Math.max(0, Math.floor(data.transferCount))
      : 0;
  const nextTransferAtMs =
    lastTransferAtMs !== null ? lastTransferAtMs + REGULAR_TRANSFER_COOLDOWN_MS : null;
  const canTransfer = nextTransferAtMs === null || Date.now() >= nextTransferAtMs;

  return {
    status: 'blocked_other_device',
    boundDeviceLabel,
    boundAtMs,
    secondaryDeviceLabel,
    secondaryBoundAtMs,
    lastTransferAtMs,
    nextTransferAtMs,
    canTransfer,
    transferCount,
  };
}

export async function transferRegularDeviceBinding(
  ownerUid: string,
  slot: RegularDeviceSlot = 'primary',
): Promise<{ok: boolean; error?: string}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== ownerUid) {
    return {ok: false, error: 'Silakan masuk dengan akun Google terlebih dahulu.'};
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Hubungkan internet untuk memindahkan lisensi ke perangkat ini.'};
  }

  const path = `users/${ownerUid}/device_binding/reguler`;
  const ref = doc(db, 'users', ownerUid, 'device_binding', 'reguler');
  const deviceId = getOrCreateDeviceId();
  const deviceLabel = getCurrentDeviceLabel();

  let snap;
  try {
    snap = await getDoc(ref);
    recordEstimatedFirestoreReads(1, ownerUid);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Gagal membaca status perangkat aktif.',
    };
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ownerId: ownerUid,
        activeDeviceId: deviceId,
        activeDeviceLabel: deviceLabel,
        transferCount: 0,
        boundAt: serverTimestamp(),
        lastTransferAt: null,
        updatedAt: serverTimestamp(),
      });
      cacheRegularBindingOk(ownerUid);
      return {ok: true};
    } catch (error) {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Gagal mengaktifkan perangkat ini.',
      };
    }
  }

  const data = snap.data() as Record<string, unknown>;
  const boundId = typeof data.activeDeviceId === 'string' ? data.activeDeviceId : '';
  const secondaryId =
    typeof data.secondaryDeviceId === 'string' && data.secondaryDeviceId.trim()
      ? data.secondaryDeviceId.trim()
      : null;

  if (boundId === deviceId || secondaryId === deviceId) {
    cacheRegularBindingOk(ownerUid);
    return {ok: true};
  }

  // Jika Slot 2 masih kosong, langsung isi tanpa memakan kuota pindah
  if (!secondaryId) {
    try {
      await updateDoc(ref, {
        secondaryDeviceId: deviceId,
        secondaryDeviceLabel: deviceLabel,
        secondaryBoundAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cacheRegularBindingOk(ownerUid);
      return {ok: true};
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Gagal mendaftarkan perangkat kedua.',
      };
    }
  }

  const currentCount =
    typeof data.transferCount === 'number' && Number.isFinite(data.transferCount)
      ? Math.max(0, Math.floor(data.transferCount))
      : 0;

  try {
    if (slot === 'secondary') {
      await updateDoc(ref, {
        secondaryDeviceId: deviceId,
        secondaryDeviceLabel: deviceLabel,
        secondaryBoundAt: serverTimestamp(),
        transferCount: currentCount + 1,
        lastTransferAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        activeDeviceId: deviceId,
        activeDeviceLabel: deviceLabel,
        transferCount: currentCount + 1,
        lastTransferAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    cacheRegularBindingOk(ownerUid);
    return {ok: true};
  } catch (error) {
    if (isPermissionError(error)) {
      return {
        ok: false,
        error:
          'Pemindahan perangkat belum dapat dilakukan. Batas ganti perangkat Akun Reguler adalah 1 kali setiap 30 hari.',
      };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Gagal memindahkan perangkat.',
    };
  }
}

export async function syncBusinessTypeToUserDoc(jenisUsaha: BusinessType): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const safeType = normalizeBusinessType(jenisUsaha);
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      business_type: safeType,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}


