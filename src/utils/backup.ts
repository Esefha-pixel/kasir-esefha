import {
  DEFAULT_STORE_SETTINGS,
  type AllDatabaseSnapshot,
  type CustomerRecord,
  type KasbonItem,
  type KasbonPayment,
  type PaymentMethod,
  type ProductItem,
  type ProductType,
  type ShiftRecord,
  type StockMovementItem,
  type StockMovementType,
  type StoreSettings,
  type SupplierItem,
  type TransactionLineItem,
  type TransactionRecord,
} from '../db/indexedDb';
import {THEMES, type ThemeId} from '../themes';
import {
  loadReceiptSettings,
  normalizeReceiptSettings,
  type ReceiptSettings,
} from './receiptSettings';
import {
  loadDisplayStylePreference,
  normalizeDisplayStylePreference,
  type DisplayStylePreference,
} from './displayPreferences';

export const BACKUP_APP_ID = 'kasir-esefha';
export const BACKUP_SCHEMA_VERSION = 1;
export const DEMO_BACKUP_OWNER_UID = 'demo-local-only';
const BACKUP_INTEGRITY_DOMAIN = 'mejanota-backup-integrity-v1';

export type BackupImportMode = 'replace' | 'append_products';

export interface BackupAccountOwner {
  uid: string;
  email?: string | null;
}

export interface KasirBackupFile {
  app: typeof BACKUP_APP_ID;
  version: number;
  exportedAt: number;
  ownerUid?: string;
  restrictedEmail?: string;
  importMode?: BackupImportMode;
  integrity?: string;
  data: AllDatabaseSnapshot;
  receiptSettings?: ReceiptSettings;
  displayStyle?: DisplayStylePreference;
}

export interface ValidatedBackupPreview {
  version: number;
  exportedAt: number | null;
  ownerUid: string | null;
  restrictedEmail: string | null;
  importMode: BackupImportMode;
  hasIntegrity: boolean;
  namaUsaha: string;
  productCount: number;
  transactionCount: number;
  supplierCount?: number;
  snapshot: AllDatabaseSnapshot;
  receiptSettings: ReceiptSettings | null;
  displayStyle: DisplayStylePreference | null;
}

const VALID_THEME_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));
const VALID_PRODUCT_TYPES = new Set<ProductType>(['produk', 'jasa']);
const VALID_PAYMENT_METHODS = new Set<PaymentMethod>(['tunai', 'transfer', 'qris']);
const VALID_STOCK_MOVEMENT_TYPES = new Set<StockMovementType>([
  'masuk',
  'opname',
  'rusak',
  'retur',
  'penjualan',
  'batal_penjualan',
]);

async function computeSha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback non-empty deterministic digest for environments without SubtleCrypto
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function buildIntegrityCanonicalString(params: {
  app: string;
  version: number;
  importMode: BackupImportMode;
  ownerUid: string;
  restrictedEmail: string;
  data: unknown;
}): string {
  return JSON.stringify({
    domain: BACKUP_INTEGRITY_DOMAIN,
    app: params.app,
    version: params.version,
    importMode: params.importMode,
    ownerUid: params.ownerUid,
    restrictedEmail: params.restrictedEmail,
    data: params.data,
  });
}

export function buildBackupPayload(
  snapshot: AllDatabaseSnapshot,
  receiptSettings: ReceiptSettings = loadReceiptSettings(),
  displayStyle: DisplayStylePreference = loadDisplayStylePreference(),
  accountOwner?: BackupAccountOwner | null,
): KasirBackupFile {
  const cleanUid = accountOwner?.uid?.trim() || DEMO_BACKUP_OWNER_UID;
  const cleanEmail = accountOwner?.email?.trim().toLowerCase() || '';
  const payload: KasirBackupFile = {
    app: BACKUP_APP_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    ownerUid: cleanUid,
    importMode: 'replace',
    data: snapshot,
    receiptSettings: normalizeReceiptSettings(receiptSettings),
    displayStyle: normalizeDisplayStylePreference(displayStyle),
  };
  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    payload.restrictedEmail = cleanEmail;
  }
  return payload;
}

