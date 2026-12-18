export const TANGGAL_PROMO = '31 Desember 2027';
export const NOMOR_WHATSAPP = '+6285814959394';
export const MAX_BUSINESS_STAFF = 9;

export type AccountTier = 'trial' | 'reguler' | 'bisnis';

export interface PaketDasarConfig {
  nama: string;
  labelAkun: string;
  skemaBayar: string;
  hargaNormal: string;
  hargaPromo: string;
  labelPromo: string;
  fitur: readonly string[];
  teksTombol: string;
  teksSudahAktif: string;
}

export interface PaketTahunanConfig {
  nama: string;
  labelAkun: string;
  harga: string;
  label: string;
  fitur: readonly string[];
  teksTombol: string;
  teksSudahAktif: string;
}

export const PAKET_DASAR: PaketDasarConfig = {
  nama: 'Paket Dasar',
  labelAkun: 'Akun Reguler',
  skemaBayar: 'Sekali bayar',
  hargaNormal: 'Rp199.000',
  hargaPromo: 'Rp99.500',
  labelPromo: `Harga perkenalan sampai ${TANGGAL_PROMO}`,
  fitur: [
    'Kasir offline di aplikasi PWA',
    'Produk, jasa, dan transaksi',
    'Laporan penjualan dan struk',
    'Backup dan pulihkan manual',
    'Ubah nama dan logo toko sendiri (termasuk di Login Page)',
    'Update dan perbaikan error selama 12 bulan',
  ],
  teksTombol: 'Pesan Akun Reguler',
  teksSudahAktif: 'Akun Reguler aktif',
};

export const PAKET_TAHUNAN: PaketTahunanConfig = {
  nama: 'Paket Tahunan',
  labelAkun: 'Akun Bisnis',
  harga: 'Rp349.000 per tahun',
  label: 'Tersedia',
  fitur: [
    'Semua fitur Akun Reguler',
    'Akses penuh lewat Browser Web (Windows, Android, iOS) khusus Owner',
    'Sinkronisasi cloud otomatis antar perangkat',
    'Hingga 9 akun staff dengan login username dan PIN',
    'Dashboard monitoring penjualan dan pembatalan staff',
    'Custom header full branding dan background logo Login Page',
  ],
  teksTombol: 'Pesan Akun Bisnis',
  teksSudahAktif: 'Akun Bisnis aktif',
};

export const TIER_LABELS: Record<AccountTier, string> = {
  trial: 'Trial',
  reguler: 'Akun Reguler',
  bisnis: 'Akun Bisnis',
};

export const DEVELOPER_LABEL = 'Developer';

export function getKodeAkun(uid: string | null | undefined): string {
  if (!uid) return '-';
  return uid.slice(-6).toUpperCase();
}

export function buildWhatsAppOrderUrl(
  paket: 'dasar' | 'tahunan',
  namaUsaha: string,
  uid: string | null | undefined,
): string {
  const digits = NOMOR_WHATSAPP.replace(/\D/g, '');
  const cleanStoreName = namaUsaha.trim() || 'Kasir Esefha';
  const kodeAkun = getKodeAkun(uid);

  const pesan =
    paket === 'dasar'
      ? `Halo, saya ingin memesan Kasir Esefha Akun Reguler (Paket Dasar). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
      : `Halo, saya ingin memesan Kasir Esefha Akun Bisnis (Paket Tahunan). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(pesan)}`;
}

export function buildWhatsAppDeleteRequestUrl(
  namaUsaha: string,
  uid: string | null | undefined,
): string {
  const digits = NOMOR_WHATSAPP.replace(/\D/g, '');
  const cleanStoreName = namaUsaha.trim() || 'Kasir Esefha';
  const kodeAkun = getKodeAkun(uid);

  const pesan = `Halo, saya meminta penghapusan akun dan data cloud Kasir Esefha. Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(pesan)}`;
}
