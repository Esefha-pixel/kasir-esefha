import {
  AlertTriangle,
  Award,
  Clock,
  MessageCircle,
  Moon,
  PackagePlus,
  PackageSearch,
  Star,
  Tag,
  Trophy,
  Users,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  loadCustomers,
  loadProducts,
  loadShifts,
  loadTransactions,
  type CustomerRecord,
  type ProductItem,
  type ShiftRecord,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatRupiah} from '../utils/format';
import {
  buildCustomerWaUrl,
  HARI_LABELS,
  hitungHeatmapWaktu,
  hitungPelangganSetia,
  hitungPerformaTim,
  hitungRadarStok,
  JAM_SLOT_LABELS,
  type HeatmapCell,
  type PelangganStatus,
  type RadarStokStatus,
} from '../utils/insightBisnis';

import {getIconFgStyle, type IconColorRole} from '../utils/iconColors';

export type InsightSubTab = 'stok' | 'pelanggan' | 'waktu' | 'tim';

interface InsightPageProps {
  settings: StoreSettings;
  dataRefreshNonce?: number;
  subTabRequest?: {tab: InsightSubTab; nonce: number} | null;
  onConsumeSubTabRequest?: () => void;
  onRestockProduct?: (productId: string) => void;
  onEditProductForDiscount?: (productId: string) => void;
}

const SUB_TABS: Array<{
  key: InsightSubTab;
  label: string;
  tone: IconColorRole;
  Icon: React.FC<{className?: string; style?: React.CSSProperties; 'aria-hidden'?: boolean}>;
}> = [
  {key: 'stok', label: 'Stok', tone: 'amber', Icon: PackageSearch},
  {key: 'pelanggan', label: 'Pelanggan', tone: 'cyan', Icon: Users},
  {key: 'waktu', label: 'Waktu', tone: 'violet', Icon: Clock},
  {key: 'tim', label: 'Tim', tone: 'emerald', Icon: Award},
];

const CUSTOMER_FILTERS: Array<{key: 'semua' | PelangganStatus; label: string}> = [
  {key: 'semua', label: 'Semua'},
  {key: 'setia', label: 'Setia'},
  {key: 'jarang', label: 'Jarang'},
  {key: 'baru', label: 'Baru'},
];

