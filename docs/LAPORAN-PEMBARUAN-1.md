# LAPORAN PEMBARUAN 1 — PERUBAHAN, TAMPILAN, SINKRONISASI, ID, DAN PENYIMPANAN LOKAL (MejaNota / `kasir-esefha`)

Dokumen ini adalah bagian pertama dari laporan pembaruan kondisi proyek **MejaNota** (nama teknis internal: `kasir-esefha`) sejak laporan dasar `docs/LAPORAN-1-FITUR.md`, `docs/LAPORAN-2-DATA-DAN-RULES.md`, dan `docs/LAPORAN-3-BACKEND-DAN-KONFIGURASI.md`. Ditulis dalam bahasa sederhana untuk pemilik usaha non-programmer **tanpa mengubah kode aplikasi apa pun**.

> Catatan kejujuran: Ruang kerja ini tidak memiliki folder `.git`, sehingga urutan perubahan disusun berdasarkan perbandingan langsung dengan laporan dasar, laporan pembaruan sebelumnya, serta riwayat permintaan yang tercatat di sesi ini. Jika asal permintaan suatu perubahan tidak tercatat dengan jelas, ditulis **tidak yakin**.

---

## 1. Daftar Perubahan Sejak Laporan Dasar (Terbaru ke Terlama)

### 1.1. Penyegaran Pesan Gangguan Koneksi & Headline Utama Halaman Awal
- **Apa yang berubah:**
  - Headline utama (hero) di halaman awal diubah menjadi **"Satu Meja untuk Semua Nota"** (`src/components/PwaLandingGate.tsx` baris 588). Teks kecil di atas headline (*eyebrow*) tidak diubah.
  - Klaim pemasaran **"100% offline selamanya"**, **"Lancar Tanpa Internet"**, serta istilah **"sinyal drop" / "Wi-Fi mati" / "sinyal hilang"** dihapus dari pesan utama dan diganti dengan penekanan yang lebih tepat: **"Aman Saat Gangguan Koneksi"** dan **"saat koneksi internet terputus atau tidak stabil"** (`src/components/PwaLandingGate.tsx` baris 67, `src/config/lisensi.ts`, `src/config/hukum.ts`, `src/components/PwaLoginPage.tsx`, `src/components/LicensePage.tsx`, `src/components/WebAccountPortalPage.tsx`, `src/components/SettingsPage.tsx`, `src/components/HelpPage.tsx`, `src/App.tsx`, dan `index.html`). Konteksnya menegaskan aplikasi tetap butuh internet untuk pembaruan aplikasi dan sinkronisasi cloud.
  - Catatan sisa teks kecil yang ditemukan saat audit kode: di `src/components/SettingsPage.tsx` baris 2813 masih ada label `'Akun Gratis (Offline)'`, di `src/components/LicensePage.tsx` baris 371 dan `src/components/SettingsPage.tsx` baris 1121 masih tertulis `'Kamu sedang offline...'`, serta di `src/config/lisensi.ts` baris 163–164 masih memakai kata `(offline)` dan `(offline-ready)` di bagian Tanya Jawab.
- **Alasan:** Pemilik tidak ingin menonjolkan kesan "tidak perlu internet selamanya", karena pengguna tetap membutuhkan internet untuk menerima pembaruan aplikasi. Pemilik ingin konteksnya fokus pada ketangguhan saat koneksi internet terputus.
- **Berkas dan fungsi yang mengerjakan:** `src/components/PwaLandingGate.tsx`, `src/config/lisensi.ts` (`PAKET_GRATIS`, `PAKET_DASAR`, `PAKET_TAHUNAN`, `LANDING_FAQ`), `src/config/hukum.ts`, `src/components/PwaLoginPage.tsx`, `src/components/LicensePage.tsx`, `src/components/WebAccountPortalPage.tsx`, `src/components/SettingsPage.tsx`, `src/components/HelpPage.tsx`, `src/App.tsx`, `index.html`.
- **Siapa yang meminta:** **Pemilik** (meminta perubahan konteks gangguan koneksi, memilih redaksi Pilihan 1, dan meminta penggantian headline menjadi "Satu Meja untuk Semua Nota").

