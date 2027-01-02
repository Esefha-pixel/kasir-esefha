export const TANGGAL_PROMO = '31 Desember 2027';
export const NOMOR_WHATSAPP = '+6285814959394';
export const MAX_REGULAR_STAFF = 1;
export const MAX_REGULAR_DEVICES = 2;
export const MAX_BUSINESS_STAFF = 9;
/**
 * Ubah ke true setelah MAYAR_API_KEY, MAYAR_WEBHOOK_TOKEN, dan
 * FIREBASE_SERVICE_ACCOUNT_JSON terpasang serta teruji di Cloudflare sandbox.
 */
export const MAYAR_CHECKOUT_ENABLED = false;

export type AccountTier = 'gratis' | 'reguler' | 'bisnis';
export type BillingCycle = 'bulanan' | 'tahunan';

export const HARGA_REGULER_BULANAN = 15000;
export const HARGA_REGULER_TAHUNAN = 99500;
export const HARGA_BISNIS_BULANAN = 45000;
export const HARGA_BISNIS_TAHUNAN = 349000;

export interface PaketGratisConfig {
  nama: string;
  labelAkun: string;
  label: string;
  skemaBayar: string;
  harga: string;
  ringkasanMasaAktif: string;
  fitur: readonly string[];
  catatanDetail: string;
}

export interface PaketDasarConfig {
  nama: string;
  labelAkun: string;
  label: string;
  skemaBayar: string;
  hargaNormal: string;
  hargaPromo: string;
  hargaBulanan: string;
  setaraBulanan: string;
  hematTahunan: string;
  labelPromo: string;
  ringkasanMasaAktif: string;
  ringkasanMasaAktifBulanan: string;
  catatanExpired: string;
  fitur: readonly string[];
  catatanDetail: string;
  teksTombol: string;
  teksTombolBulanan: string;
  teksSudahAktif: string;
}

export interface PaketTahunanConfig {
  nama: string;
  labelAkun: string;
  harga: string;
  hargaBulanan: string;
  setaraBulanan: string;
  hematTahunan: string;
  label: string;
  ringkasanMasaAktif: string;
  ringkasanMasaAktifBulanan: string;
  catatanExpired: string;
  fitur: readonly string[];
  catatanDetail: string;
  teksTombol: string;
  teksTombolBulanan: string;
  teksSudahAktif: string;
}

export const PAKET_GRATIS: PaketGratisConfig = {
  nama: 'Paket Gratis',
  labelAkun: 'Akun Gratis',
  label: '1 HP · Anti-Macet',
  skemaBayar: 'Gratis selamanya*',
  harga: 'Rp0',
  ringkasanMasaAktif: 'Aktif selamanya selama aplikasi tersedia · Tetap lancar meski tanpa koneksi di HP & Tablet',
  fitur: [
    'Kasir cepat anti-macet di aplikasi PWA (tetap lancar saat koneksi internet terputus)',
    'Produk, jasa, stok, transaksi, dan laporan tanpa batas',
    'Cetak struk thermal 58/80 mm & bagikan nota via WhatsApp',
    'Backup & pulihkan manual lokal di perangkat',
    'Tanpa biaya bulanan/tahunan (selama aplikasi tersedia)',
    'Struk menampilkan watermark "disupport oleh mejanota.web.id"',
  ],
  catatanDetail:
    'Akun Gratis benar-benar Rp0 tanpa biaya bulanan maupun tahunan, aktif selama aplikasi PWA MejaNota tersedia. Seluruh data tersimpan mandiri di perangkat HP/Tablet Anda sehingga transaksi harian tidak terganggu saat koneksi internet terputus, tanpa biaya bulanan, dan tetap menerima pembaruan aplikasi.',
};

export const PAKET_DASAR: PaketDasarConfig = {
  nama: 'Paket Reguler',
  labelAkun: 'Akun Reguler',
  label: 'Cloud + 1 Staff',
  skemaBayar: 'Per tahun (~Rp8.300/bln)',
  hargaNormal: 'Rp199.000/thn',
  hargaPromo: 'Rp99.500',
  hargaBulanan: 'Rp15.000',
  setaraBulanan: '~Rp8.300/bln',
  hematTahunan: 'Hemat 45%',
  labelPromo: `Per tahun · harga perkenalan sampai ${TANGGAL_PROMO}`,
  ringkasanMasaAktif:
    'Aktif 12 bulan. Jika habis, otomatis kembali ke Akun Gratis — database cloud & akun staff tidak hilang, hanya tidak bisa diakses sementara.',
  ringkasanMasaAktifBulanan:
    'Aktif 30 hari (dapat diperpanjang bulanan). Jika habis, otomatis kembali ke Akun Gratis tanpa menghapus data cloud & staff.',
  catatanExpired:
    'Jika masa aktif habis, otomatis kembali ke Akun Gratis — database cloud & akun staff tidak hilang, hanya tidak bisa diakses sementara.',
  fitur: [
    'Semua fitur Akun Gratis (khusus PWA HP & Tablet, tanpa desktop)',
    'Sinkronisasi cloud otomatis untuk cadangan & akses ulang data',
    'Maksimal 2 perangkat aktif (1 Owner + 1 Kasir / staff PIN)',
    'Hapus watermark struk & tampilkan logo toko sendiri (termasuk Login Page)',
    'Backup dan pulihkan manual terkunci ke akun',
  ],
  catatanDetail:
    'Masa aktif 12 bulan untuk 1 entitas usaha di aplikasi PWA HP & Tablet (maksimal 2 perangkat aktif: 1 Owner + 1 Kasir/staff, tidak dapat diakses lewat browser web maupun desktop/komputer). Ganti perangkat tersedia 1 kali setiap 30 hari. Jika masa berlaku habis, akun otomatis kembali ke Akun Gratis (tetap bisa kasir lancar di HP/Tablet); database di cloud dan akun staff tidak hilang, hanya tidak bisa diakses hingga diperpanjang.',
  teksTombol: 'Pesan Akun Reguler',
  teksTombolBulanan: 'Pesan Reguler Bulanan',
  teksSudahAktif: 'Akun Reguler aktif',
};

