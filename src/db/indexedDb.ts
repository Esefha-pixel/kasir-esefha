import type {ThemeId} from '../themes';
import {type BusinessType, normalizeBusinessType} from '../config/jenisUsaha';
import {auth} from '../firebase';

export const FREE_LOCAL_UID = 'free_local';

export const DEMO_LIMITS = {
  MAX_PRODUCTS: 10,
  MAX_TRANSACTIONS: 10,
} as const;

export class DemoLimitError extends Error {
  constructor(public readonly resource: 'product' | 'transaction', message: string) {
    super(message);
    this.name = 'DemoLimitError';
  }
}

export function isUserLoggedIn(): boolean {
  if (auth.currentUser) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
  } catch {
    return false;
  }
}

export function isFreeLocalMode(): boolean {
  if (auth.currentUser) return false;
  if (typeof window === 'undefined') return false;
  try {
    const hasLoggedIn = window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
    if (hasLoggedIn) return false;
    return window.localStorage.getItem('kasir_esefha_active_uid') === FREE_LOCAL_UID;
  } catch {
    return false;
  }
}

export function isDemoStorageMode(): boolean {
  if (auth.currentUser) return false;
  if (typeof window === 'undefined') return true;
  try {
    const activeUid = window.localStorage.getItem('kasir_esefha_active_uid');
    const hasLoggedIn = window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
    if (!hasLoggedIn && activeUid === FREE_LOCAL_UID) return false;
    if (!hasLoggedIn) return true;
    return !activeUid || activeUid === 'demo';
  } catch {
    return true;
  }
}

export type CashierLayout = 'daftar' | 'kotak';

export interface StoreSettings {
  id: 'store_profile';
  namaUsaha: string;
  logoDataUrl: string | null;
  loginBgDataUrl?: string | null;
  headerBannerDataUrl?: string | null;
  alamat: string;
  whatsapp: string;
  themeId: ThemeId;
  cashierLayout?: CashierLayout;
  jenisUsaha?: BusinessType;
  updatedAt: number;
}

export type ProductType = 'produk' | 'jasa';

export interface ProductItem {
  id: string;
  jenis: ProductType;
  nama: string;
  kode?: string;
  barcode?: string;
  favorit?: boolean;
  hargaJual: number;
  hargaModal: number | null;
  kategori: string;
  satuan: string;
  stok: number | null;
  stokMinimum?: number | null;
  createdAt: number;
  updatedAt: number;
  cloudSeenAt?: number;
}

export type ProductInput = {
  id?: string;
  jenis: ProductType;
  nama: string;
  kode?: string;
  barcode?: string;
  favorit?: boolean;
  hargaJual: number;
  hargaModal: number | null;
  kategori: string;
  satuan: string;
  stok: number | null;
  stokMinimum?: number | null;
};

export interface SupplierItem {
  id: string;
  nama: string;
  whatsapp: string;
  alamat: string;
  catatan: string;
  createdAt: number;
  updatedAt: number;
}

export interface SupplierInput {
  id?: string;
  nama: string;
  whatsapp: string;
  alamat: string;
  catatan: string;
}

export type StockMovementType =
  | 'masuk'
  | 'opname'
  | 'rusak'
  | 'retur'
  | 'penjualan'
  | 'batal_penjualan';

export interface StockMovementItem {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  delta: number;
  stokSebelum: number;
  stokSesudah: number;
  hargaModalBaru?: number | null;
  supplierId?: string | null;
  supplierName?: string | null;
  catatan: string;
  createdAt: number;
}

export type HppUpdateMode = 'none' | 'replace' | 'average';

export interface StockInLineInput {
  productId: string;
  qty: number;
  hargaModalBaru: number | null;
  updateHargaModal: boolean;
  hppMode?: HppUpdateMode;
}

export interface RecordStockInInput {
  supplierId: string | null;
  supplierName: string | null;
  catatan: string;
  items: StockInLineInput[];
}

export interface StockOutLineInput {
  productId: string;
  qty: number;
}

export interface RecordStockOutInput {
  type: 'rusak' | 'retur';
  alasan: string;
  catatan: string;
  items: StockOutLineInput[];
}

export interface StockOpnameLineInput {
  productId: string;
  stokFisik: number;
}

export interface RecordStockOpnameInput {
  catatan: string;
  items: StockOpnameLineInput[];
}

export interface AdjustStockInput {
  productId: string;
  type: 'opname' | 'rusak' | 'retur';
  mode: 'set' | 'delta';
  value: number;
  catatan: string;
}

export type PaymentMethod = 'tunai' | 'transfer' | 'qris';

export type TransactionStatus = 'selesai' | 'dibatalkan';

export interface TransactionLineItem {
  productId: string;
  jenis: ProductType;
  namaSaatDijual: string;
  satuanSaatDijual: string;
  hargaJualSaatDijual: number;
  hargaModalSaatDijual: number | null;
  qty: number;
  subtotal: number;
}

export interface TransactionRecord {
  id: string;
  createdAt: number;
  items: TransactionLineItem[];
  subtotal: number;
  diskon: number;
  total: number;
  metodePembayaran: PaymentMethod;
  jumlahBayar: number;
  kembalian: number;
  status?: TransactionStatus;
  canceledAt?: number | null;
  cancelReason?: string | null;
  stockRestored?: boolean;
  staffId?: string | null;
  staffName?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  shiftId?: string | null;
}

export interface CreateTransactionInput {
  id: string;
  createdAt?: number;
  items: Array<{
    productId: string;
    qty: number;
  }>;
  diskon: number;
  metodePembayaran: PaymentMethod;
  jumlahBayar: number;
  staffId?: string | null;
  staffName?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  shiftId?: string | null;
}

export type ShiftStatus = 'open' | 'closed';

export interface ShiftRecord {
  id: string;
  status: ShiftStatus;
  openedAt: number;
  closedAt: number | null;
  openedBy: string;
  staffId: string | null;
  openingCash: number;
  countedCash: number | null;
  expectedCash: number | null;
  difference: number | null;
  cashSales: number;
  nonCashSales: number;
  totalSales: number;
  transactionCount: number;
  note: string;
}

export interface ShiftLiveStats {
  cashSales: number;
  nonCashSales: number;
  totalSales: number;
  transactionCount: number;
  expectedCash: number;
}

export interface CustomerRecord {
  id: string;
  nama: string;
  whatsapp: string;
  diskonPersen: number;
  catatan: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomerInput {
  id?: string;
  nama: string;
  whatsapp: string;
  diskonPersen: number;
  catatan: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 'store_profile',
  namaUsaha: 'MejaNota',
  logoDataUrl: null,
  loginBgDataUrl: null,
  headerBannerDataUrl: null,
  alamat: '',
  whatsapp: '',
  themeId: 'biru',
  cashierLayout: 'daftar',
  jenisUsaha: 'umum',
  updatedAt: 0,
};

const DB_NAME = 'kasir_esefha_db';
const DB_VERSION = 6;
const STORE_SETTINGS = 'settings';
const STORE_PRODUCTS = 'products';
const STORE_TRANSACTIONS = 'transactions';
const STORE_SUPPLIERS = 'suppliers';
const STORE_STOCK_MOVEMENTS = 'stock_movements';
const STORE_SHIFTS = 'shifts';
const STORE_CUSTOMERS = 'customers';
const STORE_KASBON = 'kasbon';
const SETTINGS_KEY = 'store_profile';

export type KasbonStatus = 'belum_lunas' | 'lunas';

export interface KasbonPayment {
  id: string;
  amount: number;
  note: string;
  paidAt: number;
}

export interface KasbonItem {
  id: string;
  namaPelanggan: string;
  whatsapp: string;
  nominal: number;
  totalDibayar: number;
  sisa: number;
  status: KasbonStatus;
  jatuhTempo: string;
  catatan: string;
  payments: KasbonPayment[];
  createdAt: number;
  updatedAt: number;
}

export interface KasbonInput {
  id?: string;
  namaPelanggan: string;
  whatsapp: string;
  nominal: number;
  jatuhTempo: string;
  catatan: string;
}

export const KASBON_MAX_PAYMENTS = 50;

export type LocalChangeEvent =
  | {type: 'settings'; settings: StoreSettings}
  | {type: 'product_upsert'; product: ProductItem; previousProduct?: ProductItem}
  | {type: 'product_delete'; productId: string}
  | {
      type: 'transaction_create';
      transaction: TransactionRecord;
      updatedProducts: ProductItem[];
      stockMovements?: StockMovementItem[];
    }
  | {
      type: 'transaction_cancel';
      transaction: TransactionRecord;
      updatedProducts: ProductItem[];
      stockMovements?: StockMovementItem[];
    }
  | {type: 'supplier_upsert'; supplier: SupplierItem}
  | {type: 'supplier_delete'; supplierId: string}
  | {type: 'kasbon_upsert'; kasbon: KasbonItem}
  | {type: 'kasbon_delete'; kasbonId: string}
  | {type: 'stock_batch'; updatedProducts: ProductItem[]; stockMovements: StockMovementItem[]}
  | {type: 'products_batch'; products: ProductItem[]}
  | {type: 'restore'; snapshot: AllDatabaseSnapshot}
  | {type: 'reset'; mode: ResetMode};

type LocalChangeListener = (event: LocalChangeEvent) => void;
const localChangeListeners = new Set<LocalChangeListener>();

export function registerLocalChangeListener(listener: LocalChangeListener): () => void {
  localChangeListeners.add(listener);
  return () => {
    localChangeListeners.delete(listener);
  };
}

function emitLocalChange(event: LocalChangeEvent): void {
  for (const listener of localChangeListeners) {
    try {
      listener(event);
    } catch {
      // ignore listener errors so local IndexedDB flow never breaks
    }
  }
}

interface DemoMemoryDatabase {
  settings: StoreSettings;
  products: Map<string, ProductItem>;
  transactions: Map<string, TransactionRecord>;
  suppliers: Map<string, SupplierItem>;
  stockMovements: Map<string, StockMovementItem>;
  shifts: Map<string, ShiftRecord>;
  customers: Map<string, CustomerRecord>;
  kasbon: Map<string, KasbonItem>;
}

function createEmptyDemoMemoryDb(): DemoMemoryDatabase {
  return {
    settings: {...DEFAULT_STORE_SETTINGS},
    products: new Map(),
    transactions: new Map(),
    suppliers: new Map(),
    stockMovements: new Map(),
    shifts: new Map(),
    customers: new Map(),
    kasbon: new Map(),
  };
}

let demoMemoryDb: DemoMemoryDatabase = createEmptyDemoMemoryDb();
let demoDailyTxSeq: {dateKey: string; seq: number} = {dateKey: '', seq: 0};
let hasDeletedLegacyDemoIdb = false;

export function deleteLegacyDemoIndexedDb(): void {
  if (hasDeletedLegacyDemoIdb) return;
  hasDeletedLegacyDemoIdb = true;
  if (typeof indexedDB === 'undefined') return;
  try {
    indexedDB.deleteDatabase('kasir_esefha_db_demo');
  } catch {
    // ignore cleanup error
  }
}

export function resetDemoMemoryDb(): void {
  demoMemoryDb = createEmptyDemoMemoryDb();
  demoDailyTxSeq = {dateKey: '', seq: 0};
}

function getDatabaseName(): string {
  if (typeof window === 'undefined') return 'kasir_esefha_db';
  try {
    const activeUid = window.localStorage.getItem('kasir_esefha_active_uid');
    if (activeUid && activeUid !== 'demo' && activeUid.length > 0) {
      return `kasir_esefha_db_${activeUid}`;
    }
  } catch {
    // ignore
  }
  return 'kasir_esefha_db_demo';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser tidak mendukung IndexedDB'));
      return;
    }

    const dbName = getDatabaseName();
    const request = indexedDB.open(dbName, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
        const productStore = db.createObjectStore(STORE_PRODUCTS, {keyPath: 'id'});
        productStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORE_TRANSACTIONS, {keyPath: 'id'});
        txStore.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_SUPPLIERS)) {
        const supplierStore = db.createObjectStore(STORE_SUPPLIERS, {keyPath: 'id'});
        supplierStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_STOCK_MOVEMENTS)) {
        const movementStore = db.createObjectStore(STORE_STOCK_MOVEMENTS, {keyPath: 'id'});
        movementStore.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_SHIFTS)) {
        const shiftStore = db.createObjectStore(STORE_SHIFTS, {keyPath: 'id'});
        shiftStore.createIndex('openedAt', 'openedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOMERS)) {
        const customerStore = db.createObjectStore(STORE_CUSTOMERS, {keyPath: 'id'});
        customerStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_KASBON)) {
        const kasbonStore = db.createObjectStore(STORE_KASBON, {keyPath: 'id'});
        kasbonStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

function normalizeStoreRecord(record?: Partial<StoreSettings>): StoreSettings {
  if (!record) {
    return {...DEFAULT_STORE_SETTINGS};
  }
  return {
    id: 'store_profile',
    namaUsaha:
      typeof record.namaUsaha === 'string' && record.namaUsaha.trim().length > 0
        ? record.namaUsaha
        : DEFAULT_STORE_SETTINGS.namaUsaha,
    logoDataUrl: typeof record.logoDataUrl === 'string' ? record.logoDataUrl : null,
    loginBgDataUrl: typeof record.loginBgDataUrl === 'string' ? record.loginBgDataUrl : null,
    headerBannerDataUrl:
      typeof record.headerBannerDataUrl === 'string' ? record.headerBannerDataUrl : null,
    alamat: typeof record.alamat === 'string' ? record.alamat : '',
    whatsapp: typeof record.whatsapp === 'string' ? record.whatsapp : '',
    themeId: record.themeId ?? DEFAULT_STORE_SETTINGS.themeId,
    cashierLayout: record.cashierLayout === 'kotak' ? 'kotak' : 'daftar',
    jenisUsaha: normalizeBusinessType(record.jenisUsaha),
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
  };
}

async function readStoreSettingsStrict(): Promise<StoreSettings> {
  const db = await openDatabase();
  return await new Promise<StoreSettings>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const store = tx.objectStore(STORE_SETTINGS);
    const req = store.get(SETTINGS_KEY);

    let resolved: StoreSettings = {...DEFAULT_STORE_SETTINGS};
    req.onsuccess = () => {
      resolved = normalizeStoreRecord(req.result as Partial<StoreSettings> | undefined);
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal membaca pengaturan'));
    tx.onerror = () => reject(tx.error ?? new Error('Gagal membaca pengaturan'));
    tx.onabort = () => reject(new Error('Pembacaan pengaturan dibatalkan'));
    tx.oncomplete = () => {
      db.close();
      resolve(resolved);
    };
  });
}