export async function buildSignedBackupPayload(
  snapshot: AllDatabaseSnapshot,
  receiptSettings: ReceiptSettings = loadReceiptSettings(),
  displayStyle: DisplayStylePreference = loadDisplayStylePreference(),
  accountOwner?: BackupAccountOwner | null,
): Promise<KasirBackupFile> {
  const payload = buildBackupPayload(snapshot, receiptSettings, displayStyle, accountOwner);
  const canonical = buildIntegrityCanonicalString({
    app: payload.app,
    version: payload.version,
    importMode: payload.importMode ?? 'replace',
    ownerUid: payload.ownerUid ?? '',
    restrictedEmail: payload.restrictedEmail ?? '',
    data: payload.data,
  });
  payload.integrity = await computeSha256Hex(canonical);
  return payload;
}

export async function verifyBackupIntegrity(rawText: string): Promise<boolean> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return false;
  }
  if (!isRecord(parsed)) return false;
  if (typeof parsed.integrity !== 'string' || !parsed.integrity.trim()) {
    return false;
  }
  const importMode: BackupImportMode =
    parsed.importMode === 'append_products' ? 'append_products' : 'replace';
  const ownerUid = typeof parsed.ownerUid === 'string' ? parsed.ownerUid.trim() : '';
  const restrictedEmail =
    typeof parsed.restrictedEmail === 'string'
      ? parsed.restrictedEmail.trim().toLowerCase()
      : '';
  const canonical = buildIntegrityCanonicalString({
    app: typeof parsed.app === 'string' ? parsed.app : '',
    version: typeof parsed.version === 'number' ? parsed.version : 0,
    importMode,
    ownerUid,
    restrictedEmail,
    data: parsed.data,
  });
  const expected = await computeSha256Hex(canonical);
  return parsed.integrity.trim() === expected;
}

export function checkBackupRestoreAuthorization(
  preview: Pick<
    ValidatedBackupPreview,
    'importMode' | 'ownerUid' | 'restrictedEmail' | 'hasIntegrity'
  >,
  user: {uid: string; email?: string | null; emailVerified?: boolean} | null,
): {allowed: true} | {allowed: false; reason: string} {
  const userUid = user?.uid?.trim() ?? '';
  const userEmail = (user?.email ?? '').trim().toLowerCase();
  const isVerifiedEmail = Boolean(user && user.emailVerified && userEmail);

  // Khusus file impor produk tambahan yang dikunci ke email tertentu
  if (preview.importMode === 'append_products') {
    if (!preview.restrictedEmail) {
      return {
        allowed: false,
        reason: 'File impor produk ini tidak memiliki kunci akun tujuan.',
      };
    }
    if (!isVerifiedEmail || userEmail !== preview.restrictedEmail) {
      return {
        allowed: false,
        reason: `File ini dikunci khusus untuk akun ${preview.restrictedEmail}. Masuk dengan akun Google tersebut terlebih dahulu untuk mengimpor.`,
      };
    }
    if (preview.ownerUid && preview.ownerUid !== userUid) {
      return {
        allowed: false,
        reason: 'File impor ini tidak cocok dengan akun Google yang sedang aktif.',
      };
    }
    return {allowed: true};
  }

  // Backup penuh (replace) wajib terikat ke akun pemilik yang sama
  if (!user || !userUid) {
    if (preview.ownerUid || preview.restrictedEmail) {
      return {
        allowed: false,
        reason:
          'File backup ini milik akun Google tertentu. Masuk dengan akun tersebut terlebih dahulu untuk memulihkan.',
      };
    }
    return {
      allowed: false,
      reason: 'Mode demo atau tamu tidak dapat memulihkan file backup penuh.',
    };
  }

  if (preview.ownerUid === DEMO_BACKUP_OWNER_UID) {
    return {
      allowed: false,
      reason: 'File backup dari Mode Demo tidak dapat dipulihkan ke akun terdaftar.',
    };
  }

  if (!preview.ownerUid && !preview.restrictedEmail) {
    return {
      allowed: false,
      reason:
        'File backup ini tidak memiliki kunci identitas akun (atau merupakan backup lama) sehingga tidak dapat dipulihkan. Silakan buat backup baru dari akun yang sedang aktif.',
    };
  }

  if (preview.ownerUid && preview.ownerUid !== userUid) {
    return {
      allowed: false,
      reason: preview.restrictedEmail
        ? `File backup ini milik akun ${preview.restrictedEmail} dan tidak dapat dipulihkan ke akun lain.`
        : 'File backup ini berasal dari akun Google berbeda dan tidak dapat dipulihkan ke akun ini.',
    };
  }

  if (preview.restrictedEmail && (!isVerifiedEmail || userEmail !== preview.restrictedEmail)) {
    return {
      allowed: false,
      reason: `File backup ini dikunci khusus untuk akun ${preview.restrictedEmail}. Masuk dengan akun Google tersebut terlebih dahulu untuk memulihkan.`,
    };
  }

  if (!preview.hasIntegrity) {
    return {
      allowed: false,
      reason:
        'File backup ini tidak memiliki tanda tangan keaslian (atau sudah dimodifikasi) sehingga tidak dapat dipulihkan. Silakan buat backup baru dari akun yang sedang aktif.',
    };
  }

  return {allowed: true};
}