### 1.2. Skema Pilihan Langganan Bulanan vs Tahunan, Anjuran QRIS, & Penyesuaian Backend Mayar
- **Apa yang berubah:**
  - Ditambahkan pilihan siklus tagihan **`bulanan`** dan **`tahunan`** (`BillingCycle = 'bulanan' | 'tahunan'`) pada konfigurasi harga dan tampilan pilihan paket:
    - **Paket Reguler:** `Rp15.000/bulan` (30 hari, kode `regular_monthly`) atau `Rp99.500/tahun` (~Rp8.300/bln, Hemat 45%, 365 hari, kode `regular_annual`).
    - **Paket Bisnis:** `Rp45.000/bulan` (30 hari, kode `business_monthly`) atau `Rp349.000/tahun` (~Rp29.000/bln, Hemat 35%, 365 hari, kode `business_annual`).
  - Ditambahkan tombol pengalih (**toggle**) Bulanan/Tahunan di halaman awal dan halaman lisensi, serta pesan teks bahwa **pembayaran bulanan disarankan memakai QRIS** dan biaya admin pembayaran (jika ada) mengikuti metode yang dipilih saat checkout (`src/components/PwaLandingGate.tsx` baris 902, `src/components/LicensePage.tsx` baris 798).
  - Backend Cloudflare Worker (`worker/index.ts`) diperbarui agar menerima kode paket `regular_monthly`, `regular_annual`, `business_monthly`, dan `business_annual` (di samping alias lama `regular` dan `business`), menentukan `isRegularPlan = spec.tier === 'reguler'`, dan menghitung perpanjangan masa aktif memakai parameter `durationDays` (`computeNextBusinessExpiryIso(existingExpiryIso, nowMs, spec.durationDays ?? 365)` — 30 hari untuk bulanan, 365 hari untuk tahunan).
  - Saklar pembayaran otomatis `MAYAR_CHECKOUT_ENABLED` di `src/config/lisensi.ts` baris 10 masih **`false`** karena akun Mayar pemilik masih menunggu proses verifikasi untuk membuat API key.
  - Perlu diketahui: mekanisme langganan saat ini berbentuk **tagihan sekali bayar per periode** (30 hari atau 365 hari), **belum** perpanjangan otomatis (*auto-debit* berulang).
- **Alasan:** Strategi memikat pengguna baru dengan harga masuk bulanan yang ringan sambil menjaga margin lewat anjuran QRIS / biaya admin ditanggung pembeli.
- **Berkas dan fungsi yang mengerjakan:** `src/config/lisensi.ts` (`BillingCycle`, `HARGA_REGULER_BULANAN`, `HARGA_REGULER_TAHUNAN`, `HARGA_BISNIS_BULANAN`, `HARGA_BISNIS_TAHUNAN`, `buildWhatsAppOrderUrl`), `src/components/PwaLandingGate.tsx`, `src/components/LicensePage.tsx`, `src/components/WebAccountPortalPage.tsx`, `src/utils/paymentApi.ts` (`CheckoutPlanCode`), `worker/index.ts` (`PRICING`, `computeNextBusinessExpiryIso`, handler `/api/checkout` & `/api/webhook/mayar`).
- **Siapa yang meminta:** **Pemilik** (mengusulkan menonjolkan biaya bulanan, sempat mengusulkan Rp10rb/Rp35rb lalu memutuskan melewati usulan itu dan memakai skema harga Rp15rb/Rp45rb dari engineer serta menyetujui anjuran QRIS / biaya admin).

### 1.3. Model Paket 3 Tingkat (`gratis` / `reguler` / `bisnis`), Maks. 2 Perangkat Akun Reguler, & Kategori Jenis Usaha
- **Apa yang berubah:**
  - Skema akun kini resmi **3 tingkat** (`AccountTier = 'gratis' | 'reguler' | 'bisnis'`), menggantikan model lama trial/lifetime:
    - **Akun Gratis (`gratis`):** Rp0, lokal di 1 HP/Tablet (`FREE_LOCAL_UID = 'free_local'`), tanpa cloud, tanpa staff, struk memakai watermark.
    - **Akun Reguler (`reguler`):** **berlangganan cloud** (`regular_expires_at`), **maksimal 2 perangkat aktif** (1 perangkat utama + 1 perangkat kedua lewat `secondaryDeviceId`, `secondaryDeviceLabel`, `secondaryBoundAt`), **maksimal 1 akun staff**, tanpa watermark, khusus PWA HP & Tablet (bukan desktop/web). Ganti perangkat dibatasi jeda **30 hari** (`REGULAR_TRANSFER_COOLDOWN_MS`).
    - **Akun Bisnis (`bisnis`):** akses penuh Browser Web & Desktop, cloud, **maksimal 9 akun staff**, dashboard monitoring, dan full branding.
  - Di `firestore.rules`, akses subkoleksi toko (`store/profile`, `owner_security/config`, `staff`, `products`, `transactions`, `suppliers`, `stock_movements`) kini menggunakan fungsi baru `hasCloudAccess(userId)` sehingga **Akun Reguler aktif** juga dapat membaca/menulis data cloud miliknya.
  - Ditambahkan pilihan **Jenis Usaha** (`umum`, `bengkel`, `apotek`, `fnb`, `lainnya`) saat onboarding dan pengaturan profil, disimpan ke `store/profile` (`jenisUsaha`) dan `users/{uid}` (`business_type`).
- **Alasan:** Memisahkan dengan tegas batas fasilitas antara pengguna gratis lokal, UMKM kecil (Reguler dengan 1 kasir & cloud), dan usaha berkembang (Bisnis dengan web/desktop & hingga 9 staff), sekaligus mencatat segmen usaha pengguna.
- **Berkas dan fungsi yang mengerjakan:** `src/config/lisensi.ts` (`MAX_REGULAR_STAFF`, `MAX_REGULAR_DEVICES`, `MAX_BUSINESS_STAFF`, `normalizeAccountTier`), `src/config/jenisUsaha.ts` (`BUSINESS_TYPE_OPTIONS`, `BUSINESS_TYPE_LABELS`, `normalizeBusinessType`, `isValidBusinessType`), `src/components/OnboardingModal.tsx`, `src/db/indexedDb.ts` (`FREE_LOCAL_UID`), `src/db/firebaseSync.ts` (`syncBusinessTypeToUserDoc`, `REGULAR_TRANSFER_COOLDOWN_MS`), `src/components/DeviceBindingModal.tsx`, `firestore.rules` (`isRegularActiveData`, `isRegularActive`, `hasCloudAccess`, `isRegularBindingAllowed`, `isValidDeviceBinding`).
- **Siapa yang meminta:** **tidak yakin** atas rincian tanggal dan pemicu masing-masing (sudah ada di kode sebelum pemotongan riwayat sesi ini).

