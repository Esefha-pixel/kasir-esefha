import type {ThemeId} from '../themes';
import {auth} from '../firebase';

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
  createdAt: number;
  updatedAt: number;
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
};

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
}

export interface CreateTransactionInput {
  id: string;
  items: Array<{
    productId: string;
    qty: number;
  }>;
  diskon: number;
  metodePembayaran: PaymentMethod;
  jumlahBayar: number;
  staffId?: string | null;
  staffName?: string | null;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 'store_profile',
  namaUsaha: 'Kasir Esefha',
  logoDataUrl: null,
  loginBgDataUrl: null,
  headerBannerDataUrl: null,
  alamat: '',
  whatsapp: '',
  themeId: 'biru',
  cashierLayout: 'daftar',
  updatedAt: 0,
};

const DB_NAME = 'kasir_esefha_db';
const DB_VERSION = 3;
const STORE_SETTINGS = 'settings';
const STORE_PRODUCTS = 'products';
const STORE_TRANSACTIONS = 'transactions';
const SETTINGS_KEY = 'store_profile';

export type LocalChangeEvent =
  | {type: 'settings'; settings: StoreSettings}
  | {type: 'product_upsert'; product: ProductItem}
  | {type: 'product_delete'; productId: string}
  | {type: 'transaction_create'; transaction: TransactionRecord; updatedProducts: ProductItem[]}
  | {type: 'transaction_cancel'; transaction: TransactionRecord; updatedProducts: ProductItem[]}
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
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

export async function loadStoreSettings(): Promise<StoreSettings> {
  try {
    const db = await openDatabase();
    return await new Promise<StoreSettings>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const store = tx.objectStore(STORE_SETTINGS);
      const req = store.get(SETTINGS_KEY);

      req.onsuccess = () => {
        const record = req.result as Partial<StoreSettings> | undefined;
        if (!record) {
          resolve({...DEFAULT_STORE_SETTINGS});
          return;
        }
        resolve({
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
          updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
        });
      };

      req.onerror = () => reject(req.error ?? new Error('Gagal membaca pengaturan'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return {...DEFAULT_STORE_SETTINGS};
  }
}

export async function saveStoreSettings(
  partial: Partial<Omit<StoreSettings, 'id'>>,
): Promise<StoreSettings> {
  const current = await loadStoreSettings();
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
    const req = store.put(next);

    req.onsuccess = () => {
      emitLocalChange({type: 'settings', settings: next});
      resolve(next);
    };
    req.onerror = () => reject(req.error ?? new Error('Gagal menyimpan pengaturan'));
    tx.oncomplete = () => db.close();
  });
}

function generateUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createTransactionId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `TRX-${y}${m}${d}-${suffix}`;
}