function formatTanggalSingkat(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

function formatJualPerHari(val: number): string {
  if (val <= 0) return '0';
  if (val >= 10) return val.toFixed(0);
  if (val >= 1) return val.toFixed(1).replace('.', ',');
  return val.toFixed(2).replace('.', ',');
}

function formatEstimasiHabis(hari: number | null): string {
  if (hari === null) return 'Tidak laku';
  if (hari <= 0) return 'Habis';
  if (hari < 1) return '< 1 hari';
  return `${Math.round(hari)} hari`;
}

function getRadarRowClasses(status: RadarStokStatus): string {
  if (status === 'merah') return 'bg-danger-bg/55 hover:bg-danger-bg/75';
  if (status === 'kuning') return 'bg-warn-bg/55 hover:bg-warn-bg/75';
  if (status === 'abu') return 'bg-surface-subtle/75 hover:bg-surface-subtle';
  return 'hover:bg-surface-subtle/40';
}

function getCustomerStatusBadge(status: PelangganStatus): {
  label: string;
  className: string;
} {
  if (status === 'setia') {
    return {
      label: 'Setia',
      className: 'bg-ok-bg border-ok-line text-ok-fg',
    };
  }
  if (status === 'jarang') {
    return {
      label: 'Jarang',
      className: 'bg-warn-bg border-warn-line text-warn-fg',
    };
  }
  return {
    label: 'Baru',
    className: 'bg-accent-soft border-line text-accent-soft-fg',
  };
}

export const InsightPage: React.FC<InsightPageProps> = ({
  settings,
  dataRefreshNonce = 0,
  subTabRequest = null,
  onConsumeSubTabRequest,
  onRestockProduct,
  onEditProductForDiscount,
}) => {
  const [subTab, setSubTab] = useState<InsightSubTab>('stok');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [customerFilter, setCustomerFilter] = useState<'semua' | PelangganStatus>('semua');
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  useEffect(() => {
    if (subTabRequest && subTabRequest.nonce > 0) {
      setSubTab(subTabRequest.tab);
      onConsumeSubTabRequest?.();
    }
  }, [subTabRequest, onConsumeSubTabRequest]);

  const loadAll = useCallback(async () => {
    try {
      const [prodRows, txRows, custRows, shiftRows] = await Promise.all([
        loadProducts(),
        loadTransactions(),
        loadCustomers(),
        loadShifts(),
      ]);
      setProducts(prodRows);
      setTransactions(txRows);
      setCustomers(custRows);
      setShifts(shiftRows);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, dataRefreshNonce]);

  const radarStok = useMemo(
    () => hitungRadarStok(products, transactions, 30),
    [products, transactions],
  );

  const pelangganList = useMemo(
    () => hitungPelangganSetia(customers, transactions),
    [customers, transactions],
  );

  const filteredPelanggan = useMemo(() => {
    if (customerFilter === 'semua') return pelangganList;
    return pelangganList.filter((item) => item.status === customerFilter);
  }, [pelangganList, customerFilter]);

  const customerCounts = useMemo(() => {
    const counts = {semua: pelangganList.length, setia: 0, jarang: 0, baru: 0};
    for (const item of pelangganList) {
      counts[item.status] += 1;
    }
    return counts;
  }, [pelangganList]);

  const heatmap = useMemo(
    () => hitungHeatmapWaktu(transactions, 30),
    [transactions],
  );

  const performaTim = useMemo(
    () => hitungPerformaTim(transactions, shifts, null),
    [transactions, shifts],
  );

  // Dimensions for pure SVG heatmap (7 cols x 6 rows)
  const labelLeft = 48;
  const labelTop = 26;
  const cellW = 48;
  const cellH = 34;
  const gap = 4;
  const svgWidth = labelLeft + 7 * cellW + 6 * gap + 6;
  const svgHeight = labelTop + 6 * cellH + 5 * gap + 6;

  return (
    <div className="font-kasir ui-stack">
      <div className="space-y-0.5">
        <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink">
          Insight Bisnis
        </h2>
        <p className="text-xs sm:text-sm text-muted">
          Pantau perputaran stok, pelanggan setia, waktu ramai, dan performa kasir.
        </p>
      </div>

      {/* 4 Sub-Tab Bar */}
      <div
        role="tablist"
        aria-label="Bagian Insight Bisnis"
        className="grid grid-cols-4 gap-1 rounded-xl bg-surface-subtle p-0.5"
      >
        {SUB_TABS.map(({key, label, tone, Icon}) => {
          const isActive = subTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(key)}
              className={`min-h-[38px] rounded-lg px-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                isActive
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" style={getIconFgStyle(tone)} aria-hidden={true} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-surface py-12 text-center text-sm text-muted">
          Memuat data insight...
        </div>
      ) : subTab === 'stok' ? (
        <section
          aria-label="Radar Stok Cerdas"
          className="rounded-2xl bg-surface overflow-hidden"
        >
          <div className="ui-card-pad border-b border-line/60 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-ink">
                Radar Stok Cerdas
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Estimasi habis dihitung dari rata-rata terjual 30 hari terakhir.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 rounded-lg bg-danger-bg text-danger-fg px-2 py-0.5 font-kasir-num">
                3 hari/kurang: {radarStok.jumlahKritis}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-warn-bg text-warn-fg px-2 py-0.5 font-kasir-num">
                4-7 hari: {radarStok.jumlahWaspada}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle text-muted px-2 py-0.5 font-kasir-num">
                Tidak laku: {radarStok.jumlahTidakLaku}
              </span>
            </div>
          </div>

          {radarStok.items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted">
              Belum ada produk barang yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-line/60 bg-surface-subtle/60 text-xs font-semibold text-muted">
                    <th className="py-2 px-3">Produk</th>
                    <th className="py-2 px-2.5 text-right">Stok</th>
                    <th className="py-2 px-2.5 text-right">Jual/hari</th>
                    <th className="py-2 px-2.5 text-right">Estimasi habis</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-xs sm:text-sm">
                  {radarStok.items.map((row) => (
                    <tr
                      key={row.produk.id}
                      className={`transition-colors ${getRadarRowClasses(row.status)}`}
                    >
                      <td className="py-1.5 px-3 min-w-[160px]">
                        <p className="font-semibold text-ink truncate max-w-[220px]">
                          {row.produk.nama}
                        </p>
                        {row.produk.kategori && (
                          <p className="text-xs text-muted truncate">
                            {row.produk.kategori}
                          </p>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num font-bold text-ink whitespace-nowrap">
                        {row.stok.toLocaleString('id-ID')} {row.produk.satuan || ''}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num text-ink whitespace-nowrap">
                        {formatJualPerHari(row.jualPerHari)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num font-bold whitespace-nowrap">
                        <span
                          className={
                            row.status === 'merah'
                              ? 'text-danger-fg'
                              : row.status === 'kuning'
                                ? 'text-warn-fg'
                                : row.status === 'abu'
                                  ? 'text-muted'
                                  : 'text-ok-fg'
                          }
                        >
                          {formatEstimasiHabis(row.estimasiHabisHari)}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRestockProduct?.(row.produk.id)}
                            className="min-h-[36px] rounded-lg bg-surface-subtle px-2.5 inline-flex items-center gap-1 text-xs font-bold text-ink hover:bg-accent-soft/45 transition-colors cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" style={getIconFgStyle('emerald')} aria-hidden={true} />
                            <span>Restok</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditProductForDiscount?.(row.produk.id)}
                            className="min-h-[36px] rounded-lg bg-surface-subtle px-2.5 inline-flex items-center gap-1 text-xs font-bold text-ink hover:bg-accent-soft/45 transition-colors cursor-pointer"
                          >
                            <Tag className="w-3.5 h-3.5" style={getIconFgStyle('amber')} aria-hidden={true} />
                            <span>Diskon</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="px-4 py-2.5 border-t border-line/60 bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-semibold text-muted">Total modal di rak</span>
            <span className="font-kasir-num font-bold text-ink">
              {formatRupiah(radarStok.totalModalDiRak)}
            </span>
          </div>
        </section>
      ) : subTab === 'pelanggan' ? (
        <section
          aria-label="Pelanggan Setia"
          className="rounded-2xl bg-surface overflow-hidden"
        >
          <div className="ui-card-pad border-b border-line/60 space-y-2.5">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-ink">
                Pelanggan Setia
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Setia (5+ kali &amp; 14 hari terakhir), Jarang (3+ kali &amp; lebih dari 30 hari), Baru (kurang dari 3 kali).
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CUSTOMER_FILTERS.map((f) => {
                const isActive = customerFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setCustomerFilter(f.key)}
                    className={`min-h-[36px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer font-kasir-num ${
                      isActive
                        ? 'bg-accent text-accent-fg'
                        : 'bg-surface-subtle text-muted hover:text-ink'
                    }`}
                  >
                    {f.label} ({customerCounts[f.key]})
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPelanggan.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-1">
              <p className="text-sm font-bold text-ink">
                Belum ada pelanggan pada filter ini
              </p>
              <p className="text-xs text-muted">
                Simpan data pelanggan saat transaksi di Kasir agar muncul di sini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-line/60 bg-surface-subtle/60 text-xs font-semibold text-muted">
                    <th className="py-2 px-3">Nama</th>
                    <th className="py-2 px-2.5 text-right">Kunjungan</th>
                    <th className="py-2 px-2.5 text-right">Total belanja</th>
                    <th className="py-2 px-2.5">Terakhir beli</th>
                    <th className="py-2 px-2.5">Status</th>
                    <th className="py-2 px-3 text-right">WA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-xs sm:text-sm">
                  {filteredPelanggan.map((row) => {
                    const badge = getCustomerStatusBadge(row.status);
                    const waUrl = buildCustomerWaUrl(
                      row.customer.whatsapp,
                      row.customer.nama,
                      settings.namaUsaha,
                    );
                    return (
                      <tr key={row.customer.id} className="hover:bg-surface-subtle/40 transition-colors">
                        <td className="py-1.5 px-3 min-w-[150px]">
                          <p className="font-semibold text-ink truncate max-w-[200px]">
                            {row.customer.nama}
                          </p>
                          {row.customer.whatsapp && (
                            <p className="font-kasir-num text-xs text-muted truncate">
                              {row.customer.whatsapp}
                            </p>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-kasir-num font-bold text-ink whitespace-nowrap">
                          {row.kunjungan}x
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-kasir-num font-bold text-ink whitespace-nowrap">
                          {formatRupiah(row.totalBelanja)}
                        </td>
                        <td className="py-1.5 px-2.5 font-kasir-num text-muted whitespace-nowrap">
                          {row.terakhirBeliAt !== null
                            ? `${formatTanggalSingkat(row.terakhirBeliAt)} (${row.hariSejakTerakhirBeli} hr)`
                            : 'Belum pernah'}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-1.5 px-3 text-right whitespace-nowrap">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[36px] rounded-lg bg-ok-bg px-2.5 inline-flex items-center gap-1 text-xs font-bold text-ok-fg hover:opacity-90 transition-opacity"
                            >
                              <MessageCircle className="w-3.5 h-3.5" style={getIconFgStyle('emerald')} aria-hidden={true} />
                              <span>Kirim WA</span>
                            </a>
                          ) : (
                            <span className="text-xs text-muted">No. WA kosong</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : subTab === 'waktu' ? (
        <section
          aria-label="Jam dan Hari Ramai"
          className="rounded-2xl bg-surface overflow-hidden"
        >
          <div className="ui-card-pad border-b border-line/60">
            <h3 className="text-sm sm:text-base font-bold text-ink">
              Jam &amp; Hari Ramai
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Pola omzet 30 hari terakhir. Ketuk kotak untuk melihat rinciannya.
            </p>
          </div>

          <div className="ui-card-pad space-y-2.5">
            {heatmap.totalTransaksi === 0 ? (
              <div className="py-8 text-center text-sm text-muted">
                Belum ada transaksi dalam 30 hari terakhir.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto pb-1">
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    role="img"
                    aria-label="Peta panas omzet berdasarkan hari dan jam selama 30 hari terakhir"
                    className="w-full max-w-[480px] h-auto block mx-auto"
                  >
                    {HARI_LABELS.map((hari, dayIdx) => (
                      <text
                        key={hari}
                        x={labelLeft + dayIdx * (cellW + gap) + cellW / 2}
                        y={16}
                        textAnchor="middle"
                        className="fill-muted text-xs font-bold"
                      >
                        {hari}
                      </text>
                    ))}

                    {JAM_SLOT_LABELS.map((jam, slotIdx) => (
                      <text
                        key={jam}
                        x={labelLeft - 8}
                        y={labelTop + slotIdx * (cellH + gap) + cellH / 2 + 4}
                        textAnchor="end"
                        className="fill-muted text-[10px] font-semibold font-kasir-num"
                      >
                        {jam}
                      </text>
                    ))}

                    {heatmap.cells.map((cell) => {
                      const ratio =
                        heatmap.maxOmzet > 0 ? cell.omzet / heatmap.maxOmzet : 0;
                      const opacity = cell.omzet === 0 ? 0.08 : 0.18 + ratio * 0.82;
                      const isSelected =
                        selectedCell?.dayIndex === cell.dayIndex &&
                        selectedCell?.slotIndex === cell.slotIndex;
                      const x = labelLeft + cell.dayIndex * (cellW + gap);
                      const y = labelTop + cell.slotIndex * (cellH + gap);

                      return (
                        <g
                          key={`${cell.dayIndex}-${cell.slotIndex}`}
                          className="cursor-pointer"
                          onClick={() => setSelectedCell(cell)}
                        >
                          <title>
                            {`${cell.hariLabel} ${cell.jamLabel}: ${formatRupiah(cell.omzet)} (${cell.transaksiCount} transaksi)`}
                          </title>
                          <rect
                            x={x}
                            y={y}
                            width={cellW}
                            height={cellH}
                            rx={7}
                            fill={cell.omzet === 0 ? 'var(--color-muted)' : 'var(--color-accent)'}
                            fillOpacity={opacity}
                            stroke={isSelected ? 'var(--color-ink)' : 'transparent'}
                            strokeWidth={isSelected ? 2 : 0}
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Legend */}
                <div className="flex items-center justify-center gap-2 text-xs text-muted">
                  <span>Sepi</span>
                  {[
                    'bg-muted/10',
                    'bg-accent/30',
                    'bg-accent/55',
                    'bg-accent/80',
                    'bg-accent',
                  ].map((cls) => (
                    <span
                      key={cls}
                      className={`w-4 h-4 rounded ${cls}`}
                      aria-hidden={true}
                    />
                  ))}
                  <span>Ramai</span>
                </div>

                {selectedCell && (
                  <div className="rounded-xl bg-surface-subtle px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {selectedCell.hariLabel} {selectedCell.jamLabel}
                    </span>
                    <span className="font-kasir-num text-muted">
                      Rata-rata{' '}
                      <strong className="text-ink">
                        {formatRupiah(selectedCell.rataPerHari)}/hari
                      </strong>{' '}
                      ({selectedCell.transaksiCount} transaksi)
                    </span>
                  </div>
                )}

                <div className="space-y-1.5 pt-2 border-t border-line/60 text-xs sm:text-sm">
                  {heatmap.palingRamai && (
                    <div className="flex items-start gap-2 text-ink">
                      <Trophy
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={getIconFgStyle('amber')}
                        aria-hidden={true}
                      />
                      <p className="font-kasir-num">
                        <span className="font-bold">Paling ramai:</span>{' '}
                        {heatmap.palingRamai.hariLabel} {heatmap.palingRamai.jamLabel} (rata{' '}
                        {formatRupiah(heatmap.palingRamai.rataPerHari)}/hari)
                      </p>
                    </div>
                  )}
                  {heatmap.palingSepi && (
                    <div className="flex items-start gap-2 text-muted">
                      <Moon
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={getIconFgStyle('indigo')}
                        aria-hidden={true}
                      />
                      <p className="font-kasir-num">
                        <span className="font-bold text-ink">Paling sepi:</span>{' '}
                        {heatmap.palingSepi.hariLabel} {heatmap.palingSepi.jamLabel} (rata{' '}
                        {formatRupiah(heatmap.palingSepi.rataPerHari)}/hari)
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      ) : (
        <section
          aria-label="Performa Kasir"
          className="rounded-2xl bg-surface overflow-hidden"
        >
          <div className="ui-card-pad border-b border-line/60">
            <h3 className="text-sm sm:text-base font-bold text-ink">
              Performa Kasir
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Skor dihitung dari persentase batal dan selisih kas saat tutup shift.
            </p>
          </div>

          {performaTim.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted">
              Belum ada aktivitas transaksi atau shift yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-line/60 bg-surface-subtle/60 text-xs font-semibold text-muted">
                    <th className="py-2 px-3">Nama</th>
                    <th className="py-2 px-2.5 text-right">Transaksi</th>
                    <th className="py-2 px-2.5 text-right">Omzet</th>
                    <th className="py-2 px-2.5 text-right">Batal</th>
                    <th className="py-2 px-2.5 text-right">Kas tidak pas</th>
                    <th className="py-2 px-3 text-right">Skor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-xs sm:text-sm">
                  {performaTim.map((row) => (
                    <tr key={row.key} className="hover:bg-surface-subtle/40 transition-colors">
                      <td className="py-1.5 px-3 font-semibold text-ink whitespace-nowrap">
                        {row.nama}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num text-ink whitespace-nowrap">
                        {row.transaksi.toLocaleString('id-ID')}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num font-bold text-ink whitespace-nowrap">
                        {formatRupiah(row.omzet)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num text-muted whitespace-nowrap">
                        {row.batal} ({row.batalPersen.toFixed(0)}%)
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-kasir-num whitespace-nowrap">
                        <span className={row.kasTidakPas > 0 ? 'text-warn-fg font-semibold' : 'text-muted'}>
                          {formatRupiah(row.kasTidakPas)}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className="font-kasir-num font-bold text-ink">
                            {row.skor}
                          </span>
                          {row.bintang > 0 ? (
                            <span
                              className="inline-flex items-center gap-0.5"
                              aria-label={`${row.bintang} bintang`}
                            >
                              {Array.from({length: row.bintang}).map((_, idx) => (
                                <Star
                                  key={idx}
                                  className="w-3.5 h-3.5 fill-amber-400 text-amber-500"
                                  aria-hidden={true}
                                />
                              ))}
                            </span>
                          ) : (
                            <AlertTriangle
                              className="w-4 h-4 text-danger-fg"
                              aria-label="Perlu perhatian"
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