### 1.4. Pengiriman Ulang Otomatis Data Gagal Upload & Diagnosa Masalah Sinkronisasi
- **Apa yang berubah:**
  - Data yang gagal terkirim ke cloud kini dijadwalkan **kirim ulang otomatis** dengan jeda naik bertahap (`1 menit` → `5 menit` → `15 menit` → `1 jam` → `3 jam`, maks. `5` kali percobaan otomatis).
  - Sebelum mengirim nota ke cloud, isi nota divalidasi lokal (`validateTransactionPayloadForCloud`), sehingga kendala langsung diberi label kode (`DT-KOSONG`, `DT-BANYAK`, `DT-INVALID`, `CR-IZIN`, `UP-IZIN`, `RD-IZIN`, `DL-IZIN`, `SY-IZIN`).
  - Saat ada versi build baru (`__MEJANOTA_BUILD_ID__`), atau status akun berubah menjadi paket cloud aktif, atau pengguna login kembali, antrean yang tertunda otomatis dicoba ulang (`requeueSyncIssuesOnAppUpdateIfNeeded`, `requeueAllSyncIssueAlerts`).
  - Ditambahkan peringatan saat menekan **Keluar Akun** ketika masih ada data belum terkirim (`showSignOutPendingModal`) serta kartu diagnosa di **Pengaturan → Akun & Cloud**.
- **Alasan:** Pemilik mengeluhkan nota gagal kirim yang harus dicoba ulang manual terus-menerus.
- **Berkas dan fungsi yang mengerjakan:** `src/db/firebaseSync.ts` (`SYNC_ISSUE_RETRY_BACKOFF_MS`, `isAutoRetryableSyncIssue`, `recordSyncIssueAlert`, `requeueAllSyncIssueAlerts`, `requeueEligibleSyncIssueAlerts`, `requeueSyncIssuesOnAppUpdateIfNeeded`, `getNextSyncIssueRetryAt`, `validateTransactionPayloadForCloud`, `buildSyncIssueDiagnostic`, `flushPendingCloudChanges`), `src/App.tsx` (penjadwal `syncRetryNonce` & `showSignOutPendingModal`), `src/components/SettingsPage.tsx`.
- **Siapa yang meminta:** **Pemilik** (mengeluhkan gagal upload manual berulang), dengan rincian mekanisme jeda dan diagnosa sebagai usulan engineer yang disetujui.

### 1.5. Perbaikan Bentrok Nomor Nota, Insight ke Dalam Laporan, Kasir Mengambang Desktop, & Mode Demo di RAM
- **Apa yang berubah:**
  - Format ID transaksi diganti menjadi `MN<YYMMDD>-<kode-perangkat-2-karakter>-<urut-3-digit>-<4-acak>` dengan pemeriksaan bentrok ulang maksimal 5 kali (`MAX_TRANSACTION_ID_ATTEMPTS = 5`) dan pencegahan duplikasi klik ganda (`isSameTransactionPayload`). Di cloud, transaksi dengan ID sama tapi isi berbeda tidak ditimpa otomatis melainkan masuk ke `txReviewAlerts`.
  - Menu **Insight** disatukan ke dalam tab **Laporan** (`LaporanPage.tsx`: `Ringkasan`, `Riwayat`, `Insight`) agar navigasi bawah HP kembali rapi **5 kolom** dengan tombol bulat **Kasir** tepat di tengah.
  - Ditambahkan **tombol mengambang Kasir** di pojok kanan bawah layar desktop (`>= 1024px`) lengkap dengan ringkasan keranjang aktif (`kasirCartSummary`).
  - **Mode Demo** dipindah sepenuhnya ke memori sementara (**RAM**, `demoMemoryDb` & `demoMemoryReceiptSettings`) serta membersihkan sisa IndexedDB demo lama (`deleteLegacyDemoIndexedDb`).
- **Alasan:** Pemilik melaporkan transaksi bentrok/hilang dan posisi tombol Kasir mobile bergeser setelah tab Insight ditambahkan.
- **Berkas dan fungsi yang mengerjakan:** `src/db/indexedDb.ts` (`createTransactionId`, `getOrCreateDeviceNotaCode`, `createTransaction`, `isSameTransactionPayload`, `demoMemoryDb`, `deleteLegacyDemoIndexedDb`), `src/db/firebaseSync.ts` (`upsertTransactionDoc`, `isSameCloudTransaction`, `recordTransactionReviewAlert`), `src/components/LaporanPage.tsx`, `src/App.tsx` (`visibleNavItems`, `isFloatingKasirVisible`, `hasBlockingOverlay`, `isFormInputFocused`), `src/utils/receiptSettings.ts`.
- **Siapa yang meminta:** **Pemilik** (melaporkan kendala transaksi, posisi tombol Kasir, dan memilih Opsi 1), dengan solusi teknis ID, tombol mengambang desktop, dan Demo di RAM sebagai usulan engineer.

