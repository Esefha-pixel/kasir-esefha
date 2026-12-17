import {AlertCircle, Banknote, BarChart3, Calendar, Landmark, QrCode} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  loadTransactions,
  type PaymentMethod,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatRupiah} from '../utils/format';

type ReportPeriod = 'hari_ini' | '7_hari' | 'bulan_ini' | 'rentang';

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

export const ReportsPage: React.FC = () => {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [period, setPeriod] = useState<ReportPeriod>('hari_ini');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toDateInputValue(d);
  });
  const [endDate, setEndDate] = useState<string>(() => toDateInputValue(new Date()));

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
    };
  }, [transactions, periodRange]);

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-muted">Memuat laporan...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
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
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {period === 'rentang' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                  className="w-full min-h-[42px] rounded-xl bg-surface border border-line pl-9 pr-3 py-1.5 text-sm text-ink tabular-nums focus:outline-2 focus:outline-accent"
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
                  className="w-full min-h-[42px] rounded-xl bg-surface border border-line pl-9 pr-3 py-1.5 text-sm text-ink tabular-nums focus:outline-2 focus:outline-accent"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>Periode: {periodRange.label}</span>
          {report.canceledCount > 0 && (
            <span className="tabular-nums">
              {report.canceledCount} transaksi batal tidak dihitung
            </span>
          )}
        </div>
      </div>

      {!periodRange.isRangeValid ? (
        <section className="rounded-2xl bg-danger-bg border border-danger-line p-5 text-sm font-medium text-danger-fg">
          Tanggal mulai tidak boleh lebih besar dari tanggal akhir.
        </section>
      ) : report.completedCount === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl bg-surface border border-line">
          <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent-soft-fg flex items-center justify-center mb-4">
            <BarChart3 className="w-7 h-7" aria-hidden="true" />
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
            <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
              <p className="text-xs font-semibold text-muted">Omzet (Setelah Diskon)</p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {formatRupiah(report.omzet)}
              </p>
              {report.totalDiskon > 0 && (
                <p className="mt-1 text-xs text-muted tabular-nums">
                  Total diskon diberikan: {formatRupiah(report.totalDiskon)}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
              <p className="text-xs font-semibold text-muted">Jumlah Transaksi</p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {report.completedCount} transaksi
              </p>
              <p className="mt-1 text-xs text-muted tabular-nums">
                Rata-rata:{' '}
                {formatRupiah(Math.round(report.omzet / Math.max(1, report.completedCount)))} /
                transaksi
              </p>
            </section>
          </div>

          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">Perkiraan Laba Kotor</h2>
                <p className="text-xs text-muted">
                  Dihitung dari omzet setelah diskon dikurangi harga modal saat barang dijual.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-muted">
                <span>Omzet setelah diskon</span>
                <span className="tabular-nums font-medium text-ink">
                  {formatRupiah(report.omzet)}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Total harga modal</span>
                <span className="tabular-nums font-medium text-ink">
                  -{formatRupiah(report.totalModal)}
                </span>
              </div>
              <div className="pt-1.5 border-t border-line flex items-center justify-between text-base font-bold">
                <span className="text-ink">Perkiraan Laba Kotor</span>
                <span
                  className={`tabular-nums ${
                    report.labaKotor < 0 ? 'text-danger-fg' : 'text-ok-fg'
                  }`}
                >
                  {formatRupiah(report.labaKotor)}
                </span>
              </div>
            </div>

            {report.missingCostItems.length > 0 && (
              <div className="rounded-xl bg-warn-bg border border-warn-line p-3.5 flex items-start gap-2.5 text-warn-fg">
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

          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3">
            <h2 className="text-base font-bold text-ink">Rincian Metode Bayar</h2>

            <ul className="divide-y divide-line border-t border-line">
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
                  <li
                    key={method.key}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center text-muted shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-ink">{method.label}</p>
                        <p className="text-xs text-muted tabular-nums">
                          {entry.count} transaksi · {sharePct}%
                        </p>
                      </div>
                    </div>

                    <span className="font-bold text-ink tabular-nums whitespace-nowrap">
                      {formatRupiah(entry.total)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-3">
            <h2 className="text-base font-bold text-ink">Produk Terlaris</h2>

            {report.topProducts.length === 0 ? (
              <p className="text-sm text-muted">Belum ada barang terjual.</p>
            ) : (
              <ol className="divide-y divide-line border-t border-line">
                {report.topProducts.map((item, idx) => (
                  <li
                    key={item.key}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-surface-subtle border border-line flex items-center justify-center text-xs font-bold text-ink tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate">{item.nama}</p>
                        <p className="text-xs text-muted tabular-nums">
                          Terjual {item.qty} {item.satuan || 'item'}
                        </p>
                      </div>
                    </div>

                    <span className="font-bold text-ink tabular-nums whitespace-nowrap shrink-0">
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
