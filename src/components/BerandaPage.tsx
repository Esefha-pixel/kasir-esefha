import {Activity, ArrowRight, BookOpen, ChevronRight, CircleHelp, Lock, LogOut, Minus, Printer, Star, Store, TrendingDown, TrendingUp, WifiOff, X} from 'lucide-react';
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
import type {DisplayStylePreference, FontSizePreference} from '../utils/displayPreferences';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {
  getEsefhaIconChipStyle,
  getIconChipStyle,
  getIconFgStyle,
} from '../utils/iconColors';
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
  fontSize?: FontSizePreference;
  activeCashier: ActiveCashierSession;
  isBusinessTier?: boolean;
  hasCloudAccess?: boolean;
  dataRefreshNonce?: number;
  isStandaloneMode?: boolean;
  isOnline?: boolean;
  canAccessBusinessMonitoring?: boolean;
  onGoToKasir: () => void;
  onGoToProducts: () => void;
  onOpenAddProduct: () => void;
  onOpenStockView: (view: StockSupplierView) => void;
  onOpenHistory: () => void;
  onOpenInsightTeam?: () => void;
  onOpenLicense?: () => void;
  onOpenHelp?: () => void;
  onSwitchCashier?: () => void;
  onSignOut?: () => void;
  onOpenMonitoring?: () => void;
  showRatingPrompt?: boolean;
  onOpenRating?: () => void;
  onSnoozeRating?: () => void;
  onDismissRating?: () => void;
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

