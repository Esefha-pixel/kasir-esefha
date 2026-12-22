import type {TransactionRecord} from '../db/indexedDb';

export interface LabaKotorResult {
  laba: number;
  transaksiCount: number;
  adaTanpaModal: boolean;
}

export interface TrenVsKemarinResult {
  persen: number;
  arah: 'naik' | 'turun' | 'tetap';
}

function getLocalDayBounds(date: Date): {start: number; end: number} {
  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();
  const end = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();
  return {start, end};
}

export function hitungLabaKotorRentang(
  transactions: TransactionRecord[],
  dariMs: number,
  sampaiMs: number,
): LabaKotorResult {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return {laba: 0, transaksiCount: 0, adaTanpaModal: false};
  }
  if (!Number.isFinite(dariMs) || !Number.isFinite(sampaiMs) || dariMs > sampaiMs) {
    return {laba: 0, transaksiCount: 0, adaTanpaModal: false};
  }

  let totalOmzet = 0;
  let totalModal = 0;
  let transaksiCount = 0;
  let adaTanpaModal = false;

  for (const tx of transactions) {
    if (!tx || tx.status === 'dibatalkan') continue;
    if (!Number.isFinite(tx.createdAt) || tx.createdAt < dariMs || tx.createdAt > sampaiMs) {
      continue;
    }

    const txTotal = Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
    totalOmzet += txTotal;
    transaksiCount += 1;

    const items = Array.isArray(tx.items) ? tx.items : [];
    for (const item of items) {
      if (!item) continue;
      const qty = Number.isFinite(item.qty) ? Math.max(0, Math.trunc(item.qty)) : 0;
      if (qty <= 0) continue;

      if (
        item.hargaModalSaatDijual === null ||
        item.hargaModalSaatDijual === undefined ||
        !Number.isFinite(item.hargaModalSaatDijual)
      ) {
        adaTanpaModal = true;
      } else {
        totalModal += Math.max(0, Math.round(item.hargaModalSaatDijual)) * qty;
      }
    }
  }

  return {
    laba: totalOmzet - totalModal,
    transaksiCount,
    adaTanpaModal,
  };
}

export function hitungLabaKotorHariIni(
  transactions: TransactionRecord[],
): LabaKotorResult {
  const {start, end} = getLocalDayBounds(new Date());
  return hitungLabaKotorRentang(transactions, start, end);
}

export function hitungTrenVsKemarin(
  transactions: TransactionRecord[],
): TrenVsKemarinResult {
  const now = new Date();
  const todayBounds = getLocalDayBounds(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayBounds = getLocalDayBounds(yesterdayDate);

  const hariIni = hitungLabaKotorRentang(transactions, todayBounds.start, todayBounds.end);
  const kemarin = hitungLabaKotorRentang(transactions, yesterdayBounds.start, yesterdayBounds.end);

  const labaHariIni = hariIni.laba;
  const labaKemarin = kemarin.laba;

  if (labaHariIni === labaKemarin) {
    return {persen: 0, arah: 'tetap'};
  }

  if (labaKemarin === 0) {
    return {
      persen: 100,
      arah: labaHariIni > 0 ? 'naik' : 'turun',
    };
  }

  const rawPersen = Math.round(((labaHariIni - labaKemarin) / Math.abs(labaKemarin)) * 100);
  if (rawPersen === 0) {
    return {persen: 0, arah: 'tetap'};
  }

  return {
    persen: Math.abs(rawPersen),
    arah: rawPersen > 0 ? 'naik' : 'turun',
  };
}
