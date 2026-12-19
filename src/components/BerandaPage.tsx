import {ChevronRight, Printer} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  computeShiftLiveStats,
  loadProducts,
  loadShifts,
  loadTransactions,
  type ProductItem,
  type ShiftRecord,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import type {DisplayStylePreference} from '../utils/displayPreferences';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {CustomersModal} from './CustomersModal';
import {EsefhaIcon} from './icons/EsefhaIcon';
import type {EsefhaIconName} from './icons/EsefhaIconRegistry';
import {ReceiptModal} from './ReceiptModal';
import {ShiftModal} from './ShiftModal';
import type {StockSupplierView} from './StockSupplierPage';

interface BerandaPageProps {
  settings: StoreSettings;
  displayStyle?: DisplayStylePreference;
  activeCashier: ActiveCashierSession;
  onGoToKasir: () => void;
  onGoToProducts: () => void;
  onOpenAddProduct: () => void;
  onOpenStockView: (view: StockSupplierView) => void;
  onOpenHistory: () => void;
}

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function getTodayStartMs(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  settings,
  activeCashier,
  onGoToKasir,
  onGoToProducts,
  onOpenAddProduct,
  onOpenStockView,
  onOpenHistory,
}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [reprintTx, setReprintTx] = useState<TransactionRecord | null>(null);

  const isStaffSession = activeCashier.role === 'staff';
  const sessionLabel = isStaffSession
    ? `Kasir: ${activeCashier.staffName}`
    : activeCashier.role === 'demo'
      ? 'Mode Demo'
      : 'Owner';

  const refreshData = useCallback(async () => {
    try {
      const [prodRows, txRows, shiftRows] = await Promise.all([
        loadProducts(),
        loadTransactions(),
        loadShifts(),
      ]);
      setProducts(prodRows);
      setTransactions(txRows);
      setShifts(shiftRows);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open') ?? null,
    [shifts],
  );

  const activeShiftStats = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftLiveStats(activeShift, transactions);
  }, [activeShift, transactions]);

  const todaySummary = useMemo(() => {
    const todayStart = getTodayStartMs();
    let omzet = 0;
    let txCount = 0;
    let tunai = 0;
    let nonTunai = 0;
    let estimasiLaba = 0;
    let missingModalCount = 0;

    for (const tx of transactions) {
      if (tx.status === 'dibatalkan' || tx.createdAt < todayStart) continue;
      const total = Math.max(0, Math.round(tx.total));
      omzet += total;
      txCount += 1;
      if (tx.metodePembayaran === 'tunai') {
        tunai += total;
      } else {
        nonTunai += total;
      }

      let modalTx = 0;
      for (const item of tx.items) {
        if (item.hargaModalSaatDijual !== null && Number.isFinite(item.hargaModalSaatDijual)) {
          modalTx += item.hargaModalSaatDijual * item.qty;
        } else {
          missingModalCount += 1;
        }
      }
      estimasiLaba += Math.max(0, total - modalTx);
    }

    return {omzet, txCount, tunai, nonTunai, estimasiLaba, missingModalCount};
  }, [transactions]);

  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (p.jenis !== 'produk' || p.stok === null) return false;
        if (p.stok <= 0) return true;
        return typeof p.stokMinimum === 'number' && p.stokMinimum > 0 && p.stok <= p.stokMinimum;
      })
      .sort((a, b) => (a.stok ?? 0) - (b.stok ?? 0));
  }, [products]);

  const recentTransactions = useMemo(
    () => transactions.slice(0, 5),
    [transactions],
  );

  const topProducts = useMemo(() => {
    const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const map = new Map<string, {nama: string; qty: number; omzet: number}>();
    for (const tx of transactions) {
      if (tx.status === 'dibatalkan' || tx.createdAt < weekStart) continue;
      for (const line of tx.items) {
        const cur = map.get(line.productId) ?? {
          nama: line.namaSaatDijual,
          qty: 0,
          omzet: 0,
        };
        cur.qty += line.qty;
        cur.omzet += Math.max(0, Math.round(line.subtotal));
        map.set(line.productId, cur);
      }
    }
    return Array.from(map.entries())
      .map(([id, data]) => ({id, ...data}))
      .sort((a, b) => (b.qty !== a.qty ? b.qty - a.qty : b.omzet - a.omzet))
      .slice(0, 3);
  }, [transactions]);

  const shortcuts: Array<{
    key: string;
    label: string;
    icon: EsefhaIconName;
    onClick: () => void;
  }> = isStaffSession
    ? [
        {key: 'kasir', label: 'Buka Kasir', icon: 'kasir', onClick: onGoToKasir},
        {key: 'produk', label: 'Cek Produk', icon: 'produk', onClick: onGoToProducts},
        {
          key: 'pelanggan',
          label: 'Pelanggan',
          icon: 'pelanggan',
          onClick: () => setShowCustomersModal(true),
        },
        {key: 'riwayat', label: 'Cetak Struk', icon: 'riwayat', onClick: onOpenHistory},
      ]
    : [
        {key: 'tambah', label: 'Tambah Produk', icon: 'tambah_produk', onClick: onOpenAddProduct},
        {
          key: 'masuk',
          label: 'Barang Masuk',
          icon: 'barang_masuk',
          onClick: () => onOpenStockView('stock_in'),
        },
        {
          key: 'keluar',
          label: 'Barang Keluar',
          icon: 'barang_keluar',
          onClick: () => onOpenStockView('stock_out'),
        },
        {
          key: 'opname',
          label: 'Stock Opname',
          icon: 'opname',
          onClick: () => onOpenStockView('opname'),
        },
        {
          key: 'supplier',
          label: 'Supplier',
          icon: 'supplier',
          onClick: () => onOpenStockView('supplier'),
        },
        {
          key: 'pelanggan',
          label: 'Pelanggan',
          icon: 'pelanggan',
          onClick: () => setShowCustomersModal(true),
        },
      ];

  if (isLoading) {
    return (
      <div className="font-kasir py-14 text-center text-sm text-muted">
        Memuat ringkasan beranda...
      </div>
    );
  }

  return (
    <div className="font-kasir ui-stack">
      {/* Header sapaan & Status Shift */}
      <section className="bg-surface border border-line rounded-2xl ui-card-pad shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">{sessionLabel}</p>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-ink truncate">
              {getGreetingByHour()}, {settings.namaUsaha}
            </h2>
          </div>

          <button
            type="button"
            onClick={onGoToKasir}
            className="min-h-[44px] rounded-xl bg-accent text-accent-fg px-4 inline-flex items-center gap-2 text-xs sm:text-sm font-bold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <EsefhaIcon name="kasir" variant="active" size={18} aria-hidden={true} />
            <span>Mulai Transaksi</span>
          </button>
        </div>

        <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeShift
                  ? 'bg-ok-bg text-ok-fg'
                  : 'bg-surface-subtle text-muted'
              }`}
              aria-hidden="true"
            >
              <EsefhaIcon
                name="shift"
                variant={activeShift ? 'active' : 'inactive'}
                size={20}
              />
            </span>
            <div className="min-w-0">
              {activeShift && activeShiftStats ? (
                <>
                  <p className="text-xs sm:text-sm font-bold text-ink truncate">
                    Shift Aktif · {activeShift.openedBy}
                  </p>
                  <p className="font-kasir-num text-[11px] sm:text-xs text-muted truncate">
                    Modal {formatRupiah(activeShift.openingCash)} · Laci{' '}
                    <span className="font-bold text-ink">
                      {formatRupiah(activeShiftStats.expectedCash)}
                    </span>{' '}
                    · {activeShiftStats.transactionCount} tx
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm font-bold text-ink">
                    Shift kasir belum dibuka
                  </p>
                  <p className="text-[11px] sm:text-xs text-muted">
                    Catat modal awal laci untuk memudahkan rekonsiliasi tutup kasir.
                  </p>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowShiftModal(true)}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              activeShift
                ? 'bg-surface-subtle border-line text-ink hover:border-accent/50'
                : 'bg-accent-soft border-line text-accent-soft-fg hover:border-accent/50'
            }`}
          >
            {activeShift ? 'Tutup Kasir / Shift' : 'Buka Shift'}
          </button>
        </div>
      </section>

      {/* KPI Ringkasan Hari Ini */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">
            Ringkasan Hari Ini
          </h3>
          <span className="font-kasir-num text-[11px] font-semibold text-muted">
            {todaySummary.txCount.toLocaleString('id-ID')} transaksi selesai
          </span>
        </div>

        <div
          className={`grid gap-2.5 ${
            isStaffSession ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'
          }`}
        >
          <div className="bg-surface border border-line rounded-2xl p-4 shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
            <p className="text-xs font-semibold text-muted">Omzet Hari Ini</p>
            <p className="mt-1 font-kasir-num text-xl sm:text-2xl font-bold text-ink">
              {formatRupiah(todaySummary.omzet)}
            </p>
            <p className="mt-1 font-kasir-num text-[11px] text-muted">
              {todaySummary.txCount} transaksi berhasil
            </p>
          </div>

          <div className="bg-surface border border-line rounded-2xl p-4 shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
            <p className="text-xs font-semibold text-muted">Pembayaran Hari Ini</p>
            <div className="mt-1.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Tunai</span>
                <span className="font-kasir-num font-bold text-ink">
                  {formatRupiah(todaySummary.tunai)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">QRIS &amp; Transfer</span>
                <span className="font-kasir-num font-bold text-ink">
                  {formatRupiah(todaySummary.nonTunai)}
                </span>
              </div>
            </div>
          </div>

          {!isStaffSession && (
            <div className="bg-surface border border-line rounded-2xl p-4 shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
              <p className="text-xs font-semibold text-muted">Estimasi Laba Kotor</p>
              <p className="mt-1 font-kasir-num text-xl sm:text-2xl font-bold text-ok-fg">
                {formatRupiah(todaySummary.estimasiLaba)}
              </p>
              <p className="mt-1 text-[11px] text-muted truncate">
                {todaySummary.missingModalCount > 0
                  ? 'Sebagian item belum punya harga modal'
                  : 'Berdasarkan harga modal tercatat'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Pintasan Menu Cepat */}
      <section className="space-y-2">
        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
          Pintasan Cepat
        </h3>
        <div
          className={`grid gap-2.5 ${
            isStaffSession ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'
          }`}
        >
          {shortcuts.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="min-h-[82px] rounded-2xl bg-surface border border-line p-3 flex flex-col items-center justify-center gap-2 text-center hover:border-accent/45 hover:bg-surface-subtle/50 active:scale-[0.98] transition-all duration-150 cursor-pointer"
            >
              <span
                className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <EsefhaIcon
                  name={item.icon}
                  variant="active"
                  size={20}
                  secondaryColor="var(--color-accent-secondary)"
                />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-ink leading-tight">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Peringatan Stok Menipis & Habis */}
      {lowStockProducts.length > 0 && (
        <section className="bg-surface border border-warn-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
          <div className="px-4 py-3 bg-warn-bg/60 border-b border-warn-line flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-warn-fg truncate">
                Peringatan Stok ({lowStockProducts.length} produk perlu perhatian)
              </h3>
              <p className="text-[11px] text-warn-fg/90 truncate">
                Stok sudah habis atau mendekati batas minimum.
              </p>
            </div>
            {!isStaffSession && (
              <button
                type="button"
                onClick={() => onOpenStockView('stock_in')}
                className="min-h-[38px] rounded-xl bg-surface border border-warn-line px-3 text-xs font-bold text-warn-fg hover:bg-surface-subtle whitespace-nowrap shrink-0 cursor-pointer"
              >
                Restok Sekarang
              </button>
            )}
          </div>

          <div className="divide-y divide-line">
            {lowStockProducts.slice(0, 4).map((p) => {
              const isHabis = (p.stok ?? 0) <= 0;
              return (
                <div
                  key={p.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">{p.nama}</p>
                    <p className="text-[11px] text-muted truncate">
                      {p.kategori || 'Tanpa kategori'}
                      {typeof p.stokMinimum === 'number' && p.stokMinimum > 0
                        ? ` · Min ${p.stokMinimum}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`font-kasir-num font-bold whitespace-nowrap shrink-0 ${
                      isHabis ? 'text-danger-fg' : 'text-warn-fg'
                    }`}
                  >
                    {isHabis ? 'Habis (0)' : `Sisa ${p.stok} ${p.satuan || ''}`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Transaksi Terakhir + Produk Terlaris */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Transaksi Terakhir</h3>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <p className="text-sm font-bold text-ink">Belum ada transaksi</p>
              <p className="text-xs text-muted">
                Transaksi yang selesai akan tampil di sini untuk cetak ulang struk cepat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {recentTransactions.map((tx) => {
                const isCanceled = tx.status === 'dibatalkan';
                const payText =
                  tx.metodePembayaran === 'tunai'
                    ? 'Tunai'
                    : tx.metodePembayaran === 'transfer'
                      ? 'Transfer'
                      : 'QRIS';
                return (
                  <div
                    key={tx.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setReprintTx(tx)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="font-kasir-num text-xs sm:text-sm font-bold text-ink truncate">
                        {tx.id}
                        {isCanceled ? ' · Dibatalkan' : ''}
                      </p>
                      <p className="font-kasir-num text-[11px] text-muted truncate">
                        {formatDateTimeId(tx.createdAt)} · {payText}
                        {tx.customerName ? ` · ${tx.customerName}` : ''}
                      </p>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-kasir-num text-sm font-bold ${
                          isCanceled ? 'text-danger-fg line-through' : 'text-ink'
                        }`}
                      >
                        {formatRupiah(tx.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReprintTx(tx)}
                        aria-label={`Cetak ulang struk ${tx.id}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-line bg-surface-subtle flex items-center justify-center text-ink hover:border-accent/50 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Produk Terlaris</h3>
            <span className="text-[11px] font-semibold text-muted">7 hari terakhir</span>
          </div>

          {topProducts.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1.5">
              <p className="text-sm font-bold text-ink">Belum ada data terlaris</p>
              <p className="text-xs text-muted">
                Produk dengan penjualan terbanyak minggu ini akan diringkas di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {topProducts.map((item, idx) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-accent-soft text-accent-soft-fg font-kasir-num text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-ink truncate">{item.nama}</p>
                      <p className="font-kasir-num text-[11px] text-muted">
                        Terjual {item.qty.toLocaleString('id-ID')} item
                      </p>
                    </div>
                  </div>
                  <span className="font-kasir-num text-xs sm:text-sm font-bold text-ink shrink-0">
                    {formatRupiah(item.omzet)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {showShiftModal && (
        <ShiftModal
          openedByLabel={
            isStaffSession
              ? activeCashier.staffName
              : activeCashier.role === 'demo'
                ? 'Demo'
                : 'Owner'
          }
          staffId={isStaffSession ? activeCashier.staffId : null}
          onShiftUpdated={() => void refreshData()}
          onClose={() => setShowShiftModal(false)}
        />
      )}

      {showCustomersModal && (
        <CustomersModal
          mode="manage"
          onClose={() => {
            setShowCustomersModal(false);
            void refreshData();
          }}
        />
      )}

      {reprintTx && (
        <ReceiptModal
          transaction={reprintTx}
          settings={settings}
          title="Cetak Ulang Struk"
          closeLabel="Tutup"
          onClose={() => setReprintTx(null)}
        />
      )}
    </div>
  );
};