### 1.6. Pengelompokan Menu Pengaturan, Sidebar Desktop, & Tabel Virtual Produk/Riwayat
- **Apa yang berubah:** Halaman **Pengaturan** dikelompokkan menjadi 6 grup menu (`Operasional Harian`, `Profil & Struk Toko`, `Tampilan Aplikasi`, `Akun & Tim`, `Data & Keamanan`, `Informasi`). Ditambahkan sidebar kiri yang bisa diciutkan (`isSidebarCollapsed`, layar `>= 1024px`), pilihan **Tata letak** (`Otomatis` / `Seluler` / `Desktop`), dan tabel virtual berkolom lengkap di `ProductsPage` dan `HistoryPage`.
- **Alasan:** Merapikan daftar Pengaturan dan membuat ribuan data produk/riwayat nyaman dikelola di layar besar.
- **Berkas dan fungsi yang mengerjakan:** `src/components/SettingsPage.tsx`, `src/utils/deviceIdentity.ts` (`isDesktopPlatform`, `resolveIsDesktopView`, `loadLayoutModePreference`, `saveLayoutModePreference`), `src/App.tsx`, `src/components/ProductsPage.tsx`, `src/components/HistoryPage.tsx`.
- **Siapa yang meminta:** Sebagian terkonfirmasi **pemilik** (pengelompokan Pengaturan); untuk sidebar dan tabel virtual desktop **tidak yakin** karena dibuat sebelum riwayat sesi ini.

### 1.7. Penataan Menu Stok & Supplier (Opsi B)
- **Apa yang berubah:** Kelima sub-menu **Stok & Supplier** (`Barang Masuk`, `Barang Keluar`, `Opname`, `Riwayat Mutasi`, `Supplier`) muncul sebagai 5 baris langsung di **Pengaturan → Operasional Harian**, dengan tetap memiliki switcher tab di dalam `StockSupplierPage.tsx`.
- **Alasan:** Mempercepat akses operasional harian dari Pengaturan, Beranda, dan Insight.
- **Berkas dan fungsi yang mengerjakan:** `src/components/SettingsPage.tsx`, `src/components/StockSupplierPage.tsx`, `src/App.tsx` (`handleOpenStockView`).
- **Siapa yang meminta:** **Pemilik** (menyetujui Opsi B).

### 1.8. Insight Bisnis, Biaya Operasional Bulanan (Opex), Laba Bersih, & Ekspor CSV
- **Apa yang berubah:** Halaman **Insight Bisnis** (khusus Akun Bisnis non-staff: Radar Stok Cerdas, Pelanggan Setia, Jam & Hari Ramai, Performa Kasir), perhitungan **Biaya Operasional Bulanan / Opex** untuk perkiraan laba bersih, analisa produk tidak laku, dan ekspor laporan ke **CSV**.
- **Alasan:** Membantu pemilik usaha memantau kesehatan toko lebih dalam dari sekadar omzet.
- **Berkas dan fungsi yang mengerjakan:** `src/pages/InsightPage.tsx`, `src/utils/insightBisnis.ts`, `src/utils/insight.ts`, `src/utils/opexAndExport.ts`, `src/utils/laba.ts`, `src/components/ReportsPage.tsx`, `src/components/SettingsPage.tsx`.
- **Siapa yang meminta:** **tidak yakin**.

### 1.9. Penguatan Keamanan PIN 6 Digit, `owner_security`, Lockout PIN Staff, & Efisiensi Sinkronisasi/Bundel
- **Apa yang berubah:**
  - PIN Owner dan Staff baru wajib **6 digit angka** (`isValidNewOwnerPinFormat`, `generateRandomPin(length = 6)`). PIN 4–5 digit lama tetap diterima sambil menganjurkan peningkatan (`shouldUpgradeOwnerPin`).
  - Lockout bertahap **5 → 15 → 60 menit** setelah 5 kali salah berlaku untuk PIN Owner, Kode Pemulihan, **maupun PIN Staff**.
  - Sinkronisasi cloud hash+salt PIN Owner & Kode Pemulihan (`users/{uid}/owner_security/config`) + reset darurat Admin (`resetOwnerSecurityAsAdmin`).
  - Efisiensi sinkronisasi delta (`syncDeltaWithCloud`), patch produk per field (`pendingProductPatches`), delta stok atomik (`applyProductStockDeltaDoc` dengan `increment`), tarikan awal transaksi/mutasi dibatasi **90 hari**, penghitung perkiraan baca Firestore khusus Admin (`todayFirestoreReads`), pemecahan chunk build di `vite.config.ts`, font diganti ke Archivo & Space Grotesk.
  - Catatan: Fungsi `testConnection()` di `src/firebase.ts` baris 45–61 saat ini **aktif kembali** dan otomatis berjalan satu kali saat aplikasi dibuka ketika online (melakukan 1 baca dokumen `test/connection`).