function sanitizeFilenamePart(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'kasir-esefha';
}

function formatDateForFilename(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createBackupFilename(namaUsaha: string, prefix = 'backup'): string {
  const slug = sanitizeFilenamePart(namaUsaha);
  const datePart = formatDateForFilename(Date.now());
  return `${prefix}-${slug}-${datePart}.json`;
}

export function downloadBackupFile(payload: KasirBackupFile, filename: string): void {
  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], {type: 'application/json;charset=utf-8'});
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSettings(raw: unknown): StoreSettings {
  if (!isRecord(raw)) {
    throw new Error('Data pengaturan di file backup tidak valid.');
  }

  const themeCandidate = raw.themeId as ThemeId;
  const themeId: ThemeId = VALID_THEME_IDS.has(themeCandidate)
    ? themeCandidate
    : DEFAULT_STORE_SETTINGS.themeId;

  return {
    id: 'store_profile',
    namaUsaha:
      typeof raw.namaUsaha === 'string' && raw.namaUsaha.trim().length > 0
        ? raw.namaUsaha.trim().slice(0, 80)
        : DEFAULT_STORE_SETTINGS.namaUsaha,
    logoDataUrl:
      typeof raw.logoDataUrl === 'string' && raw.logoDataUrl.startsWith('data:image/')
        ? raw.logoDataUrl
        : null,
    loginBgDataUrl:
      typeof raw.loginBgDataUrl === 'string' && raw.loginBgDataUrl.startsWith('data:image/')
        ? raw.loginBgDataUrl
        : null,
    headerBannerDataUrl:
      typeof raw.headerBannerDataUrl === 'string' &&
      raw.headerBannerDataUrl.startsWith('data:image/')
        ? raw.headerBannerDataUrl
        : null,
    alamat: typeof raw.alamat === 'string' ? raw.alamat.slice(0, 240) : '',
    whatsapp: typeof raw.whatsapp === 'string' ? raw.whatsapp.slice(0, 30) : '',
    themeId,
    cashierLayout: raw.cashierLayout === 'kotak' ? 'kotak' : 'daftar',
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : Date.now(),
  };
}

