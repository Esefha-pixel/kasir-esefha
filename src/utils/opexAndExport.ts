import type {TransactionRecord} from '../db/indexedDb';

export interface OpexData {
  sewa: number;
  listrik: number;
  gaji: number;
  transport: number;
  lain: number;
  updatedAt: number;
}

export const DEFAULT_OPEX: OpexData = {
  sewa: 0,
  listrik: 0,
  gaji: 0,
  transport: 0,
  lain: 0,
  updatedAt: 0,
};

function sanitizeAmount(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

export function getOpexStorageKey(uid?: string | null): string {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'local';
  return `mn_opex_${safeUid}`;
}

export function loadOpex(uid?: string | null): OpexData {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {...DEFAULT_OPEX};
  }
  try {
    const raw = window.localStorage.getItem(getOpexStorageKey(uid));
    if (!raw) return {...DEFAULT_OPEX};
    const parsed = JSON.parse(raw) as Partial<OpexData> | null;
    if (!parsed || typeof parsed !== 'object') return {...DEFAULT_OPEX};
    return {
      sewa: sanitizeAmount(parsed.sewa),
      listrik: sanitizeAmount(parsed.listrik),
      gaji: sanitizeAmount(parsed.gaji),
      transport: sanitizeAmount(parsed.transport),
      lain: sanitizeAmount(parsed.lain),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return {...DEFAULT_OPEX};
  }
}

export function saveOpex(
  uid: string | null | undefined,
  input: Omit<OpexData, 'updatedAt'>,
): OpexData {
  const payload: OpexData = {
    sewa: sanitizeAmount(input.sewa),
    listrik: sanitizeAmount(input.listrik),
    gaji: sanitizeAmount(input.gaji),
    transport: sanitizeAmount(input.transport),
    lain: sanitizeAmount(input.lain),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(getOpexStorageKey(uid), JSON.stringify(payload));
    } catch {
      // ignore quota/private-mode errors
    }
  }
  return payload;
}

export function totalOpexBulanan(data: OpexData): number {
  return (
    sanitizeAmount(data.sewa) +
    sanitizeAmount(data.listrik) +
    sanitizeAmount(data.gaji) +
    sanitizeAmount(data.transport) +
    sanitizeAmount(data.lain)
  );
}

export function hitungLabaBersih(
  labaKotor: number,
  opexBulanan: number,
  omzet: number,
): {labaBersih: number; persenMargin: number} {
  const cleanLabaKotor = Number.isFinite(labaKotor) ? Math.round(labaKotor) : 0;
  const cleanOpex = sanitizeAmount(opexBulanan);
  const cleanOmzet = Number.isFinite(omzet) ? Math.max(0, Math.round(omzet)) : 0;
  const labaBersih = cleanLabaKotor - cleanOpex;
  const persenMargin = cleanOmzet > 0 ? Math.round((labaBersih / cleanOmzet) * 1000) / 10 : 0;
  return {labaBersih, persenMargin};
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCsvDateTime(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function buildLaporanCsv(transactions: TransactionRecord[]): string {
  const header = [
    'tanggal',
    'idNota',
    'total',
    'diskon',
    'labaKotor',
    'metodeBayar',
    'staffName',
    'status',
  ].join(',');

  const rows: string[] = [header];
  const sorted = [...transactions].sort((a, b) => b.createdAt - a.createdAt);

  for (const tx of sorted) {
    const status = tx.status === 'dibatalkan' ? 'dibatalkan' : 'selesai';
    const total = Number.isFinite(tx.total) ? Math.max(0, Math.round(tx.total)) : 0;
    const diskon = Number.isFinite(tx.diskon) ? Math.max(0, Math.round(tx.diskon)) : 0;

    let labaKotor = 0;
    if (status !== 'dibatalkan') {
      let modal = 0;
      const items = Array.isArray(tx.items) ? tx.items : [];
      for (const line of items) {
        if (
          typeof line.hargaModalSaatDijual === 'number' &&
          Number.isFinite(line.hargaModalSaatDijual)
        ) {
          const qty = Math.max(0, Math.trunc(line.qty || 0));
          modal += Math.max(0, Math.round(line.hargaModalSaatDijual)) * qty;
        }
      }
      labaKotor = total - modal;
    }

    const staffName =
      typeof tx.staffName === 'string' && tx.staffName.trim() ? tx.staffName.trim() : 'Owner';

    const cells = [
      formatCsvDateTime(tx.createdAt),
      tx.id,
      total,
      diskon,
      labaKotor,
      tx.metodePembayaran,
      staffName,
      status,
    ].map(escapeCsvCell);

    rows.push(cells.join(','));
  }

  return rows.join('\r\n');
}

export function getExportCsvFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `mejannota-laporan-${yyyy}-${mm}-${dd}.csv`;
}

export function downloadLaporanCsv(
  transactions: TransactionRecord[],
  date: Date = new Date(),
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const csvContent = `\uFEFF${buildLaporanCsv(transactions)}`;
  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = getExportCsvFilename(date);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
