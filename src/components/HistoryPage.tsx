import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Eye,
  Printer,
  ReceiptText,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  cancelTransaction,
  loadTransactions,
  type PaymentMethod,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import type {DisplayStylePreference} from '../utils/displayPreferences';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {ReceiptModal} from './ReceiptModal';

interface HistoryPageProps {
  settings: StoreSettings;
  displayStyle?: DisplayStylePreference;
  isDesktopView?: boolean;
  activeCashier?: ActiveCashierSession;
  dataRefreshNonce?: number;
  onLoadOlderTransactions?: () => Promise<number>;
  dateModeRequest?: {mode: 'semua' | 'hari_ini' | '7_hari'; nonce: number} | null;
  onConsumeDateModeRequest?: () => void;
}

type DateFilterMode = 'semua' | 'hari_ini' | '7_hari' | 'tanggal';
type HistorySortField =
  | 'default'
  | 'id'
  | 'createdAt'
  | 'kasir'
  | 'metode'
  | 'items'
  | 'total'
  | 'status';
type SortDirection = 'asc' | 'desc';

const ID_COLLATOR = new Intl.Collator('id-ID', {sensitivity: 'base', numeric: true});
const DESKTOP_TABLE_HEADER_HEIGHT = 44;

const HISTORY_ROW_METRICS: Record<
  DisplayStylePreference,
  {height: number; rowClass: string; titleClass: string; metaClass: string}
> = {
  ringkas: {
    height: 58,
    rowClass: 'min-h-[58px] px-2.5 py-1.5',
    titleClass: 'font-kasir-num text-[12px] font-bold text-ink break-all leading-tight',
    metaClass: 'mt-0.5 text-[11px] text-muted truncate leading-tight',
  },
  nyaman: {
    height: 68,
    rowClass: 'min-h-[68px] px-3 py-2',
    titleClass: 'font-kasir-num text-[13px] font-bold text-ink break-all leading-tight',
    metaClass: 'mt-1 text-[11px] text-muted truncate leading-tight',
  },
  besar: {
    height: 82,
    rowClass: 'min-h-[82px] px-3.5 py-2.5',
    titleClass: 'font-kasir-num text-sm font-bold text-ink break-all leading-tight',
    metaClass: 'mt-1.5 text-xs text-muted truncate leading-tight',
  },
};

const OVERSCAN_ROWS = 4;

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalDayBounds(dateString: string): {start: number; end: number} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const start = new Date(year, month, day, 0, 0, 0, 0).getTime();
  const end = new Date(year, month, day, 23, 59, 59, 999).getTime();
  return {start, end};
}

