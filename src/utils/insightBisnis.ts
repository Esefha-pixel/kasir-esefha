import type {
  CustomerRecord,
  ProductItem,
  ShiftRecord,
  TransactionRecord,
} from '../db/indexedDb';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type RadarStokStatus = 'merah' | 'kuning' | 'normal' | 'abu';

export interface RadarStokItem {
  produk: ProductItem;
  stok: number;
  qtyTerjual30Hari: number;
  jualPerHari: number;
  estimasiHabisHari: number | null;
  status: RadarStokStatus;
  modalProduk: number;
}

export interface RadarStokSummary {
  items: RadarStokItem[];
  totalModalDiRak: number;
  jumlahKritis: number;
  jumlahWaspada: number;
  jumlahTidakLaku: number;
}

export type PelangganStatus = 'setia' | 'jarang' | 'baru';

export interface PelangganInsightItem {
  customer: CustomerRecord;
  kunjungan: number;
  totalBelanja: number;
  terakhirBeliAt: number | null;
  hariSejakTerakhirBeli: number | null;
  status: PelangganStatus;
}

export const HARI_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;
export const HARI_FULL_LABELS = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

export const JAM_SLOT_LABELS = [
  '09-12',
  '12-15',
  '15-18',
  '18-21',
  '21-24',
  '00-09',
] as const;

export interface HeatmapCell {
  dayIndex: number; // 0 = Senin .. 6 = Minggu
  slotIndex: number; // 0 = 09-12 .. 5 = 00-09
  hariLabel: string;
  jamLabel: string;
  omzet: number;
  transaksiCount: number;
  rataPerHari: number;
}

export interface HeatmapWaktuResult {
  cells: HeatmapCell[]; // 6 rows * 7 cols = 42 cells
  maxOmzet: number;
  totalTransaksi: number;
  palingRamai: HeatmapCell | null;
  palingSepi: HeatmapCell | null;
}

export interface PerformaKasirItem {
  key: string;
  staffId: string | null;
  nama: string;
  transaksi: number;
  omzet: number;
  batal: number;
  batalPersen: number;
  kasTidakPas: number;
  skor: number;
  bintang: 5 | 4 | 3 | 0;
}

function getLocalDayIndex(ms: number): number {
  const jsDay = new Date(ms).getDay(); // 0=Minggu, 1=Senin..6=Sabtu
  return (jsDay + 6) % 7; // 0=Senin..6=Minggu
}

function getJamSlotIndex(ms: number): number {
  const hour = new Date(ms).getHours();
  if (hour >= 9 && hour < 12) return 0;
  if (hour >= 12 && hour < 15) return 1;
  if (hour >= 15 && hour < 18) return 2;
  if (hour >= 18 && hour < 21) return 3;
  if (hour >= 21 && hour < 24) return 4;
  return 5; // 00-09
}

export function hitungRadarStok(
  products: ProductItem[],
  transactions: TransactionRecord[],
  hari = 30,
  sekarangMs: number = Date.now(),
): RadarStokSummary {
  const safeDays = Number.isFinite(hari) && hari > 0 ? Math.floor(hari) : 30;
  const cutoffMs = sekarangMs - safeDays * MS_PER_DAY;

  const qtyByProduct = new Map<string, number>();
  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || tx.status === 'dibatalkan' || !Number.isFinite(tx.createdAt)) continue;
      if (tx.createdAt < cutoffMs || tx.createdAt > sekarangMs) continue;
      const items = Array.isArray(tx.items) ? tx.items : [];
      for (const item of items) {
        if (!item || !item.productId) continue;
        const qty = Number.isFinite(item.qty) ? item.qty : 0;
        if (qty <= 0) continue;
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + qty);
      }
    }
  }

  const rows: RadarStokItem[] = [];
  let totalModalDiRak = 0;
  let jumlahKritis = 0;
  let jumlahWaspada = 0;
  let jumlahTidakLaku = 0;

  if (Array.isArray(products)) {
    for (const produk of products) {
      if (!produk || produk.jenis !== 'produk') continue;
      const stok =
        typeof produk.stok === 'number' && Number.isFinite(produk.stok) ? Math.max(0, produk.stok) : 0;
      const hargaModal =
        typeof produk.hargaModal === 'number' && Number.isFinite(produk.hargaModal)
          ? Math.max(0, Math.round(produk.hargaModal))
          : 0;
      const modalProduk = Math.round(stok) * hargaModal;
      totalModalDiRak += modalProduk;

      const qtyTerjual30Hari = qtyByProduct.get(produk.id) ?? 0;
      const jualPerHari = qtyTerjual30Hari / safeDays;
      const estimasiHabisHari = jualPerHari > 0 ? stok / jualPerHari : null;

      let status: RadarStokStatus;
      if (estimasiHabisHari === null) {
        status = 'abu';
        jumlahTidakLaku += 1;
      } else if (estimasiHabisHari <= 3) {
        status = 'merah';
        jumlahKritis += 1;
      } else if (estimasiHabisHari <= 7) {
        status = 'kuning';
        jumlahWaspada += 1;
      } else {
        status = 'normal';
      }

      rows.push({
        produk,
        stok,
        qtyTerjual30Hari,
        jualPerHari,
        estimasiHabisHari,
        status,
        modalProduk,
      });
    }
  }

  const orderRank: Record<RadarStokStatus, number> = {
    merah: 0,
    kuning: 1,
    normal: 2,
    abu: 3,
  };

  rows.sort((a, b) => {
    if (orderRank[a.status] !== orderRank[b.status]) {
      return orderRank[a.status] - orderRank[b.status];
    }
    if (a.status === 'abu') {
      return b.modalProduk - a.modalProduk;
    }
    const daysA = a.estimasiHabisHari ?? Infinity;
    const daysB = b.estimasiHabisHari ?? Infinity;
    if (daysA !== daysB) return daysA - daysB;
    return a.produk.nama.localeCompare(b.produk.nama, 'id-ID');
  });

  return {
    items: rows,
    totalModalDiRak,
    jumlahKritis,
    jumlahWaspada,
    jumlahTidakLaku,
  };
}

