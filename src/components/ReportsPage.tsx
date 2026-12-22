import {
  AlertCircle,
  Banknote,
  Calendar,
  CheckCircle2,
  Download,
  Landmark,
  QrCode,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  loadProducts,
  loadShifts,
  loadStockMovements,
  loadTransactions,
  type PaymentMethod,
  type ProductItem,
  type ShiftRecord,
  type StockMovementItem,
  type TransactionRecord,
} from '../db/indexedDb';
import {
  clearAllStockReviewAlerts,
  dismissStockReviewAlert,
  loadStockReviewAlerts,
  type StockReviewAlert,
} from '../db/firebaseSync';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {hitungPengeluaranLain, hitungProdukTidakLaku} from '../utils/insight';
import {
  downloadLaporanCsv,
  hitungLabaBersih,
  loadOpex,
  totalOpexBulanan,
} from '../utils/opexAndExport';
import type {DisplayStylePreference} from '../utils/displayPreferences';

interface ReportsPageProps {
  displayStyle?: DisplayStylePreference;
  isBusinessTier?: boolean;
  ownerUid?: string | null;
  dataRefreshNonce?: number;
  onOpenHistory?: (dateMode?: 'semua' | 'hari_ini' | '7_hari') => void;
  onOpenProductsInStock?: () => void;
  onOpenRestock?: () => void;
}

type ReportPeriod = 'hari_ini' | '7_hari' | 'bulan_ini' | 'rentang';

interface SalesChartBucket {
  key: string;
  shortLabel: string;
  fullLabel: string;
  omzet: number;
  count: number;
}

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalDate(dateString: string, endOfDay: boolean): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (endOfDay) {
    return new Date(year, month, day, 23, 59, 59, 999).getTime();
  }
  return new Date(year, month, day, 0, 0, 0, 0).getTime();
}

function formatDateShort(timestamp: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

function formatDayMonth(timestamp: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(timestamp));
}