function normalizeProduct(raw: unknown): ProductItem {
  if (!isRecord(raw)) {
    throw new Error('Format data produk di file backup tidak valid.');
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error('Ada produk tanpa ID di file backup.');
  }
  if (typeof raw.nama !== 'string' || !raw.nama.trim()) {
    throw new Error('Ada produk tanpa nama di file backup.');
  }
  if (typeof raw.hargaJual !== 'number' || !Number.isFinite(raw.hargaJual) || raw.hargaJual < 0) {
    throw new Error(`Harga jual produk "${raw.nama}" tidak valid.`);
  }

  const jenis: ProductType = VALID_PRODUCT_TYPES.has(raw.jenis as ProductType)
    ? (raw.jenis as ProductType)
    : 'produk';

  const hargaModal =
    typeof raw.hargaModal === 'number' && Number.isFinite(raw.hargaModal) && raw.hargaModal >= 0
      ? Math.round(raw.hargaModal)
      : null;

  const stok =
    jenis === 'jasa'
      ? null
      : typeof raw.stok === 'number' && Number.isFinite(raw.stok) && raw.stok >= 0
        ? Math.round(raw.stok)
        : null;

  const stokMinimum =
    jenis === 'jasa'
      ? null
      : typeof raw.stokMinimum === 'number' &&
          Number.isFinite(raw.stokMinimum) &&
          raw.stokMinimum >= 0
        ? Math.round(raw.stokMinimum)
        : null;

  const kode = typeof raw.kode === 'string' ? raw.kode.trim().slice(0, 40) : '';
  const barcode = typeof raw.barcode === 'string' ? raw.barcode.trim().slice(0, 80) : '';
  const favorit = raw.favorit === true;

  const now = Date.now();
  return {
    id: raw.id,
    jenis,
    nama: raw.nama.trim(),
    ...(kode ? {kode} : {}),
    ...(barcode ? {barcode} : {}),
    ...(favorit ? {favorit: true} : {}),
    hargaJual: Math.round(raw.hargaJual),
    hargaModal,
    kategori: typeof raw.kategori === 'string' ? raw.kategori.trim() : '',
    satuan: typeof raw.satuan === 'string' ? raw.satuan.trim() : '',
    stok,
    ...(stokMinimum !== null ? {stokMinimum} : {}),
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function normalizeSupplier(raw: unknown): SupplierItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.nama !== 'string' || !raw.nama.trim()) return null;
  const now = Date.now();
  return {
    id: raw.id,
    nama: raw.nama.trim().slice(0, 100),
    whatsapp: typeof raw.whatsapp === 'string' ? raw.whatsapp.trim().slice(0, 30) : '',
    alamat: typeof raw.alamat === 'string' ? raw.alamat.trim().slice(0, 240) : '',
    catatan: typeof raw.catatan === 'string' ? raw.catatan.trim().slice(0, 250) : '',
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function normalizeCustomer(raw: unknown): CustomerRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.nama !== 'string' || !raw.nama.trim()) return null;
  const now = Date.now();
  return {
    id: raw.id,
    nama: raw.nama.trim().slice(0, 100),
    whatsapp: typeof raw.whatsapp === 'string' ? raw.whatsapp.trim().slice(0, 30) : '',
    diskonPersen:
      typeof raw.diskonPersen === 'number' && Number.isFinite(raw.diskonPersen)
        ? Math.max(0, Math.min(100, Math.round(raw.diskonPersen)))
        : 0,
    catatan: typeof raw.catatan === 'string' ? raw.catatan.trim().slice(0, 250) : '',
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function normalizeKasbon(raw: unknown): KasbonItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.namaPelanggan !== 'string' || !raw.namaPelanggan.trim()) return null;
  if (typeof raw.nominal !== 'number' || !Number.isFinite(raw.nominal) || raw.nominal < 1) {
    return null;
  }
  const now = Date.now();
  const nominal = Math.min(1_000_000_000, Math.round(raw.nominal));
  const rawPayments = Array.isArray(raw.payments) ? raw.payments.slice(0, 50) : [];
  const payments: KasbonPayment[] = [];
  for (const p of rawPayments) {
    if (!isRecord(p)) continue;
    if (typeof p.id !== 'string' || !p.id.trim()) continue;
    if (typeof p.amount !== 'number' || !Number.isFinite(p.amount) || p.amount < 1) continue;
    payments.push({
      id: p.id.trim().slice(0, 128),
      amount: Math.min(nominal, Math.round(p.amount)),
      note: typeof p.note === 'string' ? p.note.trim().slice(0, 120) : '',
      paidAt: typeof p.paidAt === 'number' && Number.isFinite(p.paidAt) ? Math.round(p.paidAt) : now,
    });
  }
  const totalDibayar = Math.min(
    nominal,
    payments.reduce((sum, p) => sum + p.amount, 0),
  );
  const sisa = Math.max(0, nominal - totalDibayar);
  return {
    id: raw.id.trim().slice(0, 128),
    namaPelanggan: raw.namaPelanggan.trim().slice(0, 100),
    whatsapp: typeof raw.whatsapp === 'string' ? raw.whatsapp.trim().slice(0, 30) : '',
    nominal,
    totalDibayar,
    sisa,
    status: sisa === 0 ? 'lunas' : 'belum_lunas',
    jatuhTempo:
      typeof raw.jatuhTempo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.jatuhTempo.trim())
        ? raw.jatuhTempo.trim()
        : '',
    catatan: typeof raw.catatan === 'string' ? raw.catatan.trim().slice(0, 250) : '',
    payments,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function normalizeShift(raw: unknown): ShiftRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.openedAt !== 'number' || !Number.isFinite(raw.openedAt)) return null;
  const status = raw.status === 'closed' ? 'closed' : 'open';
  return {
    id: raw.id,
    status,
    openedAt: raw.openedAt,
    closedAt:
      typeof raw.closedAt === 'number' && Number.isFinite(raw.closedAt) ? raw.closedAt : null,
    openedBy:
      typeof raw.openedBy === 'string' && raw.openedBy.trim()
        ? raw.openedBy.trim().slice(0, 80)
        : 'Owner',
    staffId: typeof raw.staffId === 'string' && raw.staffId.trim() ? raw.staffId.trim() : null,
    openingCash:
      typeof raw.openingCash === 'number' && Number.isFinite(raw.openingCash)
        ? Math.max(0, Math.round(raw.openingCash))
        : 0,
    countedCash:
      typeof raw.countedCash === 'number' && Number.isFinite(raw.countedCash)
        ? Math.max(0, Math.round(raw.countedCash))
        : null,
    expectedCash:
      typeof raw.expectedCash === 'number' && Number.isFinite(raw.expectedCash)
        ? Math.max(0, Math.round(raw.expectedCash))
        : null,
    difference:
      typeof raw.difference === 'number' && Number.isFinite(raw.difference)
        ? Math.round(raw.difference)
        : null,
    cashSales:
      typeof raw.cashSales === 'number' && Number.isFinite(raw.cashSales)
        ? Math.max(0, Math.round(raw.cashSales))
        : 0,
    nonCashSales:
      typeof raw.nonCashSales === 'number' && Number.isFinite(raw.nonCashSales)
        ? Math.max(0, Math.round(raw.nonCashSales))
        : 0,
    totalSales:
      typeof raw.totalSales === 'number' && Number.isFinite(raw.totalSales)
        ? Math.max(0, Math.round(raw.totalSales))
        : 0,
    transactionCount:
      typeof raw.transactionCount === 'number' && Number.isFinite(raw.transactionCount)
        ? Math.max(0, Math.trunc(raw.transactionCount))
        : 0,
    note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 200) : '',
  };
}