export async function loadStoreSettings(): Promise<StoreSettings> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return {...demoMemoryDb.settings};
  }
  try {
    return await readStoreSettingsStrict();
  } catch {
    return {...DEFAULT_STORE_SETTINGS};
  }
}

export async function saveStoreSettings(
  partial: Partial<Omit<StoreSettings, 'id'>>,
): Promise<StoreSettings> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const current = demoMemoryDb.settings;
    const next: StoreSettings = {
      ...current,
      ...partial,
      id: 'store_profile',
      namaUsaha:
        partial.namaUsaha !== undefined
          ? partial.namaUsaha.trim() || DEFAULT_STORE_SETTINGS.namaUsaha
          : current.namaUsaha,
      updatedAt: Date.now(),
    };
    demoMemoryDb.settings = next;
    emitLocalChange({type: 'settings', settings: next});
    return {...next};
  }

  const current = await readStoreSettingsStrict();
  const next: StoreSettings = {
    ...current,
    ...partial,
    id: 'store_profile',
    namaUsaha:
      partial.namaUsaha !== undefined
        ? partial.namaUsaha.trim() || DEFAULT_STORE_SETTINGS.namaUsaha
        : current.namaUsaha,
    updatedAt: Date.now(),
  };

  const db = await openDatabase();
  return await new Promise<StoreSettings>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    const store = tx.objectStore(STORE_SETTINGS);
    let settled = false;

    const req = store.put(next);
    req.onerror = () => {
      if (!settled) {
        settled = true;
        reject(req.error ?? new Error('Gagal menyimpan pengaturan'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan pengaturan'));
      }
    };
    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penyimpanan pengaturan dibatalkan'));
      }
    };
    tx.oncomplete = () => {
      db.close();
      if (!settled) {
        settled = true;
        emitLocalChange({type: 'settings', settings: next});
        resolve(next);
      }
    };
  });
}

function generateUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const SAFE_NOTA_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const DEVICE_NOTA_CODE_STORAGE_KEY = 'kasir_esefha_device_nota_code_v1';
const SAFE_NOTA_CODE_REGEX = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{2}$/;
const SAFE_ID_RULE_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const NEW_NOTA_ID_REGEX = /^MN(\d{6})-[A-Z0-9]{2}-(\d+)-[A-Z0-9]{4}$/;
const LEGACY_NOTA_ID_REGEX = /^MN(\d{4})-(\d+)-[A-Z0-9]{2}$/;
const MAX_TRANSACTION_ID_ATTEMPTS = 5;

let demoDeviceNotaCode: string | null = null;

function getLocalNotaDateParts(now = new Date()): {
  dateKey: string;
  yymmdd: string;
  ddmm: string;
} {
  const fullYear = now.getFullYear();
  const yy = String(fullYear % 100).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    dateKey: `${fullYear}-${m}-${d}`,
    yymmdd: `${yy}${m}${d}`,
    ddmm: `${d}${m}`,
  };
}

export function isValidTransactionId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_RULE_REGEX.test(id);
}

function getNotaSequenceStorageKey(): string {
  if (typeof window === 'undefined') return 'kasir_esefha_tx_seq_v1_local';
  try {
    const activeUid = window.localStorage.getItem('kasir_esefha_active_uid');
    if (activeUid && activeUid !== 'demo' && activeUid.length > 0) {
      return `kasir_esefha_tx_seq_v1_${activeUid}`;
    }
  } catch {
    // ignore storage read error
  }
  return 'kasir_esefha_tx_seq_v1_local';
}

function readCurrentDailySeq(dateKey: string): number {
  if (isDemoStorageMode()) {
    return demoDailyTxSeq.dateKey === dateKey ? demoDailyTxSeq.seq : 0;
  }
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getNotaSequenceStorageKey());
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as {dateKey?: unknown; seq?: unknown};
    if (
      parsed.dateKey === dateKey &&
      typeof parsed.seq === 'number' &&
      Number.isFinite(parsed.seq) &&
      parsed.seq >= 0
    ) {
      return Math.trunc(parsed.seq);
    }
  } catch {
    // ignore corrupt/unavailable storage
  }
  return 0;
}

function writeDailySeq(dateKey: string, seq: number): void {
  const safeSeq = Math.max(0, Math.trunc(seq));
  if (isDemoStorageMode()) {
    demoDailyTxSeq = {dateKey, seq: safeSeq};
    return;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getNotaSequenceStorageKey(),
      JSON.stringify({dateKey, seq: safeSeq}),
    );
  } catch {
    // ignore storage quota/write error
  }
}

export function parseDailyNotaSequence(
  txId: string,
  now = new Date(),
  txCreatedAt?: number,
): number | null {
  if (typeof txId !== 'string' || !txId) return null;
  const {yymmdd, ddmm} = getLocalNotaDateParts(now);

  const newMatch = NEW_NOTA_ID_REGEX.exec(txId);
  if (newMatch) {
    if (newMatch[1] !== yymmdd) return null;
    const parsedSeq = Number.parseInt(newMatch[2], 10);
    return Number.isFinite(parsedSeq) && parsedSeq >= 0 ? parsedSeq : null;
  }

  const legacyMatch = LEGACY_NOTA_ID_REGEX.exec(txId);
  if (legacyMatch) {
    if (legacyMatch[1] !== ddmm) return null;
    if (typeof txCreatedAt === 'number' && Number.isFinite(txCreatedAt)) {
      if (new Date(txCreatedAt).getFullYear() !== now.getFullYear()) return null;
    }
    const parsedSeq = Number.parseInt(legacyMatch[2], 10);
    return Number.isFinite(parsedSeq) && parsedSeq >= 0 ? parsedSeq : null;
  }

  return null;
}

function advanceDailyTransactionSeq(committedTxId: string, txCreatedAt?: number): void {
  const now = new Date();
  const {dateKey} = getLocalNotaDateParts(now);
  const current = readCurrentDailySeq(dateKey);
  let next = current + 1;

  const parsedSeq = parseDailyNotaSequence(committedTxId, now, txCreatedAt);
  if (parsedSeq !== null && parsedSeq > current) {
    next = parsedSeq;
  }

  writeDailySeq(dateKey, next);
}

export function recalculateDailySeqFromTransactions(
  transactions: TransactionRecord[],
  now = new Date(),
): number {
  const {dateKey} = getLocalNotaDateParts(now);
  let maxSeq = 0;
  for (const tx of transactions) {
    const parsedSeq = parseDailyNotaSequence(tx.id, now, tx.createdAt);
    if (parsedSeq !== null && parsedSeq > maxSeq) {
      maxSeq = parsedSeq;
    }
  }
  const current = readCurrentDailySeq(dateKey);
  const finalSeq = Math.max(current, maxSeq);
  writeDailySeq(dateKey, finalSeq);
  return finalSeq;
}

function generateSafeNotaSuffix(length = 4): string {
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      out += SAFE_NOTA_ALPHABET[bytes[i] % SAFE_NOTA_ALPHABET.length];
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += SAFE_NOTA_ALPHABET[Math.floor(Math.random() * SAFE_NOTA_ALPHABET.length)];
  }
  return out;
}

export function getOrCreateDeviceNotaCode(): string {
  if (isDemoStorageMode()) {
    if (!demoDeviceNotaCode || !SAFE_NOTA_CODE_REGEX.test(demoDeviceNotaCode)) {
      demoDeviceNotaCode = generateSafeNotaSuffix(2);
    }
    return demoDeviceNotaCode;
  }
  if (typeof window === 'undefined') {
    return generateSafeNotaSuffix(2);
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_NOTA_CODE_STORAGE_KEY);
    if (existing && SAFE_NOTA_CODE_REGEX.test(existing)) {
      return existing;
    }
  } catch {
    // ignore storage read error
  }
  const created = generateSafeNotaSuffix(2);
  try {
    window.localStorage.setItem(DEVICE_NOTA_CODE_STORAGE_KEY, created);
  } catch {
    // ignore storage write error
  }
  return created;
}

function aggregateInputItems(
  items: CreateTransactionInput['items'],
): Map<string, number> {
  const aggregated = new Map<string, number>();
  for (const line of items) {
    const qty = Math.trunc(line.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Jumlah produk harus lebih dari nol.');
    }
    aggregated.set(line.productId, (aggregated.get(line.productId) ?? 0) + qty);
  }
  return aggregated;
}

function isSameTransactionPayload(
  existing: TransactionRecord,
  aggregated: Map<string, number>,
  input: CreateTransactionInput,
): boolean {
  if (typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)) {
    if (Math.round(existing.createdAt) !== Math.round(input.createdAt)) return false;
  }
  if (existing.metodePembayaran !== input.metodePembayaran) return false;
  if (Math.round(existing.diskon) !== Math.max(0, Math.round(input.diskon))) return false;
  if (input.metodePembayaran === 'tunai') {
    if (Math.round(existing.jumlahBayar) !== Math.max(0, Math.round(input.jumlahBayar))) {
      return false;
    }
  }
  if ((existing.staffId ?? null) !== (input.staffId ?? null)) return false;
  if ((existing.customerId ?? null) !== (input.customerId ?? null)) return false;
  if ((existing.shiftId ?? null) !== (input.shiftId ?? null)) return false;

  const existingAgg = new Map<string, number>();
  for (const item of existing.items) {
    existingAgg.set(item.productId, (existingAgg.get(item.productId) ?? 0) + Math.trunc(item.qty));
  }
  if (existingAgg.size !== aggregated.size) return false;
  for (const [productId, qty] of aggregated.entries()) {
    if (existingAgg.get(productId) !== qty) return false;
  }
  return true;
}

export function getNotaDatePrefix(now = new Date()): string {
  return `MN${getLocalNotaDateParts(now).yymmdd}-`;
}

export function createTransactionId(now = new Date(), seqOverride?: number): string {
  const {dateKey, yymmdd} = getLocalNotaDateParts(now);
  const deviceCode = getOrCreateDeviceNotaCode();
  const nextSeq =
    typeof seqOverride === 'number' && Number.isFinite(seqOverride) && seqOverride > 0
      ? Math.trunc(seqOverride)
      : readCurrentDailySeq(dateKey) + 1;
  const seqStr = String(nextSeq).padStart(3, '0');
  const suffix = generateSafeNotaSuffix(4);
  return `MN${yymmdd}-${deviceCode}-${seqStr}-${suffix}`;
}