export function hitungPelangganSetia(
  customers: CustomerRecord[],
  transactions: TransactionRecord[],
  sekarangMs: number = Date.now(),
): PelangganInsightItem[] {
  if (!Array.isArray(customers) || customers.length === 0) return [];

  const statsMap = new Map<
    string,
    {kunjungan: number; totalBelanja: number; terakhirBeliAt: number | null}
  >();

  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || tx.status === 'dibatalkan' || !tx.customerId) continue;
      if (!Number.isFinite(tx.createdAt)) continue;
      const cur = statsMap.get(tx.customerId) ?? {
        kunjungan: 0,
        totalBelanja: 0,
        terakhirBeliAt: null,
      };
      cur.kunjungan += 1;
      cur.totalBelanja += Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
      if (cur.terakhirBeliAt === null || tx.createdAt > cur.terakhirBeliAt) {
        cur.terakhirBeliAt = tx.createdAt;
      }
      statsMap.set(tx.customerId, cur);
    }
  }

  const hasil: PelangganInsightItem[] = customers.map((customer) => {
    const stat = statsMap.get(customer.id) ?? {
      kunjungan: 0,
      totalBelanja: 0,
      terakhirBeliAt: null,
    };
    const hariSejakTerakhirBeli =
      stat.terakhirBeliAt !== null
        ? Math.max(0, Math.floor((sekarangMs - stat.terakhirBeliAt) / MS_PER_DAY))
        : null;

    let status: PelangganStatus;
    if (stat.kunjungan >= 5 && hariSejakTerakhirBeli !== null && hariSejakTerakhirBeli <= 14) {
      status = 'setia';
    } else if (
      stat.kunjungan >= 3 &&
      hariSejakTerakhirBeli !== null &&
      hariSejakTerakhirBeli > 30
    ) {
      status = 'jarang';
    } else {
      status = 'baru';
    }

    return {
      customer,
      kunjungan: stat.kunjungan,
      totalBelanja: stat.totalBelanja,
      terakhirBeliAt: stat.terakhirBeliAt,
      hariSejakTerakhirBeli,
      status,
    };
  });

  const rank: Record<PelangganStatus, number> = {
    setia: 0,
    jarang: 1,
    baru: 2,
  };

  return hasil.sort((a, b) => {
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    if (b.totalBelanja !== a.totalBelanja) return b.totalBelanja - a.totalBelanja;
    return b.kunjungan - a.kunjungan;
  });
}