function normalizeStockMovement(raw: unknown): StockMovementItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.productId !== 'string' || !raw.productId.trim()) return null;
  if (typeof raw.productName !== 'string' || !raw.productName.trim()) return null;
  const type = VALID_STOCK_MOVEMENT_TYPES.has(raw.type as StockMovementType)
    ? (raw.type as StockMovementType)
    : 'opname';
  return {
    id: raw.id,
    productId: raw.productId,
    productName: raw.productName.trim().slice(0, 120),
    type,
    delta: typeof raw.delta === 'number' && Number.isFinite(raw.delta) ? Math.round(raw.delta) : 0,
    stokSebelum:
      typeof raw.stokSebelum === 'number' && Number.isFinite(raw.stokSebelum)
        ? Math.max(0, Math.round(raw.stokSebelum))
        : 0,
    stokSesudah:
      typeof raw.stokSesudah === 'number' && Number.isFinite(raw.stokSesudah)
        ? Math.max(0, Math.round(raw.stokSesudah))
        : 0,
    hargaModalBaru:
      typeof raw.hargaModalBaru === 'number' &&
      Number.isFinite(raw.hargaModalBaru) &&
      raw.hargaModalBaru >= 0
        ? Math.round(raw.hargaModalBaru)
        : null,
    supplierId: typeof raw.supplierId === 'string' && raw.supplierId.trim() ? raw.supplierId : null,
    supplierName:
      typeof raw.supplierName === 'string' && raw.supplierName.trim()
        ? raw.supplierName.trim().slice(0, 100)
        : null,
    catatan: typeof raw.catatan === 'string' ? raw.catatan.trim().slice(0, 200) : '',
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now(),
  };
}