export const PAKET_TAHUNAN: PaketTahunanConfig = {
  nama: 'Paket Bisnis',
  labelAkun: 'Akun Bisnis',
  harga: 'Rp349.000',
  hargaBulanan: 'Rp45.000',
  setaraBulanan: '~Rp29.000/bln',
  hematTahunan: 'Hemat 35%',
  label: 'Terlengkap',
  ringkasanMasaAktif:
    'Aktif 12 bulan. Jika habis, otomatis kembali ke Akun Gratis — database cloud & akun staff tidak hilang, hanya tidak bisa diakses sementara.',
  ringkasanMasaAktifBulanan:
    'Aktif 30 hari (dapat diperpanjang bulanan). Akses penuh Browser Web, Desktop, dan cloud.',
  catatanExpired:
    'Jika masa aktif habis, otomatis kembali ke Akun Gratis — database cloud & akun staff tidak hilang, hanya tidak bisa diakses sementara.',
  fitur: [
    'Semua fitur Akun Reguler (tanpa watermark struk)',
    'Akses penuh Browser Web & PWA Desktop (Windows, macOS, Linux, HP, Tablet)',
    'Sinkronisasi cloud otomatis antar perangkat',
    'Hingga 9 akun staff kasir dengan username dan PIN',
    'Dashboard monitoring penjualan dan pembatalan staff',
    'Custom header full branding dan background logo Login Page',
  ],
  catatanDetail:
    'Masa aktif 12 bulan untuk 1 entitas usaha (setara sekitar Rp29.000/bulan). Mencakup akses penuh Browser Web dan PWA Desktop maupun mobile/tablet khusus Owner, sinkronisasi cloud otomatis antar perangkat, hingga 9 akun staff dengan PIN, dashboard monitoring penjualan dan pembatalan, serta custom header banner dan background logo Login Page. Jika masa berlaku habis, akun otomatis kembali ke Akun Gratis (tetap bisa kasir lancar di HP/Tablet); database di cloud dan akun staff tidak hilang, hanya tidak bisa diakses hingga diperpanjang.',
  teksTombol: 'Pesan Akun Bisnis',
  teksTombolBulanan: 'Pesan Bisnis Bulanan',
  teksSudahAktif: 'Akun Bisnis aktif',
};

export const TIER_LABELS: Record<AccountTier, string> = {
  gratis: 'Akun Gratis',
  reguler: 'Akun Reguler',
  bisnis: 'Akun Bisnis',
};

export const DEVELOPER_LABEL = 'Developer';

