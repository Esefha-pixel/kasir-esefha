export const VERSI_DOKUMEN_HUKUM = '1.0';
export const TANGGAL_BERLAKU = '17/12/2026';
export const PENYEDIA_LAYANAN = 'Esefha Labs';
export const WHATSAPP_BISNIS = '085814959394';
export const EMAIL_BISNIS = 'esefhalabs@gmail.com';

const LEGAL_CONSENT_STORAGE_KEY = 'kasir_esefha_legal_consent_v1';

export type LegalDocType = 'privasi' | 'ketentuan';

export interface LegalSection {
  judul: string;
  isi: readonly string[];
}

export interface LegalDocumentConfig {
  judul: string;
  ringkasan: string;
  bagian: readonly LegalSection[];
}

export interface StoredLegalConsent {
  version: string;
  acceptedAt: number;
  acceptedAtIso: string;
}

export const KEBIJAKAN_PRIVASI: LegalDocumentConfig = {
  judul: 'Kebijakan Privasi',
  ringkasan:
    'Kebijakan Privasi ini menjelaskan bagaimana Esefha Labs mengumpulkan, menyimpan, menggunakan, dan melindungi data Anda saat memakai aplikasi MejaNota.',
  bagian: [
    {
      judul: '1. Data yang Kami Kumpulkan',
      isi: [
        'Data akun Google (jika Anda memilih masuk): nama tampilan, alamat email, dan foto profil akun Google.',
        'Data profil usaha: nama usaha, alamat, nomor WhatsApp, dan logo usaha yang Anda masukkan.',
        'Data operasional: daftar produk atau jasa, stok, harga, riwayat transaksi penjualan, serta pengaturan tampilan aplikasi.',
      ],
    },
    {
      judul: '2. Tempat Penyimpanan Data',
      isi: [
        'Secara bawaan, seluruh data usaha dan transaksi Anda disimpan secara lokal di perangkat Anda menggunakan penyimpanan browser (IndexedDB) agar aplikasi tetap dapat dipakai tanpa koneksi internet.',
        'Jika Anda masuk menggunakan akun Google dan menyinkronkan data, salinan data usaha, produk, dan transaksi dikirimkan ke layanan cloud aman yang berlokasi di wilayah Jakarta (asia-southeast2).',
      ],
    },
    {
      judul: '3. Tujuan Penggunaan Data',
      isi: [
        'Data digunakan semata-mata untuk menjalankan fungsi kasir, memeriksa status paket akun, dan menyinkronkan data Anda antar-perangkat (khusus Akun Reguler dan Akun Bisnis aktif).',
        'Kami tidak menjual, menyewakan, atau membagikan data Anda kepada pihak lain untuk keperluan iklan maupun pemasaran.',
      ],
    },
    {
      judul: '4. Hak Pengguna atas Data',
      isi: [
        'Anda berhak melihat, memperbaiki, dan mengunduh salinan seluruh data Anda kapan saja melalui fitur Backup Data di menu Pengaturan.',
        `Anda dapat meminta penghapusan akun serta seluruh data cloud Anda dengan menghubungi kontak resmi ${PENYEDIA_LAYANAN} melalui WhatsApp ${WHATSAPP_BISNIS} atau email ${EMAIL_BISNIS}. Permintaan akan diproses maksimal dalam 14 hari kalender.`,
      ],
    },
    {
      judul: '5. Keamanan dan Keterbatasan Penyimpanan Lokal',
      isi: [
        'Data yang hanya tersimpan di perangkat dapat hilang sewaktu-waktu apabila perangkat rusak, hilang, atau data/cache browser dihapus oleh pengguna maupun sistem.',
        'Pengguna bertanggung jawab penuh untuk melakukan backup data secara berkala atau mengaktifkan sinkronisasi cloud pada Akun Reguler maupun Akun Bisnis.',
      ],
    },
    {
      judul: '6. Akses Pengelola Layanan',
      isi: [
        'Untuk keperluan aktivasi dan pengelolaan lisensi, pengelola layanan dapat melihat daftar akun terdaftar yang berisi nama, email, tanggal pendaftaran, dan status paket.',
        'Pengelola layanan tidak membaca isi daftar produk, harga modal, maupun catatan transaksi penjualan usaha Anda.',
      ],
    },
    {
      judul: '7. Perubahan Kebijakan dan Cara Menghubungi Kami',
      isi: [
        'Kebijakan Privasi ini dapat diperbarui dari waktu ke waktu mengikuti perkembangan fitur atau ketentuan hukum. Nomor versi dan tanggal berlaku terbaru akan selalu ditampilkan pada halaman ini.',
        `Jika ada pertanyaan mengenai privasi data, hubungi ${PENYEDIA_LAYANAN} melalui WhatsApp ${WHATSAPP_BISNIS} atau email ${EMAIL_BISNIS}.`,
      ],
    },
  ],
};