export async function loadProducts(): Promise<ProductItem[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.products.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  try {
    const db = await openDatabase();
    return await new Promise<ProductItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PRODUCTS, 'readonly');
      const store = tx.objectStore(STORE_PRODUCTS);
      const req = store.getAll();

      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as ProductItem[]) : [];
        const sorted = [...rows].sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(sorted);
      };

      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar produk'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveProduct(input: ProductInput): Promise<ProductItem> {
  const now = Date.now();
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const existing = input.id ? demoMemoryDb.products.get(input.id) : undefined;
    if (!input.id && demoMemoryDb.products.size >= DEMO_LIMITS.MAX_PRODUCTS) {
      throw new DemoLimitError(
        'product',
        `Batas mode demo tercapai (maksimal ${DEMO_LIMITS.MAX_PRODUCTS} produk). Silakan login dengan Google untuk membuka akses penuh.`,
      );
    }
    const trimmedKode = input.kode?.trim() ?? '';
    const trimmedBarcode = input.barcode?.trim() ?? '';
    const record: ProductItem = {
      id: input.id ?? generateUniqueId('prd'),
      jenis: input.jenis,
      nama: input.nama.trim(),
      ...(trimmedKode ? {kode: trimmedKode} : {}),
      ...(trimmedBarcode ? {barcode: trimmedBarcode} : {}),
      ...(input.favorit ? {favorit: true} : {}),
      hargaJual: Math.max(0, Math.round(input.hargaJual)),
      hargaModal:
        input.hargaModal !== null && Number.isFinite(input.hargaModal)
          ? Math.max(0, Math.round(input.hargaModal))
          : null,
      kategori: input.kategori.trim(),
      satuan: input.satuan.trim(),
      stok:
        input.jenis === 'jasa'
          ? null
          : input.stok !== null && Number.isFinite(input.stok)
            ? Math.max(0, Math.round(input.stok))
            : null,
      stokMinimum:
        input.jenis === 'jasa'
          ? null
          : input.stokMinimum !== undefined &&
              input.stokMinimum !== null &&
              Number.isFinite(input.stokMinimum)
            ? Math.max(0, Math.round(input.stokMinimum))
            : null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(typeof existing?.cloudSeenAt === 'number' && existing.cloudSeenAt > 0
        ? {cloudSeenAt: existing.cloudSeenAt}
        : {}),
    };
    demoMemoryDb.products.set(record.id, record);
    emitLocalChange({type: 'product_upsert', product: record, previousProduct: existing});
    return record;
  }

  const db = await openDatabase();

  return await new Promise<ProductItem>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);

    const finalizeSave = (existing?: ProductItem) => {
      const trimmedKode = input.kode?.trim() ?? '';
      const trimmedBarcode = input.barcode?.trim() ?? '';
      const record: ProductItem = {
        id: input.id ?? generateUniqueId('prd'),
        jenis: input.jenis,
        nama: input.nama.trim(),
        ...(trimmedKode ? {kode: trimmedKode} : {}),
        ...(trimmedBarcode ? {barcode: trimmedBarcode} : {}),
        ...(input.favorit ? {favorit: true} : {}),
        hargaJual: Math.max(0, Math.round(input.hargaJual)),
        hargaModal:
          input.hargaModal !== null && Number.isFinite(input.hargaModal)
            ? Math.max(0, Math.round(input.hargaModal))
            : null,
        kategori: input.kategori.trim(),
        satuan: input.satuan.trim(),
        stok:
          input.jenis === 'jasa'
            ? null
            : input.stok !== null && Number.isFinite(input.stok)
              ? Math.max(0, Math.round(input.stok))
              : null,
        stokMinimum:
          input.jenis === 'jasa'
            ? null
            : input.stokMinimum !== undefined &&
                input.stokMinimum !== null &&
                Number.isFinite(input.stokMinimum)
              ? Math.max(0, Math.round(input.stokMinimum))
              : null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        ...(typeof existing?.cloudSeenAt === 'number' && existing.cloudSeenAt > 0
          ? {cloudSeenAt: existing.cloudSeenAt}
          : {}),
      };

      const putReq = store.put(record);
      putReq.onsuccess = () => {
        emitLocalChange({type: 'product_upsert', product: record, previousProduct: existing});
        resolve(record);
      };
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal menyimpan produk'));
    };

    if (input.id) {
      const getReq = store.get(input.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as ProductItem | undefined;
        finalizeSave(existing);
      };
      getReq.onerror = () => finalizeSave();
    } else if (!isUserLoggedIn()) {
      // Mode Demo: batasi maksimal 10 produk
      const countReq = store.count();
      countReq.onsuccess = () => {
        if (countReq.result >= DEMO_LIMITS.MAX_PRODUCTS) {
          reject(
            new DemoLimitError(
              'product',
              `Batas mode demo tercapai (maksimal ${DEMO_LIMITS.MAX_PRODUCTS} produk). Silakan login dengan Google untuk membuka akses penuh.`,
            ),
          );
          return;
        }
        finalizeSave();
      };
      countReq.onerror = () => finalizeSave();
    } else {
      finalizeSave();
    }

    tx.oncomplete = () => db.close();
  });
}

export async function deleteProduct(id: string): Promise<void> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    demoMemoryDb.products.delete(id);
    emitLocalChange({type: 'product_delete', productId: id});
    return;
  }
  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);
    const req = store.delete(id);

    req.onsuccess = () => {
      emitLocalChange({type: 'product_delete', productId: id});
      resolve();
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal menghapus produk'));
    tx.oncomplete = () => db.close();
  });
}

export async function markLocalProductsCloudSeen(
  productIds: string[],
  seenAt: number = Date.now(),
): Promise<void> {
  const uniqueIds = Array.from(new Set(productIds.filter((id) => Boolean(id))));
  if (uniqueIds.length === 0) return;

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    for (const id of uniqueIds) {
      const existing = demoMemoryDb.products.get(id);
      if (existing) {
        demoMemoryDb.products.set(id, {...existing, cloudSeenAt: seenAt});
      }
    }
    return;
  }

  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);

    tx.onerror = () => reject(tx.error ?? new Error('Gagal memperbarui penanda sinkronisasi produk'));
    tx.onabort = () => reject(new Error('Pembaruan penanda sinkronisasi produk dibatalkan'));
    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    for (const id of uniqueIds) {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as ProductItem | undefined;
        if (!existing) return;
        store.put({...existing, cloudSeenAt: seenAt});
      };
    }
  });
}

export async function deleteLocalProductsByIds(productIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(productIds.filter((id) => Boolean(id))));
  if (uniqueIds.length === 0) return 0;

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    let deleted = 0;
    for (const id of uniqueIds) {
      if (demoMemoryDb.products.delete(id)) deleted += 1;
    }
    return deleted;
  }

  const db = await openDatabase();
  return await new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);
    let deleted = 0;

    tx.onerror = () => reject(tx.error ?? new Error('Gagal menghapus produk lokal'));
    tx.onabort = () => reject(new Error('Penghapusan produk lokal dibatalkan'));
    tx.oncomplete = () => {
      db.close();
      resolve(deleted);
    };

    for (const id of uniqueIds) {
      const req = store.delete(id);
      req.onsuccess = () => {
        deleted += 1;
      };
    }
  });
}

export async function replaceAllLocalProducts(
  products: ProductItem[],
): Promise<{beforeCount: number; afterCount: number}> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const beforeCount = demoMemoryDb.products.size;
    demoMemoryDb.products.clear();
    for (const product of products) {
      demoMemoryDb.products.set(product.id, product);
    }
    return {beforeCount, afterCount: demoMemoryDb.products.size};
  }

  const db = await openDatabase();
  return await new Promise<{beforeCount: number; afterCount: number}>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);
    let beforeCount = 0;

    tx.onerror = () => reject(tx.error ?? new Error('Gagal mengganti katalog produk lokal'));
    tx.onabort = () => reject(new Error('Penggantian katalog produk lokal dibatalkan'));
    tx.oncomplete = () => {
      db.close();
      resolve({beforeCount, afterCount: products.length});
    };

    const countReq = store.count();
    countReq.onsuccess = () => {
      beforeCount = typeof countReq.result === 'number' ? countReq.result : 0;
      const clearReq = store.clear();
      clearReq.onsuccess = () => {
        for (const product of products) {
          store.put(product);
        }
      };
    };
  });
}

export async function createTransaction(
  input: CreateTransactionInput,
): Promise<TransactionRecord> {
  if (!input.id) {
    throw new Error('ID transaksi wajib diisi.');
  }
  if (!input.items.length) {
    throw new Error('Keranjang masih kosong.');
  }
  const aggregated = aggregateInputItems(input.items);

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    let candidateId = isValidTransactionId(input.id) ? input.id : createTransactionId();
    let resolvedUnique = false;

    for (let attempt = 0; attempt < MAX_TRANSACTION_ID_ATTEMPTS; attempt += 1) {
      const existing = demoMemoryDb.transactions.get(candidateId);
      if (!existing) {
        resolvedUnique = true;
        break;
      }
      if (attempt === 0 && isSameTransactionPayload(existing, aggregated, input)) {
        return existing;
      }
      if (attempt < MAX_TRANSACTION_ID_ATTEMPTS - 1) {
        candidateId = createTransactionId();
      }
    }

    if (!resolvedUnique) {
      throw new Error(
        'Nomor transaksi bertabrakan setelah 5 kali percobaan. Transaksi belum tersimpan, silakan coba lagi.',
      );
    }

    if (demoMemoryDb.transactions.size >= DEMO_LIMITS.MAX_TRANSACTIONS) {
      throw new Error(
        `Batas mode demo tercapai (maksimal ${DEMO_LIMITS.MAX_TRANSACTIONS} transaksi). Silakan login dengan Google untuk membuka akses penuh.`,
      );
    }

    const lineItems: TransactionLineItem[] = [];
    const productsToUpdate: ProductItem[] = [];
    const movementsToCreate: StockMovementItem[] = [];

    for (const [productId, qty] of aggregated.entries()) {
      const product = demoMemoryDb.products.get(productId);
      if (!product) {
        throw new Error('Produk tidak ditemukan atau telah dihapus.');
      }
      if (product.jenis === 'produk' && product.stok !== null) {
        if (product.stok < qty) {
          throw new Error(`Stok "${product.nama}" tersisa ${product.stok}.`);
        }
        const before = Math.max(0, Math.trunc(product.stok));
        const after = Math.max(0, before - qty);
        const nowTs = Date.now();
        productsToUpdate.push({
          ...product,
          stok: after,
          updatedAt: nowTs,
        });
        movementsToCreate.push({
          id: generateUniqueId('stk'),
          productId: product.id,
          productName: product.nama,
          type: 'penjualan',
          delta: -qty,
          stokSebelum: before,
          stokSesudah: after,
          catatan: `Penjualan ${candidateId}`,
          createdAt: nowTs,
        });
      }
      const hargaJual = Math.max(0, Math.round(product.hargaJual));
      lineItems.push({
        productId: product.id,
        jenis: product.jenis,
        namaSaatDijual: product.nama,
        satuanSaatDijual: product.satuan,
        hargaJualSaatDijual: hargaJual,
        hargaModalSaatDijual:
          product.hargaModal !== null ? Math.max(0, Math.round(product.hargaModal)) : null,
        qty,
        subtotal: hargaJual * qty,
      });
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.subtotal, 0);
    const rawDiscount = Math.max(0, Math.round(input.diskon));
    const diskon = Math.min(subtotal, rawDiscount);
    const total = Math.max(0, subtotal - diskon);
    let jumlahBayar = total;
    let kembalian = 0;

    if (input.metodePembayaran === 'tunai') {
      jumlahBayar = Math.max(0, Math.round(input.jumlahBayar));
      if (jumlahBayar < total) {
        throw new Error('Pembayaran tunai kurang dari total belanja.');
      }
      kembalian = jumlahBayar - total;
    }

    const now =
      typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
        ? Math.round(input.createdAt)
        : Date.now();
    const record: TransactionRecord = {
      id: candidateId,
      createdAt: now,
      items: lineItems,
      subtotal,
      diskon,
      total,
      metodePembayaran: input.metodePembayaran,
      jumlahBayar,
      kembalian,
      status: 'selesai',
      canceledAt: null,
      cancelReason: null,
      stockRestored: false,
      staffId: input.staffId ?? null,
      staffName: input.staffName ?? null,
      customerId: input.customerId ?? null,
      customerName: input.customerName ?? null,
      shiftId: input.shiftId ?? null,
    };

    for (const updatedProduct of productsToUpdate) {
      demoMemoryDb.products.set(updatedProduct.id, updatedProduct);
    }
    for (const movement of movementsToCreate) {
      demoMemoryDb.stockMovements.set(movement.id, movement);
    }
    demoMemoryDb.transactions.set(record.id, record);
    advanceDailyTransactionSeq(record.id, record.createdAt);

    emitLocalChange({
      type: 'transaction_create',
      transaction: record,
      updatedProducts: productsToUpdate,
      stockMovements: movementsToCreate,
    });
    return record;
  }

  const db = await openDatabase();

  return await new Promise<TransactionRecord>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_TRANSACTIONS, STORE_PRODUCTS, STORE_STOCK_MOVEMENTS],
      'readwrite',
    );
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore if already aborting
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Transaksi dibatalkan.'));
      }
    };

    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan transaksi.'));
      }
    };

    tx.oncomplete = () => {
      db.close();
    };

    const startProcessing = (finalTxId: string) => {
      const entries = Array.from(aggregated.entries());
      const lineItems: TransactionLineItem[] = [];
      const productsToUpdate: ProductItem[] = [];
      const movementsToCreate: StockMovementItem[] = [];
      let index = 0;

      const processNext = () => {
        if (index >= entries.length) {
          const subtotal = lineItems.reduce((sum, item) => sum + item.subtotal, 0);
          const rawDiscount = Math.max(0, Math.round(input.diskon));
          const diskon = Math.min(subtotal, rawDiscount);
          const total = Math.max(0, subtotal - diskon);

          let jumlahBayar = total;
          let kembalian = 0;

          if (input.metodePembayaran === 'tunai') {
            jumlahBayar = Math.max(0, Math.round(input.jumlahBayar));
            if (jumlahBayar < total) {
              fail('Pembayaran tunai kurang dari total belanja.');
              return;
            }
            kembalian = jumlahBayar - total;
          }

          const now =
            typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
              ? Math.round(input.createdAt)
              : Date.now();
          const record: TransactionRecord = {
            id: finalTxId,
            createdAt: now,
            items: lineItems,
            subtotal,
            diskon,
            total,
            metodePembayaran: input.metodePembayaran,
            jumlahBayar,
            kembalian,
            status: 'selesai',
            canceledAt: null,
            cancelReason: null,
            stockRestored: false,
            staffId: input.staffId ?? null,
            staffName: input.staffName ?? null,
            customerId: input.customerId ?? null,
            customerName: input.customerName ?? null,
            shiftId: input.shiftId ?? null,
          };

          for (const updatedProduct of productsToUpdate) {
            productStore.put(updatedProduct);
          }

          for (const movement of movementsToCreate) {
            movementStore.put(movement);
          }

          const putTxReq = txStore.put(record);
          putTxReq.onerror = () => fail('Gagal menyimpan transaksi ke IndexedDB.');
          putTxReq.onsuccess = () => {
            settled = true;
            advanceDailyTransactionSeq(record.id, record.createdAt);
            emitLocalChange({
              type: 'transaction_create',
              transaction: record,
              updatedProducts: productsToUpdate,
              stockMovements: movementsToCreate,
            });
            resolve(record);
          };
          return;
        }

        const [productId, qty] = entries[index];
        index += 1;

        const prodReq = productStore.get(productId);
        prodReq.onerror = () => fail('Gagal membaca data produk.');
        prodReq.onsuccess = () => {
          const product = prodReq.result as ProductItem | undefined;
          if (!product) {
            fail('Produk tidak ditemukan atau telah dihapus.');
            return;
          }

          if (product.jenis === 'produk' && product.stok !== null) {
            if (product.stok < qty) {
              fail(`Stok "${product.nama}" tersisa ${product.stok}.`);
              return;
            }
            const before = Math.max(0, Math.trunc(product.stok));
            const after = Math.max(0, before - qty);
            const nowTs = Date.now();
            productsToUpdate.push({
              ...product,
              stok: after,
              updatedAt: nowTs,
            });
            movementsToCreate.push({
              id: generateUniqueId('stk'),
              productId: product.id,
              productName: product.nama,
              type: 'penjualan',
              delta: -qty,
              stokSebelum: before,
              stokSesudah: after,
              catatan: `Penjualan ${finalTxId}`,
              createdAt: nowTs,
            });
          }

          const hargaJual = Math.max(0, Math.round(product.hargaJual));
          const subtotalLine = hargaJual * qty;

          lineItems.push({
            productId: product.id,
            jenis: product.jenis,
            namaSaatDijual: product.nama,
            satuanSaatDijual: product.satuan,
            hargaJualSaatDijual: hargaJual,
            hargaModalSaatDijual:
              product.hargaModal !== null ? Math.max(0, Math.round(product.hargaModal)) : null,
            qty,
            subtotal: subtotalLine,
          });

          processNext();
        };
      };

      processNext();
    };

    const beginWithUniqueId = (finalTxId: string) => {
      if (!isUserLoggedIn()) {
        const countReq = txStore.count();
        countReq.onerror = () => fail('Gagal memeriksa batas transaksi demo.');
        countReq.onsuccess = () => {
          if (countReq.result >= DEMO_LIMITS.MAX_TRANSACTIONS) {
            fail(
              `Batas mode demo tercapai (maksimal ${DEMO_LIMITS.MAX_TRANSACTIONS} transaksi). Silakan login dengan Google untuk membuka akses penuh.`,
            );
            return;
          }
          startProcessing(finalTxId);
        };
      } else {
        startProcessing(finalTxId);
      }
    };

    // Idempotency & collision guard:
    // - Jika ID sudah ada dengan isi SAMA (pengiriman ulang transaksi yang sama), kembalikan tanpa memotong stok lagi.
    // - Jika ID sudah ada dengan isi BERBEDA (bentrok), buat ID baru lalu coba simpan hingga 5 kali percobaan.
    const tryCandidate = (candidateId: string, attempt: number) => {
      const existingReq = txStore.get(candidateId);
      existingReq.onerror = () => fail('Gagal memeriksa ID transaksi.');
      existingReq.onsuccess = () => {
        const existing = existingReq.result as TransactionRecord | undefined;
        if (!existing) {
          beginWithUniqueId(candidateId);
          return;
        }
        if (attempt === 0 && isSameTransactionPayload(existing, aggregated, input)) {
          settled = true;
          resolve(existing);
          return;
        }
        if (attempt + 1 >= MAX_TRANSACTION_ID_ATTEMPTS) {
          fail(
            'Nomor transaksi bertabrakan setelah 5 kali percobaan. Transaksi belum tersimpan, silakan coba lagi.',
          );
          return;
        }
        tryCandidate(createTransactionId(), attempt + 1);
      };
    };

    const initialId = isValidTransactionId(input.id) ? input.id : createTransactionId();
    tryCandidate(initialId, 0);
  });
}

