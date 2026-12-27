export type BusinessType = 'umum' | 'bengkel' | 'apotek' | 'fnb' | 'lainnya';

export interface BusinessTypeOption {
  id: BusinessType;
  label: string;
  shortLabel: string;
  desc: string;
}

export const BUSINESS_TYPE_OPTIONS: readonly BusinessTypeOption[] = [
  {
    id: 'umum',
    label: 'Warung / Toko / Retail',
    shortLabel: 'Umum / Retail',
    desc: 'Kelontong, sembako, minimarket, distro, atau toko barang harian',
  },
  {
    id: 'bengkel',
    label: 'Bengkel / Servis',
    shortLabel: 'Bengkel',
    desc: 'Ganti oli, servis motor/mobil, elektronik, atau kombinasi jasa & sparepart',
  },
  {
    id: 'apotek',
    label: 'Apotek / Toko Obat',
    shortLabel: 'Apotek',
    desc: 'Apotek, toko obat bebas, suplemen, atau alat kesehatan',
  },
  {
    id: 'fnb',
    label: 'F&B / Kafe / Kuliner',
    shortLabel: 'F&B / Kafe',
    desc: 'Kedai kopi, rumah makan, bakery, atau jajanan',
  },
  {
    id: 'lainnya',
    label: 'Usaha Lainnya',
    shortLabel: 'Lainnya',
    desc: 'Laundry, barbershop, fotokopi, atau jenis usaha lainnya',
  },
] as const;

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  umum: 'Umum / Retail',
  bengkel: 'Bengkel / Servis',
  apotek: 'Apotek / Toko Obat',
  fnb: 'F&B / Kafe',
  lainnya: 'Lainnya',
};

const VALID_BUSINESS_TYPES = new Set<string>(['umum', 'bengkel', 'apotek', 'fnb', 'lainnya']);

export function normalizeBusinessType(raw: unknown): BusinessType {
  if (typeof raw === 'string' && VALID_BUSINESS_TYPES.has(raw)) {
    return raw as BusinessType;
  }
  return 'umum';
}

export function isValidBusinessType(raw: unknown): raw is BusinessType {
  return typeof raw === 'string' && VALID_BUSINESS_TYPES.has(raw);
}