- **Alasan:** Menutup celah PIN staff tanpa batas salah, menjaga keamanan PIN lintas perangkat, menghemat kuota baca Firestore, dan mempercepat muat PWA.
- **Berkas dan fungsi yang mengerjakan:** `src/utils/ownerSecurity.ts`, `src/utils/pinCrypto.ts`, `src/components/OwnerSecuritySection.tsx`, `src/components/PwaLoginPage.tsx`, `src/components/AdminPage.tsx`, `src/db/firebaseSync.ts`, `src/firebase.ts`, `vite.config.ts`, `src/main.tsx`.
- **Siapa yang meminta:** **tidak yakin** atas rincian tiap bagian (dibuat sebelum potongan riwayat terbaru).

---

## 2. Fitur Baru, Dihapus, Diganti Nama, atau Dipindahkan

### Fitur Baru
- Pilihan siklus tagihan **Bulanan vs Tahunan** + anjuran QRIS untuk bulanan (`PwaLandingGate.tsx`, `LicensePage.tsx`, `worker/index.ts`).
- Model **3 tingkat paket** (`gratis` / `reguler` / `bisnis`) termasuk **cloud + maks. 2 perangkat + 1 staff** untuk Akun Reguler.
- Pilihan **Jenis Usaha** (`umum`, `bengkel`, `apotek`, `fnb`, `lainnya`) pada onboarding dan profil toko.
- Pengiriman ulang otomatis berjadwal (`1m → 5m → 15m → 1j → 3j`) + kartu diagnosa di Pengaturan + modal peringatan data belum terkirim saat keluar akun.
- Halaman **Insight Bisnis**, **Opex / Laba Bersih**, **Produk Tidak Laku**, dan **Ekspor CSV**.
- **Lockout PIN Staff** 5 → 15 → 60 menit dan sinkronisasi cloud `owner_security/config` + reset PIN darurat oleh Admin.
- **Sidebar Desktop** (`>= 1024px`), **Tombol Kasir Mengambang Desktop**, **Tabel Virtual Desktop** di Produk dan Riwayat, serta pilihan **Tata letak**.
- Peringatan konflik nota (`txReviewAlerts`) dan stok cloud minus (`stockReviewAlerts`).
- Cek koneksi awal `testConnection()` kembali aktif satu kali saat start (`src/firebase.ts`).

### Fitur Dihapus
- Penyimpanan permanen Mode Demo di IndexedDB (`kasir_esefha_db_demo`) dihapus, digantikan RAM sementara dan pembersih `deleteLegacyDemoIndexedDb()`.
- Pemakaian font aktif `@fontsource/barlow`, `@fontsource/barlow-semi-condensed`, dan `@fontsource/plus-jakarta-sans` dilepas dari `src/main.tsx` (walau paketnya masih tercatat di `package.json`).
- Klaim pemasaran "100% offline selamanya" / "Lancar Tanpa Internet" / "sinyal drop" dari halaman awal, lisensi, dan bantuan.

### Fitur Diganti Nama / Diubah Format
- Headline halaman awal diubah menjadi **"Satu Meja untuk Semua Nota"**; judul keunggulan koneksi diubah menjadi **"Aman Saat Gangguan Koneksi"**.
- Model paket lama (`trial` / `lifetime`) diganti menjadi **`gratis` / `reguler` / `bisnis`**.
- Menu Laporan dibagi menjadi **`Ringkasan`**, **`Riwayat`**, dan **`Insight`** (Akun Bisnis non-staff).
- Format ID transaksi berubah dari `MN<DDMM>-<urut>-<2-acak>` menjadi `MN<YYMMDD>-<kode-perangkat-2-karakter>-<urut-3-digit>-<4-acak>`.
- Syarat panjang PIN baru (Owner & Staff) naik dari 4–6 digit menjadi **6 digit**.

### Fitur Dipindahkan
- **Pengaturan:** dipecah menjadi 6 kelompok sub-menu (`activeSection`).
- **Stok & Supplier:** diposisikan sebagai 5 entri langsung di **Pengaturan → Operasional Harian** (selain tab internal di `StockSupplierPage.tsx`).
- **Insight Bisnis:** dipindahkan dari tab bawah utama masuk ke dalam tab **Laporan** (`LaporanPage.tsx`).

---

## 3. Tampilan, Tata Letak, dan Lokasi Simpan Pengaturan

### Aturan Penentu Tampilan Desktop dan Seluler
1. **Gerbang izin platform (`isDesktopPlatform()` di `src/utils/deviceIdentity.ts` baris 38–75):**
   - Dianggap **Seluler/Tablet** bila User-Agent cocok dengan perangkat mobile/tablet, iPadOS multi-touch (`macintosh` dengan `maxTouchPoints > 1`), `userAgentData.mobile === true`, atau Linux dengan pointer sentuh tanpa pointer presisi.
   - Dianggap **Desktop** untuk Windows, macOS biasa, ChromeOS, atau Linux dengan pointer presisi.
   - Browser non-PWA dikunci ke `PwaLandingGate` **kecuali** sudah masuk Google dengan **Akun Bisnis aktif** atau **Admin** (`canUseBrowserWeb` di `src/App.tsx` baris 2352).
2. **Breakpoint navigasi (`min-[1024px]` di `src/App.tsx`):**
   - `< 1024 px`: **Navigasi Bawah 5 kolom** (`Beranda`, `Produk`, tombol bulat tengah `Kasir`, `Laporan`, `Pengaturan`).
   - `>= 1024 px`: **Sidebar kiri** yang bisa diciutkan (`240px` / `76px`, status disimpan di `kasir_esefha_sidebar_collapsed_v1`).