export async function loadTransactions(): Promise<TransactionRecord[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.transactions.values()).sort((a, b) => b.createdAt - a.createdAt);
  }
  try {
    const db = await openDatabase();
    return await new Promise<TransactionRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TRANSACTIONS, 'readonly');
      const store = tx.objectStore(STORE_TRANSACTIONS);
      const req = store.getAll();

      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as TransactionRecord[]) : [];
        const sorted = [...rows].sort((a, b) => b.createdAt - a.createdAt);
        resolve(sorted);
      };

      req.onerror = () => reject(req.error ?? new Error('Gagal membaca riwayat transaksi'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function cancelTransaction(
  transactionId: string,
  reason: string,
): Promise<TransactionRecord> {
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('Alasan pembatalan wajib diisi.');
  }

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const record = demoMemoryDb.transactions.get(transactionId);
    if (!record) {
      throw new Error('Transaksi tidak ditemukan.');
    }
    if (record.status === 'dibatalkan' || record.stockRestored === true) {
      throw new Error('Transaksi ini sudah pernah dibatalkan.');
    }
    const qtyByProduct = new Map<string, number>();
    for (const line of record.items) {
      const q = Math.max(0, Math.trunc(line.qty));
      if (q > 0) {
        qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + q);
      }
    }
    const now = Date.now();
    const restoredProducts: ProductItem[] = [];
    const movementsToCreate: StockMovementItem[] = [];
    for (const [productId, restoreQty] of qtyByProduct.entries()) {
      const product = demoMemoryDb.products.get(productId);
      if (product && product.jenis === 'produk' && product.stok !== null) {
        const before = Math.max(0, Math.trunc(product.stok));
        const after = before + restoreQty;
        const updatedProduct: ProductItem = {
          ...product,
          stok: after,
          updatedAt: now,
        };
        restoredProducts.push(updatedProduct);
        demoMemoryDb.products.set(updatedProduct.id, updatedProduct);
        const movement: StockMovementItem = {
          id: generateUniqueId('stk'),
          productId: product.id,
          productName: product.nama,
          type: 'batal_penjualan',
          delta: restoreQty,
          stokSebelum: before,
          stokSesudah: after,
          catatan: `Batal ${record.id}: ${trimmedReason}`.slice(0, 200),
          createdAt: now,
        };
        movementsToCreate.push(movement);
        demoMemoryDb.stockMovements.set(movement.id, movement);
      }
    }
    const updatedRecord: TransactionRecord = {
      ...record,
      status: 'dibatalkan',
      canceledAt: now,
      cancelReason: trimmedReason,
      stockRestored: true,
    };
    demoMemoryDb.transactions.set(updatedRecord.id, updatedRecord);
    emitLocalChange({
      type: 'transaction_cancel',
      transaction: updatedRecord,
      updatedProducts: restoredProducts,
      stockMovements: movementsToCreate,
    });
    return updatedRecord;
  }

  const db = await openDatabase();
  return await new Promise<TransactionRecord>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_TRANSACTIONS, STORE_PRODUCTS, STORE_STOCK_MOVEMENTS],
      'readwrite',
    );
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Pembatalan transaksi dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal membatalkan transaksi.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
    };

    const getTxReq = txStore.get(transactionId);
    getTxReq.onerror = () => fail('Gagal membaca transaksi.');
    getTxReq.onsuccess = () => {
      const record = getTxReq.result as TransactionRecord | undefined;
      if (!record) {
        fail('Transaksi tidak ditemukan.');
        return;
      }

      if (record.status === 'dibatalkan' || record.stockRestored === true) {
        fail('Transaksi ini sudah pernah dibatalkan.');
        return;
      }

      const qtyByProduct = new Map<string, number>();
      for (const line of record.items) {
        const q = Math.max(0, Math.trunc(line.qty));
        if (q > 0) {
          qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + q);
        }
      }

      const entries = Array.from(qtyByProduct.entries());
      const restoredProducts: ProductItem[] = [];
      const movementsToCreate: StockMovementItem[] = [];
      const now = Date.now();
      let idx = 0;

      const restoreNextProduct = () => {
        if (idx >= entries.length) {
          const updatedRecord: TransactionRecord = {
            ...record,
            status: 'dibatalkan',
            canceledAt: now,
            cancelReason: trimmedReason,
            stockRestored: true,
          };

          for (const movement of movementsToCreate) {
            movementStore.put(movement);
          }

          const putReq = txStore.put(updatedRecord);
          putReq.onerror = () => fail('Gagal menyimpan status batal transaksi.');
          putReq.onsuccess = () => {
            settled = true;
            emitLocalChange({
              type: 'transaction_cancel',
              transaction: updatedRecord,
              updatedProducts: restoredProducts,
              stockMovements: movementsToCreate,
            });
            resolve(updatedRecord);
          };
          return;
        }

        const [productId, restoreQty] = entries[idx];
        idx += 1;

        const prodReq = productStore.get(productId);
        prodReq.onerror = () => restoreNextProduct();
        prodReq.onsuccess = () => {
          const product = prodReq.result as ProductItem | undefined;
          if (product && product.jenis === 'produk' && product.stok !== null) {
            const before = Math.max(0, Math.trunc(product.stok));
            const after = before + restoreQty;
            const updatedProduct: ProductItem = {
              ...product,
              stok: after,
              updatedAt: now,
            };
            restoredProducts.push(updatedProduct);
            productStore.put(updatedProduct);
            movementsToCreate.push({
              id: generateUniqueId('stk'),
              productId: product.id,
              productName: product.nama,
              type: 'batal_penjualan',
              delta: restoreQty,
              stokSebelum: before,
              stokSesudah: after,
              catatan: `Batal ${record.id}: ${trimmedReason}`.slice(0, 200),
              createdAt: now,
            });
          }
          restoreNextProduct();
        };
      };

      restoreNextProduct();
    };
  });
}

export interface AllDatabaseSnapshot {
  settings: StoreSettings;
  products: ProductItem[];
  transactions: TransactionRecord[];
  suppliers?: SupplierItem[];
  stockMovements?: StockMovementItem[];
  shifts?: ShiftRecord[];
  customers?: CustomerRecord[];
  kasbon?: KasbonItem[];
}

export async function loadSuppliers(): Promise<SupplierItem[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.suppliers.values()).sort((a, b) =>
      a.nama.localeCompare(b.nama, 'id'),
    );
  }
  try {
    const db = await openDatabase();
    return await new Promise<SupplierItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SUPPLIERS, 'readonly');
      const store = tx.objectStore(STORE_SUPPLIERS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as SupplierItem[]) : [];
        resolve([...rows].sort((a, b) => a.nama.localeCompare(b.nama, 'id')));
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar supplier'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveSupplier(input: SupplierInput): Promise<SupplierItem> {
  const cleanName = input.nama.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Nama supplier wajib diisi.');
  }
  const now = Date.now();
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const existing = input.id ? demoMemoryDb.suppliers.get(input.id) : undefined;
    const record: SupplierItem = {
      id: input.id ?? generateUniqueId('sup'),
      nama: cleanName,
      whatsapp: input.whatsapp.trim().slice(0, 30),
      alamat: input.alamat.trim().slice(0, 240),
      catatan: input.catatan.trim().slice(0, 250),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    demoMemoryDb.suppliers.set(record.id, record);
    emitLocalChange({type: 'supplier_upsert', supplier: record});
    return record;
  }
  const db = await openDatabase();
  return await new Promise<SupplierItem>((resolve, reject) => {
    const tx = db.transaction(STORE_SUPPLIERS, 'readwrite');
    const store = tx.objectStore(STORE_SUPPLIERS);

    const finalize = (existingCreatedAt?: number) => {
      const record: SupplierItem = {
        id: input.id ?? generateUniqueId('sup'),
        nama: cleanName,
        whatsapp: input.whatsapp.trim().slice(0, 30),
        alamat: input.alamat.trim().slice(0, 240),
        catatan: input.catatan.trim().slice(0, 250),
        createdAt: existingCreatedAt ?? now,
        updatedAt: now,
      };
      const putReq = store.put(record);
      putReq.onsuccess = () => {
        emitLocalChange({type: 'supplier_upsert', supplier: record});
        resolve(record);
      };
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal menyimpan supplier.'));
    };

    if (input.id) {
      const getReq = store.get(input.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as SupplierItem | undefined;
        finalize(existing?.createdAt);
      };
      getReq.onerror = () => finalize();
    } else {
      finalize();
    }
    tx.oncomplete = () => db.close();
  });
}

export async function deleteSupplier(id: string): Promise<void> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    demoMemoryDb.suppliers.delete(id);
    emitLocalChange({type: 'supplier_delete', supplierId: id});
    return;
  }
  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SUPPLIERS, 'readwrite');
    const req = tx.objectStore(STORE_SUPPLIERS).delete(id);
    req.onsuccess = () => {
      emitLocalChange({type: 'supplier_delete', supplierId: id});
      resolve();
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal menghapus supplier.'));
    tx.oncomplete = () => db.close();
  });
}

