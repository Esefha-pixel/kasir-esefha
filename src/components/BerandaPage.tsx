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
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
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
    ? `Kasir · ${activeCashier.staffName}`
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
        }
      }
      estimasiLaba += Math.max(0, total - modalTx);
    }

    return {omzet, txCount, tunai, nonTunai, estimasiLaba};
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
    () => transactions.slice(0, 3),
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
        {key: 'kasir', label: 'Kasir', icon: 'kasir', onClick: onGoToKasir},
        {key: 'produk', label: 'Produk', icon: 'produk', onClick: onGoToProducts},
        {
          key: 'pelanggan',
          label: 'Pelanggan',
          icon: 'pelanggan',
          onClick: () => setShowCustomersModal(true),
        },
        {key: 'riwayat', label: 'Cetak Struk', icon: 'riwayat', onClick: onOpenHistory},
      ]
    : [
        {key: 'tambah', label: 'Produk +', icon: 'tambah_produk', onClick: onOpenAddProduct},
        {
          key: 'masuk',
          label: 'Brg Masuk',
          icon: 'barang_masuk',
          onClick: () => onOpenStockView('stock_in'),
        },
        {
          key: 'keluar',
          label: 'Brg Keluar',
          icon: 'barang_keluar',
          onClick: () => onOpenStockView('stock_out'),
        },
        {
          key: 'opname',
          label: 'Opname',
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
      <div className="font-kasir py-12 text-center text-sm text-muted">
        Memuat beranda...
      </div>
    );
  }

  const hasActivity = recentTransactions.length > 0 || topProducts.length > 0;

  return (
    <div className="font-kasir space-y-3">
      {/* 1. Kartu Ringkasan Utama (Sapaan, Omzet Hari Ini, Shift Kasir) */}
      <section className="bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
        {/* Baris Sapaan + Aksi Utama */}
        <div className="px-4 sm:px-5 pt-4 pb-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted truncate">
              {getGreetingByHour()} · {sessionLabel}
            </p>
            <h2 className="mt-0.5 text-base sm:text-lg font-bold tracking-tight text-ink truncate">
              {settings.namaUsaha}
            </h2>
          </div>

          <button
            type="button"
            onClick={onGoToKasir}
            className="min-h-[44px] rounded-xl bg-accent text-accent-fg px-4 inline-flex items-center gap-2 text-xs sm:text-sm font-bold hover:bg-accent-hover active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <EsefhaIcon name="kasir" variant="active" size={17} aria-hidden={true} />
            <span>Buka Kasir</span>
          </button>
        </div>

        {/* Ringkasan Penjualan Hari Ini */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-line grid grid-cols-1 sm:grid-cols-12 gap-3 sm:items-center">
          <div className="sm:col-span-6 min-w-0">
            <p className="text-xs text-muted">
              Omzet hari ini ·{' '}
              <span className="font-kasir-num font-semibold text-ink">
                {todaySummary.txCount.toLocaleString('id-ID')} transaksi
              </span>
            </p>
            <p className="mt-0.5 font-kasir-num text-2xl sm:text-[26px] font-bold tracking-tight text-ink leading-tight">
              {formatRupiah(todaySummary.omzet)}
            </p>
          </div>

          <div className="sm:col-span-6 sm:border-l sm:border-line sm:pl-5 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Tunai / Non-tunai</span>
              <span className="font-kasir-num font-semibold text-ink truncate">
                {formatRupiah(todaySummary.tunai)} · {formatRupiah(todaySummary.nonTunai)}
              </span>
            </div>
            {!isStaffSession && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Estimasi laba kotor</span>
                <span className="font-kasir-num font-bold text-ok-fg">
                  {formatRupiah(todaySummary.estimasiLaba)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Bilah Status Shift Ringkas */}
        <div className="px-4 sm:px-5 py-2 bg-surface-subtle/55 border-t border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <EsefhaIcon
              name="shift"
              variant={activeShift ? 'active' : 'inactive'}
              size={17}
              secondaryColor={activeShift ? 'var(--color-accent-secondary)' : undefined}
              className={`shrink-0 ${activeShift ? 'text-accent' : 'text-muted'}`}
              aria-hidden={true}
            />
            {activeShift && activeShiftStats ? (
              <p className="font-kasir-num text-xs text-ink truncate">
                <span className="font-semibold">Shift {activeShift.openedBy}</span>
                <span className="text-muted"> · Laci </span>
                <span className="font-bold">{formatRupiah(activeShiftStats.expectedCash)}</span>
              </p>
            ) : (
              <p className="text-xs text-muted truncate">Shift kasir belum dibuka</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowShiftModal(true)}
            className="min-h-[44px] -my-1.5 px-2.5 inline-flex items-center text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeShift ? 'Tutup Shift' : 'Buka Shift'}
          </button>
        </div>
      </section>

      {/* 2. Bilah Pintasan Terpadu */}
      <section aria-label="Pintasan cepat">
        <div
          className={`bg-surface border border-line rounded-2xl overflow-hidden grid divide-line shadow-[0_1px_2px_rgba(23,43,77,0.03)] ${
            isStaffSession
              ? 'grid-cols-4 divide-x'
              : 'grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0'
          }`}
        >
          {shortcuts.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="min-h-[58px] px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 text-center hover:bg-surface-subtle/70 active:bg-accent-soft/35 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
            >
              <EsefhaIcon
                name={item.icon}
                variant="active"
                size={19}
                secondaryColor="var(--color-accent-secondary)"
                className="text-accent shrink-0"
                aria-hidden={true}
              />
              <span className="text-[11px] font-semibold text-ink truncate max-w-full leading-none">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Peringatan Stok Ringkas (Hanya muncul bila ada stok habis/menipis) */}
      {lowStockProducts.length > 0 && (
        <section className="bg-warn-bg/40 border border-warn-line rounded-2xl px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-warn-fg truncate">
              Stok menipis · {lowStockProducts.length} produk perlu perhatian
            </p>
            {!isStaffSession && (
              <button
                type="button"
                onClick={() => onOpenStockView('stock_in')}
                className="min-h-[36px] px-2.5 rounded-lg bg-surface border border-warn-line text-xs font-bold text-warn-fg hover:bg-surface-subtle whitespace-nowrap shrink-0 cursor-pointer"
              >
                Restok
              </button>
            )}
          </div>

          <div className="divide-y divide-warn-line/40 text-xs">
            {lowStockProducts.slice(0, 2).map((p) => {
              const isHabis = (p.stok ?? 0) <= 0;
              return (
                <div key={p.id} className="py-1.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-ink truncate">{p.nama}</span>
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
            {lowStockProducts.length > 2 && (
              <p className="pt-1.5 text-[11px] font-medium text-muted">
                +{lowStockProducts.length - 2} produk lainnya di menu Produk
              </p>
            )}
          </div>
        </section>
      )}

      {/* 4. Aktivitas Terbaru (Transaksi Terakhir & Terlaris 7 Hari) */}
      {!hasActivity ? (
        <section className="bg-surface border border-line rounded-2xl px-4 py-6 text-center space-y-1 shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
          <p className="text-sm font-bold text-ink">Belum ada transaksi</p>
          <p className="text-xs text-muted">
            Catat penjualan pertama melalui tombol Buka Kasir di atas.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <section className="lg:col-span-7 bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)] flex flex-col">
            <div className="px-4 py-2.5 border-b border-line flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink">Transaksi terakhir</h3>
              <button
                type="button"
                onClick={onOpenHistory}
                className="min-h-[36px] -my-1 px-1 inline-flex items-center gap-0.5 text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Semua</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <p className="px-4 py-6 text-xs text-muted text-center">Belum ada transaksi.</p>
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
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setReprintTx(tx)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="font-kasir-num text-xs sm:text-sm font-semibold text-ink truncate">
                          {tx.customerName ? `${tx.customerName} · ${tx.id}` : tx.id}
                          {isCanceled ? ' · Batal' : ''}
                        </p>
                        <p className="font-kasir-num text-[11px] text-muted truncate">
                          {formatDateTimeId(tx.createdAt)} · {payText}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-kasir-num text-xs sm:text-sm font-bold ${
                            isCanceled ? 'text-danger-fg line-through' : 'text-ink'
                          }`}
                        >
                          {formatRupiah(tx.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReprintTx(tx)}
                          aria-label={`Cetak ulang struk ${tx.id}`}
                          className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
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

          <section className="lg:col-span-5 bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)] flex flex-col">
            <div className="px-4 py-2.5 border-b border-line flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink">Terlaris minggu ini</h3>
              <span className="text-[11px] text-muted">Top 3</span>
            </div>

            {topProducts.length === 0 ? (
              <p className="px-4 py-6 text-xs text-muted text-center">
                Belum ada penjualan minggu ini.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {topProducts.map((item, idx) => (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-kasir-num text-xs font-bold text-muted w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                          {item.nama}
                        </p>
                        <p className="font-kasir-num text-[11px] text-muted">
                          {item.qty.toLocaleString('id-ID')} terjual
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
      )}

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