function paymentMethodLabel(method: PaymentMethod): string {
  if (method === 'tunai') return 'Tunai';
  if (method === 'transfer') return 'Transfer';
  return 'QRIS';
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  settings,
  displayStyle = 'nyaman',
  isDesktopView = false,
  activeCashier,
  dataRefreshNonce = 0,
  onLoadOlderTransactions,
  dateModeRequest,
  onConsumeDateModeRequest,
}) => {
  const canViewCashier = activeCashier?.role !== 'staff';

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const [searchId, setSearchId] = useState('');
  const [dateMode, setDateMode] = useState<DateFilterMode>('semua');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [sortField, setSortField] = useState<HistorySortField>('default');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCanceling, setIsCanceling] = useState(false);
  const cancelingLockRef = useRef(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!dateModeRequest) return;
    setDateMode(dateModeRequest.mode);
    onConsumeDateModeRequest?.();
  }, [dateModeRequest, onConsumeDateModeRequest]);

  const handleLoadOlder = async () => {
    if (!onLoadOlderTransactions || isLoadingOlder) return;
    setIsLoadingOlder(true);
    try {
      const added = await onLoadOlderTransactions();
      if (added > 0) {
        const refreshed = await loadTransactions();
        setTransactions(refreshed);
        setFeedback(`${added.toLocaleString('id-ID')} transaksi lama berhasil dimuat dari cloud.`);
      } else {
        setFeedback('Tidak ada transaksi lama tambahan di cloud (sebelum 90 hari).');
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Gagal memuat transaksi lama dari cloud.',
      );
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSpacerRef = useRef<HTMLDivElement | null>(null);
  const bottomSpacerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(420);

  useEffect(() => {
    let active = true;
    loadTransactions()
      .then((rows) => {
        if (!active) return;
        setTransactions(rows);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataRefreshNonce]);

  // ResizeObserver dipindahkan ke bawah agar terhubung saat mode daftar atau tabel berganti.

  const filteredTransactions = useMemo(() => {
    const query = searchId.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    const sevenDaysStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
      0,
      0,
      0,
      0,
    ).getTime();
    const pickedBounds = dateMode === 'tanggal' ? getLocalDayBounds(selectedDate) : null;

    return transactions.filter((tx) => {
      if (query && !tx.id.toLowerCase().includes(query)) {
        return false;
      }

      if (dateMode === 'hari_ini') {
        if (tx.createdAt < todayStart || tx.createdAt > todayEnd) return false;
      } else if (dateMode === '7_hari') {
        if (tx.createdAt < sevenDaysStart || tx.createdAt > todayEnd) return false;
      } else if (dateMode === 'tanggal' && pickedBounds) {
        if (tx.createdAt < pickedBounds.start || tx.createdAt > pickedBounds.end) return false;
      }

      return true;
    });
  }, [transactions, searchId, dateMode, selectedDate]);

  useEffect(() => {
    if (!canViewCashier && sortField === 'kasir') {
      setSortField('default');
    }
  }, [canViewCashier, sortField]);

  const sortedTransactions = useMemo(() => {
    if (!isDesktopView || sortField === 'default') {
      return filteredTransactions;
    }

    const dir = sortDir === 'asc' ? 1 : -1;
    const itemQtyTotal = (tx: TransactionRecord) =>
      tx.items.reduce((sum, item) => sum + item.qty, 0);
    const cashierName = (tx: TransactionRecord) => tx.staffName?.trim() || 'Owner';
    const txStatusRank = (tx: TransactionRecord) =>
      (tx.status ?? 'selesai') === 'dibatalkan' ? 1 : 0;

    const next = [...filteredTransactions];
    next.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'id':
          cmp = ID_COLLATOR.compare(a.id, b.id) * dir;
          break;
        case 'createdAt':
          cmp = (a.createdAt - b.createdAt) * dir;
          break;
        case 'kasir':
          cmp = ID_COLLATOR.compare(cashierName(a), cashierName(b)) * dir;
          break;
        case 'metode':
          cmp =
            ID_COLLATOR.compare(
              paymentMethodLabel(a.metodePembayaran),
              paymentMethodLabel(b.metodePembayaran),
            ) * dir;
          break;
        case 'items':
          cmp = (itemQtyTotal(a) - itemQtyTotal(b)) * dir;
          break;
        case 'total':
          cmp = (a.total - b.total) * dir;
          break;
        case 'status':
          cmp = (txStatusRank(a) - txStatusRank(b)) * dir;
          break;
      }
      if (cmp !== 0) return cmp;
      return b.createdAt - a.createdAt;
    });
    return next;
  }, [filteredTransactions, isDesktopView, sortField, sortDir]);

  const hasVisibleHistoryRows = sortedTransactions.length > 0;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateHeight = () => {
      setViewportHeight(el.clientHeight || 420);
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, [isLoading, transactions.length, hasVisibleHistoryRows, isDesktopView]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [searchId, dateMode, selectedDate, sortField, sortDir, isDesktopView]);

  const rowMetrics = HISTORY_ROW_METRICS[displayStyle];
  const rowHeight = rowMetrics.height;
  const activeHeaderHeight = isDesktopView ? DESKTOP_TABLE_HEADER_HEIGHT : 0;
  const totalCount = sortedTransactions.length;
  const bodyScrollTop = Math.max(0, scrollTop - activeHeaderHeight);
  const bodyViewportHeight = Math.max(0, viewportHeight - activeHeaderHeight);
  const startIndex = Math.max(0, Math.floor(bodyScrollTop / rowHeight) - OVERSCAN_ROWS);
  const visibleCapacity = Math.ceil(bodyViewportHeight / rowHeight);
  const endIndex = Math.min(totalCount, startIndex + visibleCapacity + OVERSCAN_ROWS * 2);

  const topSpacerHeight = startIndex * rowHeight;
  const bottomSpacerHeight = Math.max(0, (totalCount - endIndex) * rowHeight);

  useLayoutEffect(() => {
    if (topSpacerRef.current) {
      topSpacerRef.current.style.height = `${topSpacerHeight}px`;
    }
    if (bottomSpacerRef.current) {
      bottomSpacerRef.current.style.height = `${bottomSpacerHeight}px`;
    }
  }, [topSpacerHeight, bottomSpacerHeight]);

  const visibleTransactions = useMemo(
    () => sortedTransactions.slice(startIndex, endIndex),
    [sortedTransactions, startIndex, endIndex],
  );

  const toggleSort = (field: Exclude<HistorySortField, 'default'>) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const openDetail = (tx: TransactionRecord) => {
    setSelectedTx(tx);
    setShowCancelForm(false);
    setCancelReason('');
    setCancelError(null);
  };

  const closeDetail = () => {
    if (isCanceling) return;
    setSelectedTx(null);
    setShowCancelForm(false);
    setCancelReason('');
    setCancelError(null);
  };

  const handleConfirmCancel = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedTx || cancelingLockRef.current || isCanceling) return;

    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setCancelError('Alasan pembatalan wajib diisi.');
      return;
    }

    cancelingLockRef.current = true;
    setIsCanceling(true);
    setCancelError(null);

    try {
      const updated = await cancelTransaction(selectedTx.id, trimmed);
      setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelectedTx(updated);
      setShowCancelForm(false);
      setCancelReason('');
      setFeedback(`Transaksi ${updated.id} ditandai batal dan stok produk telah dikembalikan.`);
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Gagal membatalkan transaksi. Silakan coba lagi.',
      );
    } finally {
      cancelingLockRef.current = false;
      setIsCanceling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="font-kasir py-16 text-center text-sm text-muted">
        Memuat riwayat transaksi...
      </div>
    );
  }

  return (
    <div className="font-kasir ui-stack">
      <div className="relative">
        <Search
          className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchId}
          onChange={(e) => setSearchId(e.target.value)}
          placeholder="Cari nomor nota (misal: 4PQ9, 001, atau MN261222)"
          aria-label="Cari nomor transaksi"
          className="w-full ui-btn rounded-xl bg-surface border border-line shadow-[0_1px_2px_rgba(23,43,77,0.03)] pl-10 pr-11 py-2 text-sm text-ink placeholder:text-muted/75 focus:outline-2 focus:outline-accent transition-colors"
        />
        {searchId && (
          <button
            type="button"
            onClick={() => setSearchId('')}
            aria-label="Hapus pencarian nomor transaksi"
            className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 border-b border-line overflow-x-auto no-scrollbar">
          <div
            className="flex items-center shrink-0"
            role="tablist"
            aria-label="Filter tanggal transaksi"
          >
            {(
              [
                {key: 'semua', label: 'Semua'},
                {key: 'hari_ini', label: 'Hari Ini'},
                {key: '7_hari', label: '7 Hari'},
                {key: 'tanggal', label: 'Pilih Tanggal'},
              ] as const
            ).map((opt) => {
              const active = dateMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDateMode(opt.key)}
                  className={`ui-btn px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-accent text-accent font-bold'
                      : 'border-transparent text-muted hover:text-ink font-medium'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {isDesktopView ? (
            <p className="font-kasir-num text-right text-xs font-medium text-muted whitespace-nowrap shrink-0 pr-1">
              {sortedTransactions.length.toLocaleString('id-ID')} dari{' '}
              {transactions.length.toLocaleString('id-ID')} transaksi
            </p>
          ) : (
            <p className="font-kasir-num text-right text-xs font-medium text-muted whitespace-nowrap shrink-0 pr-1">
              {filteredTransactions.length.toLocaleString('id-ID')} / {transactions.length.toLocaleString('id-ID')}
            </p>
          )}
        </div>

        {dateMode === 'tanggal' && (
          <div className="flex items-center gap-2.5">
            <label htmlFor="riwayat-tanggal" className="text-xs font-semibold text-muted shrink-0">
              Tanggal:
            </label>
            <div className="relative flex-1 max-w-xs">
              <Calendar
                className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="riwayat-tanggal"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full ui-btn rounded-xl bg-surface border border-line pl-10 pr-3 py-1.5 font-kasir-num text-sm text-ink focus:outline-2 focus:outline-accent"
              />
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl flex items-center justify-between gap-3 bg-ok-bg text-ok-fg border border-ok-line px-3.5 py-2 text-xs sm:text-sm font-medium"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {transactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-14 px-6 bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="w-20 h-20 rounded-2xl bg-accent-soft/75 flex items-center justify-center mb-4">
            <svg
              viewBox="0 0 64 64"
              width="52"
              height="52"
              fill="none"
              aria-hidden="true"
              className="text-accent"
            >
              <path
                d="M16 12C16 9.79 17.79 8 20 8H38C40.21 8 42 9.79 42 12V31.5C37.1 32.1 33.2 35.9 32.3 40.7L29 38.5L24.5 41.5L20.5 38.5L16 41.5V12Z"
                fill="currentColor"
                fillOpacity="0.14"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <line x1="22" y1="18" x2="35" y2="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="22" y1="25" x2="31" y2="25" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="43" cy="43" r="11" fill="var(--bg-surface)" stroke="var(--accent-secondary)" strokeWidth="2.5" />
              <path d="M43 37.5V43.5L47 45.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 className="text-base font-bold text-ink">Belum ada transaksi</h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
            Semua transaksi yang selesai di menu Kasir akan muncul di sini.
          </p>
        </section>
      ) : filteredTransactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-12 px-6 bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <h2 className="text-base font-bold text-ink">Transaksi tidak ditemukan</h2>
          <p className="mt-1.5 max-w-xs text-sm text-muted">
            Tidak ada transaksi yang cocok dengan filter tanggal atau nomor yang dicari.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchId('');
              setDateMode('semua');
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line px-4 py-2 text-sm font-semibold hover:border-ink/50 transition-colors cursor-pointer"
          >
            Tampilkan Semua
          </button>
        </section>
      ) : isDesktopView ? (
        <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)] overflow-hidden">
          <div
            ref={scrollContainerRef}
            role="table"
            aria-label="Tabel riwayat transaksi"
            aria-rowcount={sortedTransactions.length}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="h-[calc(100dvh-16rem)] min-h-[360px] overflow-auto overscroll-contain"
          >
            <div className={canViewCashier ? 'min-w-[1040px]' : 'min-w-[920px]'}>
              <div
                role="rowgroup"
                className="sticky top-0 z-10 bg-surface-subtle border-b border-line"
              >
                <div
                  role="row"
                  className={`grid ${
                    canViewCashier
                      ? 'grid-cols-[minmax(205px,1.5fr)_minmax(155px,1.25fr)_minmax(105px,0.9fr)_minmax(105px,0.85fr)_minmax(96px,0.8fr)_minmax(120px,0.95fr)_minmax(118px,0.95fr)_104px]'
                      : 'grid-cols-[minmax(210px,1.55fr)_minmax(170px,1.35fr)_minmax(110px,0.9fr)_minmax(100px,0.85fr)_minmax(125px,1fr)_minmax(120px,1fr)_104px]'
                  } h-[44px] items-center text-xs font-bold uppercase tracking-wider text-muted`}
                >
                  {(
                    [
                      {field: 'id', label: 'Nomor', align: 'left'},
                      {field: 'createdAt', label: 'Tanggal dan Jam', align: 'left'},
                      ...(canViewCashier
                        ? [{field: 'kasir', label: 'Kasir', align: 'left'} as const]
                        : []),
                      {field: 'metode', label: 'Metode Bayar', align: 'left'},
                      {field: 'items', label: 'Jumlah Item', align: 'right'},
                      {field: 'total', label: 'Total', align: 'right'},
                      {field: 'status', label: 'Status', align: 'left'},
                    ] as const
                  ).map((col) => {
                    const isSorted = sortField === col.field;
                    const ariaSort = isSorted
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none';
                    return (
                      <div key={col.field} role="columnheader" aria-sort={ariaSort} className="h-full">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.field)}
                          className={`w-full h-full min-h-[44px] px-3 flex items-center gap-1.5 hover:text-ink hover:bg-surface/60 transition-colors cursor-pointer ${
                            col.align === 'right' ? 'justify-end text-right' : 'justify-start text-left'
                          } ${isSorted ? 'text-ink' : 'text-muted'}`}
                        >
                          <span className="truncate">{col.label}</span>
                          {sortField !== col.field ? (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" aria-hidden="true" />
                          ) : sortDir === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                  <div
                    role="columnheader"
                    className="h-full px-3 flex items-center justify-center text-center"
                  >
                    Aksi
                  </div>
                </div>
              </div>

              <div role="rowgroup" className="divide-y divide-line">
                <div ref={topSpacerRef} aria-hidden="true" />
                {visibleTransactions.map((tx, offset) => {
                  const rowIndex = startIndex + offset;
                  const isCanceled = (tx.status ?? 'selesai') === 'dibatalkan';
                  const totalItems = tx.items.reduce((sum, item) => sum + item.qty, 0);
                  const kasirName = tx.staffName?.trim() || 'Owner';

                  return (
                    <div
                      key={tx.id}
                      role="row"
                      aria-rowindex={rowIndex + 1}
                      tabIndex={0}
                      onClick={() => openDetail(tx)}
                      onKeyDown={(e) => {
                        if (e.target instanceof HTMLElement && e.target.closest('button')) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openDetail(tx);
                        }
                      }}
                      style={{height: `${rowHeight}px`}}
                      className={`grid ${
                        canViewCashier
                          ? 'grid-cols-[minmax(205px,1.5fr)_minmax(155px,1.25fr)_minmax(105px,0.9fr)_minmax(105px,0.85fr)_minmax(96px,0.8fr)_minmax(120px,0.95fr)_minmax(118px,0.95fr)_104px]'
                          : 'grid-cols-[minmax(210px,1.55fr)_minmax(170px,1.35fr)_minmax(110px,0.9fr)_minmax(100px,0.85fr)_minmax(125px,1fr)_minmax(120px,1fr)_104px]'
                      } items-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        isCanceled
                          ? 'bg-danger-bg/35 hover:bg-danger-bg/55'
                          : 'hover:bg-surface-subtle/60'
                      }`}
                    >
                      <div
                        role="cell"
                        className={`px-3 min-w-0 font-kasir-num text-sm font-bold whitespace-nowrap ${
                          isCanceled ? 'line-through text-danger-fg' : 'text-ink'
                        }`}
                      >
                        {tx.id}
                      </div>

                      <div
                        role="cell"
                        className="px-3 min-w-0 font-kasir-num text-xs text-muted truncate"
                      >
                        {formatDateTimeId(tx.createdAt)}
                      </div>

                      {canViewCashier && (
                        <div role="cell" className="px-3 min-w-0 text-xs font-medium text-ink truncate">
                          {kasirName}
                        </div>
                      )}

                      <div role="cell" className="px-3 min-w-0 text-xs font-medium text-ink truncate">
                        {paymentMethodLabel(tx.metodePembayaran)}
                      </div>

                      <div
                        role="cell"
                        className="px-3 min-w-0 text-right font-kasir-num text-xs font-semibold text-ink whitespace-nowrap"
                      >
                        {totalItems.toLocaleString('id-ID')} item
                      </div>

                      <div
                        role="cell"
                        className={`px-3 min-w-0 text-right font-kasir-num text-sm font-bold whitespace-nowrap ${
                          isCanceled ? 'line-through text-muted' : 'text-ink'
                        }`}
                      >
                        {formatRupiah(tx.total)}
                      </div>

                      <div role="cell" className="px-3 min-w-0 flex items-center">
                        {isCanceled ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-danger-bg border border-danger-line px-2 py-0.5 text-xs font-bold text-danger-fg whitespace-nowrap">
                            <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Dibatalkan</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-ok-bg border border-ok-line px-2 py-0.5 text-xs font-bold text-ok-fg whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Selesai</span>
                          </span>
                        )}
                      </div>

                      <div role="cell" className="px-2 flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(tx);
                          }}
                          aria-label={`Lihat detail ${tx.id}`}
                          title="Lihat detail"
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-accent hover:bg-accent-soft/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReceiptTx(tx);
                          }}
                          aria-label={`Cetak struk ${tx.id}`}
                          title="Cetak struk"
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-accent hover:bg-accent-soft/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomSpacerRef} aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)] overflow-hidden">
          <div
            ref={scrollContainerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="h-[calc(100dvh-16rem)] min-h-[360px] overflow-y-auto overscroll-contain"
          >
            <div ref={topSpacerRef} aria-hidden="true" />
            <ul className="divide-y divide-line">
              {visibleTransactions.map((tx) => {
                const isCanceled = (tx.status ?? 'selesai') === 'dibatalkan';
                const totalItems = tx.items.reduce((sum, item) => sum + item.qty, 0);

                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => openDetail(tx)}
                      className={`w-full ${rowMetrics.rowClass} flex items-center justify-between gap-3 text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={rowMetrics.titleClass}>
                          {tx.id}
                        </p>
                        <p className={rowMetrics.metaClass}>
                          <span>{formatDateTimeId(tx.createdAt)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{paymentMethodLabel(tx.metodePembayaran)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-kasir-num">{totalItems} item</span>
                          <span aria-hidden="true"> · </span>
                          <span className={isCanceled ? 'text-danger-fg font-semibold' : 'text-ok-fg font-semibold'}>
                            {isCanceled ? 'Dibatalkan' : 'Selesai'}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-kasir-num text-right text-[15px] font-bold whitespace-nowrap ${
                            isCanceled ? 'line-through text-muted' : 'text-ink'
                          }`}
                        >
                          {formatRupiah(tx.total)}
                        </span>
                        <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div ref={bottomSpacerRef} aria-hidden="true" />
          </div>
        </div>
      )}

      {onLoadOlderTransactions && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleLoadOlder()}
            disabled={isLoadingOlder}
            className="min-h-[44px] px-4 rounded-xl border border-line bg-surface text-xs sm:text-sm font-semibold text-muted hover:text-ink hover:border-accent/45 disabled:opacity-55 transition-colors cursor-pointer"
          >
            {isLoadingOlder
              ? 'Memuat transaksi lama...'
              : 'Muat transaksi lebih lama (sebelum 90 hari)'}
          </button>
        </div>
      )}

      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-detail-title"
        >
          <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden text-ink">
            <div className="px-4 py-3.5 border-b border-dashed border-line shrink-0 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="tx-detail-title" className="text-base font-bold text-ink">
                  Detail Transaksi
                </h2>
                <p className="font-kasir-num text-xs text-muted break-all">
                  {selectedTx.id}
                </p>
                <p className="font-kasir-num text-xs text-muted">
                  {formatDateTimeId(selectedTx.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Tutup detail transaksi"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {(selectedTx.status ?? 'selesai') === 'dibatalkan' && (
                <div className="rounded-xl bg-danger-bg border border-danger-line p-3.5 space-y-1">
                  <p className="text-sm font-bold text-danger-fg">Transaksi Dibatalkan</p>
                  {selectedTx.canceledAt && (
                    <p className="text-xs text-danger-fg/90">
                      Dibatalkan pada {formatDateTimeId(selectedTx.canceledAt)}
                    </p>
                  )}
                  {selectedTx.cancelReason && (
                    <p className="text-sm text-ink pt-1">
                      <span className="font-semibold">Alasan:</span> {selectedTx.cancelReason}
                    </p>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-xs font-bold uppercase text-muted mb-2">Daftar Item</h3>
                <ul className="rounded-xl bg-surface-subtle border border-line divide-y divide-dashed divide-line px-3.5">
                  {selectedTx.items.map((line, index) => (
                    <li
                      key={`${line.productId}-${index}`}
                      className="py-2.5 flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{line.namaSaatDijual}</p>
                        <p className="font-kasir-num text-xs text-muted">
                          {line.qty} {line.satuanSaatDijual || 'item'} x{' '}
                          {formatRupiah(line.hargaJualSaatDijual)}
                        </p>
                      </div>
                      <span className="font-kasir-num text-right font-bold text-ink shrink-0">
                        {formatRupiah(line.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-muted">
                  <span>Status</span>
                  <span
                    className={`font-bold ${
                      (selectedTx.status ?? 'selesai') === 'dibatalkan'
                        ? 'text-danger-fg'
                        : 'text-ok-fg'
                    }`}
                  >
                    {(selectedTx.status ?? 'selesai') === 'dibatalkan' ? 'Dibatalkan' : 'Selesai'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <span>Subtotal</span>
                  <span className="font-kasir-num text-right text-ink">
                    {formatRupiah(selectedTx.subtotal)}
                  </span>
                </div>
                {selectedTx.diskon > 0 && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Diskon</span>
                    <span className="font-kasir-num text-right text-danger-fg">
                      -{formatRupiah(selectedTx.diskon)}
                    </span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-dashed border-line flex items-center justify-between text-base font-bold text-ink">
                  <span>Total</span>
                  <span className="font-kasir-num text-right text-lg">
                    {formatRupiah(selectedTx.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted pt-1">
                  <span>Pembayaran ({paymentMethodLabel(selectedTx.metodePembayaran)})</span>
                  <span className="font-kasir-num text-right text-ink">
                    {formatRupiah(selectedTx.jumlahBayar)}
                  </span>
                </div>
                {selectedTx.metodePembayaran === 'tunai' && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Kembalian</span>
                    <span className="font-kasir-num text-right font-semibold text-ink">
                      {formatRupiah(selectedTx.kembalian)}
                    </span>
                  </div>
                )}
              </div>

              {!showCancelForm && (
                <div className="pt-1 space-y-2.5 pb-safe">
                  <button
                    type="button"
                    onClick={() => setReceiptTx(selectedTx)}
                    className="w-full min-h-[48px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
                  >
                    <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Lihat Struk</span>
                  </button>

                  {(selectedTx.status ?? 'selesai') === 'selesai' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowCancelForm(true);
                        setCancelError(null);
                      }}
                      className="w-full min-h-[48px] rounded-xl bg-danger-bg text-danger-fg border border-danger-line text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Batalkan Transaksi
                    </button>
                  )}
                </div>
              )}

              {(selectedTx.status ?? 'selesai') === 'selesai' && showCancelForm && (
                <form
                  onSubmit={handleConfirmCancel}
                  className="rounded-xl bg-surface-subtle border border-danger-line p-4 space-y-3 pb-safe"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="w-5 h-5 text-danger-fg shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-sm font-bold text-ink">Konfirmasi Pembatalan</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">
                        Transaksi tidak dihapus, hanya ditandai batal. Stok produk yang memakai stok
                        akan dikembalikan satu kali.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="alasan-batal"
                      className="block text-xs font-semibold text-ink mb-1.5"
                    >
                      Alasan Pembatalan
                    </label>
                    <textarea
                      id="alasan-batal"
                      rows={2}
                      value={cancelReason}
                      onChange={(e) => {
                        setCancelReason(e.target.value);
                        setCancelError(null);
                      }}
                      placeholder="Contoh: Salah input produk atau pembeli membatalkan pesanan"
                      maxLength={200}
                      autoFocus
                      className="w-full rounded-xl bg-field border border-line px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent resize-y"
                    />
                  </div>

                  {cancelError && (
                    <p
                      role="alert"
                      className="rounded-xl bg-danger-bg text-danger-fg border border-danger-line px-3 py-2 text-xs font-medium"
                    >
                      {cancelError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCancelForm(false);
                        setCancelError(null);
                      }}
                      disabled={isCanceling}
                      className="flex-1 min-h-[44px] rounded-xl bg-surface text-ink border border-line text-sm font-semibold cursor-pointer"
                    >
                      Kembali
                    </button>
                    <button
                      type="submit"
                      disabled={isCanceling}
                      className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white text-sm font-bold hover:bg-red-800 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {isCanceling ? 'Membatalkan...' : 'Ya, Batalkan'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {receiptTx && (
        <ReceiptModal
          transaction={receiptTx}
          settings={settings}
          title="Struk Transaksi"
          closeLabel="Tutup Struk"
          onClose={() => setReceiptTx(null)}
        />
      )}
    </div>
  );
};