export async function loadStockMovements(): Promise<StockMovementItem[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.stockMovements.values()).sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  }
  try {
    const db = await openDatabase();
    return await new Promise<StockMovementItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_STOCK_MOVEMENTS, 'readonly');
      const req = tx.objectStore(STORE_STOCK_MOVEMENTS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StockMovementItem[]) : [];
        resolve([...rows].sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca riwayat stok.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function recordStockIn(input: RecordStockInInput): Promise<{
  updatedProducts: ProductItem[];
  stockMovements: StockMovementItem[];
}> {
  const validItems = input.items.filter((item) => Number.isFinite(item.qty) && item.qty > 0);
  if (validItems.length === 0) {
    throw new Error('Tambahkan minimal satu produk dengan jumlah masuk lebih dari 0.');
  }

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    validItems.forEach((line, i) => {
      const idx = i + 1;
      const qty = Math.max(1, Math.round(line.qty));
      const product = demoMemoryDb.products.get(line.productId);
      if (!product || product.jenis === 'jasa') {
        throw new Error('Produk tidak ditemukan atau merupakan layanan jasa.');
      }
      const before =
        product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.trunc(product.stok))
          : 0;
      const after = before + qty;
      const effectiveHppMode: HppUpdateMode =
        line.hppMode ?? (line.updateHargaModal ? 'replace' : 'none');
      const hasNewModal =
        line.hargaModalBaru !== null &&
        Number.isFinite(line.hargaModalBaru) &&
        line.hargaModalBaru >= 0;
      let nextHargaModal = product.hargaModal;
      if (hasNewModal) {
        const cleanNewModal = Math.max(0, Math.round(line.hargaModalBaru as number));
        if (effectiveHppMode === 'replace') {
          nextHargaModal = cleanNewModal;
        } else if (effectiveHppMode === 'average') {
          if (product.hargaModal !== null && before > 0) {
            const totalCost = before * product.hargaModal + qty * cleanNewModal;
            nextHargaModal = Math.max(0, Math.round(totalCost / after));
          } else {
            nextHargaModal = cleanNewModal;
          }
        }
      }
      const updatedProduct: ProductItem = {
        ...product,
        stok: after,
        hargaModal: nextHargaModal,
        updatedAt: now + idx,
      };
      const movement: StockMovementItem = {
        id: generateUniqueId('stk'),
        productId: product.id,
        productName: product.nama,
        type: 'masuk',
        delta: qty,
        stokSebelum: before,
        stokSesudah: after,
        hargaModalBaru: hasNewModal ? Math.max(0, Math.round(line.hargaModalBaru as number)) : null,
        supplierId: input.supplierId,
        supplierName: input.supplierName ? input.supplierName.slice(0, 100) : null,
        catatan: input.catatan.trim().slice(0, 200),
        createdAt: now + idx,
      };
      updatedProducts.push(updatedProduct);
      stockMovements.push(movement);
    });
    for (const p of updatedProducts) {
      demoMemoryDb.products.set(p.id, p);
    }
    for (const m of stockMovements) {
      demoMemoryDb.stockMovements.set(m.id, m);
    }
    emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
    return {updatedProducts, stockMovements};
  }

  const db = await openDatabase();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PRODUCTS, STORE_STOCK_MOVEMENTS], 'readwrite');
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penyimpanan stok masuk dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan stok masuk.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
    };

    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    let idx = 0;

    const processNext = () => {
      if (idx >= validItems.length) {
        settled = true;
        emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
        resolve({updatedProducts, stockMovements});
        return;
      }

      const line = validItems[idx];
      idx += 1;
      const qty = Math.max(1, Math.round(line.qty));

      const req = productStore.get(line.productId);
      req.onerror = () => fail('Gagal membaca data produk.');
      req.onsuccess = () => {
        const product = req.result as ProductItem | undefined;
        if (!product || product.jenis === 'jasa') {
          fail('Produk tidak ditemukan atau merupakan layanan jasa.');
          return;
        }
        const before = product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.trunc(product.stok))
          : 0;
        const after = before + qty;
        const effectiveHppMode: HppUpdateMode =
          line.hppMode ?? (line.updateHargaModal ? 'replace' : 'none');
        const hasNewModal =
          line.hargaModalBaru !== null &&
          Number.isFinite(line.hargaModalBaru) &&
          line.hargaModalBaru >= 0;
        let nextHargaModal = product.hargaModal;
        if (hasNewModal) {
          const cleanNewModal = Math.max(0, Math.round(line.hargaModalBaru as number));
          if (effectiveHppMode === 'replace') {
            nextHargaModal = cleanNewModal;
          } else if (effectiveHppMode === 'average') {
            if (product.hargaModal !== null && before > 0) {
              const totalCost = before * product.hargaModal + qty * cleanNewModal;
              nextHargaModal = Math.max(0, Math.round(totalCost / after));
            } else {
              nextHargaModal = cleanNewModal;
            }
          }
        }

        const updatedProduct: ProductItem = {
          ...product,
          stok: after,
          hargaModal: nextHargaModal,
          updatedAt: now + idx,
        };
        const movement: StockMovementItem = {
          id: generateUniqueId('stk'),
          productId: product.id,
          productName: product.nama,
          type: 'masuk',
          delta: qty,
          stokSebelum: before,
          stokSesudah: after,
          hargaModalBaru: hasNewModal ? Math.max(0, Math.round(line.hargaModalBaru as number)) : null,
          supplierId: input.supplierId,
          supplierName: input.supplierName ? input.supplierName.slice(0, 100) : null,
          catatan: input.catatan.trim().slice(0, 200),
          createdAt: now + idx,
        };

        productStore.put(updatedProduct);
        movementStore.put(movement);
        updatedProducts.push(updatedProduct);
        stockMovements.push(movement);
        processNext();
      };
    };

    processNext();
  });
}

export async function recordStockOutBatch(input: RecordStockOutInput): Promise<{
  updatedProducts: ProductItem[];
  stockMovements: StockMovementItem[];
}> {
  const validItems = input.items.filter((item) => Number.isFinite(item.qty) && item.qty > 0);
  if (validItems.length === 0) {
    throw new Error('Tambahkan minimal satu produk dengan jumlah keluar lebih dari 0.');
  }
  const cleanReason = input.alasan.trim() || (input.type === 'retur' ? 'Retur supplier' : 'Barang keluar');
  const noteText = [cleanReason, input.catatan.trim()].filter(Boolean).join(' · ').slice(0, 200);

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    validItems.forEach((line, i) => {
      const idx = i + 1;
      const qty = Math.max(1, Math.round(line.qty));
      const product = demoMemoryDb.products.get(line.productId);
      if (!product || product.jenis === 'jasa') {
        throw new Error('Produk tidak ditemukan atau merupakan layanan jasa.');
      }
      const before =
        product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.trunc(product.stok))
          : 0;
      const actualOut = Math.min(before, qty);
      if (before <= 0) {
        throw new Error(`Stok "${product.nama}" saat ini sudah 0.`);
      }
      const after = Math.max(0, before - actualOut);
      const updatedProduct: ProductItem = {
        ...product,
        stok: after,
        updatedAt: now + idx,
      };
      const movement: StockMovementItem = {
        id: generateUniqueId('stk'),
        productId: product.id,
        productName: product.nama,
        type: input.type,
        delta: -actualOut,
        stokSebelum: before,
        stokSesudah: after,
        catatan: noteText,
        createdAt: now + idx,
      };
      updatedProducts.push(updatedProduct);
      stockMovements.push(movement);
    });
    for (const p of updatedProducts) {
      demoMemoryDb.products.set(p.id, p);
    }
    for (const m of stockMovements) {
      demoMemoryDb.stockMovements.set(m.id, m);
    }
    emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
    return {updatedProducts, stockMovements};
  }

  const db = await openDatabase();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PRODUCTS, STORE_STOCK_MOVEMENTS], 'readwrite');
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penyimpanan stok keluar dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan stok keluar.'));
      }
    };
    tx.oncomplete = () => db.close();

    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    let idx = 0;

    const processNext = () => {
      if (idx >= validItems.length) {
        settled = true;
        emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
        resolve({updatedProducts, stockMovements});
        return;
      }

      const line = validItems[idx];
      idx += 1;
      const qty = Math.max(1, Math.round(line.qty));

      const req = productStore.get(line.productId);
      req.onerror = () => fail('Gagal membaca data produk.');
      req.onsuccess = () => {
        const product = req.result as ProductItem | undefined;
        if (!product || product.jenis === 'jasa') {
          fail('Produk tidak ditemukan atau merupakan layanan jasa.');
          return;
        }
        const before =
          product.stok !== null && Number.isFinite(product.stok)
            ? Math.max(0, Math.trunc(product.stok))
            : 0;
        const actualOut = Math.min(before, qty);
        if (before <= 0) {
          fail(`Stok "${product.nama}" saat ini sudah 0.`);
          return;
        }
        const after = Math.max(0, before - actualOut);
        const updatedProduct: ProductItem = {
          ...product,
          stok: after,
          updatedAt: now + idx,
        };
        const movement: StockMovementItem = {
          id: generateUniqueId('stk'),
          productId: product.id,
          productName: product.nama,
          type: input.type,
          delta: -actualOut,
          stokSebelum: before,
          stokSesudah: after,
          catatan: noteText,
          createdAt: now + idx,
        };

        productStore.put(updatedProduct);
        movementStore.put(movement);
        updatedProducts.push(updatedProduct);
        stockMovements.push(movement);
        processNext();
      };
    };

    processNext();
  });
}

export async function recordStockOpnameBatch(input: RecordStockOpnameInput): Promise<{
  updatedProducts: ProductItem[];
  stockMovements: StockMovementItem[];
}> {
  const validItems = input.items.filter(
    (item) => Number.isFinite(item.stokFisik) && item.stokFisik >= 0,
  );
  if (validItems.length === 0) {
    throw new Error('Tidak ada perubahan stok fisik untuk disimpan.');
  }
  const cleanNote = input.catatan.trim().slice(0, 200) || 'Stock opname berkala';

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    validItems.forEach((line, i) => {
      const idx = i + 1;
      const targetQty = Math.max(0, Math.round(line.stokFisik));
      const product = demoMemoryDb.products.get(line.productId);
      if (!product || product.jenis === 'jasa') return;
      const before =
        product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.trunc(product.stok))
          : 0;
      const delta = targetQty - before;
      if (delta === 0) return;

      const updatedProduct: ProductItem = {
        ...product,
        stok: targetQty,
        updatedAt: now + idx,
      };
      const movement: StockMovementItem = {
        id: generateUniqueId('stk'),
        productId: product.id,
        productName: product.nama,
        type: 'opname',
        delta,
        stokSebelum: before,
        stokSesudah: targetQty,
        catatan: cleanNote,
        createdAt: now + idx,
      };
      updatedProducts.push(updatedProduct);
      stockMovements.push(movement);
    });
    if (updatedProducts.length === 0) {
      throw new Error('Semua stok fisik sama dengan stok sistem. Tidak ada selisih.');
    }
    for (const p of updatedProducts) {
      demoMemoryDb.products.set(p.id, p);
    }
    for (const m of stockMovements) {
      demoMemoryDb.stockMovements.set(m.id, m);
    }
    emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
    return {updatedProducts, stockMovements};
  }

  const db = await openDatabase();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PRODUCTS, STORE_STOCK_MOVEMENTS], 'readwrite');
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penyimpanan stock opname dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan stock opname.'));
      }
    };
    tx.oncomplete = () => db.close();

    const now = Date.now();
    const updatedProducts: ProductItem[] = [];
    const stockMovements: StockMovementItem[] = [];
    let idx = 0;

    const processNext = () => {
      if (idx >= validItems.length) {
        if (updatedProducts.length === 0) {
          fail('Semua stok fisik sama dengan stok sistem. Tidak ada selisih.');
          return;
        }
        settled = true;
        emitLocalChange({type: 'stock_batch', updatedProducts, stockMovements});
        resolve({updatedProducts, stockMovements});
        return;
      }

      const line = validItems[idx];
      idx += 1;
      const targetQty = Math.max(0, Math.round(line.stokFisik));

      const req = productStore.get(line.productId);
      req.onerror = () => fail('Gagal membaca data produk.');
      req.onsuccess = () => {
        const product = req.result as ProductItem | undefined;
        if (!product || product.jenis === 'jasa') {
          processNext();
          return;
        }
        const before =
          product.stok !== null && Number.isFinite(product.stok)
            ? Math.max(0, Math.trunc(product.stok))
            : 0;
        const delta = targetQty - before;
        if (delta === 0) {
          processNext();
          return;
        }

        const updatedProduct: ProductItem = {
          ...product,
          stok: targetQty,
          updatedAt: now + idx,
        };
        const movement: StockMovementItem = {
          id: generateUniqueId('stk'),
          productId: product.id,
          productName: product.nama,
          type: 'opname',
          delta,
          stokSebelum: before,
          stokSesudah: targetQty,
          catatan: cleanNote,
          createdAt: now + idx,
        };

        productStore.put(updatedProduct);
        movementStore.put(movement);
        updatedProducts.push(updatedProduct);
        stockMovements.push(movement);
        processNext();
      };
    };

    processNext();
  });
}