export const LANDING_FAQ = [
  {
    q: 'Apakah MejaNota benar-benar gratis selamanya?',
    a: 'Ya. Akun Gratis Rp0 tanpa batas produk maupun transaksi dan aktif selama aplikasi PWA MejaNota tersedia. Anda cukup memasang aplikasi di HP atau Tablet dan masuk dengan akun Google.',
  },
  {
    q: 'Apakah MejaNota tetap bisa dipakai saat koneksi internet terputus?',
    a: 'Bisa. MejaNota dirancang aman saat gangguan koneksi: kasir tetap berjalan normal mencatat transaksi dan cetak struk saat koneksi internet terputus atau tidak stabil. Begitu perangkat tersambung internet kembali, pembaruan aplikasi dan sinkronisasi otomatis berjalan.',
  },
  {
    q: 'Bisa pilih paket bulanan atau harus langsung tahunan?',
    a: 'Bisa keduanya. Anda dapat memilih paket Bulanan (Rp15.000/bln untuk Reguler atau Rp45.000/bln untuk Bisnis) jika ingin mencoba bertahap, atau paket Tahunan untuk penghematan maksimal hingga 45%.',
  },
  {
    q: 'Apa yang terjadi jika masa aktif Akun Reguler atau Akun Bisnis habis?',
    a: 'Akun Anda otomatis kembali ke Akun Gratis sehingga toko tetap bisa bertransaksi lancar di HP/Tablet. Database di cloud dan akun staff Anda TIDAK hilang, hanya tidak bisa diakses atau disinkronkan sementara sampai paket diperpanjang.',
  },
  {
    q: 'Apakah data cloud dan akun staff saya aman saat tidak diperpanjang?',
    a: 'Aman dan tetap tersimpan. Begitu Anda memperpanjang Akun Reguler atau Akun Bisnis, seluruh data cloud dan akun staff langsung aktif dan dapat diakses kembali.',
  },
  {
    q: 'Apa perbedaan Akun Gratis, Akun Reguler, dan Akun Bisnis?',
    a: 'Akun Gratis (Rp0): 1 HP/Tablet lokal anti-macet tanpa staff, dengan watermark MejaNota di struk. Akun Reguler: maks. 2 perangkat HP/Tablet (1 Owner + 1 Kasir) + cloud + tanpa watermark. Akun Bisnis: akses penuh Browser Web & Desktop + cloud + maks. 9 akun staff + monitoring + branding penuh.',
  },
  {
    q: 'Bisakah Akun Gratis atau Akun Reguler dibuka di komputer/laptop?',
    a: 'Tidak. Akun Gratis dan Akun Reguler dirancang khusus untuk aplikasi PWA di HP & Tablet. Akses komputer/laptop (Browser Web & PWA Desktop) tersedia khusus untuk Akun Bisnis.',
  },
] as const;

export function getKodeAkun(uid: string | null | undefined): string {
  if (!uid) return '-';
  return uid.slice(-6).toUpperCase();
}

export function normalizeAccountTier(raw: unknown): AccountTier {
  if (raw === 'bisnis') return 'bisnis';
  if (raw === 'reguler') return 'reguler';
  return 'gratis';
}

export function buildWhatsAppOrderUrl(
  paket: 'dasar' | 'tahunan',
  namaUsaha: string,
  uid: string | null | undefined,
  siklus: BillingCycle = 'bulanan',
): string {
  const digits = NOMOR_WHATSAPP.replace(/\D/g, '');
  const cleanStoreName = namaUsaha.trim() || 'MejaNota';
  const kodeAkun = getKodeAkun(uid);

  const pesan =
    paket === 'dasar'
      ? siklus === 'bulanan'
        ? `Halo, saya ingin memesan / memperpanjang MejaNota Akun Reguler Bulanan (Rp15.000/bulan). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
        : `Halo, saya ingin memesan / memperpanjang MejaNota Akun Reguler Tahunan (Rp99.500/tahun). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
      : siklus === 'bulanan'
        ? `Halo, saya ingin memesan / memperpanjang MejaNota Akun Bisnis Bulanan (Rp45.000/bulan). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`
        : `Halo, saya ingin memesan / memperpanjang MejaNota Akun Bisnis Tahunan (Rp349.000/tahun). Nama usaha: ${cleanStoreName}. Kode akun: ${kodeAkun}.`;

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

export type SupportMessageKind = 'kendala' | 'usulan';

export interface WhatsAppSupportContext {
  namaUsaha: string;
  uid?: string | null;
  paketLabel?: string;
  peran?: 'Owner' | 'Staff';
  isOnline?: boolean;
  lastSyncLabel?: string;
  appVersion?: string;
  detail?: string;
}

export function buildWhatsAppSupportUrl(
  jenis: SupportMessageKind,
  context: WhatsAppSupportContext,
): string {
  const digits = NOMOR_WHATSAPP.replace(/\D/g, '');
  const cleanStoreName = context.namaUsaha.trim() || 'MejaNota';
  const kodeAkun = getKodeAkun(context.uid);
  const cleanDetail = (context.detail ?? '').trim();

  const lines: string[] =
    jenis === 'kendala'
      ? [
          'Halo Admin MejaNota, saya ingin melaporkan kendala:',
          cleanDetail || '(tuliskan kendala yang dialami di sini)',
          '',
          `Nama usaha: ${cleanStoreName}`,
          `Kode akun: ${kodeAkun}`,
          ...(context.paketLabel ? [`Paket: ${context.paketLabel}`] : []),
          ...(context.peran ? [`Peran: ${context.peran}`] : []),
          ...(typeof context.isOnline === 'boolean'
            ? [`Koneksi: ${context.isOnline ? 'Online' : 'Offline'}`]
            : []),
          ...(context.lastSyncLabel ? [`Sinkron terakhir: ${context.lastSyncLabel}`] : []),
          ...(context.appVersion ? [`Versi: ${context.appVersion}`] : []),
        ]
      : [
          'Halo Admin MejaNota, saya ingin menyampaikan usulan fitur:',
          cleanDetail || '(tuliskan usulan fitur di sini)',
          '',
          `Nama usaha: ${cleanStoreName}`,
          `Kode akun: ${kodeAkun}`,
          ...(context.paketLabel ? [`Paket: ${context.paketLabel}`] : []),
        ];

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