function formatBerandaClockAndDate(date: Date): {
  greeting: string;
  timeText: string;
  dateText: string;
} {
  const hour = date.getHours();
  const greeting =
    hour < 11
      ? 'Selamat pagi'
      : hour < 15
        ? 'Selamat siang'
        : hour < 18
          ? 'Selamat sore'
          : 'Selamat malam';
  const hh = String(hour).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const day = SHORT_DAYS_ID[date.getDay()];
  const month = SHORT_MONTHS_ID[date.getMonth()];
  const yr = String(date.getFullYear()).slice(-2);
  return {
    greeting,
    timeText: `${hh}:${mm}`,
    dateText: `${day} · ${date.getDate()} ${month} '${yr}`,
  };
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
  isStandaloneMode = false,
  isOnline = true,
  canAccessBusinessMonitoring = false,
  onGoToKasir,
  onGoToProducts,
  onOpenAddProduct,
  onOpenStockView,
  onOpenHistory,
  onOpenInsightTeam,
  onOpenLicense,
  onOpenHelp,
  onSwitchCashier,
  onSignOut,
  onOpenMonitoring,
  showRatingPrompt = false,
  onOpenRating,
  onSnoozeRating,
  onDismissRating,
}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [kasbonItems, setKasbonItems] = useState<KasbonItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState<Date>(() => new Date());

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [showKasbonModal, setShowKasbonModal] = useState(false);
  const [reprintTx, setReprintTx] = useState<TransactionRecord | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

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
  const trendTextClass =
    tren.arah === 'naik'
      ? 'text-ok-fg'
      : tren.arah === 'turun'
        ? 'text-danger-fg'
        : 'text-muted';
  const TrendIcon =
    tren.arah === 'naik' ? TrendingUp : tren.arah === 'turun' ? TrendingDown : Minus;

  const {greeting, timeText, dateText} = formatBerandaClockAndDate(now);
  const trimmedLogoUrl = settings.logoDataUrl?.trim() ?? '';

  return (
    <div className="font-kasir ui-stack">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
        {/* Kolom Kiri Desktop / Section 1 Mobile: Laba Hari Ini + Akses Cepat */}
        <div className="lg:col-span-6 ui-stack min-w-0">
          <section
            aria-label={isStaffSession ? 'Omzet hari ini' : 'Laba hari ini'}
            className="relative rounded-2xl overflow-hidden ring-1 ring-accent/10"
            style={{
              background:
                'linear-gradient(135deg, var(--profile-card-bg) 0%, var(--accent-soft) 58%, var(--bg-surface) 100%)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-14 w-36 h-36 rounded-full border border-accent/10"
              style={{
                background:
                  'radial-gradient(circle, color-mix(in srgb, var(--accent) 12%, transparent) 0%, transparent 68%)',
              }}
            />
            <div className="relative px-3 sm:px-3.5 pt-2.5 pb-2 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-[72px] h-[72px] rounded-2xl bg-surface-subtle p-0.5 ring-1 ring-line/50 flex items-center justify-center overflow-hidden shrink-0">
                  {trimmedLogoUrl ? (
                    <img
                      src={trimmedLogoUrl}
                      alt={settings.namaUsaha}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  ) : (
                    <img
                      src="/icons/icon-192x192.png"
                      alt="Logo MejaNota"
                      className="w-full h-full object-contain p-1 rounded-xl"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-muted truncate">
                    {greeting} ·{' '}
                    <span className="font-semibold text-accent">{sessionLabel}</span>
                  </p>
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-ink truncate">
                    {settings.namaUsaha}
                  </h2>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    {isOnline ? (
                      <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-label="Status online" />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 shrink-0 text-warn-fg" aria-hidden="true" />
                    )}
                    <span>{isOnline ? 'Online' : 'Offline'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden min-[420px]:flex flex-col items-end leading-none font-kasir-num mr-1">
                  <time className="text-lg sm:text-xl font-black tracking-tight text-accent tabular-nums">
                    {timeText}
                  </time>
                  <span className="mt-1 text-[11px] font-bold text-muted whitespace-nowrap">
                    {dateText}
                  </span>
                </div>
                {!isStaffSession && (
                  <button
                    type="button"
                    onClick={onGoToKasir}
                    className="hidden min-[420px]:inline-flex min-h-[40px] rounded-xl bg-accent text-accent-fg px-3 items-center gap-1.5 text-xs font-bold hover:bg-accent-hover active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <EsefhaIcon name="kasir" variant="active" size={16} colorMode="inherit" aria-hidden={true} />
                    <span className="hidden sm:inline">Buka Kasir</span>
                  </button>
                )}
                {canAccessBusinessMonitoring && onOpenMonitoring && (
                  <button
                    type="button"
                    onClick={onOpenMonitoring}
                    aria-label="Buka Dashboard Monitoring"
                    title="Monitoring"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-accent hover:bg-accent-soft/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Activity className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                {onOpenHelp && (
                  <button
                    type="button"
                    onClick={onOpenHelp}
                    aria-label="Buka panduan bantuan"
                    title="Bantuan"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-ink hover:bg-surface-subtle/80 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <CircleHelp className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                {isStandaloneMode && onSwitchCashier ? (
                  <button
                    type="button"
                    onClick={onSwitchCashier}
                    aria-label="Ganti shift kasir"
                    title="Ganti Shift"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-accent-soft-fg hover:bg-accent-soft/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : onSignOut ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Keluar akun Google"
                    title="Keluar"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-danger-fg hover:bg-danger-bg/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="relative px-3 sm:px-3.5 pb-2 min-[420px]:hidden flex items-end justify-between gap-2">
              <div className="flex flex-col leading-none font-kasir-num">
                <time className="text-lg font-black tracking-tight text-accent tabular-nums">
                  {timeText}
                </time>
                <span className="mt-1 text-[11px] font-bold text-muted whitespace-nowrap">
                  {dateText}
                </span>
              </div>
              {!isStaffSession && (
                <button
                  type="button"
                  onClick={onGoToKasir}
                  className="min-h-[40px] rounded-xl bg-accent text-accent-fg px-3 inline-flex items-center gap-1.5 text-xs font-bold hover:bg-accent-hover active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <EsefhaIcon name="kasir" variant="active" size={16} colorMode="inherit" aria-hidden={true} />
                  <span>Buka Kasir</span>
                </button>
              )}
            </div>

            <div className="px-3 sm:px-3.5 py-2.5 border-t border-line/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">
                  {isStaffSession ? 'Omzet Hari Ini' : 'Laba Hari Ini'}
                </p>
              </div>

              {!hasTodayTx ? (
                <div className="space-y-0.5">
                  <p className="text-base sm:text-lg font-bold tracking-tight text-ink">
                    Belum ada transaksi hari ini
                  </p>
                  <p className="text-xs text-muted">
                    Tekan Buka Kasir untuk mulai mencatat penjualan.
                  </p>
                </div>
              ) : isStaffSession ? (
                <div className="space-y-0.5">
                  <p className="font-kasir-num text-2xl sm:text-3xl font-bold tracking-tight text-ink leading-tight">
                    {formatRupiah(omzet)}
                  </p>
                  <p className="font-kasir-num text-xs text-muted">
                    {labaHariIni.transaksiCount.toLocaleString('id-ID')} transaksi selesai hari ini
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p
                    className={`font-kasir-num text-2xl sm:text-3xl font-bold tracking-tight leading-tight ${
                      labaHariIni.laba < 0 ? 'text-danger-fg' : 'text-ink'
                    }`}
                  >
                    {formatRupiah(labaHariIni.laba)}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-kasir-num">
                    <span className={`inline-flex items-center gap-1 font-semibold ${trendTextClass}`}>
                      <TrendIcon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                      <span>{trendLabel}</span>
                    </span>
                    <span className="text-muted/60" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-medium text-muted">
                      {labaHariIni.transaksiCount.toLocaleString('id-ID')} transaksi
                    </span>
                  </div>

                  <p className="font-kasir-num text-xs text-muted">
                    Omzet hari ini:{' '}
                    <span className="font-semibold text-ink">{formatRupiah(omzet)}</span>
                  </p>

                  {labaHariIni.adaTanpaModal && (
                    <p className="text-xs text-warn-fg">
                      Sebagian barang belum diisi harga modalnya.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-3 sm:px-3.5 py-1.5 bg-surface-subtle/60 border-t border-line/60 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <EsefhaIcon
                  name="shift"
                  variant={activeShift ? 'active' : 'inactive'}
                  size={16}
                  colorMode={activeShift ? 'semantic' : 'inherit'}
                  className={activeShift ? 'shrink-0' : 'shrink-0 text-muted'}
                  aria-hidden={true}
                />
                {activeShift && activeShiftStats ? (
                  <p className="font-kasir-num text-xs text-ink truncate">
                    <span className="font-semibold text-ink">Shift {activeShift.openedBy}</span>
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
                className="min-h-[40px] -my-1 px-2 inline-flex items-center text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeShift ? 'Tutup Shift' : 'Buka Shift'}
              </button>
            </div>
          </section>

          <section aria-label="Pintasan cepat">
            <div
              className={`bg-surface rounded-2xl p-1 grid gap-0.5 ${
                isStaffSession ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'
              }`}
            >
              {shortcuts.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="min-h-[54px] rounded-xl px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-center hover:bg-surface-subtle active:bg-accent-soft/45 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                >
                  <span
                    style={getEsefhaIconChipStyle(item.icon)}
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <EsefhaIcon
                      name={item.icon}
                      variant="active"
                      size={18}
                      className="shrink-0"
                      aria-hidden={true}
                    />
                  </span>
                  <span className="text-xs font-semibold text-ink truncate max-w-full leading-tight">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {showRatingPrompt && onOpenRating && (
            <section
              aria-label="Penilaian Aplikasi MejaNota"
              className="bg-surface rounded-2xl border border-line p-3.5 sm:p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
                  aria-hidden={true}
                >
                  <Star className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-bold text-ink leading-snug">
                    Bagaimana pengalaman pakai MejaNota?
                  </h3>
                  <p className="text-xs text-muted leading-relaxed">
                    Luangkan sebentar untuk memberi nilai. Masukan Anda membantu kami memperbaiki aplikasi agar makin nyaman dipakai sehari-hari.
                  </p>
                </div>
                {onDismissRating && (
                  <button
                    type="button"
                    onClick={onDismissRating}
                    aria-label="Jangan tampilkan lagi"
                    className="min-h-[36px] min-w-[36px] -mt-1 -mr-1 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden={true} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 pl-11">
                <button
                  type="button"
                  onClick={onOpenRating}
                  className="min-h-[40px] px-4 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  Beri Nilai
                </button>
                {onSnoozeRating && (
                  <button
                    type="button"
                    onClick={onSnoozeRating}
                    className="min-h-[40px] px-3.5 rounded-xl bg-surface-subtle border border-line text-xs font-semibold text-ink hover:border-ink/40 transition-colors cursor-pointer"
                  >
                    Nanti
                  </button>
                )}
              </div>
            </section>
          )}

          {!isStaffSession && (
            <section aria-label="Buku Kasbon">
              <button
                type="button"
                onClick={() => setShowKasbonModal(true)}
                className="w-full bg-surface rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    style={getIconChipStyle('rose')}
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-ink truncate">
                        Buku Kasbon
                      </span>
                      {!hasCloudAccess && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted shrink-0">
                          <Lock className="w-3 h-3" style={getIconFgStyle('amber')} aria-hidden="true" />
                          Cloud
                        </span>
                      )}
                    </div>
                    <p className="font-kasir-num text-xs text-muted truncate">
                      {!hasCloudAccess
                        ? 'Catat piutang & tagih sopan lewat WA'
                        : kasbonSummary.aktifCount > 0
                          ? `Belum lunas ${formatRupiah(kasbonSummary.totalSisa)} · ${kasbonSummary.aktifCount} catatan aktif`
                          : 'Belum ada kasbon aktif · ketuk untuk catat'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-0.5 text-xs font-bold text-accent whitespace-nowrap shrink-0">
                  <span>{hasCloudAccess ? 'Buka' : 'Lihat'}</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            </section>
          )}
        </div>

        {/* Kolom Kanan Desktop / Section 2 & 3 Mobile: Stok Menipis + Transaksi Terakhir */}
        <div className="lg:col-span-6 ui-stack min-w-0">
          {lowStockProducts.length > 0 && (
            <section className="bg-warn-bg/65 rounded-2xl px-3 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-warn-fg truncate">
                  Stok menipis · {lowStockProducts.length} produk perlu perhatian
                </p>
                {!isStaffSession && (
                  <button
                    type="button"
                    onClick={() => onOpenStockView('stock_in')}
                    className="min-h-[34px] px-2.5 rounded-lg bg-surface text-xs font-bold text-warn-fg hover:bg-surface-subtle whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Restok
                  </button>
                )}
              </div>

              <div className="divide-y divide-warn-line/35 text-xs">
                {lowStockProducts.slice(0, 2).map((p) => {
                  const isHabis = (p.stok ?? 0) <= 0;
                  return (
                    <div key={p.id} className="py-1 flex items-center justify-between gap-2.5">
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
                  <p className="pt-1 text-xs font-medium text-muted">
                    +{lowStockProducts.length - 2} produk lainnya di menu Produk
                  </p>
                )}
              </div>
            </section>
          )}

          <section className="bg-surface rounded-2xl overflow-hidden flex flex-col">
            <div className="px-3 py-1.5 border-b border-line/60 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink">Transaksi terakhir</h3>
              <button
                type="button"
                onClick={onOpenHistory}
                className="min-h-[36px] px-1 inline-flex items-center gap-0.5 text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Semua</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden={true} />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="px-3 py-5 text-center space-y-1">
                <p className="text-sm font-bold text-ink">Belum ada transaksi</p>
                <p className="text-xs text-muted">
                  Catat penjualan pertama melalui tombol Buka Kasir.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line/60">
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
                      className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-surface-subtle/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setReprintTx(tx)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="font-kasir-num text-sm font-semibold text-ink truncate">
                          {tx.customerName ? `${tx.customerName} · ${tx.id}` : tx.id}
                          {isCanceled ? ' · Batal' : ''}
                        </p>
                        <p className="font-kasir-num text-xs text-muted truncate">
                          {formatDateTimeId(tx.createdAt)} · {payText}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`font-kasir-num text-sm font-bold ${
                            isCanceled ? 'text-danger-fg line-through' : 'text-accent'
                          }`}
                        >
                          {formatRupiah(tx.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReprintTx(tx)}
                          aria-label={`Cetak ulang struk ${tx.id}`}
                          className="min-h-[40px] min-w-[40px] -mr-1 rounded-xl flex items-center justify-center hover:bg-surface-subtle transition-colors cursor-pointer"
                        >
                          <Printer
                            className="w-4 h-4"
                            style={getIconFgStyle('cyan')}
                            aria-hidden={true}
                          />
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
              className="bg-surface rounded-2xl overflow-hidden"
            >
              <div className="px-3 py-1.5 border-b border-line/60 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-ink">Performa Tim</h3>
                  <p className="text-xs text-muted">Top 3 kasir 7 hari terakhir</p>
                </div>
                {onOpenInsightTeam && (
                  <button
                    type="button"
                    onClick={onOpenInsightTeam}
                    className="min-h-[36px] px-1 inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Lihat semua</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden={true} />
                  </button>
                )}
              </div>

              {topTeam7Days.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-muted">
                  Belum ada transaksi kasir dalam 7 hari terakhir.
                </div>
              ) : (
                <div className="divide-y divide-line/60">
                  {topTeam7Days.map((member, index) => (
                    <div
                      key={member.key}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-kasir-num w-5 h-5 rounded-md bg-surface-subtle text-xs font-bold text-muted flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{member.nama}</p>
                          <p className="font-kasir-num text-xs text-muted">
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