export async function loadProducts(): Promise<ProductItem[]> {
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
  const db = await openDatabase();

  return await new Promise<ProductItem>((resolve, reject) => {
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORE_PRODUCTS);

    const finalizeSave = (existingCreatedAt?: number) => {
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
        createdAt: existingCreatedAt ?? now,
        updatedAt: now,
      };

      const putReq = store.put(record);
      putReq.onsuccess = () => {
        emitLocalChange({type: 'product_upsert', product: record});
        resolve(record);
      };
      putReq.onerror = () => reject(putReq.error ?? new Error('Gagal menyimpan produk'));
    };

    if (input.id) {
      const getReq = store.get(input.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as ProductItem | undefined;
        finalizeSave(existing?.createdAt);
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

const TEST_SEED_KEY = 'kasir_esefha_test_1000_seeded_v1';
const TEST_CLEANED_KEY = 'kasir_esefha_test_1000_cleaned_v1';

export async function removeSeededTestProducts(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (
      window.localStorage.getItem(TEST_CLEANED_KEY) === '1' &&
      window.localStorage.getItem(TEST_SEED_KEY) !== '1'
    ) {
      return;
    }

    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
      const store = tx.objectStore(STORE_PRODUCTS);
      const req = store.openCursor();

      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const item = cursor.value as Partial<ProductItem> | undefined;
        if (typeof item?.id === 'string' && item.id.startsWith('prd_uji_')) {
          cursor.delete();
        }
        cursor.continue();
      };

      req.onerror = () => reject(req.error ?? new Error('Gagal membersihkan data uji coba'));
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error ?? new Error('Gagal membersihkan data uji coba'));
    });

    window.localStorage.removeItem(TEST_SEED_KEY);
    window.localStorage.setItem(TEST_CLEANED_KEY, '1');
  } catch {
    // ignore cleanup failure so app still loads
  }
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

  const db = await openDatabase();

  return await new Promise<TransactionRecord>((resolve, reject) => {
    const tx = db.transaction([STORE_TRANSACTIONS, STORE_PRODUCTS], 'readwrite');
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const productStore = tx.objectStore(STORE_PRODUCTS);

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

    // Idempotency guard: if transaction ID already exists, do not save twice or deduct stock twice
    const existingReq = txStore.get(input.id);
    existingReq.onerror = () => fail('Gagal memeriksa ID transaksi.');
    existingReq.onsuccess = () => {
      const existing = existingReq.result as TransactionRecord | undefined;
      if (existing) {
        settled = true;
        resolve(existing);
        return;
      }

      const startProcessing = () => {
        const aggregated = new Map<string, number>();
        for (const line of input.items) {
          const qty = Math.trunc(line.qty);
          if (!Number.isFinite(qty) || qty <= 0) {
            fail('Jumlah produk harus lebih dari nol.');
            return;
          }
          aggregated.set(line.productId, (aggregated.get(line.productId) ?? 0) + qty);
        }

        const entries = Array.from(aggregated.entries());
        const lineItems: TransactionLineItem[] = [];
        const productsToUpdate: ProductItem[] = [];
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

          const now = Date.now();
          const record: TransactionRecord = {
            id: input.id,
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
          };

          for (const updatedProduct of productsToUpdate) {
            productStore.put(updatedProduct);
          }

          const putTxReq = txStore.put(record);
          putTxReq.onerror = () => fail('Gagal menyimpan transaksi ke IndexedDB.');
          putTxReq.onsuccess = () => {
            settled = true;
            emitLocalChange({
              type: 'transaction_create',
              transaction: record,
              updatedProducts: productsToUpdate,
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
            productsToUpdate.push({
              ...product,
              stok: Math.max(0, Math.trunc(product.stok) - qty),
              updatedAt: Date.now(),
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
          startProcessing();
        };
      } else {
        startProcessing();
      }
    };
  });
}

export async function loadTransactions(): Promise<TransactionRecord[]> {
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

  const db = await openDatabase();
  return await new Promise<TransactionRecord>((resolve, reject) => {
    const tx = db.transaction([STORE_TRANSACTIONS, STORE_PRODUCTS], 'readwrite');
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const productStore = tx.objectStore(STORE_PRODUCTS);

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

          const putReq = txStore.put(updatedRecord);
          putReq.onerror = () => fail('Gagal menyimpan status batal transaksi.');
          putReq.onsuccess = () => {
            settled = true;
            emitLocalChange({
              type: 'transaction_cancel',
              transaction: updatedRecord,
              updatedProducts: restoredProducts,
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
            const updatedProduct: ProductItem = {
              ...product,
              stok: Math.max(0, Math.trunc(product.stok)) + restoreQty,
              updatedAt: now,
            };
            restoredProducts.push(updatedProduct);
            productStore.put(updatedProduct);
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
}

export async function exportAllDataSnapshot(): Promise<AllDatabaseSnapshot> {
  const db = await openDatabase();
  return await new Promise<AllDatabaseSnapshot>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_SETTINGS, STORE_PRODUCTS, STORE_TRANSACTIONS],
      'readonly',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);

    let settingsResult: Partial<StoreSettings> | undefined;
    let productsResult: ProductItem[] = [];
    let transactionsResult: TransactionRecord[] = [];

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

    tx.onerror = () => reject(tx.error ?? new Error('Gagal membaca data untuk backup.'));
    tx.onabort = () => reject(new Error('Pembacaan data backup dibatalkan.'));
    tx.oncomplete = () => {
      db.close();
      const normalizedSettings: StoreSettings = {
        id: 'store_profile',
        namaUsaha:
          settingsResult &&
          typeof settingsResult.namaUsaha === 'string' &&
          settingsResult.namaUsaha.trim().length > 0
            ? settingsResult.namaUsaha
            : DEFAULT_STORE_SETTINGS.namaUsaha,
        logoDataUrl:
          settingsResult && typeof settingsResult.logoDataUrl === 'string'
            ? settingsResult.logoDataUrl
            : null,
        alamat:
          settingsResult && typeof settingsResult.alamat === 'string'
            ? settingsResult.alamat
            : '',
        whatsapp:
          settingsResult && typeof settingsResult.whatsapp === 'string'
            ? settingsResult.whatsapp
            : '',
        themeId: settingsResult?.themeId ?? DEFAULT_STORE_SETTINGS.themeId,
        cashierLayout: settingsResult?.cashierLayout === 'kotak' ? 'kotak' : 'daftar',
        updatedAt:
          settingsResult && typeof settingsResult.updatedAt === 'number'
            ? settingsResult.updatedAt
            : Date.now(),
      };

      resolve({
        settings: normalizedSettings,
        products: [...productsResult].sort((a, b) => b.updatedAt - a.updatedAt),
        transactions: [...transactionsResult].sort((a, b) => b.createdAt - a.createdAt),
      });
    };
  });
}

export async function restoreAllDataSnapshot(
  snapshot: AllDatabaseSnapshot,
): Promise<StoreSettings> {
  const db = await openDatabase();
  return await new Promise<StoreSettings>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_SETTINGS, STORE_PRODUCTS, STORE_TRANSACTIONS],
      'readwrite',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);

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
        emitLocalChange({type: 'restore', snapshot});
        resolve(snapshot.settings);
      }
    };

    try {
      settingsStore.clear();
      productStore.clear();
      txStore.clear();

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
    } catch {
      fail(new Error('Terjadi kesalahan saat menulis data backup. Data lama tetap utuh.'));
    }
  });
}