3. **Preferensi tata letak daftar/tabel (`resolveIsDesktopView()` di `src/utils/deviceIdentity.ts` baris 109–113, `src/App.tsx` baris 2259):**
   - Membaca `layoutMode` (`'otomatis' | 'seluler' | 'desktop'`). Bila `'otomatis'`, mengikuti hasil `isDesktopPlatform()`.

### Tombol Kasir Mengambang
- **Seluler (`< 1024px`):** tombol bulat di posisi **tengah (kolom ke-3 dari 5)** navigasi bawah.
- **Desktop (`>= 1024px`, `src/App.tsx` baris 2287–2292 & 3139–3169):** tombol mengambang di pojok kanan bawah. Tampil bila aplikasi sudah dimuat, tidak sedang di tab Kasir, bukan kombinasi `isDesktopView && activeTab === 'beranda'`, tidak ada overlay/modal (`!hasBlockingOverlay`), dan tidak sedang mengetik di kolom input (`!isFormInputFocused`). Menampilkan jumlah item & total keranjang saat terisi (`kasirCartSummary`).

### Tabel Produk dan Riwayat
- **Produk (`src/components/ProductsPage.tsx`):** pada `isDesktopView === true`, tampil sebagai tabel virtual berkolom lengkap (`role="table"`) dengan urut per kolom, centang massal (non-staff), stok/lencana menipis, harga modal (Owner), harga jual, untung, dan aksi. Pada `false`, tampil sebagai daftar kartu ringkas tervirtualisasi.
- **Riwayat (`src/components/HistoryPage.tsx`):** pada `isDesktopView === true`, tampil sebagai tabel virtual berkolom lengkap (Nomor Nota, Waktu, Ringkasan Item, Kasir untuk akses penuh, Metode Bayar, Total, Status, Aksi). Pada `false`, tampil sebagai daftar kartu ringkas tervirtualisasi.

### Pengaturan Disimpan di Perangkat vs Cloud

| Pengaturan | Di Perangkat | Di Cloud (Firestore) | Berkas Utama |
|---|---|---|---|
| Profil Toko, Logo, Background Login, Header Banner, Tema Warna, Tata Letak Kasir, **Jenis Usaha** (`jenisUsaha` / `business_type`) | Ya (`IndexedDB` `settings` + cache login; Mode Demo hanya di RAM) | Ya, untuk **Akun Bisnis aktif, Reguler aktif, & Admin** (`hasCloudAccess`) di `users/{uid}/store/profile` (`business_type` juga di `users/{uid}`) | `src/db/indexedDb.ts`, `src/db/firebaseSync.ts`, `src/config/jenisUsaha.ts` |
| Gaya Tampilan, Mode Warna, Ukuran Huruf | Ya (`localStorage`); `displayStyle` ikut di backup JSON | Tidak | `src/utils/displayPreferences.ts` |
| Tata Letak Produk/Riwayat (`otomatis`/`seluler`/`desktop`) | Ya (`localStorage`: `kasir_esefha_layout_mode_v1`) | Tidak | `src/utils/deviceIdentity.ts` |
| Status Sidebar Desktop | Ya (`localStorage`: `kasir_esefha_sidebar_collapsed_v1`) | Tidak | `src/App.tsx` |
| Pengaturan Struk Cetak | Ya (`localStorage`: `kasir_esefha_receipt_settings_v1`; Demo di RAM; ikut backup JSON) | Tidak | `src/utils/receiptSettings.ts`, `src/utils/backup.ts` |
| Biaya Operasional Bulanan (Opex) | Ya (`localStorage`: `mn_opex_<UID>`) | Tidak | `src/utils/opexAndExport.ts` |
| Hash+Salt PIN Owner & Kode Pemulihan | Ya (`localStorage` per UID) | Ya (`hasCloudAccess`) di `users/{uid}/owner_security/config` | `src/utils/ownerSecurity.ts`, `src/db/firebaseSync.ts` |
| Mode Perangkat Kasir (`0`/`1`) | Ya (`localStorage`: `kasir_esefha_cashier_device_mode_v1_<UID>`) | Tidak | `src/utils/ownerSecurity.ts` |
| Ikatan Perangkat Akun Reguler (**maks. 2 perangkat**) | Cache lokal + ID perangkat (`kasir_esefha_device_id_v1`) | Ya di `users/{uid}/device_binding/reguler` | `src/utils/deviceIdentity.ts`, `src/db/firebaseSync.ts` |

---

## 4. Cara Kerja Sinkronisasi Delta Terbaru

Semua logika ada di `src/db/firebaseSync.ts` dan penjadwalan di `src/App.tsx` (baris 1657–1745).

### Jadwal Penarikan Delta
- **Saat aktif** (interaksi < 10 menit terakhir): setiap **2 menit** (`ACTIVE_INTERVAL_MS = 120_000`).
- **Saat diam 10–30 menit** (`IDLE_SLOW_AFTER_MS`): melambat menjadi setiap **5 menit**.
- **Saat diam >= 30 menit** (`IDLE_STOP_AFTER_MS`): **berhenti otomatis** sampai ada interaksi baru.
- **Saat tab tersembunyi / perangkat offline:** timer berhenti dan berjalan lagi ketika kembali aktif/online.
- **Pengaman antar-tab & jarak minimal:** kunci tab `kasir_esefha_delta_lock_v1_<UID>` (`DELTA_LOCK_TTL_MS = 15 detik`) dan jeda minimal otomatis `DELTA_MIN_AUTO_GAP_MS = 5 detik`.