function normalizeTransactionLine(raw: unknown): TransactionLineItem {
  if (!isRecord(raw)) {
    throw new Error('Format rincian item transaksi tidak valid.');
  }
  if (typeof raw.productId !== 'string' || typeof raw.namaSaatDijual !== 'string') {
    throw new Error('Rincian produk pada transaksi tidak lengkap.');
  }
  if (
    typeof raw.hargaJualSaatDijual !== 'number' ||
    !Number.isFinite(raw.hargaJualSaatDijual) ||
    typeof raw.qty !== 'number' ||
    !Number.isFinite(raw.qty) ||
    raw.qty <= 0
  ) {
    throw new Error('Harga atau jumlah item transaksi tidak valid.');
  }

  const jenis: ProductType = VALID_PRODUCT_TYPES.has(raw.jenis as ProductType)
    ? (raw.jenis as ProductType)
    : 'produk';
  const hargaJualSaatDijual = Math.max(0, Math.round(raw.hargaJualSaatDijual));
  const qty = Math.max(1, Math.trunc(raw.qty));

  return {
    productId: raw.productId,
    jenis,
    namaSaatDijual: raw.namaSaatDijual,
    satuanSaatDijual: typeof raw.satuanSaatDijual === 'string' ? raw.satuanSaatDijual : '',
    hargaJualSaatDijual,
    hargaModalSaatDijual:
      typeof raw.hargaModalSaatDijual === 'number' &&
      Number.isFinite(raw.hargaModalSaatDijual) &&
      raw.hargaModalSaatDijual >= 0
        ? Math.round(raw.hargaModalSaatDijual)
        : null,
    qty,
    subtotal:
      typeof raw.subtotal === 'number' && Number.isFinite(raw.subtotal) && raw.subtotal >= 0
        ? Math.round(raw.subtotal)
        : hargaJualSaatDijual * qty,
  };
}