export type ResetMode = 'transactions_only' | 'transactions_and_products';

export interface DataCounts {
  productCount: number;
  transactionCount: number;
}

export async function getDataCounts(): Promise<DataCounts> {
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
  const db = await openDatabase();
  const stores =
    mode === 'transactions_only'
      ? [STORE_TRANSACTIONS]
      : [STORE_TRANSACTIONS, STORE_PRODUCTS];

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
      if (mode === 'transactions_and_products') {
        tx.objectStore(STORE_PRODUCTS).clear();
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
): Promise<void> {
  if (!settingsToApply && productsToUpsert.length === 0 && transactionsToUpsert.length === 0) {
    return;
  }

  const db = await openDatabase();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_SETTINGS, STORE_PRODUCTS, STORE_TRANSACTIONS],
      'readwrite',
    );
    const settingsStore = tx.objectStore(STORE_SETTINGS);
    const productStore = tx.objectStore(STORE_PRODUCTS);
    const txStore = tx.objectStore(STORE_TRANSACTIONS);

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
  });
}

export async function clearAllLocalDataForAccountSwitch(): Promise<StoreSettings> {
  const db = await openDatabase();
  return await new Promise<StoreSettings>((resolve, reject) => {
    const tx = db.transaction([STORE_SETTINGS, STORE_PRODUCTS, STORE_TRANSACTIONS], 'readwrite');
    let settled = false;

    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('Gagal mereset data lokal akun.'));
      }
    };
    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Reset data lokal dibatalkan.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
      if (!settled) {
        settled = true;
        // Jangan memancarkan event 'reset' ke cloud saat berpindah akun
        resolve({...DEFAULT_STORE_SETTINGS});
      }
    };

    try {
      tx.objectStore(STORE_SETTINGS).clear();
      tx.objectStore(STORE_PRODUCTS).clear();
      tx.objectStore(STORE_TRANSACTIONS).clear();
      tx.objectStore(STORE_SETTINGS).put({...DEFAULT_STORE_SETTINGS});
    } catch {
      if (!settled) {
        settled = true;
        try {
          tx.abort();
        } catch {
          // ignore
        }
        reject(new Error('Gagal membersihkan data lokal perangkat.'));
      }
    }
  });
}
