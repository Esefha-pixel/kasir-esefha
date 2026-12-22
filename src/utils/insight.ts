import type {
  ProductItem,
  ShiftRecord,
  StockMovementItem,
  TransactionRecord,
} from '../db/indexedDb';

export interface RentangWaktuMs {
  dariMs: number;
  sampaiMs: number;
}

export interface PengeluaranLainResult {
  diskon: number;
  batal: number;
  rusak: number;
  kasTidakPas: number;
  total: number;
  rincian: {
    alasanBatalTerbanyak?: string;
    jumlahDiskon: number;
    jumlahBatal: number;
    jumlahRusak: number;
    jumlahKasTidakPas: number;
  };
}

export interface ProdukTidakLakuItem {
  produk: ProductItem;
  modalTertanam: number;
  hariTerakhirJual: number | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function hitungPengeluaranLain(
  transactions: TransactionRecord[],
  stockMovements: StockMovementItem[],
  shifts: ShiftRecord[],
  rentangMs: RentangWaktuMs,
  products: ProductItem[] = [],
): PengeluaranLainResult {
  const {dariMs, sampaiMs} = rentangMs;
  if (!Number.isFinite(dariMs) || !Number.isFinite(sampaiMs) || dariMs > sampaiMs) {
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

  let diskon = 0;
  let batal = 0;
  let jumlahDiskon = 0;
  let jumlahBatal = 0;
  const alasanCountMap = new Map<string, {label: string; count: number}>();

  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || !Number.isFinite(tx.createdAt)) continue;
      if (tx.createdAt < dariMs || tx.createdAt > sampaiMs) continue;

      if (tx.status === 'dibatalkan') {
        const nilaiBatal = Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
        batal += nilaiBatal;
        jumlahBatal += 1;

        const rawReason = typeof tx.cancelReason === 'string' ? tx.cancelReason.trim() : '';
        if (rawReason) {
          const key = rawReason.toLowerCase();
          const cur = alasanCountMap.get(key);
          if (cur) {
            cur.count += 1;
          } else {
            alasanCountMap.set(key, {label: rawReason, count: 1});
          }
        }
      } else {
        const nilaiDiskon = Number.isFinite(tx.diskon) ? Math.max(0, Math.round(tx.diskon)) : 0;
        if (nilaiDiskon > 0) {
          diskon += nilaiDiskon;
          jumlahDiskon += 1;
        }
      }
    }
  }

  let alasanBatalTerbanyak: string | undefined;
  let maxAlasanCount = 0;
  for (const entry of alasanCountMap.values()) {
    if (entry.count > maxAlasanCount) {
      maxAlasanCount = entry.count;
      alasanBatalTerbanyak = entry.label;
    }
  }

  const productModalMap = new Map<string, number>();
  if (Array.isArray(products)) {
    for (const p of products) {
      if (p && typeof p.hargaModal === 'number' && Number.isFinite(p.hargaModal)) {
        productModalMap.set(p.id, Math.max(0, Math.round(p.hargaModal)));
      }
    }
  }

  let rusak = 0;
  let jumlahRusak = 0;
  if (Array.isArray(stockMovements)) {
    for (const m of stockMovements) {
      if (!m || m.type !== 'rusak') continue;
      if (!Number.isFinite(m.createdAt) || m.createdAt < dariMs || m.createdAt > sampaiMs) {
        continue;
      }
      const qty = Number.isFinite(m.delta) ? Math.abs(Math.round(m.delta)) : 0;
      if (qty <= 0) continue;

      const unitModal =
        typeof m.hargaModalBaru === 'number' && Number.isFinite(m.hargaModalBaru)
          ? Math.max(0, Math.round(m.hargaModalBaru))
          : (productModalMap.get(m.productId) ?? 0);

      rusak += qty * unitModal;
      jumlahRusak += 1;
    }
  }

  let kasTidakPas = 0;
  let jumlahKasTidakPas = 0;
  if (Array.isArray(shifts)) {
    for (const s of shifts) {
      if (!s || s.status !== 'closed') continue;
      const refTime = typeof s.closedAt === 'number' && Number.isFinite(s.closedAt)
        ? s.closedAt
        : s.openedAt;
      if (!Number.isFinite(refTime) || refTime < dariMs || refTime > sampaiMs) continue;

      if (typeof s.difference === 'number' && Number.isFinite(s.difference) && s.difference !== 0) {
        kasTidakPas += Math.abs(Math.round(s.difference));
        jumlahKasTidakPas += 1;
      }
    }
  }

  const total = diskon + batal + rusak + kasTidakPas;

  return {
    diskon,
    batal,
    rusak,
    kasTidakPas,
    total,
    rincian: {
      ...(alasanBatalTerbanyak ? {alasanBatalTerbanyak} : {}),
      jumlahDiskon,
      jumlahBatal,
      jumlahRusak,
      jumlahKasTidakPas,
    },
  };
}

export function hitungProdukTidakLaku(
  products: ProductItem[],
  transactions: TransactionRecord[],
  hari = 30,
  sekarangMs: number = Date.now(),
): ProdukTidakLakuItem[] {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const safeDays = Number.isFinite(hari) && hari > 0 ? Math.floor(hari) : 30;
  const cutoffMs = sekarangMs - safeDays * MS_PER_DAY;

  const soldInWindow = new Set<string>();
  const lastSoldAtMap = new Map<string, number>();

  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || tx.status === 'dibatalkan' || !Number.isFinite(tx.createdAt)) continue;
      const items = Array.isArray(tx.items) ? tx.items : [];
      for (const item of items) {
        if (!item || !item.productId) continue;
        const qty = Number.isFinite(item.qty) ? item.qty : 0;
        if (qty <= 0) continue;

        const prev = lastSoldAtMap.get(item.productId) ?? 0;
        if (tx.createdAt > prev) {
          lastSoldAtMap.set(item.productId, tx.createdAt);
        }
        if (tx.createdAt >= cutoffMs && tx.createdAt <= sekarangMs) {
          soldInWindow.add(item.productId);
        }
      }
    }
  }

  const hasil: ProdukTidakLakuItem[] = [];
  for (const produk of products) {
    if (!produk || produk.jenis !== 'produk') continue;
    if (typeof produk.stok !== 'number' || !Number.isFinite(produk.stok) || produk.stok <= 0) {
      continue;
    }
    if (soldInWindow.has(produk.id)) continue;

    const stokBulat = Math.round(produk.stok);
    const hargaModal =
      typeof produk.hargaModal === 'number' && Number.isFinite(produk.hargaModal)
        ? Math.max(0, Math.round(produk.hargaModal))
        : 0;
    const lastSold = lastSoldAtMap.get(produk.id);
    const hariTerakhirJual =
      typeof lastSold === 'number' && lastSold > 0
        ? Math.max(safeDays, Math.floor((sekarangMs - lastSold) / MS_PER_DAY))
        : null;

    hasil.push({
      produk,
      modalTertanam: stokBulat * hargaModal,
      hariTerakhirJual,
    });
  }

  return hasil.sort((a, b) => {
    if (b.modalTertanam !== a.modalTertanam) return b.modalTertanam - a.modalTertanam;
    return (b.produk.stok ?? 0) - (a.produk.stok ?? 0);
  });
}