function normalizeTransaction(raw: unknown): TransactionRecord {
  if (!isRecord(raw)) {
    throw new Error('Format data transaksi di file backup tidak valid.');
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error('Ada transaksi tanpa ID di file backup.');
  }
  if (typeof raw.createdAt !== 'number' || !Number.isFinite(raw.createdAt)) {
    throw new Error(`Waktu transaksi "${raw.id}" tidak valid.`);
  }
  if (!Array.isArray(raw.items)) {
    throw new Error(`Daftar item transaksi "${raw.id}" tidak valid.`);
  }

  const metodePembayaran: PaymentMethod = VALID_PAYMENT_METHODS.has(
    raw.metodePembayaran as PaymentMethod,
  )
    ? (raw.metodePembayaran as PaymentMethod)
    : 'tunai';

  const items = raw.items.map(normalizeTransactionLine);
  const subtotal =
    typeof raw.subtotal === 'number' && Number.isFinite(raw.subtotal) && raw.subtotal >= 0
      ? Math.round(raw.subtotal)
      : items.reduce((sum, line) => sum + line.subtotal, 0);
  const diskon =
    typeof raw.diskon === 'number' && Number.isFinite(raw.diskon) && raw.diskon >= 0
      ? Math.min(subtotal, Math.round(raw.diskon))
      : 0;
  const total =
    typeof raw.total === 'number' && Number.isFinite(raw.total) && raw.total >= 0
      ? Math.round(raw.total)
      : Math.max(0, subtotal - diskon);
  const jumlahBayar =
    typeof raw.jumlahBayar === 'number' && Number.isFinite(raw.jumlahBayar) && raw.jumlahBayar >= 0
      ? Math.round(raw.jumlahBayar)
      : total;
  const kembalian =
    typeof raw.kembalian === 'number' && Number.isFinite(raw.kembalian) && raw.kembalian >= 0
      ? Math.round(raw.kembalian)
      : Math.max(0, jumlahBayar - total);

  const status = raw.status === 'dibatalkan' ? 'dibatalkan' : 'selesai';
  const canceledAt =
    typeof raw.canceledAt === 'number' && Number.isFinite(raw.canceledAt)
      ? raw.canceledAt
      : null;
  const cancelReason =
    typeof raw.cancelReason === 'string' && raw.cancelReason.trim().length > 0
      ? raw.cancelReason.trim()
      : null;
  const stockRestored = raw.stockRestored === true || status === 'dibatalkan';
  const staffId =
    typeof raw.staffId === 'string' && raw.staffId.trim().length > 0
      ? raw.staffId.trim().slice(0, 128)
      : null;
  const staffName =
    typeof raw.staffName === 'string' && raw.staffName.trim().length > 0
      ? raw.staffName.trim().slice(0, 80)
      : null;

  const customerId =
    typeof raw.customerId === 'string' && raw.customerId.trim().length > 0
      ? raw.customerId.trim().slice(0, 128)
      : null;
  const customerName =
    typeof raw.customerName === 'string' && raw.customerName.trim().length > 0
      ? raw.customerName.trim().slice(0, 100)
      : null;
  const shiftId =
    typeof raw.shiftId === 'string' && raw.shiftId.trim().length > 0
      ? raw.shiftId.trim().slice(0, 128)
      : null;

  return {
    id: raw.id,
    createdAt: raw.createdAt,
    items,
    subtotal,
    diskon,
    total,
    metodePembayaran,
    jumlahBayar,
    kembalian,
    status,
    canceledAt,
    cancelReason,
    stockRestored,
    staffId,
    staffName,
    customerId,
    customerName,
    shiftId,
  };
}

