import {
  Banknote,
  CheckCircle2,
  Landmark,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  createTransaction,
  createTransactionId,
  loadProducts,
  type PaymentMethod,
  type ProductItem,
  type ProductType,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah, parseDigitsInput} from '../utils/format';

interface CashierPageProps {
  onGoToProducts: () => void;
}

interface CartEntry {
  productId: string;
  qty: number;
}

type FilterType = 'semua' | ProductType;
type DiscountMode = 'rp' | 'persen';
type MobileSection = 'katalog' | 'keranjang';

const QUICK_CASH_AMOUNTS = [10000, 20000, 50000, 100000];

export const CashierPage: React.FC<CashierPageProps> = ({onGoToProducts}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('semua');
  const [mobileSection, setMobileSection] = useState<MobileSection>('katalog');

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('rp');
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [cashInput, setCashInput] = useState('');

  const [txId, setTxId] = useState<string>(() => createTransactionId());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingLockRef = useRef(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedTx, setCompletedTx] = useState<TransactionRecord | null>(null);

  const refreshProducts = async () => {
    const rows = await loadProducts();
    setProducts(rows);
  };

  useEffect(() => {
    let active = true;
    loadProducts()
      .then((rows) => {
        if (!active) return;
        setProducts(rows);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.productId, entry.qty);
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      if (filterType !== 'semua' && item.jenis !== filterType) return false;
      if (!q) return true;
      return (
        item.nama.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        item.satuan.toLowerCase().includes(q)
      );
    });
  }, [products, filterType, searchQuery]);

  const detailedCart = useMemo(() => {
    return cart
      .map((entry) => {
        const product = productMap.get(entry.productId);
        if (!product) return null;
        const unitPrice = Math.max(0, Math.round(product.hargaJual));
        return {
          product,
          qty: entry.qty,
          unitPrice,
          lineTotal: unitPrice * entry.qty,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [cart, productMap]);

  const totalItemsCount = useMemo(
    () => detailedCart.reduce((sum, item) => sum + item.qty, 0),
    [detailedCart],
  );

  const subtotal = useMemo(
    () => detailedCart.reduce((sum, item) => sum + item.lineTotal, 0),
    [detailedCart],
  );

  const discountRupiah = useMemo(() => {
    if (subtotal <= 0 || discountInput.trim() === '') return 0;
    const raw = Number(discountInput);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    if (discountMode === 'persen') {
      const pct = Math.min(100, Math.round(raw));
      return Math.min(subtotal, Math.round((subtotal * pct) / 100));
    }
    return Math.min(subtotal, Math.round(raw));
  }, [subtotal, discountMode, discountInput]);

  const grandTotal = Math.max(0, subtotal - discountRupiah);

  const cashReceived = useMemo(() => {
    if (cashInput.trim() === '') return 0;
    const parsed = Number(cashInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
  }, [cashInput]);

  const cashShortfall =
    paymentMethod === 'tunai' && cashReceived < grandTotal ? grandTotal - cashReceived : 0;
  const cashChange =
    paymentMethod === 'tunai' && cashReceived >= grandTotal ? cashReceived - grandTotal : 0;

  const isCashInsufficient = paymentMethod === 'tunai' && cashReceived < grandTotal;

  const addOrIncrementItem = (product: ProductItem) => {
    setErrorMessage(null);
    const currentQty = cartQtyMap.get(product.id) ?? 0;

    if (product.jenis === 'produk' && product.stok !== null) {
      if (product.stok <= 0) {
        setErrorMessage(`Stok "${product.nama}" sudah habis.`);
        return;
      }
      if (currentQty + 1 > product.stok) {
        setErrorMessage(`Jumlah "${product.nama}" mencapai batas stok (${product.stok}).`);
        return;
      }
    }

    setCart((prev) => {
      const existing = prev.find((e) => e.productId === product.id);
      if (existing) {
        return prev.map((e) =>
          e.productId === product.id ? {...e, qty: e.qty + 1} : e,
        );
      }
      return [...prev, {productId: product.id, qty: 1}];
    });
  };

  const updateItemQty = (productId: string, nextQty: number) => {
    setErrorMessage(null);
    const product = productMap.get(productId);
    if (!product) return;

    const cleanQty = Math.trunc(nextQty);
    if (cleanQty <= 0) {
      setCart((prev) => prev.filter((e) => e.productId !== productId));
      return;
    }

    if (product.jenis === 'produk' && product.stok !== null && cleanQty > product.stok) {
      setErrorMessage(`Stok "${product.nama}" hanya tersedia ${product.stok}.`);
      return;
    }

    setCart((prev) =>
      prev.map((e) => (e.productId === productId ? {...e, qty: cleanQty} : e)),
    );
  };

  const removeItem = (productId: string) => {
    setErrorMessage(null);
    setCart((prev) => prev.filter((e) => e.productId !== productId));
  };

  const clearCart = () => {
    setErrorMessage(null);
    setCart([]);
    setDiscountInput('');
    setCashInput('');
  };

  const handleCheckout = async () => {
    if (submittingLockRef.current || isSubmitting) return;
    setErrorMessage(null);

    if (detailedCart.length === 0) {
      setErrorMessage('Pilih minimal satu produk atau jasa terlebih dahulu.');
      return;
    }

    if (paymentMethod === 'tunai') {
      if (cashInput.trim() === '' || cashReceived < grandTotal) {
        setErrorMessage(
          `Pembayaran tunai kurang ${formatRupiah(Math.max(0, grandTotal - cashReceived))}.`,
        );
        return;
      }
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
      const saved = await createTransaction({
        id: txId,
        items: detailedCart.map((row) => ({
          productId: row.product.id,
          qty: row.qty,
        })),
        diskon: discountRupiah,
        metodePembayaran: paymentMethod,
        jumlahBayar: paymentMethod === 'tunai' ? cashReceived : grandTotal,
      });

      setCompletedTx(saved);
      setCart([]);
      setDiscountInput('');
      setCashInput('');
      setPaymentMethod('tunai');
      setTxId(createTransactionId());
      setMobileSection('katalog');
      await refreshProducts();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyelesaikan transaksi. Coba lagi.',
      );
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const paymentLabel = (method: PaymentMethod): string => {
    if (method === 'tunai') return 'Tunai';
    if (method === 'transfer') return 'Transfer';
    return 'QRIS';
  };

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-muted">Memuat data kasir...</div>;
  }

  if (products.length === 0 && !completedTx) {
    return (
      <section className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl bg-surface border border-line">
        <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent-soft-fg flex items-center justify-center mb-4">
          <Package className="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-ink">Belum ada produk atau jasa</h2>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
          Tambahkan produk atau layanan usaha Anda di menu Produk sebelum mulai bertransaksi.
        </p>
        <button
          type="button"
          onClick={onGoToProducts}
          className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-accent text-accent-fg px-5 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Isi Menu Produk</span>
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-subtle border border-line">
        <button
          type="button"
          onClick={() => setMobileSection('katalog')}
          className={`min-h-[42px] rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            mobileSection === 'katalog'
              ? 'bg-surface text-ink shadow-xs'
              : 'text-muted hover:text-ink'
          }`}
        >
          Pilih Produk
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('keranjang')}
          className={`min-h-[42px] rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer flex items-center justify-center gap-1.5 ${
            mobileSection === 'keranjang'
              ? 'bg-surface text-ink shadow-xs'
              : 'text-muted hover:text-ink'
          }`}
        >
          <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Keranjang ({totalItemsCount})</span>
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl bg-danger-bg text-danger-fg border border-danger-line px-3.5 py-2.5 text-sm font-medium"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Tutup pesan kesalahan"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section
          className={`lg:col-span-7 space-y-3 ${
            mobileSection === 'katalog' ? 'block' : 'hidden lg:block'
          }`}
        >
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileSection('keranjang')}
              className="lg:hidden w-full min-h-[48px] rounded-xl bg-accent text-accent-fg px-4 py-2.5 flex items-center justify-between gap-3 text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{totalItemsCount} item di keranjang</span>
              </span>
              <span className="tabular-nums whitespace-nowrap">
                Bayar {formatRupiah(grandTotal)}
              </span>
            </button>
          )}

          <div className="relative">
            <Search
              className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk atau jasa..."
              aria-label="Cari produk atau jasa di kasir"
              className="w-full min-h-[44px] rounded-xl bg-surface border border-line pl-10 pr-10 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
              role="tablist"
              aria-label="Filter jenis di kasir"
            >
              {(['semua', 'produk', 'jasa'] as const).map((typeKey) => {
                const isSelected = filterType === typeKey;
                const label =
                  typeKey === 'semua' ? 'Semua' : typeKey === 'produk' ? 'Produk' : 'Jasa';
                return (
                  <button
                    key={typeKey}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setFilterType(typeKey)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs font-medium text-muted tabular-nums">
              {filteredProducts.length} tersedia
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-line py-10 px-4 text-center">
              <p className="text-sm font-semibold text-ink">Tidak ada item yang cocok</p>
              <p className="mt-1 text-xs text-muted">Coba kata kunci atau filter lainnya.</p>
            </div>
          ) : (
            <ul className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden">
              {filteredProducts.map((item) => {
                const qtyInCart = cartQtyMap.get(item.id) ?? 0;
                const tracksStock = item.jenis === 'produk' && item.stok !== null;
                const isOutOfStock = tracksStock && (item.stok ?? 0) <= 0;
                const atStockLimit = tracksStock && qtyInCart >= (item.stok ?? 0);

                return (
                  <li
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink truncate">{item.nama}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                        <span className="font-semibold text-ink tabular-nums">
                          {formatRupiah(item.hargaJual)}
                        </span>
                        {item.satuan && (
                          <>
                            <span aria-hidden="true">/</span>
                            <span>{item.satuan}</span>
                          </>
                        )}
                        {item.kategori && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.kategori}</span>
                          </>
                        )}
                        {tracksStock && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`tabular-nums ${
                                isOutOfStock ? 'text-danger-fg font-semibold' : ''
                              }`}
                            >
                              {isOutOfStock ? 'Stok habis (0)' : `Stok ${item.stok}`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {qtyInCart > 0 ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.id, qtyInCart - 1)}
                          aria-label={`Kurangi ${item.nama}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-surface-subtle border border-line text-ink hover:border-accent/60 transition-colors cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-ink tabular-nums">
                          {qtyInCart}
                        </span>
                        <button
                          type="button"
                          onClick={() => addOrIncrementItem(item)}
                          disabled={atStockLimit}
                          aria-label={`Tambah ${item.nama}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addOrIncrementItem(item)}
                        disabled={isOutOfStock}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent-soft text-accent-soft-fg px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{isOutOfStock ? 'Habis' : 'Pilih'}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          className={`lg:col-span-5 space-y-4 ${
            mobileSection === 'keranjang' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-ink">
                Keranjang {totalItemsCount > 0 ? `(${totalItemsCount})` : ''}
              </h2>
              {detailedCart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-danger-fg hover:bg-danger-bg transition-colors cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {detailedCart.length === 0 ? (
              <div className="py-8 text-center border-t border-line">
                <p className="text-sm font-medium text-muted">Keranjang masih kosong.</p>
                <button
                  type="button"
                  onClick={() => setMobileSection('katalog')}
                  className="mt-3 lg:hidden min-h-[44px] rounded-xl bg-accent-soft text-accent-soft-fg px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  Pilih Produk
                </button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-line border-t border-b border-line">
                  {detailedCart.map(({product, qty, unitPrice, lineTotal}) => {
                    const atStockLimit =
                      product.jenis === 'produk' &&
                      product.stok !== null &&
                      qty >= product.stok;
                    return (
                      <li key={product.id} className="py-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink truncate">{product.nama}</p>
                            <p className="text-xs text-muted tabular-nums">
                              {formatRupiah(unitPrice)}
                              {product.satuan ? ` / ${product.satuan}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(product.id)}
                            aria-label={`Hapus ${product.nama} dari keranjang`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-muted hover:text-danger-fg hover:bg-danger-bg transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateItemQty(product.id, qty - 1)}
                              aria-label={`Kurangi jumlah ${product.nama}`}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-surface-subtle border border-line text-ink cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-9 text-center text-sm font-bold text-ink tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(product.id, qty + 1)}
                              disabled={atStockLimit}
                              aria-label={`Tambah jumlah ${product.nama}`}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-surface-subtle border border-line text-ink disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>

                          <span className="text-sm font-bold text-ink tabular-nums">
                            {formatRupiah(lineTotal)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="kasir-diskon" className="text-sm font-semibold text-ink">
                      Diskon
                    </label>
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-surface-subtle border border-line">
                      {(['rp', 'persen'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setDiscountMode(mode);
                            setDiscountInput('');
                          }}
                          className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            discountMode === mode
                              ? 'bg-surface text-ink shadow-xs'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          {mode === 'rp' ? 'Rp' : '%'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative">
                    {discountMode === 'rp' && (
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                        Rp
                      </span>
                    )}
                    <input
                      id="kasir-diskon"
                      type="text"
                      inputMode="numeric"
                      value={discountInput}
                      onChange={(e) => {
                        const digits = parseDigitsInput(e.target.value);
                        if (discountMode === 'persen' && digits !== '') {
                          setDiscountInput(String(Math.min(100, Number(digits))));
                        } else {
                          setDiscountInput(digits);
                        }
                      }}
                      placeholder={discountMode === 'rp' ? '0' : '0 - 100'}
                      className={`w-full min-h-[44px] rounded-xl bg-field border border-line py-2 text-sm text-ink tabular-nums placeholder:text-muted/70 focus:outline-2 focus:outline-accent ${
                        discountMode === 'rp' ? 'pl-10 pr-3.5' : 'pl-3.5 pr-10'
                      }`}
                    />
                    {discountMode === 'persen' && (
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                        %
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between text-muted">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-medium text-ink">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>
                  {discountRupiah > 0 && (
                    <div className="flex items-center justify-between text-muted">
                      <span>Diskon</span>
                      <span className="tabular-nums font-medium text-danger-fg">
                        -{formatRupiah(discountRupiah)}
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-line flex items-center justify-between text-base font-bold text-ink">
                    <span>Total Bayar</span>
                    <span className="tabular-nums">{formatRupiah(grandTotal)}</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="block text-sm font-semibold text-ink">Metode Pembayaran</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {key: 'tunai', label: 'Tunai', icon: Banknote},
                        {key: 'transfer', label: 'Transfer', icon: Landmark},
                        {key: 'qris', label: 'QRIS', icon: QrCode},
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      const active = paymentMethod === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(m.key);
                            setErrorMessage(null);
                          }}
                          aria-pressed={active}
                          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent-soft border-accent text-accent-soft-fg'
                              : 'bg-surface-subtle border-line text-ink hover:border-accent/60'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {paymentMethod === 'tunai' ? (
                  <div className="space-y-2.5">
                    <label htmlFor="kasir-uang-tunai" className="block text-sm font-semibold text-ink">
                      Uang Diterima
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="kasir-uang-tunai"
                        type="text"
                        inputMode="numeric"
                        value={cashInput}
                        onChange={(e) => {
                          setCashInput(parseDigitsInput(e.target.value));
                          setErrorMessage(null);
                        }}
                        placeholder="0"
                        className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3.5 py-2 text-sm font-bold text-ink tabular-nums placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCashInput(String(grandTotal));
                          setErrorMessage(null);
                        }}
                        className="min-h-[36px] rounded-lg bg-accent-soft text-accent-soft-fg px-3 text-xs font-bold hover:opacity-90 cursor-pointer"
                      >
                        Uang Pas
                      </button>
                      {QUICK_CASH_AMOUNTS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setCashInput(String(amt));
                            setErrorMessage(null);
                          }}
                          className="min-h-[36px] rounded-lg bg-surface-subtle border border-line text-ink px-3 text-xs font-semibold tabular-nums hover:border-accent/60 cursor-pointer"
                        >
                          {formatRupiah(amt)}
                        </button>
                      ))}
                    </div>

                    {cashInput.trim() !== '' && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-sm font-bold ${
                          isCashInsufficient
                            ? 'bg-danger-bg text-danger-fg border-danger-line'
                            : 'bg-ok-bg text-ok-fg border-ok-line'
                        }`}
                      >
                        <span>{isCashInsufficient ? 'Uang Kurang' : 'Kembalian'}</span>
                        <span className="tabular-nums">
                          {formatRupiah(isCashInsufficient ? cashShortfall : cashChange)}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                    {paymentMethod === 'transfer'
                      ? `Pastikan dana transfer sebesar ${formatRupiah(grandTotal)} sudah masuk sebelum menyelesaikan transaksi.`
                      : `Pastikan pembayaran QRIS manual sebesar ${formatRupiah(grandTotal)} sudah berhasil sebelum menyelesaikan transaksi.`}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={
                    isSubmitting ||
                    detailedCart.length === 0 ||
                    (paymentMethod === 'tunai' && (cashInput.trim() === '' || isCashInsufficient))
                  }
                  className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? 'Memproses...' : 'Selesaikan Transaksi'}
                </button>
              </>
            )}
          </div>
        </section>
      </div>

      {completedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
        >
          <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl">
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex flex-col items-center text-center pt-1">
                <div className="w-12 h-12 rounded-2xl bg-ok-bg text-ok-fg flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
                </div>
                <h2 id="receipt-title" className="text-lg font-bold text-ink">
                  Transaksi Berhasil
                </h2>
                <p className="mt-1 text-xs text-muted tabular-nums">
                  {completedTx.id} · {formatDateTimeId(completedTx.createdAt)}
                </p>
              </div>

              <ul className="border-t border-b border-line divide-y divide-line text-sm">
                {completedTx.items.map((line) => (
                  <li key={line.productId} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink truncate">{line.namaSaatDijual}</p>
                      <p className="text-xs text-muted tabular-nums">
                        {line.qty} {line.satuanSaatDijual || 'item'} x{' '}
                        {formatRupiah(line.hargaJualSaatDijual)}
                      </p>
                    </div>
                    <span className="font-semibold text-ink tabular-nums shrink-0">
                      {formatRupiah(line.subtotal)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-muted">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-ink">{formatRupiah(completedTx.subtotal)}</span>
                </div>
                {completedTx.diskon > 0 && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Diskon</span>
                    <span className="tabular-nums text-danger-fg">
                      -{formatRupiah(completedTx.diskon)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between font-bold text-base text-ink pt-1 border-t border-line">
                  <span>Total</span>
                  <span className="tabular-nums">{formatRupiah(completedTx.total)}</span>
                </div>
                <div className="flex items-center justify-between text-muted pt-1">
                  <span>Bayar ({paymentLabel(completedTx.metodePembayaran)})</span>
                  <span className="tabular-nums text-ink">
                    {formatRupiah(completedTx.jumlahBayar)}
                  </span>
                </div>
                {completedTx.metodePembayaran === 'tunai' && (
                  <div className="flex items-center justify-between font-bold text-ok-fg">
                    <span>Kembalian</span>
                    <span className="tabular-nums">{formatRupiah(completedTx.kembalian)}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setCompletedTx(null)}
                className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