### Pemicu Sinkronisasi
1. Otomatis saat masuk / muat awal (`syncAllWithCloud` jika belum pernah sinkron, selain itu `syncDeltaWithCloud`).
2. Otomatis tiap perubahan data lokal (`processLocalChangeForCloud`).
3. Otomatis saat kembali `online` atau tab aktif lagi (`visibilitychange`).
4. Otomatis saat jadwal kirim ulang antrean gagal (`syncRetryNonce`) tercapai.
5. Manual lewat tombol **Sinkronkan Sekarang** / **Segarkan**.

### Pembacaan (Read) Firestore saat `syncDeltaWithCloud()`
1. Mengirim antrean keluar lebih dulu (`flushPendingCloudChanges`).
2. **Produk:** hanya dokumen dengan `clientUpdatedAt > (lastDeltaAt - 2 menit)` (`DELTA_OVERLAP_MS = 2 menit`).
3. **Transaksi:** hanya dokumen dengan `updatedAt` server lebih baru dari stempel terakhir (`lastTxServerUpdatedAt - 2 detik`), atau transaksi hari ini bila belum ada stempel (`listTransactionsDelta`).
4. **Staff:** hanya dokumen dengan `clientUpdatedAt > (lastStaffDeltaAt - 2 menit)` (`listCloudStaffDelta`), atau tarik penuh bila `staff_count` di cloud berbeda dari cache lokal.
5. **Profil Toko & Dokumen Akun:** maksimal dicek setiap **5 menit** (`PROFILE_STAFF_CHECK_INTERVAL_MS = 300_000`), atau langsung saat pemulihan koneksi / manual.
- Sinkronisasi penuh awal default menarik transaksi & mutasi **90 hari terakhir** (`FULL_SYNC_TX_LOOKBACK_DAYS = 90`).

### Penanganan Konflik Harga, Stok, dan Nota
- **Harga & data produk:** perubahan dikirim per field (`pendingProductPatches`, `buildProductDiffPatch`) agar ubah nama di HP tidak menimpa stok dari perangkat lain. Saat menarik delta, produk lokal yang masih kotor/belum terkirim dilindungi. Perubahan `hargaJual` dari cloud yang lebih baru diterapkan dan dilaporkan.
- **Stok:** penjualan/batal/mutasi mengirim **selisih (delta)** lewat transaksi Firestore atomik (`applyProductStockDeltaDoc` dengan `increment`). Bila stok cloud akan menjadi negatif, dibulatkan menjadi `0` dan dicatat ke `stockReviewAlerts`.
- **Nota transaksi:** jika ID sama namun isinya berbeda (`!isSameCloudTransaction`), tidak ditimpa otomatis melainkan masuk ke daftar periksa `txReviewAlerts`. Perubahan status yang diizinkan hanya `selesai` → `dibatalkan`.

### Hal yang Masih Belum Ditangani Sinkronisasi
1. **Penghapusan produk & supplier saat delta sync:** belum ada catatan penghapusan (*tombstone*). Produk/supplier yang dihapus di Perangkat A tetap ada di Perangkat B hingga sinkron penuh, dan berisiko terunggah ulang.
2. **`supplier` dan `stock_movements`** tidak ditarik di delta otomatis 2 menit (hanya saat `syncAllWithCloud()`).
3. **`shifts`, `customers`, `opex`, pengaturan tampilan, dan pengaturan struk** masih tersimpan lokal saja (belum disinkronkan ke Firestore).

---

## 5. ID Transaksi & Status Perbaikan Bentrok ID

- **Format sekarang (`createTransactionId` di `src/db/indexedDb.ts` baris 827):**
  ```text
  MN<YYMMDD>-<KODE_PERANGKAT>-<URUTAN_3_DIGIT>-<ACAK_4_KARAKTER>
  ```
  - `<KODE_PERANGKAT>`: 2 karakter unik per perangkat (`kasir_esefha_device_nota_code_v1`).
  - `<URUTAN_3_DIGIT>`: nomor urut harian per akun (`kasir_esefha_tx_seq_v1_<UID>`).
  - `<ACAK_4_KARAKTER>`: 4 karakter acak tanpa huruf/angka rawan tertukar.
- **Apakah perbaikan bentrok ID sudah diterapkan?** **Sudah diterapkan.** `createTransaction()` mencoba hingga `MAX_TRANSACTION_ID_ATTEMPTS = 5` kali (baris 599, 1029–1042, 1374–1384): bila ID sudah ada dan isinya identik (`isSameTransactionPayload`), dianggap klik ganda yang aman; bila isinya berbeda, otomatis membuat ID baru. Di sisi cloud, konflik ID dengan isi berbeda tidak ditimpa otomatis (`txReviewAlerts`).

---

## 6. Pengaturan Penyimpanan Lokal Baru (Sejak `LAPORAN-2`)

