export const TANGGAL_PROMO = '31 Desember 2027';
export const NOMOR_WHATSAPP = '+6285814959394';
export const MAX_BUSINESS_STAFF = 9;
/**
 * Ubah ke true setelah MAYAR_API_KEY, MAYAR_WEBHOOK_TOKEN, dan
 * FIREBASE_SERVICE_ACCOUNT_JSON terpasang serta teruji di Cloudflare sandbox.
 */
export const MAYAR_CHECKOUT_ENABLED = false;

export type AccountTier = 'trial' | 'reguler' | 'bisnis';

export interface PaketDasarConfig {
  nama: string;
  labelAkun: string;
  skemaBayar: string;
  hargaNormal: string;
  hargaPromo: string;
  labelPromo: string;
  ringkasanMasaAktif: string;
  fitur: readonly string[];
  catatanDetail: string;
  teksTombol: string;
  teksSudahAktif: string;
}

export interface PaketTahunanConfig {
  nama: string;
  labelAkun: string;
  harga: string;
  label: string;
  ringkasanMasaAktif: string;
  fitur: readonly string[];
  catatanDetail: string;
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
  ringkasanMasaAktif: 'Tanpa biaya bulanan, berlaku selama aplikasi tersedia',
  fitur: [
    'Kasir offline di aplikasi PWA (khusus HP & Tablet)',
    'Produk, jasa, dan transaksi',
    'Laporan penjualan dan struk',
    'Backup dan pulihkan manual',
    'Ubah nama dan logo toko sendiri (termasuk di Login Page)',
    'Berlaku untuk 1 perangkat HP/Tablet (data lokal, tanpa cloud)',
    'Tanpa biaya langganan, berlaku selama aplikasi tersedia',
    'Update dan perbaikan error selama 12 bulan',
  ],
  catatanDetail:
    'Sekali bayar tanpa biaya bulanan atau tahunan. Lisensi berlaku untuk 1 entitas usaha di 1 perangkat mobile/tablet (HP Android, iPhone, atau Tablet; tidak termasuk komputer/browser web) dengan data tersimpan lokal di perangkat tersebut tanpa sinkronisasi cloud, selama aplikasi PWA MejaNota tersedia dan dapat dioperasikan, termasuk pembaruan serta perbaikan error selama 12 bulan sejak pembelian.',
  teksTombol: 'Pesan Akun Reguler',
  teksSudahAktif: 'Akun Reguler aktif',
};

export const PAKET_TAHUNAN: PaketTahunanConfig = {
  nama: 'Paket Tahunan',
  labelAkun: 'Akun Bisnis',
  harga: 'Rp349.000 per tahun',
  label: 'Tersedia',
  ringkasanMasaAktif: 'Masa aktif 12 bulan, dapat diperpanjang',
  fitur: [
    'Semua fitur Akun Reguler',
    'Akses penuh lewat Browser Web & PWA Desktop (Windows, macOS, Linux, HP, Tablet) khusus Owner',
    'Sinkronisasi cloud otomatis antar perangkat',
    'Hingga 9 akun staff dengan login username dan PIN',
    'Dashboard monitoring penjualan dan pembatalan staff',
    'Custom header full branding dan background logo Login Page',
  ],
  catatanDetail:
    'Masa aktif 12 bulan untuk 1 entitas usaha. Mencakup akses Browser Web dan PWA Desktop maupun mobile/tablet khusus Owner, sinkronisasi cloud otomatis antar perangkat, hingga 9 akun staff dengan PIN, monitoring penjualan dan pembatalan, serta custom header banner dan background logo Login Page.',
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
  const cleanStoreName = namaUsaha.trim() || 'MejaNota';
  const kodeAkun = getKodeAkun(uid);

  const pesan =
    paket === 'dasar'
      ? `Halo, saya ingin memesan MejaNota Akun Reguler (Paket Dasar). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
      : `Halo, saya ingin memesan MejaNota Akun Bisnis (Paket Tahunan). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(pesan)}`;
}

export function buildWhatsAppDeleteRequestUrl(
  namaUsaha: string,
  uid: string | null | undefined,
): string {
  const digits = NOMOR_WHATSAPP.replace(/\D/g, '');
  const cleanStoreName = namaUsaha.trim() || 'MejaNota';
  const kodeAkun = getKodeAkun(uid);

  const pesan = `Halo, saya meminta penghapusan akun dan data cloud MejaNota. Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(pesan)}`;
}
