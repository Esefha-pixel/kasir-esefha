import {ArrowLeft} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  closeShift,
  computeShiftLiveStats,
  loadShifts,
  loadTransactions,
  openShift,
  type ShiftRecord,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah, parseDigitsInput} from '../utils/format';
import {EsefhaIcon} from './icons/EsefhaIcon';

interface ShiftPageProps {
  openedByLabel: string;
  staffId?: string | null;
  onShiftUpdated: () => void;
  onBack: () => void;
}

const QUICK_OPEN_CASH = [100000, 200000, 300000, 500000];

export const ShiftPage: React.FC<ShiftPageProps> = ({
  openedByLabel,
  staffId = null,
  onShiftUpdated,
  onBack,
}) => {
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'shift' | 'riwayat'>('shift');

  const [openingCashInput, setOpeningCashInput] = useState('100000');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [closedSummary, setClosedSummary] = useState<ShiftRecord | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [shiftRows, txRows] = await Promise.all([loadShifts(), loadTransactions()]);
      setShifts(shiftRows);
      setTransactions(txRows);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open') ?? null,
    [shifts],
  );

  const closedShifts = useMemo(
    () => shifts.filter((s) => s.status === 'closed').slice(0, 30),
    [shifts],
  );

  const liveStats = useMemo(() => {
    if (!activeShift) return null;
    return computeShiftLiveStats(activeShift, transactions);
  }, [activeShift, transactions]);

  const parsedCountedCash = useMemo(() => {
    if (!countedCashInput.trim()) return null;
    const val = Number(countedCashInput);
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : null;
  }, [countedCashInput]);

  const liveDifference = useMemo(() => {
    if (!liveStats || parsedCountedCash === null) return null;
    return parsedCountedCash - liveStats.expectedCash;
  }, [liveStats, parsedCountedCash]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    const amount = openingCashInput.trim() === '' ? 0 : Number(openingCashInput);
    if (!Number.isFinite(amount) || amount < 0) {
      setErrorMsg('Nominal modal awal tidak valid.');
      return;
    }

    setIsSubmitting(true);
    try {
      await openShift({
        openingCash: amount,
        openedBy: openedByLabel,
        staffId,
        note: noteInput,
      });
      setNoteInput('');
      setClosedSummary(null);
      await loadData();
      onShiftUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuka shift kasir.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || isSubmitting) return;
    setErrorMsg(null);
    if (countedCashInput.trim() === '' || parsedCountedCash === null) {
      setErrorMsg('Masukkan jumlah uang tunai fisik di laci kasir terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const closed = await closeShift({
        shiftId: activeShift.id,
        countedCash: parsedCountedCash,
        note: noteInput,
      });
      setClosedSummary(closed);
      setCountedCashInput('');
      setNoteInput('');
      await loadData();
      onShiftUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menutup shift kasir.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="font-kasir ui-stack">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span
          className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <EsefhaIcon
            name="shift"
            variant="active"
            size={20}
            secondaryColor="var(--color-accent-secondary)"
          />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink truncate">Manajemen Shift Kasir</h2>
          <p className="text-xs text-muted truncate">Kasir aktif: {openedByLabel}</p>
        </div>
      </div>

      {/* Tab Selector */}
      <div
        role="tablist"
        aria-label="Bagian shift kasir"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
      >
        {(
          [
            {key: 'shift', label: activeShift ? 'Tutup Kasir' : 'Buka Shift'},
            {key: 'riwayat', label: `Riwayat (${closedShifts.length})`},
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer ${
                selected
                  ? 'bg-surface text-ink border border-line shadow-[0_1px_2px_rgba(23,43,77,0.06)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Card */}
      <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-danger-bg text-danger-fg border border-danger-line px-3.5 py-2.5 text-xs sm:text-sm font-semibold"
          >
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <p className="py-12 text-center text-sm text-muted">Memuat data shift...</p>
        ) : activeTab === 'riwayat' ? (
          closedShifts.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-sm font-bold text-ink">Belum ada riwayat tutup shift</p>
              <p className="text-xs text-muted max-w-xs mx-auto">
                Setiap kali shift ditutup, ringkasan uang tunai laci dan selisihnya tercatat di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line border border-line rounded-2xl overflow-hidden">
              {closedShifts.map((s) => {
                const diff = s.difference ?? 0;
                const diffText =
                  diff === 0
                    ? 'Pas (Rp 0)'
                    : diff > 0
                      ? `Lebih +${formatRupiah(diff)}`
                      : `Kurang -${formatRupiah(Math.abs(diff))}`;
                const diffClass =
                  diff === 0 ? 'text-ok-fg' : diff > 0 ? 'text-accent' : 'text-danger-fg';
                return (
                  <div key={s.id} className="p-4 space-y-2.5 bg-surface">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate">{s.openedBy}</p>
                        <p className="font-kasir-num text-xs text-muted">
                          {formatDateTimeId(s.openedAt)} —{' '}
                          {s.closedAt ? formatDateTimeId(s.closedAt) : '-'}
                        </p>
                      </div>
                      <span className={`font-kasir-num text-xs font-bold shrink-0 ${diffClass}`}>
                        {diffText}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 text-xs border-t border-dashed border-line">
                      <div>
                        <p className="text-[11px] text-muted">Modal Awal</p>
                        <p className="font-kasir-num font-bold text-ink">
                          {formatRupiah(s.openingCash)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Omzet ({s.transactionCount} tx)</p>
                        <p className="font-kasir-num font-bold text-ink">
                          {formatRupiah(s.totalSales)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Tunai Laci</p>
                        <p className="font-kasir-num font-bold text-ink">
                          {formatRupiah(s.countedCash ?? 0)}
                        </p>
                      </div>
                    </div>

                    {s.note && <p className="text-xs text-muted">Catatan: {s.note}</p>}
                  </div>
                );
              })}
            </div>
          )
        ) : closedSummary ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-ok-line bg-ok-bg/60 p-4 space-y-2">
              <p className="text-sm font-bold text-ok-fg">Shift Kasir Ditutup</p>
              <p className="text-xs text-ink">
                Rekapitulasi shift {closedSummary.openedBy} telah tersimpan.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-ok-line/60 text-xs">
                <div>
                  <p className="text-muted">Seharusnya di Laci</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(closedSummary.expectedCash ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Uang Fisik Dihitung</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(closedSummary.countedCash ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Total Omzet Shift</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(closedSummary.totalSales)} · {closedSummary.transactionCount} tx
                  </p>
                </div>
                <div>
                  <p className="text-muted">Selisih Kas</p>
                  <p
                    className={`font-kasir-num text-sm font-bold ${
                      (closedSummary.difference ?? 0) === 0
                        ? 'text-ok-fg'
                        : (closedSummary.difference ?? 0) > 0
                          ? 'text-accent'
                          : 'text-danger-fg'
                    }`}
                  >
                    {(closedSummary.difference ?? 0) >= 0 ? '+' : '-'}
                    {formatRupiah(Math.abs(closedSummary.difference ?? 0))}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Selesai
            </button>
          </div>
        ) : activeShift && liveStats ? (
          <form onSubmit={handleCloseShift} className="space-y-4">
            <div className="rounded-2xl border border-line bg-surface-subtle/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-muted">Dibuka</span>
                <span className="font-kasir-num font-bold text-ink">
                  {formatDateTimeId(activeShift.openedAt)} · {activeShift.openedBy}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-dashed border-line text-xs">
                <div>
                  <p className="text-muted">Modal Awal Laci</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(activeShift.openingCash)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Penjualan Tunai</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(liveStats.cashSales)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Non-Tunai (QRIS/TF)</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {formatRupiah(liveStats.nonCashSales)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Transaksi Shift</p>
                  <p className="font-kasir-num text-sm font-bold text-ink">
                    {liveStats.transactionCount} transaksi
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-dashed border-line flex items-center justify-between">
                <span className="text-xs font-bold text-ink">Estimasi Uang Tunai di Laci</span>
                <span className="font-kasir-num text-base font-bold text-accent">
                  {formatRupiah(liveStats.expectedCash)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shift-counted-cash" className="block text-xs font-bold text-ink">
                Uang Tunai Fisik di Laci Sekarang
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted pointer-events-none">
                  Rp
                </span>
                <input
                  id="shift-counted-cash"
                  type="text"
                  inputMode="numeric"
                  value={countedCashInput}
                  onChange={(e) => {
                    setCountedCashInput(parseDigitsInput(e.target.value));
                    setErrorMsg(null);
                  }}
                  placeholder="Hitung total uang tunai laci..."
                  className="w-full min-h-[48px] rounded-xl bg-field border border-line pl-10 pr-3.5 font-kasir-num text-right text-base font-bold text-ink focus:outline-2 focus:outline-accent"
                />
              </div>
              <button
                type="button"
                onClick={() => setCountedCashInput(String(liveStats.expectedCash))}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Samakan dengan estimasi sistem ({formatRupiah(liveStats.expectedCash)})
              </button>
            </div>

            {liveDifference !== null && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-xs sm:text-sm font-bold ${
                  liveDifference === 0
                    ? 'bg-ok-bg border-ok-line text-ok-fg'
                    : liveDifference > 0
                      ? 'bg-accent-soft border-line text-accent-soft-fg'
                      : 'bg-danger-bg border-danger-line text-danger-fg'
                }`}
              >
                <span>
                  {liveDifference === 0
                    ? 'Sesuai (Pas)'
                    : liveDifference > 0
                      ? 'Selisih Lebih'
                      : 'Selisih Kurang'}
                </span>
                <span className="font-kasir-num">
                  {liveDifference > 0 ? '+' : liveDifference < 0 ? '-' : ''}
                  {formatRupiah(Math.abs(liveDifference))}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="shift-close-note" className="block text-xs font-bold text-ink">
                Catatan Tutup Shift (Opsional)
              </label>
              <input
                id="shift-close-note"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Misal: Uang kecil habis atau setor ke owner"
                maxLength={200}
                className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || countedCashInput.trim() === ''}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-45 transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Menyimpan...' : 'Tutup Kasir & Simpan Rekap'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOpenShift} className="space-y-4">
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Catat modal awal di laci kasir sebelum mulai melayani transaksi agar perhitungan uang fisik saat tutup kasir akurat.
            </p>

            <div className="space-y-2">
              <label htmlFor="shift-opening-cash" className="block text-xs font-bold text-ink">
                Modal Awal di Laci Kasir
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted pointer-events-none">
                  Rp
                </span>
                <input
                  id="shift-opening-cash"
                  type="text"
                  inputMode="numeric"
                  value={openingCashInput}
                  onChange={(e) => {
                    setOpeningCashInput(parseDigitsInput(e.target.value));
                    setErrorMsg(null);
                  }}
                  placeholder="0"
                  className="w-full min-h-[48px] rounded-xl bg-field border border-line pl-10 pr-3.5 font-kasir-num text-right text-base font-bold text-ink focus:outline-2 focus:outline-accent"
                />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_OPEN_CASH.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setOpeningCashInput(String(val))}
                    className="min-h-[40px] rounded-xl border border-line bg-surface-subtle text-xs font-bold font-kasir-num text-ink hover:border-accent/50 cursor-pointer"
                  >
                    {val / 1000}rb
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shift-open-note" className="block text-xs font-bold text-ink">
                Catatan (Opsional)
              </label>
              <input
                id="shift-open-note"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Misal: Shift Pagi"
                maxLength={200}
                className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-45 transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Membuka Shift...' : 'Buka Shift Sekarang'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