export async function adjustProductStock(input: AdjustStockInput): Promise<{
  updatedProduct: ProductItem;
  stockMovement: StockMovementItem;
}> {
  const cleanNote = input.catatan.trim().slice(0, 200);
  if (!cleanNote) {
    throw new Error('Isi alasan penyesuaian stok terlebih dahulu.');
  }
  if (!Number.isFinite(input.value)) {
    throw new Error('Angka stok tidak valid.');
  }

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const product = demoMemoryDb.products.get(input.productId);
    if (!product || product.jenis === 'jasa') {
      throw new Error('Produk tidak ditemukan atau merupakan layanan jasa.');
    }
    const before =
      product.stok !== null && Number.isFinite(product.stok)
        ? Math.max(0, Math.trunc(product.stok))
        : 0;
    const rawValue = Math.round(input.value);
    const after = input.mode === 'set' ? Math.max(0, rawValue) : Math.max(0, before + rawValue);
    const delta = after - before;
    const now = Date.now();
    const updatedProduct: ProductItem = {
      ...product,
      stok: after,
      updatedAt: now,
    };
    const stockMovement: StockMovementItem = {
      id: generateUniqueId('stk'),
      productId: product.id,
      productName: product.nama,
      type: input.type,
      delta,
      stokSebelum: before,
      stokSesudah: after,
      catatan: cleanNote,
      createdAt: now,
    };
    demoMemoryDb.products.set(updatedProduct.id, updatedProduct);
    demoMemoryDb.stockMovements.set(stockMovement.id, stockMovement);
    emitLocalChange({
      type: 'stock_batch',
      updatedProducts: [updatedProduct],
      stockMovements: [stockMovement],
    });
    return {updatedProduct, stockMovement};
  }

  const db = await openDatabase();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PRODUCTS, STORE_STOCK_MOVEMENTS], 'readwrite');
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);

    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penyesuaian stok dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menyimpan penyesuaian stok.'));
      }
    };
    tx.oncomplete = () => db.close();

    const req = productStore.get(input.productId);
    req.onerror = () => fail('Gagal membaca data produk.');
    req.onsuccess = () => {
      const product = req.result as ProductItem | undefined;
      if (!product || product.jenis === 'jasa') {
        fail('Produk tidak ditemukan atau merupakan layanan jasa.');
        return;
      }

      const before =
        product.stok !== null && Number.isFinite(product.stok)
          ? Math.max(0, Math.trunc(product.stok))
          : 0;
      const rawValue = Math.round(input.value);
      const after = input.mode === 'set' ? Math.max(0, rawValue) : Math.max(0, before + rawValue);
      const delta = after - before;
      const now = Date.now();

      const updatedProduct: ProductItem = {
        ...product,
        stok: after,
        updatedAt: now,
      };
      const stockMovement: StockMovementItem = {
        id: generateUniqueId('stk'),
        productId: product.id,
        productName: product.nama,
        type: input.type,
        delta,
        stokSebelum: before,
        stokSesudah: after,
        catatan: cleanNote,
        createdAt: now,
      };

      productStore.put(updatedProduct);
      movementStore.put(stockMovement);
      settled = true;
      emitLocalChange({
        type: 'stock_batch',
        updatedProducts: [updatedProduct],
        stockMovements: [stockMovement],
      });
      resolve({updatedProduct, stockMovement});
    };
  });
}

export async function exportAllDataSnapshot(): Promise<AllDatabaseSnapshot> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return {
      settings: normalizeStoreRecord(demoMemoryDb.settings),
      products: Array.from(demoMemoryDb.products.values()).sort(
        (a, b) => b.updatedAt - a.updatedAt,
      ),
      transactions: Array.from(demoMemoryDb.transactions.values()).sort(
        (a, b) => b.createdAt - a.createdAt,
      ),
      suppliers: Array.from(demoMemoryDb.suppliers.values()).sort((a, b) =>
        a.nama.localeCompare(b.nama, 'id'),
      ),
      stockMovements: Array.from(demoMemoryDb.stockMovements.values()).sort(
        (a, b) => b.createdAt - a.createdAt,
      ),
      shifts: Array.from(demoMemoryDb.shifts.values()).sort((a, b) => b.openedAt - a.openedAt),
      customers: Array.from(demoMemoryDb.customers.values()).sort((a, b) =>
        a.nama.localeCompare(b.nama, 'id'),
      ),
      kasbon: Array.from(demoMemoryDb.kasbon.values()).sort((a, b) => b.updatedAt - a.updatedAt),
    };
  }
  const db = await openDatabase();
  return await new Promise<AllDatabaseSnapshot>((resolve, reject) => {
    const tx = db.transaction(
      [
        STORE_SETTINGS,
        STORE_PRODUCTS,
        STORE_TRANSACTIONS,
        STORE_SUPPLIERS,
        STORE_STOCK_MOVEMENTS,
        STORE_SHIFTS,
        STORE_CUSTOMERS,
        STORE_KASBON,
      ],
      'readonly',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const supplierStore = tx.objectStore(STORE_SUPPLIERS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);
    const shiftStore = tx.objectStore(STORE_SHIFTS);
    const customerStore = tx.objectStore(STORE_CUSTOMERS);
    const kasbonStore = tx.objectStore(STORE_KASBON);

    let settingsResult: Partial<StoreSettings> | undefined;
    let productsResult: ProductItem[] = [];
    let transactionsResult: TransactionRecord[] = [];
    let suppliersResult: SupplierItem[] = [];
    let movementsResult: StockMovementItem[] = [];
    let shiftsResult: ShiftRecord[] = [];
    let customersResult: CustomerRecord[] = [];
    let kasbonResult: KasbonItem[] = [];

    const reqSettings = settingsStore.get(SETTINGS_KEY);
    reqSettings.onsuccess = () => {
      settingsResult = reqSettings.result as Partial<StoreSettings> | undefined;
    };

    const reqProducts = productStore.getAll();
    reqProducts.onsuccess = () => {
      productsResult = Array.isArray(reqProducts.result)
        ? (reqProducts.result as ProductItem[])
        : [];
    };

    const reqTransactions = txStore.getAll();
    reqTransactions.onsuccess = () => {
      transactionsResult = Array.isArray(reqTransactions.result)
        ? (reqTransactions.result as TransactionRecord[])
        : [];
    };

    const reqSuppliers = supplierStore.getAll();
    reqSuppliers.onsuccess = () => {
      suppliersResult = Array.isArray(reqSuppliers.result)
        ? (reqSuppliers.result as SupplierItem[])
        : [];
    };

    const reqMovements = movementStore.getAll();
    reqMovements.onsuccess = () => {
      movementsResult = Array.isArray(reqMovements.result)
        ? (reqMovements.result as StockMovementItem[])
        : [];
    };

    const reqShifts = shiftStore.getAll();
    reqShifts.onsuccess = () => {
      shiftsResult = Array.isArray(reqShifts.result) ? (reqShifts.result as ShiftRecord[]) : [];
    };

    const reqCustomers = customerStore.getAll();
    reqCustomers.onsuccess = () => {
      customersResult = Array.isArray(reqCustomers.result)
        ? (reqCustomers.result as CustomerRecord[])
        : [];
    };

    const reqKasbon = kasbonStore.getAll();
    reqKasbon.onsuccess = () => {
      kasbonResult = Array.isArray(reqKasbon.result) ? (reqKasbon.result as KasbonItem[]) : [];
    };

    tx.onerror = () => reject(tx.error ?? new Error('Gagal membaca data untuk backup.'));
    tx.onabort = () => reject(new Error('Pembacaan data backup dibatalkan.'));
    tx.oncomplete = () => {
      db.close();
      const normalizedSettings = normalizeStoreRecord(settingsResult);

      resolve({
        settings: normalizedSettings,
        products: [...productsResult].sort((a, b) => b.updatedAt - a.updatedAt),
        transactions: [...transactionsResult].sort((a, b) => b.createdAt - a.createdAt),
        suppliers: [...suppliersResult].sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
        stockMovements: [...movementsResult].sort((a, b) => b.createdAt - a.createdAt),
        shifts: [...shiftsResult].sort((a, b) => b.openedAt - a.openedAt),
        customers: [...customersResult].sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
        kasbon: [...kasbonResult].sort((a, b) => b.updatedAt - a.updatedAt),
      });
    };
  });
}

export async function restoreAllDataSnapshot(
  snapshot: AllDatabaseSnapshot,
): Promise<StoreSettings> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    if (snapshot.products.length > DEMO_LIMITS.MAX_PRODUCTS) {
      throw new DemoLimitError(
        'product',
        `Mode Demo dibatasi maksimal ${DEMO_LIMITS.MAX_PRODUCTS} produk. Masuk dengan akun berlisensi untuk memulihkan seluruh backup.`,
      );
    }
    if (snapshot.transactions.length > DEMO_LIMITS.MAX_TRANSACTIONS) {
      throw new DemoLimitError(
        'transaction',
        `Mode Demo dibatasi maksimal ${DEMO_LIMITS.MAX_TRANSACTIONS} transaksi. Masuk dengan akun berlisensi untuk memulihkan seluruh backup.`,
      );
    }
    demoMemoryDb.settings = normalizeStoreRecord(snapshot.settings);
    demoMemoryDb.products = new Map(snapshot.products.map((p) => [p.id, p]));
    demoMemoryDb.transactions = new Map(snapshot.transactions.map((t) => [t.id, t]));
    demoMemoryDb.suppliers = new Map((snapshot.suppliers ?? []).map((s) => [s.id, s]));
    demoMemoryDb.stockMovements = new Map((snapshot.stockMovements ?? []).map((m) => [m.id, m]));
    demoMemoryDb.shifts = new Map((snapshot.shifts ?? []).map((s) => [s.id, s]));
    demoMemoryDb.customers = new Map((snapshot.customers ?? []).map((c) => [c.id, c]));
    demoMemoryDb.kasbon = new Map((snapshot.kasbon ?? []).map((k) => [k.id, k]));
    recalculateDailySeqFromTransactions(snapshot.transactions);
    emitLocalChange({type: 'restore', snapshot});
    return demoMemoryDb.settings;
  }
  const db = await openDatabase();
  return await new Promise<StoreSettings>((resolve, reject) => {
    const tx = db.transaction(
      [
        STORE_SETTINGS,
        STORE_PRODUCTS,
        STORE_TRANSACTIONS,
        STORE_SUPPLIERS,
        STORE_STOCK_MOVEMENTS,
        STORE_SHIFTS,
        STORE_CUSTOMERS,
        STORE_KASBON,
      ],
      'readwrite',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const supplierStore = tx.objectStore(STORE_SUPPLIERS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);
    const shiftStore = tx.objectStore(STORE_SHIFTS);
    const customerStore = tx.objectStore(STORE_CUSTOMERS);
    const kasbonStore = tx.objectStore(STORE_KASBON);

    let settled = false;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(err);
    };

    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal memulihkan data. Data lama tetap utuh.'));
      }
    };
    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Pemulihan data dibatalkan. Data lama tetap utuh.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
      if (!settled) {
        settled = true;
        recalculateDailySeqFromTransactions(snapshot.transactions);
        emitLocalChange({type: 'restore', snapshot});
        resolve(snapshot.settings);
      }
    };

    try {
      settingsStore.clear();
      productStore.clear();
      txStore.clear();
      supplierStore.clear();
      movementStore.clear();
      shiftStore.clear();
      customerStore.clear();
      kasbonStore.clear();

      settingsStore.put({
        ...snapshot.settings,
        id: 'store_profile',
      });

      for (const product of snapshot.products) {
        productStore.put(product);
      }

      for (const record of snapshot.transactions) {
        txStore.put(record);
      }

      for (const supplier of snapshot.suppliers ?? []) {
        supplierStore.put(supplier);
      }

      for (const movement of snapshot.stockMovements ?? []) {
        movementStore.put(movement);
      }

      for (const shift of snapshot.shifts ?? []) {
        shiftStore.put(shift);
      }

      for (const customer of snapshot.customers ?? []) {
        customerStore.put(customer);
      }

      for (const item of snapshot.kasbon ?? []) {
        kasbonStore.put(item);
      }
    } catch {
      fail(new Error('Terjadi kesalahan saat menulis data backup. Data lama tetap utuh.'));
    }
  });
}

export async function appendProductsSnapshot(
  products: ProductItem[],
): Promise<{added: number; updated: number; total: number}> {
  if (products.length === 0) {
    return {added: 0, updated: 0, total: 0};
  }
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    let added = 0;
    let updated = 0;
    const savedProducts: ProductItem[] = [];
    const now = Date.now();
    for (const item of products) {
      const exists = demoMemoryDb.products.has(item.id);
      if (!exists && demoMemoryDb.products.size >= DEMO_LIMITS.MAX_PRODUCTS) {
        throw new DemoLimitError(
          'product',
          `Batas mode demo tercapai (maksimal ${DEMO_LIMITS.MAX_PRODUCTS} produk).`,
        );
      }
      const normalized: ProductItem = {
        ...item,
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : now,
        updatedAt: now,
      };
      if (exists) {
        updated += 1;
      } else {
        added += 1;
      }
      demoMemoryDb.products.set(normalized.id, normalized);
      savedProducts.push(normalized);
    }
    if (savedProducts.length > 0) {
      emitLocalChange({type: 'products_batch', products: savedProducts});
    }
    return {added, updated, total: savedProducts.length};
  }
  const db = await openDatabase();
  return await new Promise<{added: number; updated: number; total: number}>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);

    let added = 0;
    let updated = 0;
    const savedProducts: ProductItem[] = [];
    const now = Date.now();

    const existingReq = store.getAllKeys();
    existingReq.onsuccess = () => {
      const existingKeys = new Set<string>(
        (existingReq.result ?? []).map((key) => String(key)),
      );
      try {
        for (const item of products) {
          const normalized: ProductItem = {
            ...item,
            createdAt:
              typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
                ? item.createdAt
                : now,
            updatedAt: now,
          };
          if (existingKeys.has(normalized.id)) {
            updated += 1;
          } else {
            added += 1;
            existingKeys.add(normalized.id);
          }
          store.put(normalized);
          savedProducts.push(normalized);
        }
      } catch {
        try {
          tx.abort();
        } catch {
          // ignore
        }
        reject(new Error('Gagal menambahkan daftar produk ke penyimpanan lokal.'));
      }
    };
    existingReq.onerror = () =>
      reject(existingReq.error ?? new Error('Gagal memeriksa daftar produk saat ini.'));
    tx.onerror = () =>
      reject(tx.error ?? new Error('Gagal menyimpan daftar produk ke penyimpanan lokal.'));
    tx.oncomplete = () => {
      db.close();
      if (savedProducts.length > 0) {
        emitLocalChange({type: 'products_batch', products: savedProducts});
      }
      resolve({added, updated, total: savedProducts.length});
    };
  });
}

