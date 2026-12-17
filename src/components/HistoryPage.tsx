import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  cancelTransaction,
  loadTransactions,
  type PaymentMethod,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {ReceiptModal} from './ReceiptModal';

interface HistoryPageProps {
  settings: StoreSettings;
}

type DateFilterMode = 'semua' | 'hari_ini' | '7_hari' | 'tanggal';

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

export const HistoryPage: React.FC<HistoryPageProps> = ({settings}) => {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchId, setSearchId] = useState('');
  const [dateMode, setDateMode] = useState<DateFilterMode>('semua');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());

  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCanceling, setIsCanceling] = useState(false);
  const cancelingLockRef = useRef(false);

  const [feedback, setFeedback] = useState<string | null>(null);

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
  }, []);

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
    return <div className="py-16 text-center text-sm text-muted">Memuat riwayat transaksi...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchId}
          onChange={(e) => setSearchId(e.target.value)}
          placeholder="Cari nomor transaksi (misal: TRX-...)"
          aria-label="Cari nomor transaksi"
          className="w-full min-h-[44px] rounded-xl bg-surface border border-line pl-10 pr-10 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
        />
        {searchId && (
          <button
            type="button"
            onClick={() => setSearchId('')}
            aria-label="Hapus pencarian nomor transaksi"
            className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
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
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs font-medium text-muted tabular-nums">
            {filteredTransactions.length} dari {transactions.length} transaksi
          </p>
        </div>

        {dateMode === 'tanggal' && (
          <div className="flex items-center gap-2.5">
            <label htmlFor="riwayat-tanggal" className="text-xs font-semibold text-muted shrink-0">
              Tanggal:
            </label>
            <div className="relative flex-1 max-w-xs">
              <Calendar
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="riwayat-tanggal"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-surface border border-line pl-9 pr-3 py-1.5 text-sm text-ink tabular-nums focus:outline-2 focus:outline-accent"
              />
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-xl bg-ok-bg text-ok-fg border border-ok-line px-3.5 py-2.5 text-sm font-medium"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {transactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl bg-surface border border-line">
          <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent-soft-fg flex items-center justify-center mb-4">
            <ReceiptText className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-ink">Belum ada transaksi</h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
            Semua transaksi yang selesai di menu Kasir akan muncul di sini.
          </p>
        </section>
      ) : filteredTransactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl bg-surface border border-line">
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
            className="mt-4 min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line px-4 py-2 text-sm font-semibold hover:border-accent/60 transition-colors cursor-pointer"
          >
            Tampilkan Semua
          </button>
        </section>
      ) : (
        <ul className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden">
          {filteredTransactions.map((tx) => {
            const isCanceled = (tx.status ?? 'selesai') === 'dibatalkan';
            const totalItems = tx.items.reduce((sum, item) => sum + item.qty, 0);

            return (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => openDetail(tx)}
                  className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink tabular-nums truncate">{tx.id}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                      <span>{formatDateTimeId(tx.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{paymentMethodLabel(tx.metodePembayaran)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{totalItems} item</span>
                      {isCanceled && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-danger-fg font-semibold">Dibatalkan</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-bold tabular-nums whitespace-nowrap ${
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
      )}

      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-detail-title"
        >
          <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl">
            <div className="pt-3 px-5 pb-3 border-b border-line shrink-0">
              <div className="w-10 h-1.5 bg-line rounded-full mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="tx-detail-title" className="text-base font-bold text-ink">
                    Detail Transaksi
                  </h2>
                  <p className="text-xs text-muted tabular-nums truncate">
                    {selectedTx.id} · {formatDateTimeId(selectedTx.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="Tutup detail transaksi"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted hover:text-ink cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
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
                <h3 className="text-xs font-semibold text-muted mb-2">Daftar Item</h3>
                <ul className="rounded-xl bg-surface-subtle border border-line divide-y divide-line px-3.5">
                  {selectedTx.items.map((line, index) => (
                    <li
                      key={`${line.productId}-${index}`}
                      className="py-2.5 flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{line.namaSaatDijual}</p>
                        <p className="text-xs text-muted tabular-nums">
                          {line.qty} {line.satuanSaatDijual || 'item'} x{' '}
                          {formatRupiah(line.hargaJualSaatDijual)}
                        </p>
                      </div>
                      <span className="font-bold text-ink tabular-nums shrink-0">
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
                  <span className="tabular-nums text-ink">
                    {formatRupiah(selectedTx.subtotal)}
                  </span>
                </div>
                {selectedTx.diskon > 0 && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Diskon</span>
                    <span className="tabular-nums text-danger-fg">
                      -{formatRupiah(selectedTx.diskon)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between font-bold text-base text-ink pt-1.5 border-t border-line">
                  <span>Total</span>
                  <span className="tabular-nums">{formatRupiah(selectedTx.total)}</span>
                </div>
                <div className="flex items-center justify-between text-muted pt-1">
                  <span>Pembayaran ({paymentMethodLabel(selectedTx.metodePembayaran)})</span>
                  <span className="tabular-nums text-ink">
                    {formatRupiah(selectedTx.jumlahBayar)}
                  </span>
                </div>
                {selectedTx.metodePembayaran === 'tunai' && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Kembalian</span>
                    <span className="tabular-nums font-semibold text-ink">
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
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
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