export const KETENTUAN_LAYANAN: LegalDocumentConfig = {
  judul: 'Ketentuan Layanan',
  ringkasan:
    'Dengan masuk dan menggunakan aplikasi MejaNota yang disediakan oleh Esefha Labs, Anda menyetujui Ketentuan Layanan di bawah ini.',
  bagian: [
    {
      judul: '1. Cakupan Lisensi Penggunaan',
      isi: [
        'Setiap lisensi MejaNota diberikan untuk penggunaan satu (1) entitas usaha.',
        'Lisensi bersifat pribadi untuk akun terdaftar dan tidak boleh dijual ulang, dipindahtangankan, atau dibagikan kepada pihak lain tanpa izin tertulis dari Esefha Labs.',
      ],
    },
    {
      judul: '2. Akun Gratis (Lokal 1 HP/Tablet)',
      isi: [
        'Setiap pengguna yang masuk dengan akun Google langsung mendapatkan Akun Gratis tanpa biaya bulanan maupun tahunan selama aplikasi PWA MejaNota tersedia.',
        'Akun Gratis hanya dapat diakses melalui aplikasi PWA di HP atau Tablet dengan penyimpanan lokal mandiri, tanpa sinkronisasi cloud, tanpa akun staff, dan menampilkan watermark "disupport oleh mejanota.web.id" pada struk.',
      ],
    },
    {
      judul: '3. Akun Reguler dan Akun Bisnis (Tahunan)',
      isi: [
        'Akun Reguler (Rp99.500/tahun) aktif selama 12 bulan untuk aplikasi PWA HP & Tablet (tidak termasuk akses browser web/desktop). Mencakup sinkronisasi cloud otomatis, hingga 1 akun staff dengan PIN, hapus watermark struk, serta custom nama dan logo toko.',
        'Akun Bisnis (Rp349.000/tahun) aktif selama 12 bulan dengan akses penuh browser web dan PWA Desktop maupun mobile/tablet, sinkronisasi cloud otomatis, hingga 9 akun staff dengan PIN, dashboard monitoring owner, serta custom header dan background logo Login Page.',
        'Apabila masa berlaku Akun Reguler atau Akun Bisnis berakhir tanpa diperpanjang, akun otomatis kembali ke Akun Gratis (tetap dapat bertransaksi lancar di HP/Tablet). Database di cloud dan akun staff tidak dihapus/hilang, hanya tidak dapat diakses sementara hingga paket diperpanjang.',
      ],
    },
    {
      judul: '4. Kebijakan Pengembalian Dana (Refund)',
      isi: [
        'Pengguna berhak mengajukan pengembalian dana penuh dalam waktu maksimal 7 hari kalender sejak tanggal pembelian apabila aplikasi terbukti tidak dapat digunakan sebagaimana mestinya setelah mendapat bantuan teknis dari tim kami.',
      ],
    },
    {
      judul: '5. Tanggung Jawab Pengguna',
      isi: [
        'Pengguna bertanggung jawab melakukan backup data secara berkala untuk mencegah kehilangan data usaha.',
        'Pengguna bertanggung jawab atas keakuratan pengisian harga, stok, diskon, perhitungan kas, serta kepatuhan pelaporan pajak dan pembukuan usaha sesuai peraturan yang berlaku.',
      ],
    },
    {
      judul: '6. Batasan Tanggung Jawab',
      isi: [
        'Aplikasi disediakan sebagaimana adanya ("as is") tanpa jaminan bebas dari gangguan jaringan, kesalahan perangkat pengguna, atau gangguan layanan pihak ketiga.',
        'Esefha Labs tidak bertanggung jawab atas kerugian tidak langsung, kehilangan keuntungan usaha, atau kehilangan data yang timbul akibat kelalaian pengguna tidak melakukan backup.',
      ],
    },
    {
      judul: '7. Pencabutan Lisensi',
      isi: [
        'Esefha Labs berhak menonaktifkan atau mencabut lisensi apabila ditemukan penyalahgunaan layanan, pelanggaran hak cipta, kecurangan sistem, atau pembatalan pembayaran (chargeback).',
        'Pencabutan lisensi akan dilakukan dengan pemberitahuan terlebih dahulu kepada pengguna melalui kontak akun yang terdaftar.',
      ],
    },
    {
      judul: '8. Hukum yang Berlaku',
      isi: [
        'Ketentuan Layanan ini diatur dan ditafsirkan berdasarkan hukum yang berlaku di Negara Kesatuan Republik Indonesia.',
        `Pertanyaan atau kendala terkait ketentuan ini dapat disampaikan kepada ${PENYEDIA_LAYANAN} melalui WhatsApp ${WHATSAPP_BISNIS} atau email ${EMAIL_BISNIS}.`,
      ],
    },
  ],
};

export function saveLegalConsent(): StoredLegalConsent | null {
  if (typeof window === 'undefined') return null;
  const record: StoredLegalConsent = {
    version: VERSI_DOKUMEN_HUKUM,
    acceptedAt: Date.now(),
    acceptedAtIso: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(LEGAL_CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
  return record;
}

export function getLegalConsent(): StoredLegalConsent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEGAL_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLegalConsent>;
    if (
      typeof parsed.version !== 'string' ||
      typeof parsed.acceptedAt !== 'number' ||
      !Number.isFinite(parsed.acceptedAt)
    ) {
      return null;
    }
    return {
      version: parsed.version,
      acceptedAt: parsed.acceptedAt,
      acceptedAtIso:
        typeof parsed.acceptedAtIso === 'string'
          ? parsed.acceptedAtIso
          : new Date(parsed.acceptedAt).toISOString(),
    };
  } catch {
    return null;
  }
}