export type ResetMode = 'transactions_only' | 'transactions_and_products';

export interface DataCounts {
  productCount: number;
  transactionCount: number;
}

export async function getDataCounts(): Promise<DataCounts> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return {
      productCount: demoMemoryDb.products.size,
      transactionCount: demoMemoryDb.transactions.size,
    };
  }
  const db = await openDatabase();
  return await new Promise<DataCounts>((resolve, reject) => {
    const tx = db.transaction([STORE_PRODUCTS, STORE_TRANSACTIONS], 'readonly');
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);

    let productCount = 0;
    let transactionCount = 0;

    const reqProd = productStore.count();
    reqProd.onsuccess = () => {
      productCount = reqProd.result;
    };

    const reqTx = txStore.count();
    reqTx.onsuccess = () => {
      transactionCount = reqTx.result;
    };

    tx.onerror = () => reject(tx.error ?? new Error('Gagal menghitung jumlah data.'));
    tx.oncomplete = () => {
      db.close();
      resolve({productCount, transactionCount});
    };
  });
}

export async function resetStoreData(mode: ResetMode): Promise<void> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    demoMemoryDb.transactions.clear();
    demoMemoryDb.shifts.clear();
    if (mode === 'transactions_and_products') {
      demoMemoryDb.products.clear();
      demoMemoryDb.stockMovements.clear();
      demoMemoryDb.customers.clear();
    }
    emitLocalChange({type: 'reset', mode});
    return;
  }
  const db = await openDatabase();
  const stores =
    mode === 'transactions_only'
      ? [STORE_TRANSACTIONS, STORE_SHIFTS]
      : [STORE_TRANSACTIONS, STORE_PRODUCTS, STORE_STOCK_MOVEMENTS, STORE_SHIFTS, STORE_CUSTOMERS];

  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    let settled = false;

    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menghapus data.'));
      }
    };
    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penghapusan data dibatalkan.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
      if (!settled) {
        settled = true;
        emitLocalChange({type: 'reset', mode});
        resolve();
      }
    };

    try {
      tx.objectStore(STORE_TRANSACTIONS).clear();
      tx.objectStore(STORE_SHIFTS).clear();
      if (mode === 'transactions_and_products') {
        tx.objectStore(STORE_PRODUCTS).clear();
        tx.objectStore(STORE_STOCK_MOVEMENTS).clear();
        tx.objectStore(STORE_CUSTOMERS).clear();
      }
    } catch {
      if (!settled) {
        settled = true;
        try {
          tx.abort();
        } catch {
          // ignore
        }
        reject(new Error('Gagal menghapus data dari perangkat.'));
      }
    }
  });
}

export async function mergeCloudSnapshotIntoLocal(
  settingsToApply: StoreSettings | null,
  productsToUpsert: ProductItem[],
  transactionsToUpsert: TransactionRecord[],
  suppliersToUpsert: SupplierItem[] = [],
  stockMovementsToUpsert: StockMovementItem[] = [],
  kasbonToUpsert: KasbonItem[] = [],
): Promise<void> {
  if (
    !settingsToApply &&
    productsToUpsert.length === 0 &&
    transactionsToUpsert.length === 0 &&
    suppliersToUpsert.length === 0 &&
    stockMovementsToUpsert.length === 0 &&
    kasbonToUpsert.length === 0
  ) {
    return;
  }

  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [
        STORE_SETTINGS,
        STORE_PRODUCTS,
        STORE_TRANSACTIONS,
        STORE_SUPPLIERS,
        STORE_STOCK_MOVEMENTS,
        STORE_KASBON,
      ],
      'readwrite',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const supplierStore = tx.objectStore(STORE_SUPPLIERS);
    const movementStore = tx.objectStore(STORE_STOCK_MOVEMENTS);
    const kasbonStore = tx.objectStore(STORE_KASBON);

    tx.onerror = () => reject(tx.error ?? new Error('Gagal menggabungkan data cloud ke lokal.'));
    tx.onabort = () => reject(new Error('Penggabungan data cloud dibatalkan.'));
    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    if (settingsToApply) {
      settingsStore.put({
        ...settingsToApply,
        id: 'store_profile',
      });
    }

    for (const product of productsToUpsert) {
      productStore.put(product);
    }

    for (const record of transactionsToUpsert) {
      txStore.put(record);
    }

    for (const supplier of suppliersToUpsert) {
      supplierStore.put(supplier);
    }

    for (const movement of stockMovementsToUpsert) {
      movementStore.put(movement);
    }

    for (const item of kasbonToUpsert) {
      kasbonStore.put(item);
    }
  });
}

function openDatabaseByName(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser tidak mendukung IndexedDB'));
      return;
    }

    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
        const productStore = db.createObjectStore(STORE_PRODUCTS, {keyPath: 'id'});
        productStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORE_TRANSACTIONS, {keyPath: 'id'});
        txStore.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_SUPPLIERS)) {
        const supplierStore = db.createObjectStore(STORE_SUPPLIERS, {keyPath: 'id'});
        supplierStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_STOCK_MOVEMENTS)) {
        const movementStore = db.createObjectStore(STORE_STOCK_MOVEMENTS, {keyPath: 'id'});
        movementStore.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_SHIFTS)) {
        const shiftStore = db.createObjectStore(STORE_SHIFTS, {keyPath: 'id'});
        shiftStore.createIndex('openedAt', 'openedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOMERS)) {
        const customerStore = db.createObjectStore(STORE_CUSTOMERS, {keyPath: 'id'});
        customerStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_KASBON)) {
        const kasbonStore = db.createObjectStore(STORE_KASBON, {keyPath: 'id'});
        kasbonStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

export function hasCustomStoreProfileData(settings: StoreSettings): boolean {
  const trimmedName = settings.namaUsaha.trim();
  const isCustomName =
    trimmedName.length > 0 &&
    trimmedName !== DEFAULT_STORE_SETTINGS.namaUsaha &&
    trimmedName !== 'Kasir Esefha';
  return (
    isCustomName ||
    Boolean(settings.logoDataUrl) ||
    Boolean(settings.loginBgDataUrl) ||
    Boolean(settings.headerBannerDataUrl) ||
    settings.alamat.trim().length > 0 ||
    settings.whatsapp.trim().length > 0 ||
    settings.themeId !== DEFAULT_STORE_SETTINGS.themeId ||
    (settings.cashierLayout ?? DEFAULT_STORE_SETTINGS.cashierLayout) !==
      DEFAULT_STORE_SETTINGS.cashierLayout
  );
}

export interface DemoMigrationSummary {
  snapshot: AllDatabaseSnapshot;
  productCount: number;
  transactionCount: number;
  supplierCount: number;
  hasConfiguredProfile: boolean;
}

export async function getDemoMigrationSummary(): Promise<DemoMigrationSummary> {
  // Mode Demo kini murni sementara di memori (RAM) dan tidak disimpan di perangkat maupun dimigrasi ke akun resmi.
  deleteLegacyDemoIndexedDb();
  const snapshot: AllDatabaseSnapshot = {
    settings: {...DEFAULT_STORE_SETTINGS},
    products: [],
    transactions: [],
    suppliers: [],
    stockMovements: [],
    shifts: [],
    customers: [],
  };
  return {
    snapshot,
    productCount: 0,
    transactionCount: 0,
    supplierCount: 0,
    hasConfiguredProfile: false,
  };
}

export async function clearDemoDatabase(): Promise<StoreSettings> {
  resetDemoMemoryDb();
  deleteLegacyDemoIndexedDb();
  return {...DEFAULT_STORE_SETTINGS};
}

export async function mergeDemoDataIntoCurrentDatabase(
  demoSnapshot: AllDatabaseSnapshot,
): Promise<{
  appliedSettings: StoreSettings | null;
  migratedProducts: ProductItem[];
  migratedTransactions: TransactionRecord[];
  migratedSuppliers: SupplierItem[];
  migratedMovements: StockMovementItem[];
}> {
  const currentSettings = await loadStoreSettings();
  const shouldApplyDemoSettings =
    hasCustomStoreProfileData(demoSnapshot.settings) &&
    (!hasCustomStoreProfileData(currentSettings) ||
      demoSnapshot.settings.updatedAt > currentSettings.updatedAt);
  const appliedSettings = shouldApplyDemoSettings
    ? {
        ...demoSnapshot.settings,
        id: 'store_profile' as const,
        updatedAt: Math.max(demoSnapshot.settings.updatedAt, Date.now()),
      }
    : null;

  await mergeCloudSnapshotIntoLocal(
    appliedSettings,
    demoSnapshot.products,
    demoSnapshot.transactions,
    demoSnapshot.suppliers ?? [],
    demoSnapshot.stockMovements ?? [],
  );

  await clearDemoDatabase();

  return {
    appliedSettings,
    migratedProducts: demoSnapshot.products,
    migratedTransactions: demoSnapshot.transactions,
    migratedSuppliers: demoSnapshot.suppliers ?? [],
    migratedMovements: demoSnapshot.stockMovements ?? [],
  };
}

export async function clearAllLocalDataForAccountSwitch(): Promise<StoreSettings> {
  return clearDemoDatabase();
}

export function computeShiftLiveStats(
  shift: ShiftRecord,
  transactions: TransactionRecord[],
): ShiftLiveStats {
  let cashSales = 0;
  let nonCashSales = 0;
  let transactionCount = 0;

  for (const tx of transactions) {
    if (tx.status === 'dibatalkan') continue;
    const belongsToShift =
      tx.shiftId === shift.id ||
      (!tx.shiftId && tx.createdAt >= shift.openedAt && (shift.closedAt === null || tx.createdAt <= shift.closedAt));
    if (!belongsToShift) continue;

    const total = Math.max(0, Math.round(tx.total));
    if (tx.metodePembayaran === 'tunai') {
      cashSales += total;
    } else {
      nonCashSales += total;
    }
    transactionCount += 1;
  }

  return {
    cashSales,
    nonCashSales,
    totalSales: cashSales + nonCashSales,
    transactionCount,
    expectedCash: Math.max(0, Math.round(shift.openingCash)) + cashSales,
  };
}

export async function loadShifts(): Promise<ShiftRecord[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.shifts.values()).sort((a, b) => b.openedAt - a.openedAt);
  }
  try {
    const db = await openDatabase();
    return await new Promise<ShiftRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SHIFTS, 'readonly');
      const req = tx.objectStore(STORE_SHIFTS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as ShiftRecord[]) : [];
        resolve([...rows].sort((a, b) => b.openedAt - a.openedAt));
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar shift'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function getActiveShift(): Promise<ShiftRecord | null> {
  const shifts = await loadShifts();
  return shifts.find((s) => s.status === 'open') ?? null;
}

export async function openShift(input: {
  openingCash: number;
  openedBy: string;
  staffId?: string | null;
  note?: string;
}): Promise<ShiftRecord> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const hasOpen = Array.from(demoMemoryDb.shifts.values()).some((s) => s.status === 'open');
    if (hasOpen) {
      throw new Error('Masih ada shift kasir yang aktif. Tutup shift sebelumnya terlebih dahulu.');
    }
    const now = Date.now();
    const record: ShiftRecord = {
      id: generateUniqueId('shf'),
      status: 'open',
      openedAt: now,
      closedAt: null,
      openedBy: input.openedBy.trim().slice(0, 80) || 'Owner',
      staffId: input.staffId ?? null,
      openingCash: Math.max(0, Math.round(input.openingCash)),
      countedCash: null,
      expectedCash: null,
      difference: null,
      cashSales: 0,
      nonCashSales: 0,
      totalSales: 0,
      transactionCount: 0,
      note: (input.note ?? '').trim().slice(0, 200),
    };
    demoMemoryDb.shifts.set(record.id, record);
    return record;
  }
  const db = await openDatabase();
  return await new Promise<ShiftRecord>((resolve, reject) => {
    const tx = db.transaction(STORE_SHIFTS, 'readwrite');
    const store = tx.objectStore(STORE_SHIFTS);
    const getAllReq = store.getAll();
    let settled = false;

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Pembukaan shift dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal membuka shift.'));
      }
    };
    tx.oncomplete = () => db.close();

    getAllReq.onerror = () => fail('Gagal memeriksa shift aktif.');
    getAllReq.onsuccess = () => {
      const rows = Array.isArray(getAllReq.result) ? (getAllReq.result as ShiftRecord[]) : [];
      if (rows.some((s) => s.status === 'open')) {
        fail('Masih ada shift kasir yang aktif. Tutup shift sebelumnya terlebih dahulu.');
        return;
      }

      const now = Date.now();
      const record: ShiftRecord = {
        id: generateUniqueId('shf'),
        status: 'open',
        openedAt: now,
        closedAt: null,
        openedBy: input.openedBy.trim().slice(0, 80) || 'Owner',
        staffId: input.staffId ?? null,
        openingCash: Math.max(0, Math.round(input.openingCash)),
        countedCash: null,
        expectedCash: null,
        difference: null,
        cashSales: 0,
        nonCashSales: 0,
        totalSales: 0,
        transactionCount: 0,
        note: (input.note ?? '').trim().slice(0, 200),
      };

      const putReq = store.put(record);
      putReq.onerror = () => fail('Gagal menyimpan shift baru.');
      putReq.onsuccess = () => {
        settled = true;
        resolve(record);
      };
    };
  });
}