function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000_000) {
    const val = (amount / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `Rp ${val}M`;
  }
  if (amount >= 1_000_000) {
    const val = (amount / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `Rp ${val}jt`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)}rb`;
  }
  return formatRupiah(amount);
}

function buildSalesChartBuckets(
  completed: TransactionRecord[],
  rangeStart: number,
  rangeEnd: number,
): SalesChartBucket[] {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const startDateObj = new Date(rangeStart);
  const startDayMidnight = new Date(
    startDateObj.getFullYear(),
    startDateObj.getMonth(),
    startDateObj.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();
  const endDateObj = new Date(rangeEnd);
  const endDayMidnight = new Date(
    endDateObj.getFullYear(),
    endDateObj.getMonth(),
    endDateObj.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();

  const totalDays = Math.max(1, Math.round((endDayMidnight - startDayMidnight) / DAY_MS) + 1);

  if (totalDays === 1) {
    const slots = [
      {startHour: 0, endHour: 4, shortLabel: '00–04', fullLabel: '00:00 – 04:00'},
      {startHour: 4, endHour: 8, shortLabel: '04–08', fullLabel: '04:00 – 08:00'},
      {startHour: 8, endHour: 12, shortLabel: '08–12', fullLabel: '08:00 – 12:00'},
      {startHour: 12, endHour: 16, shortLabel: '12–16', fullLabel: '12:00 – 16:00'},
      {startHour: 16, endHour: 20, shortLabel: '16–20', fullLabel: '16:00 – 20:00'},
      {startHour: 20, endHour: 24, shortLabel: '20–24', fullLabel: '20:00 – 24:00'},
    ];
    const buckets: SalesChartBucket[] = slots.map((s) => ({
      key: `h-${s.startHour}`,
      shortLabel: s.shortLabel,
      fullLabel: s.fullLabel,
      omzet: 0,
      count: 0,
    }));

    for (const tx of completed) {
      const hour = new Date(tx.createdAt).getHours();
      const idx = Math.min(5, Math.max(0, Math.floor(hour / 4)));
      buckets[idx].omzet += Math.max(0, Math.round(tx.total));
      buckets[idx].count += 1;
    }
    return buckets;
  }

  const maxBars = 10;
  const daysPerBucket = totalDays <= 10 ? 1 : Math.ceil(totalDays / maxBars);
  const bucketCount = Math.ceil(totalDays / daysPerBucket);
  const buckets: SalesChartBucket[] = [];

  for (let i = 0; i < bucketCount; i++) {
    const bStart = startDayMidnight + i * daysPerBucket * DAY_MS;
    const bEndDay = Math.min(
      endDayMidnight,
      startDayMidnight + ((i + 1) * daysPerBucket - 1) * DAY_MS,
    );
    const shortLabel = formatDayMonth(bStart);
    const fullLabel =
      bStart === bEndDay
        ? formatDateShort(bStart)
        : `${formatDayMonth(bStart)} – ${formatDateShort(bEndDay)}`;
    buckets.push({
      key: `d-${i}`,
      shortLabel,
      fullLabel,
      omzet: 0,
      count: 0,
    });
  }

  for (const tx of completed) {
    const txDate = new Date(tx.createdAt);
    const txDayMidnight = new Date(
      txDate.getFullYear(),
      txDate.getMonth(),
      txDate.getDate(),
      0,
      0,
      0,
      0,
    ).getTime();
    const dayOffset = Math.max(0, Math.floor((txDayMidnight - startDayMidnight) / DAY_MS));
    const idx = Math.min(buckets.length - 1, Math.floor(dayOffset / daysPerBucket));
    buckets[idx].omzet += Math.max(0, Math.round(tx.total));
    buckets[idx].count += 1;
  }

  return buckets;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  displayStyle = 'nyaman',
  isBusinessTier = false,
  ownerUid = null,
  dataRefreshNonce = 0,
  onOpenHistory,
  onOpenProductsInStock,
  onOpenRestock,
}) => {
  void displayStyle;
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementItem[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [period, setPeriod] = useState<ReportPeriod>('hari_ini');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toDateInputValue(d);
  });
  const [endDate, setEndDate] = useState<string>(() => toDateInputValue(new Date()));
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [stockReviewAlerts, setStockReviewAlerts] = useState<StockReviewAlert[]>(() =>
    loadStockReviewAlerts(),
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      loadTransactions(),
      loadProducts(),
      loadStockMovements(),
      loadShifts(),
    ])
      .then(([txRows, prodRows, moveRows, shiftRows]) => {
        if (!active) return;
        setTransactions(txRows);
        setProducts(prodRows);
        setStockMovements(moveRows);
        setShifts(shiftRows);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    setStockReviewAlerts(loadStockReviewAlerts());
    return () => {
      active = false;
    };
  }, [dataRefreshNonce]);

  useEffect(() => {
    setSelectedBucketKey(null);
  }, [period, startDate, endDate]);

  const periodRange = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();

    if (period === 'hari_ini') {
      return {
        start: todayStart,
        end: todayEnd,
        label: formatDateShort(todayStart),
        isRangeValid: true,
      };
    }

    if (period === '7_hari') {
      const start7 = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 6,
        0,
        0,
        0,
        0,
      ).getTime();
      return {
        start: start7,
        end: todayEnd,
        label: `${formatDateShort(start7)} – ${formatDateShort(todayEnd)}`,
        isRangeValid: true,
      };
    }

    if (period === 'bulan_ini') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
      return {
        start: monthStart,
        end: todayEnd,
        label: `${formatDateShort(monthStart)} – ${formatDateShort(todayEnd)}`,
        isRangeValid: true,
      };
    }

    const parsedStart = parseLocalDate(startDate, false);
    const parsedEnd = parseLocalDate(endDate, true);
    if (parsedStart === null || parsedEnd === null || parsedStart > parsedEnd) {
      return {
        start: todayStart,
        end: todayEnd,
        label: 'Rentang tanggal belum valid',
        isRangeValid: false,
      };
    }

    return {
      start: parsedStart,
      end: parsedEnd,
      label:
        startDate === endDate
          ? formatDateShort(parsedStart)
          : `${formatDateShort(parsedStart)} – ${formatDateShort(parsedEnd)}`,
      isRangeValid: true,
    };
  }, [period, startDate, endDate]);

  const report = useMemo(() => {
    if (!periodRange.isRangeValid) {
      return {
        completedCount: 0,
        canceledCount: 0,
        omzet: 0,
        totalDiskon: 0,
        totalModal: 0,
        labaKotor: 0,
        missingCostItems: [] as string[],
        byPayment: {
          tunai: {count: 0, total: 0},
          transfer: {count: 0, total: 0},
          qris: {count: 0, total: 0},
        },
        topProducts: [] as Array<{
          key: string;
          nama: string;
          satuan: string;
          qty: number;
          omzetKotor: number;
        }>,
        chartBuckets: [] as SalesChartBucket[],
      };
    }

    const inPeriod = transactions.filter(
      (tx) => tx.createdAt >= periodRange.start && tx.createdAt <= periodRange.end,
    );

    let canceledCount = 0;
    const completed: TransactionRecord[] = [];
    for (const tx of inPeriod) {
      if ((tx.status ?? 'selesai') === 'dibatalkan') {
        canceledCount += 1;
      } else {
        completed.push(tx);
      }
    }

    let omzet = 0;
    let totalDiskon = 0;
    let totalModal = 0;
    const missingCostNames = new Set<string>();

    const byPayment: Record<PaymentMethod, {count: number; total: number}> = {
      tunai: {count: 0, total: 0},
      transfer: {count: 0, total: 0},
      qris: {count: 0, total: 0},
    };

    const productAgg = new Map<
      string,
      {key: string; nama: string; satuan: string; qty: number; omzetKotor: number}
    >();

    for (const tx of completed) {
      const txTotal = Math.max(0, Math.round(tx.total));
      const txDiskon = Math.max(0, Math.round(tx.diskon));
      omzet += txTotal;
      totalDiskon += txDiskon;

      byPayment[tx.metodePembayaran].count += 1;
      byPayment[tx.metodePembayaran].total += txTotal;

      for (const line of tx.items) {
        const qty = Math.max(0, Math.trunc(line.qty));
        const lineSubtotal = Math.max(0, Math.round(line.subtotal));

        if (line.hargaModalSaatDijual === null) {
          missingCostNames.add(line.namaSaatDijual);
        } else {
          totalModal += Math.max(0, Math.round(line.hargaModalSaatDijual)) * qty;
        }

        const key = line.productId || line.namaSaatDijual;
        const existing = productAgg.get(key);
        if (existing) {
          existing.qty += qty;
          existing.omzetKotor += lineSubtotal;
        } else {
          productAgg.set(key, {
            key,
            nama: line.namaSaatDijual,
            satuan: line.satuanSaatDijual,
            qty,
            omzetKotor: lineSubtotal,
          });
        }
      }
    }

    const topProducts = Array.from(productAgg.values()).sort((a, b) => {
      if (b.qty !== a.qty) return b.qty - a.qty;
      return b.omzetKotor - a.omzetKotor;
    });

    const labaKotor = omzet - totalModal;
    const chartBuckets = buildSalesChartBuckets(completed, periodRange.start, periodRange.end);

    return {
      completedCount: completed.length,
      canceledCount,
      omzet,
      totalDiskon,
      totalModal,
      labaKotor,
      missingCostItems: Array.from(missingCostNames),
      byPayment,
      topProducts: topProducts.slice(0, 10),
      chartBuckets,
    };
  }, [transactions, periodRange]);

  const peakBucket = useMemo(() => {
    if (report.chartBuckets.length === 0) return null;
    return report.chartBuckets.reduce((best, cur) => (cur.omzet >= best.omzet ? cur : best));
  }, [report.chartBuckets]);

  const activeBucket = useMemo(() => {
    if (report.chartBuckets.length === 0) return null;
    if (selectedBucketKey) {
      const found = report.chartBuckets.find((b) => b.key === selectedBucketKey);
      if (found) return found;
    }
    return peakBucket;
  }, [report.chartBuckets, selectedBucketKey, peakBucket]);

  const maxChartOmzet = useMemo(() => {
    const maxVal = report.chartBuckets.reduce((acc, b) => Math.max(acc, b.omzet), 0);
    return Math.max(1, maxVal);
  }, [report.chartBuckets]);

  const pengeluaranLain = useMemo(() => {
    if (!periodRange.isRangeValid) {
      return {
        diskon: 0,
        batal: 0,
        rusak: 0,
        kasTidakPas: 0,
        total: 0,
        rincian: {
          jumlahDiskon: 0,
          jumlahBatal: 0,
          jumlahRusak: 0,
          jumlahKasTidakPas: 0,
        },
      };
    }
    return hitungPengeluaranLain(
      transactions,
      stockMovements,
      shifts,
      {dariMs: periodRange.start, sampaiMs: periodRange.end},
      products,
    );
  }, [transactions, stockMovements, shifts, periodRange, products]);

  const produkTidakLaku = useMemo(
    () => hitungProdukTidakLaku(products, transactions, 30),
    [products, transactions],
  );

  const periodTransactions = useMemo(() => {
    if (!periodRange.isRangeValid) return [];
    return transactions.filter(
      (tx) => tx.createdAt >= periodRange.start && tx.createdAt <= periodRange.end,
    );
  }, [transactions, periodRange]);

  const opexBulanan = useMemo(() => {
    if (!isBusinessTier) return 0;
    return totalOpexBulanan(loadOpex(ownerUid));
  }, [isBusinessTier, ownerUid]);

  const labaBersihInfo = useMemo(
    () => hitungLabaBersih(report.labaKotor, opexBulanan, report.omzet),
    [report.labaKotor, opexBulanan, report.omzet],
  );

  const historyDateModeForPeriod: 'semua' | 'hari_ini' | '7_hari' =
    period === 'hari_ini' ? 'hari_ini' : period === '7_hari' ? '7_hari' : 'semua';

  if (isLoading) {
    return <div className="font-kasir py-16 text-center text-sm text-muted">Memuat laporan...</div>;
  }

  return (
    <div className="font-kasir ui-stack">
      {stockReviewAlerts.length > 0 && (
        <section
          role="alert"
          aria-label="Produk perlu dicek stok"
          className="rounded-2xl bg-warn-bg border border-warn-line p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-5 h-5 text-warn-fg shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-warn-fg">
                  Stok perlu dicek ({stockReviewAlerts.length} produk)
                </h3>
                <p className="text-xs text-ink/85 mt-0.5">
                  Transaksi dari perangkat ini membuat stok cloud di bawah 0, sehingga stok cloud
                  disimpan sebagai 0 agar data tetap valid. Periksa stok fisik produk berikut.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAllStockReviewAlerts();
                setStockReviewAlerts([]);
              }}
              className="min-h-[38px] rounded-lg border border-warn-line bg-surface px-3 text-xs font-bold text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
            >
              Bersihkan Semua
            </button>
          </div>
          <ul className="divide-y divide-warn-line/50 rounded-xl bg-surface/85 border border-warn-line/60 overflow-hidden">
            {stockReviewAlerts.map((alert) => (
              <li
                key={alert.productId}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">{alert.productName}</p>
                  <p className="text-xs text-muted mt-0.5">
                    Stok cloud sebelum: <span className="font-kasir-num font-semibold">{alert.cloudStockBefore}</span>
                    {' · '}Selisih: <span className="font-kasir-num font-semibold">{alert.deltaApplied}</span>
                    {' · '}<span className="font-kasir-num">{formatDateTimeId(alert.detectedAt)}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    dismissStockReviewAlert(alert.productId);
                    setStockReviewAlerts(loadStockReviewAlerts());
                  }}
                  className="min-h-[38px] rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
                >
                  Tandai Sudah Dicek
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="space-y-2.5">
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          role="tablist"
          aria-label="Filter periode laporan"
        >
          {(
            [
              {key: 'hari_ini', label: 'Hari Ini'},
              {key: '7_hari', label: '7 Hari'},
              {key: 'bulan_ini', label: 'Bulan Ini'},
              {key: 'rentang', label: 'Rentang Tanggal'},
            ] as const
          ).map((opt) => {
            const active = period === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(opt.key)}
                className={`ui-btn rounded-xl px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 border transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-fg border-accent font-bold shadow-[0_2px_8px_-2px_rgba(8,125,235,0.35)]'
                    : 'bg-surface border-line text-muted hover:text-ink hover:border-accent/40 font-semibold'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-surface border border-line px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-[0_1px_2px_rgba(23,43,77,0.03)]">
          <div className="flex items-center gap-2 text-ink font-semibold min-w-0">
            <Calendar className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <span className="truncate">Periode: {periodRange.label}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {report.canceledCount > 0 && (
              <span className="font-kasir-num text-muted text-right">
                {report.canceledCount} batal tidak dihitung
              </span>
            )}
            {isBusinessTier && (
              <button
                type="button"
                onClick={() => downloadLaporanCsv(periodTransactions)}
                disabled={periodTransactions.length === 0}
                className="min-h-[34px] rounded-lg border border-line bg-surface-subtle px-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-ink hover:border-accent/45 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {period === 'rentang' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 ui-gap">
            <div>
              <label htmlFor="laporan-dari" className="block text-xs font-semibold text-muted mb-1">
                Dari Tanggal
              </label>
              <div className="relative">
                <Calendar
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="laporan-dari"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full ui-btn rounded-xl bg-surface border border-line pl-9 pr-3 py-1.5 font-kasir-num text-sm text-ink focus:outline-2 focus:outline-accent"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="laporan-sampai"
                className="block text-xs font-semibold text-muted mb-1"
              >
                Sampai Tanggal
              </label>
              <div className="relative">
                <Calendar
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="laporan-sampai"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full ui-btn rounded-xl bg-surface border border-line pl-9 pr-3 py-1.5 font-kasir-num text-sm text-ink focus:outline-2 focus:outline-accent"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {!periodRange.isRangeValid ? (
        <section className="rounded-2xl bg-danger-bg border border-danger-line p-4 text-sm font-medium text-danger-fg">
          Tanggal mulai tidak boleh lebih besar dari tanggal akhir.
        </section>
      ) : report.completedCount === 0 ? (
        <section className="rounded-2xl flex flex-col items-center justify-center text-center py-14 px-6 bg-surface border border-line shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="mb-4" aria-hidden="true">
            <svg viewBox="0 0 88 72" className="w-20 h-16" fill="none">
              <ellipse cx="44" cy="40" rx="34" ry="24" fill="var(--accent-soft)" opacity="0.7" />
              <rect x="20" y="42" width="8" height="16" rx="3" fill="var(--accent-secondary)" />
              <rect x="33" y="32" width="8" height="26" rx="3" fill="var(--accent)" opacity="0.85" />
              <rect x="46" y="22" width="8" height="36" rx="3" fill="var(--accent)" />
              <circle
                cx="61"
                cy="42"
                r="10.5"
                fill="var(--surface)"
                stroke="var(--accent)"
                strokeWidth="2.75"
              />
              <path
                d="M68.5 49.5L75 56"
                stroke="var(--accent)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h2 className="text-base font-bold text-ink">Belum ada data penjualan</h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
            Tidak ada transaksi selesai pada periode ini.
            {report.canceledCount > 0
              ? ` (${report.canceledCount} transaksi batal tidak dihitung.)`
              : ''}
          </p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <section className="rounded-2xl bg-surface border border-line ui-card-pad shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  Omzet (Setelah Diskon)
                </p>
                <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 font-kasir-num text-2xl font-bold text-ink tabular-nums">
                {formatRupiah(report.omzet)}
              </p>
              {report.totalDiskon > 0 && (
                <p className="mt-1 font-kasir-num text-xs text-muted tabular-nums">
                  Total diskon: {formatRupiah(report.totalDiskon)}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-surface border border-line ui-card-pad shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  Jumlah Transaksi
                </p>
                <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <ReceiptText className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 font-kasir-num text-2xl font-bold text-ink tabular-nums">
                {report.completedCount.toLocaleString('id-ID')} transaksi
              </p>
              <p className="mt-1 font-kasir-num text-xs text-muted tabular-nums">
                Rata-rata:{' '}
                {formatRupiah(Math.round(report.omzet / Math.max(1, report.completedCount)))} /
                transaksi
              </p>
            </section>
          </div>

          {/* Grafik Penjualan */}
          {report.chartBuckets.length > 0 && (
            <section className="rounded-2xl bg-surface border border-line ui-card-pad space-y-3 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                    Grafik Penjualan
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    Ketuk batang grafik untuk melihat rincian per waktu.
                  </p>
                </div>
                {activeBucket && (
                  <div className="rounded-xl bg-accent-soft text-accent-soft-fg px-3 py-1.5 text-xs font-semibold font-kasir-num tabular-nums text-right">
                    <span className="block text-[11px] opacity-80">{activeBucket.fullLabel}</span>
                    <span className="font-bold">
                      {formatRupiah(activeBucket.omzet)} ({activeBucket.count} trx)
                    </span>
                  </div>
                )}
              </div>

              <div className="w-full pt-1">
                <svg
                  viewBox="0 0 360 144"
                  className="w-full h-auto overflow-visible select-none"
                  role="img"
                  aria-label="Grafik batang omzet penjualan"
                >
                  {/* Gridlines */}
                  <line
                    x1="6"
                    y1="20"
                    x2="354"
                    y2="20"
                    stroke="var(--border-line)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="6"
                    y1="66"
                    x2="354"
                    y2="66"
                    stroke="var(--border-line)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="6"
                    y1="112"
                    x2="354"
                    y2="112"
                    stroke="var(--border-line)"
                    strokeWidth="1"
                  />

                  <text
                    x="6"
                    y="14"
                    fontSize="10"
                    fill="var(--text-muted)"
                    className="font-kasir-num"
                  >
                    Maks: {formatCompactRupiah(maxChartOmzet)}
                  </text>

                  {report.chartBuckets.map((bucket, idx) => {
                    const count = report.chartBuckets.length;
                    const slotWidth = 348 / count;
                    const barWidth = Math.min(34, Math.max(14, slotWidth * 0.56));
                    const x = 6 + idx * slotWidth + (slotWidth - barWidth) / 2;
                    const chartHeight = 90;
                    const rawHeight = Math.round((bucket.omzet / maxChartOmzet) * chartHeight);
                    const barHeight = bucket.omzet > 0 ? Math.max(6, rawHeight) : 3;
                    const y = 112 - barHeight;
                    const isActive = activeBucket?.key === bucket.key;
                    const labelX = 6 + idx * slotWidth + slotWidth / 2;

                    return (
                      <g
                        key={bucket.key}
                        className="cursor-pointer"
                        onClick={() => setSelectedBucketKey(bucket.key)}
                      >
                        <rect
                          x={6 + idx * slotWidth}
                          y={16}
                          width={slotWidth}
                          height={120}
                          fill="transparent"
                        />
                        <rect
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barHeight}
                          rx="4"
                          fill={
                            bucket.omzet === 0
                              ? 'var(--border-line)'
                              : isActive
                                ? 'var(--accent)'
                                : 'var(--accent-secondary)'
                          }
                          opacity={bucket.omzet === 0 ? 0.55 : isActive ? 1 : 0.78}
                        />
                        <text
                          x={labelX}
                          y="130"
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isActive ? '700' : '500'}
                          fill={isActive ? 'var(--text-ink)' : 'var(--text-muted)'}
                          className="font-kasir-num"
                        >
                          {bucket.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-surface border border-line ui-card-pad space-y-3 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Perkiraan Laba Kotor
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Dihitung dari omzet setelah diskon dikurangi harga modal saat barang dijual.
              </p>
            </div>

            <div className="border-t border-b border-dashed border-line py-2.5 space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-muted">
                <span>Omzet setelah diskon</span>
                <span className="font-kasir-num text-right font-semibold text-ink tabular-nums">
                  {formatRupiah(report.omzet)}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Total harga modal</span>
                <span className="font-kasir-num text-right font-semibold text-ink tabular-nums">
                  -{formatRupiah(report.totalModal)}
                </span>
              </div>
              <div className="pt-1.5 border-t border-dashed border-line flex items-center justify-between text-base font-bold">
                <span className="text-ink">Perkiraan Laba Kotor</span>
                <span
                  className={`font-kasir-num text-right text-lg tabular-nums ${
                    report.labaKotor < 0 ? 'text-danger-fg' : 'text-ok-fg'
                  }`}
                >
                  {formatRupiah(report.labaKotor)}
                </span>
              </div>

              {isBusinessTier &&
                (opexBulanan > 0 ? (
                  <>
                    <div className="pt-1.5 border-t border-dashed border-line flex items-center justify-between text-muted">
                      <span>Biaya operasional bulan ini</span>
                      <span className="font-kasir-num text-right font-semibold text-ink tabular-nums">
                        -{formatRupiah(opexBulanan)}
                      </span>
                    </div>
                    <div className="pt-1.5 flex items-center justify-between text-base font-bold">
                      <span className="text-ink">LABA BERSIH</span>
                      <span
                        className={`font-kasir-num text-right text-lg tabular-nums ${
                          labaBersihInfo.labaBersih < 0 ? 'text-danger-fg' : 'text-ok-fg'
                        }`}
                      >
                        {formatRupiah(labaBersihInfo.labaBersih)} (
                        {labaBersihInfo.persenMargin.toFixed(1).replace('.', ',')}%)
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="pt-1.5 border-t border-dashed border-line text-xs text-muted">
                    Isi biaya operasional di Pengaturan untuk lihat laba bersih.
                  </p>
                ))}
            </div>

            {report.missingCostItems.length > 0 && (
              <div className="rounded-xl bg-warn-bg border border-warn-line p-3 flex items-start gap-2.5 text-warn-fg">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold">Perkiraan laba belum lengkap</p>
                  <p className="mt-0.5">
                    Ada {report.missingCostItems.length} jenis barang/jasa terjual yang belum
                    memiliki harga modal ({report.missingCostItems.slice(0, 3).join(', ')}
                    {report.missingCostItems.length > 3 ? ', dan lainnya' : ''}).
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-surface border border-line ui-card-pad space-y-3 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                  Pengeluaran Lain
                </h2>
                <p className="text-xs text-muted mt-0.5">Uang keluar selain stok barang</p>
              </div>
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={() => onOpenHistory(historyDateModeForPeriod)}
                  className="min-h-[36px] px-3 rounded-xl border border-line bg-surface-subtle text-xs font-bold text-ink hover:border-accent/45 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Lihat detail
                </button>
              )}
            </div>

            <div className="border-t border-b border-dashed border-line divide-y divide-line/60 text-sm">
              {(
                [
                  {
                    key: 'diskon',
                    label: 'Potongan harga',
                    amount: pengeluaranLain.diskon,
                    countText: `${pengeluaranLain.rincian.jumlahDiskon.toLocaleString('id-ID')} transaksi`,
                  },
                  {
                    key: 'batal',
                    label: 'Transaksi batal',
                    amount: pengeluaranLain.batal,
                    countText: `${pengeluaranLain.rincian.jumlahBatal.toLocaleString('id-ID')} transaksi`,
                    note: pengeluaranLain.rincian.alasanBatalTerbanyak
                      ? `Alasan terbanyak: ${pengeluaranLain.rincian.alasanBatalTerbanyak}`
                      : undefined,
                  },
                  {
                    key: 'rusak',
                    label: 'Barang rusak',
                    amount: pengeluaranLain.rusak,
                    countText: `${pengeluaranLain.rincian.jumlahRusak.toLocaleString('id-ID')} catatan`,
                  },
                  {
                    key: 'kas',
                    label: 'Kas tidak pas',
                    amount: pengeluaranLain.kasTidakPas,
                    countText: `${pengeluaranLain.rincian.jumlahKasTidakPas.toLocaleString('id-ID')} shift`,
                  },
                ] as const
              ).map((row) => (
                <div
                  key={row.key}
                  className="py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{row.label}</p>
                    <p className="font-kasir-num text-xs text-muted">
                      {row.countText}
                      {'note' in row && row.note ? ` · ${row.note}` : ''}
                    </p>
                  </div>
                  <span className="font-kasir-num text-right font-bold text-ink whitespace-nowrap shrink-0 tabular-nums">
                    {formatRupiah(row.amount)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-base font-bold">
                <span className="text-ink">Total</span>
                <span className="font-kasir-num text-right text-ink tabular-nums">
                  {formatRupiah(pengeluaranLain.total)}
                </span>
              </div>
              <p className="text-xs text-muted">
                Catat ini supaya tahu uang keluar selain beli stok.
              </p>
            </div>
          </section>

          <section className="rounded-2xl bg-surface border border-line ui-card-pad space-y-3 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                  Produk tidak laku 30 hari
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Produk yang masih ada stoknya tapi belum terjual dalam 30 hari terakhir.
                </p>
              </div>
              {onOpenProductsInStock && (
                <button
                  type="button"
                  onClick={onOpenProductsInStock}
                  className="min-h-[36px] px-3 rounded-xl border border-line bg-surface-subtle text-xs font-bold text-ink hover:border-accent/45 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Lihat semua
                </button>
              )}
            </div>

            {produkTidakLaku.length === 0 ? (
              <div className="rounded-xl bg-ok-bg border border-ok-line p-3.5 flex items-center gap-2.5 text-ok-fg text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bagus! Semua produkmu bergerak.</span>
              </div>
            ) : (
              <ul className="border-t border-line divide-y divide-line">
                {produkTidakLaku.slice(0, 5).map(({produk, modalTertanam, hariTerakhirJual}) => (
                  <li
                    key={produk.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink truncate">{produk.nama}</p>
                      <p className="font-kasir-num text-xs text-muted mt-0.5">
                        Sisa {produk.stok} {produk.satuan || 'item'} ·{' '}
                        {hariTerakhirJual !== null
                          ? `Terakhir terjual ${hariTerakhirJual} hari lalu`
                          : 'Belum pernah terjual'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center rounded-lg border border-warn-line bg-warn-bg px-2.5 py-1 font-kasir-num text-xs font-bold text-warn-fg whitespace-nowrap">
                        Modal: {formatRupiah(modalTertanam)}
                      </span>
                      {onOpenRestock && (
                        <button
                          type="button"
                          onClick={onOpenRestock}
                          className="min-h-[36px] px-3 rounded-lg border border-line bg-surface text-xs font-bold text-ink hover:bg-surface-subtle whitespace-nowrap cursor-pointer transition-colors"
                        >
                          Restok
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {produkTidakLaku.length > 5 && (
              <p className="text-xs text-muted">
                +{produkTidakLaku.length - 5} produk lainnya belum terjual dalam 30 hari.
              </p>
            )}
          </section>

          <section className="rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="px-4 py-3 border-b border-line">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Rincian Metode Bayar
              </h2>
            </div>

            <ul className="divide-y divide-line">
              {(
                [
                  {key: 'tunai', label: 'Tunai', icon: Banknote},
                  {key: 'transfer', label: 'Transfer', icon: Landmark},
                  {key: 'qris', label: 'QRIS', icon: QrCode},
                ] as const
              ).map((method) => {
                const Icon = method.icon;
                const entry = report.byPayment[method.key];
                const sharePct =
                  report.omzet > 0 ? Math.round((entry.total / report.omzet) * 100) : 0;

                return (
                  <li key={method.key} className="ui-row-pad space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{method.label}</p>
                          <p className="font-kasir-num text-xs text-muted tabular-nums">
                            {entry.count} transaksi · {sharePct}%
                          </p>
                        </div>
                      </div>

                      <span className="font-kasir-num text-right font-bold text-ink whitespace-nowrap tabular-nums">
                        {formatRupiah(entry.total)}
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-200"
                        style={{width: `${sharePct}%`}}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="ui-row-pad border-b border-line">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Produk Terlaris
              </h2>
            </div>

            {report.topProducts.length === 0 ? (
              <p className="ui-card-pad text-sm text-muted">Belum ada barang terjual.</p>
            ) : (
              <ol className="divide-y divide-line">
                {report.topProducts.map((item, idx) => (
                  <li
                    key={item.key}
                    className="ui-row-pad flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center font-kasir-num text-xs font-bold shrink-0 ${
                          idx === 0
                            ? 'bg-accent text-accent-fg'
                            : 'bg-surface-subtle border border-line text-ink'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{item.nama}</p>
                        <p className="font-kasir-num text-xs text-muted tabular-nums">
                          Terjual {item.qty} {item.satuan || 'item'}
                        </p>
                      </div>
                    </div>

                    <span className="font-kasir-num text-right font-bold text-ink whitespace-nowrap shrink-0 tabular-nums">
                      {formatRupiah(item.omzetKotor)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
};