export function parseAndValidateBackup(rawText: string): ValidatedBackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File bukan format JSON yang valid.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Struktur file backup tidak dikenali.');
  }

  if (parsed.app !== BACKUP_APP_ID) {
    throw new Error('File ini bukan file backup resmi dari MejaNota.');
  }

  if (
    typeof parsed.version !== 'number' ||
    !Number.isInteger(parsed.version) ||
    parsed.version < 1
  ) {
    throw new Error('Nomor versi file backup tidak valid.');
  }

  if (parsed.version > BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Versi file backup (${parsed.version}) lebih baru dari versi aplikasi ini. Perbarui aplikasi terlebih dahulu.`,
    );
  }

  let ownerUid: string | null = null;
  if (parsed.ownerUid !== undefined && parsed.ownerUid !== null) {
    if (typeof parsed.ownerUid !== 'string') {
      throw new Error('Identitas pemilik pada file backup tidak valid.');
    }
    const cleanUid = parsed.ownerUid.trim();
    if (cleanUid) {
      ownerUid = cleanUid;
    }
  }

  let restrictedEmail: string | null = null;
  if (parsed.restrictedEmail !== undefined && parsed.restrictedEmail !== null) {
    if (typeof parsed.restrictedEmail !== 'string') {
      throw new Error('Aturan akun pengimpor pada file backup tidak valid.');
    }
    const normalizedEmail = parsed.restrictedEmail.trim().toLowerCase();
    if (normalizedEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new Error('Format email akun pengimpor pada file backup tidak valid.');
      }
      restrictedEmail = normalizedEmail;
    }
  }

  let importMode: BackupImportMode = 'replace';
  if (parsed.importMode !== undefined && parsed.importMode !== null) {
    if (parsed.importMode !== 'replace' && parsed.importMode !== 'append_products') {
      throw new Error('Mode impor file backup tidak dikenali.');
    }
    importMode = parsed.importMode;
  }

  const hasIntegrity =
    typeof parsed.integrity === 'string' && parsed.integrity.trim().length > 0;

  if (!isRecord(parsed.data)) {
    throw new Error('Isi data pada file backup tidak ditemukan.');
  }

  if (!Array.isArray(parsed.data.products)) {
    throw new Error('Daftar produk pada file backup tidak valid.');
  }

  if (importMode === 'replace' && !Array.isArray(parsed.data.transactions)) {
    throw new Error('Daftar produk atau transaksi pada file backup tidak valid.');
  }

  const settings =
    importMode === 'append_products' && !isRecord(parsed.data.settings)
      ? {...DEFAULT_STORE_SETTINGS}
      : normalizeSettings(parsed.data.settings);
  const products = parsed.data.products.map(normalizeProduct);
  const transactions = Array.isArray(parsed.data.transactions)
    ? parsed.data.transactions.map(normalizeTransaction)
    : [];
  const suppliers = Array.isArray(parsed.data.suppliers)
    ? parsed.data.suppliers.map(normalizeSupplier).filter((s): s is SupplierItem => s !== null)
    : [];
  const stockMovements = Array.isArray(parsed.data.stockMovements)
    ? parsed.data.stockMovements
        .map(normalizeStockMovement)
        .filter((m): m is StockMovementItem => m !== null)
    : [];
  const shifts = Array.isArray(parsed.data.shifts)
    ? parsed.data.shifts.map(normalizeShift).filter((s): s is ShiftRecord => s !== null)
    : [];
  const customers = Array.isArray(parsed.data.customers)
    ? parsed.data.customers
        .map(normalizeCustomer)
        .filter((c): c is CustomerRecord => c !== null)
    : [];
  const kasbon = Array.isArray(parsed.data.kasbon)
    ? parsed.data.kasbon.map(normalizeKasbon).filter((k): k is KasbonItem => k !== null)
    : [];
  const rawReceiptSettings = isRecord(parsed.receiptSettings)
    ? parsed.receiptSettings
    : isRecord(parsed.data.receiptSettings)
      ? parsed.data.receiptSettings
      : null;
  const receiptSettings = rawReceiptSettings
    ? normalizeReceiptSettings(rawReceiptSettings)
    : null;
  const rawDisplayStyle =
    typeof parsed.displayStyle === 'string'
      ? parsed.displayStyle
      : typeof parsed.data.displayStyle === 'string'
        ? parsed.data.displayStyle
        : null;
  const displayStyle =
    rawDisplayStyle === 'ringkas' || rawDisplayStyle === 'nyaman' || rawDisplayStyle === 'besar'
      ? rawDisplayStyle
      : null;

  return {
    version: parsed.version,
    exportedAt:
      typeof parsed.exportedAt === 'number' && Number.isFinite(parsed.exportedAt)
        ? parsed.exportedAt
        : null,
    ownerUid,
    restrictedEmail,
    importMode,
    hasIntegrity,
    namaUsaha: settings.namaUsaha,
    productCount: products.length,
    transactionCount: transactions.length,
    supplierCount: suppliers.length,
    snapshot: {
      settings,
      products,
      transactions,
      suppliers,
      stockMovements,
      shifts,
      customers,
      kasbon,
    },
    receiptSettings,
    displayStyle,
  };
}