export async function closeShift(input: {
  shiftId: string;
  countedCash: number;
  note?: string;
}): Promise<ShiftRecord> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const shift = demoMemoryDb.shifts.get(input.shiftId);
    if (!shift) {
      throw new Error('Data shift tidak ditemukan.');
    }
    if (shift.status === 'closed') {
      throw new Error('Shift ini sudah ditutup.');
    }
    const now = Date.now();
    const txRows = Array.from(demoMemoryDb.transactions.values());
    const tempClosed: ShiftRecord = {...shift, closedAt: now};
    const liveStats = computeShiftLiveStats(tempClosed, txRows);
    const countedCash = Math.max(0, Math.round(input.countedCash));
    const difference = countedCash - liveStats.expectedCash;
    const cleanNote = (input.note ?? shift.note ?? '').trim().slice(0, 200);
    const updated: ShiftRecord = {
      ...shift,
      status: 'closed',
      closedAt: now,
      countedCash,
      expectedCash: liveStats.expectedCash,
      difference,
      cashSales: liveStats.cashSales,
      nonCashSales: liveStats.nonCashSales,
      totalSales: liveStats.totalSales,
      transactionCount: liveStats.transactionCount,
      note: cleanNote,
    };
    demoMemoryDb.shifts.set(updated.id, updated);
    return updated;
  }
  const db = await openDatabase();
  return await new Promise<ShiftRecord>((resolve, reject) => {
    const tx = db.transaction([STORE_SHIFTS, STORE_TRANSACTIONS], 'readwrite');
    const shiftStore = tx.objectStore(STORE_SHIFTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    let settled = false;

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      try {
        tx.abort();
      } catch {
        // ignore
      }
      reject(new Error(message));
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Penutupan shift dibatalkan.'));
      }
    };
    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal menutup shift.'));
      }
    };
    tx.oncomplete = () => db.close();

    const getShiftReq = shiftStore.get(input.shiftId);
    getShiftReq.onerror = () => fail('Gagal membaca data shift.');
    getShiftReq.onsuccess = () => {
      const shift = getShiftReq.result as ShiftRecord | undefined;
      if (!shift) {
        fail('Data shift tidak ditemukan.');
        return;
      }
      if (shift.status === 'closed') {
        fail('Shift ini sudah ditutup.');
        return;
      }

      const getTxReq = txStore.getAll();
      getTxReq.onerror = () => fail('Gagal menghitung transaksi shift.');
      getTxReq.onsuccess = () => {
        const now = Date.now();
        const txRows = Array.isArray(getTxReq.result) ? (getTxReq.result as TransactionRecord[]) : [];
        const tempClosed: ShiftRecord = {...shift, closedAt: now};
        const liveStats = computeShiftLiveStats(tempClosed, txRows);
        const countedCash = Math.max(0, Math.round(input.countedCash));
        const difference = countedCash - liveStats.expectedCash;
        const cleanNote = (input.note ?? shift.note ?? '').trim().slice(0, 200);

        const updated: ShiftRecord = {
          ...shift,
          status: 'closed',
          closedAt: now,
          countedCash,
          expectedCash: liveStats.expectedCash,
          difference,
          cashSales: liveStats.cashSales,
          nonCashSales: liveStats.nonCashSales,
          totalSales: liveStats.totalSales,
          transactionCount: liveStats.transactionCount,
          note: cleanNote,
        };

        const putReq = shiftStore.put(updated);
        putReq.onerror = () => fail('Gagal menyimpan penutupan shift.');
        putReq.onsuccess = () => {
          settled = true;
          resolve(updated);
        };
      };
    };
  });
}

export async function loadCustomers(): Promise<CustomerRecord[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return Array.from(demoMemoryDb.customers.values()).sort((a, b) =>
      a.nama.localeCompare(b.nama, 'id'),
    );
  }
  try {
    const db = await openDatabase();
    return await new Promise<CustomerRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOMERS, 'readonly');
      const req = tx.objectStore(STORE_CUSTOMERS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as CustomerRecord[]) : [];
        resolve([...rows].sort((a, b) => a.nama.localeCompare(b.nama, 'id')));
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar pelanggan'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveCustomer(input: CustomerInput): Promise<CustomerRecord> {
  const cleanName = input.nama.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Nama pelanggan wajib diisi.');
  }
  const cleanDiscount = Number.isFinite(input.diskonPersen)
    ? Math.max(0, Math.min(100, Math.round(input.diskonPersen)))
    : 0;
  const now = Date.now();
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const existing = input.id ? demoMemoryDb.customers.get(input.id) : undefined;
    const record: CustomerRecord = {
      id: input.id ?? generateUniqueId('cust'),
      nama: cleanName,
      whatsapp: input.whatsapp.trim().slice(0, 30),
      diskonPersen: cleanDiscount,
      catatan: input.catatan.trim().slice(0, 250),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    demoMemoryDb.customers.set(record.id, record);
    return record;
  }
  const db = await openDatabase();

  return await new Promise<CustomerRecord>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOMERS, 'readwrite');
    const store = tx.objectStore(STORE_CUSTOMERS);

    const finalize = (existingCreatedAt?: number) => {
      const record: CustomerRecord = {
        id: input.id ?? generateUniqueId('cust'),
        nama: cleanName,
        whatsapp: input.whatsapp.trim().slice(0, 30),
        diskonPersen: cleanDiscount,
        catatan: input.catatan.trim().slice(0, 250),
        createdAt: existingCreatedAt ?? now,
        updatedAt: now,
      };
      const putReq = store.put(record);
      putReq.onsuccess = () => resolve(record);
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal menyimpan pelanggan.'));
    };

    if (input.id) {
      const getReq = store.get(input.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as CustomerRecord | undefined;
        finalize(existing?.createdAt);
      };
      getReq.onerror = () => finalize();
    } else {
      finalize();
    }
    tx.oncomplete = () => db.close();
  });
}

export async function deleteCustomer(id: string): Promise<void> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    demoMemoryDb.customers.delete(id);
    return;
  }
  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CUSTOMERS, 'readwrite');
    const req = tx.objectStore(STORE_CUSTOMERS).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Gagal menghapus pelanggan.'));
    tx.oncomplete = () => db.close();
  });
}

function sortKasbonRows(rows: KasbonItem[]): KasbonItem[] {
  return [...rows].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'belum_lunas' ? -1 : 1;
    if (a.status === 'belum_lunas') {
      if (a.jatuhTempo && b.jatuhTempo && a.jatuhTempo !== b.jatuhTempo) {
        return a.jatuhTempo.localeCompare(b.jatuhTempo);
      }
      if (a.jatuhTempo && !b.jatuhTempo) return -1;
      if (!a.jatuhTempo && b.jatuhTempo) return 1;
    }
    return b.updatedAt - a.updatedAt;
  });
}

export async function loadKasbon(): Promise<KasbonItem[]> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    return sortKasbonRows(Array.from(demoMemoryDb.kasbon.values()));
  }
  try {
    const db = await openDatabase();
    return await new Promise<KasbonItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_KASBON, 'readonly');
      const req = tx.objectStore(STORE_KASBON).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as KasbonItem[]) : [];
        resolve(sortKasbonRows(rows));
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca buku kasbon'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveKasbon(input: KasbonInput): Promise<KasbonItem> {
  const cleanName = input.namaPelanggan.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Nama pelanggan wajib diisi.');
  }
  const cleanNominal = Number.isFinite(input.nominal) ? Math.round(input.nominal) : 0;
  if (cleanNominal < 1 || cleanNominal > 1_000_000_000) {
    throw new Error('Nominal kasbon harus antara Rp1 sampai Rp1.000.000.000.');
  }
  const cleanDue = /^\d{4}-\d{2}-\d{2}$/.test(input.jatuhTempo.trim())
    ? input.jatuhTempo.trim()
    : '';
  const cleanWhatsapp = input.whatsapp.trim().slice(0, 30);
  const cleanNote = input.catatan.trim().slice(0, 250);
  const now = Date.now();

  const buildRecord = (existing?: KasbonItem): KasbonItem => {
    const payments = existing?.payments ?? [];
    const totalDibayar = Math.min(
      cleanNominal,
      payments.reduce((sum, p) => sum + Math.max(0, Math.round(p.amount)), 0),
    );
    const sisa = Math.max(0, cleanNominal - totalDibayar);
    return {
      id: existing?.id ?? input.id ?? generateUniqueId('ksb'),
      namaPelanggan: cleanName,
      whatsapp: cleanWhatsapp,
      nominal: cleanNominal,
      totalDibayar,
      sisa,
      status: sisa === 0 ? 'lunas' : 'belum_lunas',
      jatuhTempo: cleanDue,
      catatan: cleanNote,
      payments,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  };

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const existing = input.id ? demoMemoryDb.kasbon.get(input.id) : undefined;
    const record = buildRecord(existing);
    demoMemoryDb.kasbon.set(record.id, record);
    emitLocalChange({type: 'kasbon_upsert', kasbon: record});
    return record;
  }

  const db = await openDatabase();
  return await new Promise<KasbonItem>((resolve, reject) => {
    const tx = db.transaction(STORE_KASBON, 'readwrite');
    const store = tx.objectStore(STORE_KASBON);

    const finalize = (existing?: KasbonItem) => {
      const record = buildRecord(existing);
      const putReq = store.put(record);
      putReq.onsuccess = () => {
        emitLocalChange({type: 'kasbon_upsert', kasbon: record});
        resolve(record);
      };
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal menyimpan kasbon.'));
    };

    if (input.id) {
      const getReq = store.get(input.id);
      getReq.onsuccess = () => finalize(getReq.result as KasbonItem | undefined);
      getReq.onerror = () => finalize();
    } else {
      finalize();
    }
    tx.oncomplete = () => db.close();
  });
}

export async function addKasbonPayment(
  kasbonId: string,
  amount: number,
  note: string,
): Promise<KasbonItem> {
  const cleanAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (cleanAmount < 1) {
    throw new Error('Nominal pembayaran harus lebih dari Rp0.');
  }
  const cleanNote = note.trim().slice(0, 120);
  const now = Date.now();

  const applyPayment = (existing: KasbonItem): KasbonItem => {
    if (existing.sisa <= 0) {
      throw new Error('Kasbon ini sudah lunas.');
    }
    if (existing.payments.length >= KASBON_MAX_PAYMENTS) {
      throw new Error(`Riwayat cicilan maksimal ${KASBON_MAX_PAYMENTS} kali per catatan kasbon.`);
    }
    const appliedAmount = Math.min(existing.sisa, cleanAmount);
    const payment: KasbonPayment = {
      id: generateUniqueId('kpy'),
      amount: appliedAmount,
      note: cleanNote,
      paidAt: now,
    };
    const payments = [...existing.payments, payment];
    const totalDibayar = Math.min(
      existing.nominal,
      payments.reduce((sum, p) => sum + Math.max(0, Math.round(p.amount)), 0),
    );
    const sisa = Math.max(0, existing.nominal - totalDibayar);
    return {
      ...existing,
      payments,
      totalDibayar,
      sisa,
      status: sisa === 0 ? 'lunas' : 'belum_lunas',
      updatedAt: now,
    };
  };

  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    const existing = demoMemoryDb.kasbon.get(kasbonId);
    if (!existing) throw new Error('Catatan kasbon tidak ditemukan.');
    const updated = applyPayment(existing);
    demoMemoryDb.kasbon.set(updated.id, updated);
    emitLocalChange({type: 'kasbon_upsert', kasbon: updated});
    return updated;
  }

  const db = await openDatabase();
  return await new Promise<KasbonItem>((resolve, reject) => {
    const tx = db.transaction(STORE_KASBON, 'readwrite');
    const store = tx.objectStore(STORE_KASBON);
    const getReq = store.get(kasbonId);
    getReq.onsuccess = () => {
      const existing = getReq.result as KasbonItem | undefined;
      if (!existing) {
        reject(new Error('Catatan kasbon tidak ditemukan.'));
        return;
      }
      let updated: KasbonItem;
      try {
        updated = applyPayment(existing);
      } catch (err) {
        reject(err);
        return;
      }
      const putReq = store.put(updated);
      putReq.onsuccess = () => {
        emitLocalChange({type: 'kasbon_upsert', kasbon: updated});
        resolve(updated);
      };
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal mencatat pembayaran.'));
    };
    getReq.onerror = () => reject(getReq.error ?? new Error('Gagal membaca catatan kasbon.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteKasbon(id: string): Promise<void> {
  if (isDemoStorageMode()) {
    deleteLegacyDemoIndexedDb();
    demoMemoryDb.kasbon.delete(id);
    emitLocalChange({type: 'kasbon_delete', kasbonId: id});
    return;
  }
  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KASBON, 'readwrite');
    const req = tx.objectStore(STORE_KASBON).delete(id);
    req.onsuccess = () => {
      emitLocalChange({type: 'kasbon_delete', kasbonId: id});
      resolve();
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal menghapus catatan kasbon.'));
    tx.oncomplete = () => db.close();
  });
}
