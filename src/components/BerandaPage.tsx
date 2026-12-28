import {ArrowRight, BookOpen, ChevronRight, Lock, Minus, Printer, TrendingDown, TrendingUp} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  computeShiftLiveStats,
  loadKasbon,
  loadProducts,
  loadShifts,
  loadTransactions,
  type KasbonItem,
  type ProductItem,
  type ShiftRecord,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import type {DisplayStylePreference} from '../utils/displayPreferences';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {hitungPerformaTim} from '../utils/insightBisnis';
import {hitungLabaKotorHariIni, hitungTrenVsKemarin} from '../utils/laba';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {CustomersPage} from './CustomersPage';
import {EsefhaIcon} from './icons/EsefhaIcon';
import type {EsefhaIconName} from './icons/EsefhaIconRegistry';
import {KasbonPage} from './KasbonPage';
import {ReceiptPage} from './ReceiptPage';
import {ShiftPage} from './ShiftPage';
import type {StockSupplierView} from './StockSupplierPage';
import {AdaptivePanel} from './SurfaceLayer';

interface BerandaPageProps {
  settings: StoreSettings;
  displayStyle?: DisplayStylePreference;
  activeCashier: ActiveCashierSession;
  isBusinessTier?: boolean;
  hasCloudAccess?: boolean;
  dataRefreshNonce?: number;
  onGoToKasir: () => void;
  onGoToProducts: () => void;
  onOpenAddProduct: () => void;
  onOpenStockView: (view: StockSupplierView) => void;
  onOpenHistory: () => void;
  onOpenInsightTeam?: () => void;
  onOpenLicense?: () => void;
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
  isBusinessTier = false,
  hasCloudAccess = false,
  dataRefreshNonce = 0,
  onGoToKasir,
  onGoToProducts,
  onOpenAddProduct,
  onOpenStockView,
  onOpenHistory,
  onOpenInsightTeam,
  onOpenLicense,
}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [kasbonItems, setKasbonItems] = useState<KasbonItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [showKasbonModal, setShowKasbonModal] = useState(false);
  const [reprintTx, setReprintTx] = useState<TransactionRecord | null>(null);

  const isStaffSession = activeCashier.role === 'staff';
  const sessionLabel = isStaffSession
    ? `Kasir · ${activeCashier.staffName}`
    : activeCashier.role === 'demo'
      ? 'Mode Demo'
      : 'Owner';

  const refreshData = useCallback(async () => {
    try {
      const [prodRows, txRows, shiftRows, kasbonRows] = await Promise.all([
        loadProducts(),
        loadTransactions(),
        loadShifts(),
        hasCloudAccess && !isStaffSession ? loadKasbon().catch(() => []) : Promise.resolve([]),
      ]);
      setProducts(prodRows);
      setTransactions(txRows);
      setShifts(shiftRows);
      setKasbonItems(kasbonRows);
    } finally {
      setIsLoading(false);
    }
  }, [hasCloudAccess, isStaffSession]);

  useEffect(() => {
    void refreshData();
  }, [refreshData, dataRefreshNonce]);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open') ?? null,
    [shifts],
  );

  const activeShiftStats = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftLiveStats(activeShift, transactions);
  }, [activeShift, transactions]);

  const todayMetrics = useMemo(() => {
    const todayStart = getTodayStartMs();
    let omzet = 0;
    for (const tx of transactions) {
      if (tx.status === 'dibatalkan' || tx.createdAt < todayStart) continue;
      omzet += Math.max(0, Math.round(tx.total));
    }
    const labaHariIni = hitungLabaKotorHariIni(transactions);
    const tren = hitungTrenVsKemarin(transactions);
    return {omzet, labaHariIni, tren};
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

  const topTeam7Days = useMemo(() => {
    if (!isBusinessTier) return [];
    return hitungPerformaTim(transactions, shifts, 7).slice(0, 3);
  }, [isBusinessTier, transactions, shifts]);

  const kasbonSummary = useMemo(() => {
    let totalSisa = 0;
    let aktifCount = 0;
    for (const item of kasbonItems) {
      if (item.status === 'belum_lunas' && item.sisa > 0) {
        totalSisa += item.sisa;
        aktifCount += 1;
      }
    }
    return {totalSisa, aktifCount};
  }, [kasbonItems]);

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

  if (reprintTx) {
    return (
      <div className="font-kasir animate-module-transition">
        <ReceiptPage
          transaction={reprintTx}
          settings={settings}
          title="Cetak Ulang Struk"
          closeLabel="Kembali"
          onBack={() => setReprintTx(null)}
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="font-kasir py-12 text-center text-sm text-muted">
        Memuat beranda...
      </div>
    );
  }

  const {omzet, labaHariIni, tren} = todayMetrics;
  const hasTodayTx = labaHariIni.transaksiCount > 0;
  const trendLabel =
    tren.arah === 'naik'
      ? `Naik ${tren.persen}% dari kemarin`
      : tren.arah === 'turun'
        ? `Turun ${tren.persen}% dari kemarin`
        : 'Sama seperti kemarin';
  const trendBadgeClass =
    tren.arah === 'naik'
      ? 'bg-ok-bg text-ok-fg border-ok-line'
      : tren.arah === 'turun'
        ? 'bg-danger-bg text-danger-fg border-danger-line'
        : 'bg-surface-subtle text-muted border-line';
  const TrendIcon =
    tren.arah === 'naik' ? TrendingUp : tren.arah === 'turun' ? TrendingDown : Minus;

  return (
    <div className="font-kasir space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Kolom Kiri Desktop / Section 1 Mobile: Laba Hari Ini + Akses Cepat */}
        <div className="lg:col-span-6 space-y-3 min-w-0">
          <section
            aria-label={isStaffSession ? 'Omzet hari ini' : 'Laba hari ini'}
            className="bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)]"
          >
            <div className="px-4 sm:px-5 pt-4 pb-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-muted truncate">
                  {getGreetingByHour()} ·{' '}
                  <span className="font-medium text-accent">{sessionLabel}</span>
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

            <div className="px-4 sm:px-5 py-5 border-t border-line space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {isStaffSession ? 'Omzet Hari Ini' : 'Laba Hari Ini'}
              </p>

              {!hasTodayTx ? (
                <div className="space-y-1">
                  <p className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                    Belum ada transaksi hari ini
                  </p>
                  <p className="text-xs text-muted">
                    Tekan Buka Kasir untuk mulai mencatat penjualan.
                  </p>
                </div>
              ) : isStaffSession ? (
                <div className="space-y-1.5">
                  <p className="font-kasir-num text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-tight">
                    {formatRupiah(omzet)}
                  </p>
                  <p className="font-kasir-num text-xs text-muted">
                    {labaHariIni.transaksiCount.toLocaleString('id-ID')} transaksi selesai hari ini
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p
                    className={`font-kasir-num text-3xl sm:text-4xl font-bold tracking-tight leading-tight ${
                      labaHariIni.laba < 0 ? 'text-danger-fg' : 'text-ink'
                    }`}
                  >
                    {formatRupiah(labaHariIni.laba)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold font-kasir-num ${trendBadgeClass}`}
                    >
                      <TrendIcon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                      <span>{trendLabel}</span>
                    </span>
                    <span className="font-kasir-num text-xs font-medium text-muted">
                      {labaHariIni.transaksiCount.toLocaleString('id-ID')} transaksi
                    </span>
                  </div>

                  <p className="font-kasir-num text-xs text-muted pt-0.5">
                    Omzet hari ini:{' '}
                    <span className="font-semibold text-ink">{formatRupiah(omzet)}</span>
                  </p>

                  {labaHariIni.adaTanpaModal && (
                    <p className="text-[11px] text-warn-fg">
                      Sebagian barang belum diisi harga modalnya.
                    </p>
                  )}
                </div>
              )}
            </div>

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
                    <span className="font-semibold text-accent">Shift {activeShift.openedBy}</span>
                    <span className="text-muted"> · Laci </span>
                    <span className="font-bold">
                      {formatRupiah(activeShiftStats.expectedCash)}
                    </span>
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

          {!isStaffSession && (
            <section aria-label="Buku Kasbon">
              <button
                type="button"
                onClick={() => setShowKasbonModal(true)}
                className="w-full bg-surface border border-line rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left shadow-[0_1px_2px_rgba(23,43,77,0.03)] hover:bg-surface-subtle/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-ink truncate">
                        Buku Kasbon
                      </span>
                      {!hasCloudAccess && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-subtle px-1.5 py-0.5 text-[10px] font-bold text-muted shrink-0">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          Cloud
                        </span>
                      )}
                    </div>
                    <p className="font-kasir-num text-[11px] sm:text-xs text-muted truncate">
                      {!hasCloudAccess
                        ? 'Catat piutang & tagih sopan lewat WA'
                        : kasbonSummary.aktifCount > 0
                          ? `Belum lunas ${formatRupiah(kasbonSummary.totalSisa)} · ${kasbonSummary.aktifCount} catatan aktif`
                          : 'Belum ada kasbon aktif · ketuk untuk catat'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-accent whitespace-nowrap shrink-0">
                  <span>{hasCloudAccess ? 'Buka' : 'Lihat'}</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            </section>
          )}
        </div>

        {/* Kolom Kanan Desktop / Section 2 & 3 Mobile: Stok Menipis + Transaksi Terakhir */}
        <div className="lg:col-span-6 space-y-3 min-w-0">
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

          <section className="bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)] flex flex-col">
            <div className="px-4 py-2.5 border-b border-line flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink">Transaksi terakhir</h3>
              <button
                type="button"
                onClick={onOpenHistory}
                className="min-h-[36px] -my-1 px-1 inline-flex items-center gap-0.5 text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Semua</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden={true} />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1">
                <p className="text-sm font-bold text-ink">Belum ada transaksi</p>
                <p className="text-xs text-muted">
                  Catat penjualan pertama melalui tombol Buka Kasir.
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
                            isCanceled ? 'text-danger-fg line-through' : 'text-accent'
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
                          <Printer className="w-4 h-4" aria-hidden={true} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {isBusinessTier && (
            <section
              aria-label="Performa Tim"
              className="bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(23,43,77,0.03)]"
            >
              <div className="px-4 py-2.5 border-b border-line flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-ink">Performa Tim</h3>
                  <p className="text-[11px] text-muted">Top 3 kasir 7 hari terakhir</p>
                </div>
                {onOpenInsightTeam && (
                  <button
                    type="button"
                    onClick={onOpenInsightTeam}
                    className="min-h-[36px] -my-1 px-1 inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Lihat semua</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden={true} />
                  </button>
                )}
              </div>

              {topTeam7Days.length === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-muted">
                  Belum ada transaksi kasir dalam 7 hari terakhir.
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {topTeam7Days.map((member, index) => (
                    <div
                      key={member.key}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-kasir-num w-5 h-5 rounded-md bg-surface-subtle border border-line text-[11px] font-bold text-muted flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{member.nama}</p>
                          <p className="font-kasir-num text-[11px] text-muted">
                            {member.transaksi} transaksi · Skor {member.skor}
                          </p>
                        </div>
                      </div>
                      <span className="font-kasir-num font-bold text-ink whitespace-nowrap shrink-0">
                        {formatRupiah(member.omzet)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <AdaptivePanel
        isOpen={showShiftModal}
        onClose={() => setShowShiftModal(false)}
        hideHeader
        ariaLabel="Manajemen Shift Kasir"
      >
        <ShiftPage
          openedByLabel={
            isStaffSession
              ? activeCashier.staffName
              : activeCashier.role === 'demo'
                ? 'Demo'
                : 'Owner'
          }
          staffId={isStaffSession ? activeCashier.staffId : null}
          onShiftUpdated={() => void refreshData()}
          onBack={() => setShowShiftModal(false)}
        />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={showCustomersModal}
        onClose={() => {
          setShowCustomersModal(false);
          void refreshData();
        }}
        hideHeader
        ariaLabel="Daftar Pelanggan"
      >
        <CustomersPage
          mode="manage"
          onBack={() => {
            setShowCustomersModal(false);
            void refreshData();
          }}
        />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={showKasbonModal}
        onClose={() => {
          setShowKasbonModal(false);
          void refreshData();
        }}
        hideHeader
        ariaLabel="Buku Kasbon"
      >
        <KasbonPage
          storeName={settings.namaUsaha}
          hasCloudAccess={hasCloudAccess}
          isStaffSession={isStaffSession}
          onOpenLicense={
            onOpenLicense
              ? () => {
                  setShowKasbonModal(false);
                  onOpenLicense();
                }
              : undefined
          }
          onDataChanged={() => void refreshData()}
          onBack={() => {
            setShowKasbonModal(false);
            void refreshData();
          }}
        />
      </AdaptivePanel>
    </div>
  );
};
