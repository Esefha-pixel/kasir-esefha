export const TANGGAL_PROMO = '31 Desember 2027';
export const NOMOR_WHATSAPP = '+6285814959394';

export interface PaketDasarConfig {
  nama: string;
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
  harga: string;
  label: string;
  fitur: readonly string[];
  teksTombol: string;
}

export const PAKET_DASAR: PaketDasarConfig = {
  nama: 'Paket Dasar',
  skemaBayar: 'Sekali bayar',
  hargaNormal: 'Rp199.000',
  hargaPromo: 'Rp99.500',
  labelPromo: `Harga perkenalan sampai ${TANGGAL_PROMO}`,
  fitur: [
    'Kasir offline',
    'Produk dan transaksi',
    'Laporan',
    'Struk',
    'Backup dan pulihkan',
    'Nama dan logo usaha sendiri',
    'Update dan perbaikan error selama 12 bulan',
  ],
  teksTombol: 'Pesan Paket Dasar',
  teksSudahAktif: 'Terima kasih telah berlangganan',
};

export const PAKET_TAHUNAN: PaketTahunanConfig = {
  nama: 'Paket Tahunan',
  harga: 'Rp349.000 per tahun',
  label: 'Segera hadir',
  fitur: [
    'Semua fitur Paket Dasar',
    'Backup otomatis',
    'Pantau dari web',
    'Fitur tambahan',
  ],
  teksTombol: 'Masuk Daftar Tunggu',
};

export function getKodeAkun(uid: string | null | undefined): string {
  if (!uid) return '-';
  return uid.slice(-6);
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
      ? `Halo, saya ingin memesan Kasir Esefha Paket Dasar. Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
      : `Halo, saya ingin masuk daftar tunggu Kasir Esefha Paket Tahunan. Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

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