### Tabel IndexedDB
- **`DB_VERSION` tetap `5`** dengan **7 tabel** (`settings`, `products`, `transactions`, `suppliers`, `stock_movements`, `shifts`, `customers`). Tidak ada tabel baru.
- **Mode Demo** tidak lagi memakai IndexedDB `kasir_esefha_db_demo` (pindah ke RAM `demoMemoryDb` + `deleteLegacyDemoIndexedDb()`).

### Kunci `localStorage` Baru (atau Diperluas Sejak `LAPORAN-2`)

| Kunci `localStorage` | Berkas | Fungsi |
|---|---|---|
| `kasir_esefha_active_uid` *(diperluas)* | `src/App.tsx`, `src/db/indexedDb.ts` | Kini juga dapat menyimpan `free_local` (`FREE_LOCAL_UID`) untuk Akun Gratis lokal. |
| `kasir_esefha_account_tier_v1` | `src/db/firebaseSync.ts` | Cache tingkat paket (`gratis` / `reguler` / `bisnis`). |
| `kasir_esefha_regular_expires_at_v1` | `src/db/firebaseSync.ts` | Cache masa berlaku Akun Reguler. |
| `kasir_esefha_business_expires_at_v1` | `src/db/firebaseSync.ts` | Cache masa berlaku Akun Bisnis. |
| `kasir_esefha_is_developer_v1` | `src/db/firebaseSync.ts` | Cache status akun Admin/Developer. |
| `kasir_esefha_tier_owner_uid_v1` | `src/db/firebaseSync.ts` | Mengikat cache status paket ke UID pemiliknya. |
| `kasir_esefha_legal_consent_v1` | `src/config/hukum.ts` | Penanda pengguna sudah menyetujui syarat & privasi. |
| `kasir_esefha_pending_order_v1` | `src/utils/paymentApi.ts`, `src/db/firebaseSync.ts` | Menyimpan sementara `orderId` checkout Mayar yang sedang menunggu verifikasi. |
| `kasir_esefha_tx_seq_v1_<UID>` | `src/db/indexedDb.ts` | Tanggal & nomor urut nota harian terakhir per akun. |
| `kasir_esefha_device_nota_code_v1` | `src/db/indexedDb.ts` | Kode unik 2 karakter perangkat untuk ID nota. |
| `kasir_esefha_cloud_delta_sync_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu delta produk terakhir. |
| `kasir_esefha_cloud_staff_delta_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu delta staff terakhir. |
| `kasir_esefha_cloud_profile_check_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel cek terakhir profil toko & `staff_count` (maks. tiap 5 menit). |
| `kasir_esefha_cloud_tx_delta_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel `updatedAt` server transaksi terbaru. |
| `kasir_esefha_delta_lock_v1_<UID>` | `src/db/firebaseSync.ts` | Kunci antar-tab (TTL 15 detik) agar delta tidak dobel. |
| `kasir_esefha_firestore_reads_v1_<UID>` | `src/db/firebaseSync.ts` | Perkiraan baca Firestore harian (hanya tampil untuk Admin). |
| `kasir_esefha_stock_review_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Peringatan stok cloud menyentuh `0`. |
| `kasir_esefha_tx_review_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Daftar nota konflik yang menunggu pemeriksaan. |
| `kasir_esefha_sync_issue_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Daftar data gagal sinkron, kode diagnosa, dan jadwal coba ulang. |
| `kasir_esefha_sync_issue_build_v1_<UID>` | `src/db/firebaseSync.ts` | ID build aplikasi untuk memicu antre ulang otomatis setelah update. |
| `kasir_esefha_device_id_v1` | `src/utils/deviceIdentity.ts` | ID unik perangkat untuk pengikatan Akun Reguler. |
| `kasir_esefha_reg_binding_ok_v1_<UID>` | `src/utils/deviceIdentity.ts` | Cache bahwa perangkat lolos cek ikatan Akun Reguler saat koneksi terputus. |
| `kasir_esefha_layout_mode_v1` | `src/utils/deviceIdentity.ts` | Pilihan tata letak Produk/Riwayat (`otomatis` / `seluler` / `desktop`). |
| `kasir_esefha_staff_pin_attempts_v1_<UID>_<username>` | `src/utils/ownerSecurity.ts` | Penghitung salah, level kunci, dan waktu buka kunci PIN masing-masing staff. |
| `kasir_esefha_owner_security_dirty_v1_<UID>` | `src/utils/ownerSecurity.ts` | Penanda PIN/Kode Pemulihan lokal perlu dikirim ulang ke cloud. |
| `kasir_esefha_allow_pin_setup_v1_<UID>` | `src/utils/ownerSecurity.ts` | Izin sementara buat PIN Owner baru setelah reset darurat Admin. |
| `kasir_esefha_staff_cache_at_v1_<UID>` | `src/utils/staffAndBranding.ts` | Waktu terakhir daftar staff diperbarui dari cloud. |
| `kasir_esefha_sidebar_collapsed_v1` | `src/App.tsx` | Pilihan apakah sidebar kiri desktop diciutkan (`'1'`) atau lebar (`'0'`). |
| `kasir_esefha_session_entered_v1` | `src/App.tsx` | Penanda sesi masuk aktif di browser ini. |
| `mn_opex_<UID>` / `mn_opex_demo` | `src/utils/opexAndExport.ts` | Biaya Operasional Bulanan (sewa, listrik, gaji, transport, lain). |