export function buildCustomerWaUrl(
  whatsapp: string,
  customerName: string,
  namaUsaha: string,
): string | null {
  const digits = (whatsapp ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const nama = customerName.trim() || 'Kak';
  const toko = namaUsaha.trim() || 'toko kami';
  const pesan = `Halo ${nama}, terima kasih sudah belanja di ${toko}. Ada promo minggu ini, yuk mampir!`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(pesan)}`;
}

export function hitungHeatmapWaktu(
  transactions: TransactionRecord[],
  hari = 30,
  sekarangMs: number = Date.now(),
): HeatmapWaktuResult {
  const safeDays = Number.isFinite(hari) && hari > 0 ? Math.floor(hari) : 30;
  const cutoffMs = sekarangMs - safeDays * MS_PER_DAY;

  const weekdayOccurrences = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < safeDays; i += 1) {
    const sampleDay = getLocalDayIndex(sekarangMs - i * MS_PER_DAY);
    weekdayOccurrences[sampleDay] += 1;
  }

  const cells: HeatmapCell[] = [];
  for (let slotIndex = 0; slotIndex < 6; slotIndex += 1) {
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      cells.push({
        dayIndex,
        slotIndex,
        hariLabel: HARI_FULL_LABELS[dayIndex],
        jamLabel: JAM_SLOT_LABELS[slotIndex],
        omzet: 0,
        transaksiCount: 0,
        rataPerHari: 0,
      });
    }
  }

  let totalTransaksi = 0;
  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || tx.status === 'dibatalkan' || !Number.isFinite(tx.createdAt)) continue;
      if (tx.createdAt < cutoffMs || tx.createdAt > sekarangMs) continue;
      const dayIndex = getLocalDayIndex(tx.createdAt);
      const slotIndex = getJamSlotIndex(tx.createdAt);
      const cell = cells[slotIndex * 7 + dayIndex];
      cell.omzet += Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
      cell.transaksiCount += 1;
      totalTransaksi += 1;
    }
  }

  let maxOmzet = 0;
  let palingRamai: HeatmapCell | null = null;
  let palingSepi: HeatmapCell | null = null;

  for (const cell of cells) {
    const occ = Math.max(1, weekdayOccurrences[cell.dayIndex] || 1);
    cell.rataPerHari = Math.round(cell.omzet / occ);
    if (cell.omzet > maxOmzet) {
      maxOmzet = cell.omzet;
    }
  }

  if (totalTransaksi > 0) {
    for (const cell of cells) {
      if (!palingRamai || cell.rataPerHari > palingRamai.rataPerHari) {
        palingRamai = cell;
      }
      if (!palingSepi || cell.rataPerHari < palingSepi.rataPerHari) {
        palingSepi = cell;
      }
    }
  }

  return {
    cells,
    maxOmzet,
    totalTransaksi,
    palingRamai,
    palingSepi,
  };
}

export function hitungPerformaTim(
  transactions: TransactionRecord[],
  shifts: ShiftRecord[],
  rentangHari: number | null = null,
  sekarangMs: number = Date.now(),
): PerformaKasirItem[] {
  const cutoffMs =
    rentangHari !== null && Number.isFinite(rentangHari) && rentangHari > 0
      ? sekarangMs - Math.floor(rentangHari) * MS_PER_DAY
      : null;

  const map = new Map<
    string,
    {
      staffId: string | null;
      nama: string;
      transaksi: number;
      omzet: number;
      batal: number;
      kasTidakPas: number;
    }
  >();

  const getOrInit = (rawStaffId: string | null | undefined, fallbackName?: string | null) => {
    const cleanId = typeof rawStaffId === 'string' && rawStaffId.trim() ? rawStaffId.trim() : null;
    const key = cleanId ?? '__owner__';
    let entry = map.get(key);
    if (!entry) {
      entry = {
        staffId: cleanId,
        nama: cleanId ? fallbackName?.trim() || 'Kasir' : 'Owner',
        transaksi: 0,
        omzet: 0,
        batal: 0,
        kasTidakPas: 0,
      };
      map.set(key, entry);
    } else if (cleanId && fallbackName?.trim() && entry.nama === 'Kasir') {
      entry.nama = fallbackName.trim();
    }
    return entry;
  };

  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || !Number.isFinite(tx.createdAt)) continue;
      if (cutoffMs !== null && (tx.createdAt < cutoffMs || tx.createdAt > sekarangMs)) continue;
      const entry = getOrInit(tx.staffId, tx.staffName);
      entry.transaksi += 1;
      if (tx.status === 'dibatalkan') {
        entry.batal += 1;
      } else {
        entry.omzet += Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
      }
    }
  }

  if (Array.isArray(shifts)) {
    for (const shift of shifts) {
      if (!shift || shift.status !== 'closed') continue;
      const refTime =
        typeof shift.closedAt === 'number' && Number.isFinite(shift.closedAt)
          ? shift.closedAt
          : shift.openedAt;
      if (!Number.isFinite(refTime)) continue;
      if (cutoffMs !== null && (refTime < cutoffMs || refTime > sekarangMs)) continue;

      const entry = getOrInit(shift.staffId, shift.openedBy);
      if (typeof shift.difference === 'number' && Number.isFinite(shift.difference)) {
        entry.kasTidakPas += Math.abs(Math.round(shift.difference));
      }
    }
  }

  const hasil: PerformaKasirItem[] = [];
  for (const [key, entry] of map.entries()) {
    const batalPersen = entry.transaksi > 0 ? (entry.batal / entry.transaksi) * 100 : 0;
    const rawSkor = 100 - batalPersen * 2 - (entry.kasTidakPas > 0 ? 10 : 0);
    const skor = Math.max(0, Math.min(100, Math.round(rawSkor)));
    const bintang: 5 | 4 | 3 | 0 = skor >= 90 ? 5 : skor >= 80 ? 4 : skor >= 60 ? 3 : 0;

    hasil.push({
      key,
      staffId: entry.staffId,
      nama: entry.nama,
      transaksi: entry.transaksi,
      omzet: entry.omzet,
      batal: entry.batal,
      batalPersen,
      kasTidakPas: entry.kasTidakPas,
      skor,
      bintang,
    });
  }

  return hasil.sort((a, b) => {
    if (b.omzet !== a.omzet) return b.omzet - a.omzet;
    if (b.skor !== a.skor) return b.skor - a.skor;
    return a.nama.localeCompare(b.nama, 'id-ID');
  });
}
