# LAPORAN PEMBARUAN 1 — PERUBAHAN, TAMPILAN, SINKRONISASI, ID, DAN PENYIMPANAN LOKAL (MejaNota / `kasir-esefha`)

Dokumen ini adalah bagian pertama dari laporan pembaruan kondisi proyek **MejaNota** (nama teknis internal: `kasir-esefha`) sejak laporan dasar `docs/LAPORAN-1-FITUR.md`, `docs/LAPORAN-2-DATA-DAN-RULES.md`, dan `docs/LAPORAN-3-BACKEND-DAN-KONFIGURASI.md`. Ditulis dalam bahasa sederhana untuk pemilik usaha non-programmer tanpa mengubah kode aplikasi apa pun.

> Catatan kejujuran: Lingkungan kerja ini tidak memiliki repositori `.git`, sehingga urutan perubahan di bawah disusun berdasarkan perbandingan langsung dengan ketiga laporan dasar serta riwayat permintaan yang tercatat di sesi ini. Jika asal permintaan suatu fitur tidak tercatat di riwayat percakapan yang tersedia, ditulis **tidak yakin**.

---

## 1. Daftar Perubahan Sejak Laporan Dasar (Terbaru ke Terlama)

### 1.1. Pengiriman Ulang Otomatis Data Gagal Upload & Diagnosa Masalah Sinkronisasi
- **Apa yang berubah:**
  - Data (terutama nota penjualan, produk, stok, supplier, dan riwayat mutasi) yang sempat gagal terkirim ke cloud kini **tidak lagi menunggu klik manual setiap saat**. Aplikasi menyimpan jadwal coba ulang otomatis dengan jeda naik bertahap (`1 menit` → `5 menit` → `15 menit` → `1 jam` → `3 jam`, maksimal `5` kali percobaan otomatis).
  - Sebelum mengirim nota ke Firestore, aplikasi kini memvalidasi isi nota terlebih dahulu secara lokal (`validateTransactionPayloadForCloud`), sehingga nota yang tidak memenuhi aturan cloud langsung diberi label diagnosa yang jelas (`DT-KOSONG`, `DT-BANYAK`, `DT-INVALID`, `CR-IZIN`, `UP-IZIN`, `RD-IZIN`, `DL-IZIN`, `SY-IZIN`).
  - Saat aplikasi diperbarui dengan versi build baru (`__MEJANOTA_BUILD_ID__`), atau saat akun berpindah menjadi Bisnis aktif, atau saat pengguna masuk kembali, antrean yang sempat dikarantina otomatis diantrekan ulang (`requeueSyncIssuesOnAppUpdateIfNeeded`, `requeueAllSyncIssueAlerts`).
  - Pengguna juga langsung diperingatkan bila menekan **Keluar Akun** ketika masih ada data yang belum terkirim ke cloud (`showSignOutPendingModal`).
  - Di **Pengaturan → Akun & Cloud**, muncul kartu daftar data yang belum terkirim lengkap dengan rincian nota, jadwal kirim ulang otomatis berikutnya, tombol **Coba Kirim Ulang**, **Salin Info**, dan **Tutup**.
- **Alasan:** Pemilik mengeluhkan nota yang gagal dikirim berulang kali dan menganggap pengiriman ulang manual di setiap kegagalan terlalu merepotkan untuk pengguna akun Bisnis.
- **Berkas dan fungsi yang mengerjakan:**
  - `src/db/firebaseSync.ts`: `SYNC_ISSUE_RETRY_BACKOFF_MS`, `isAutoRetryableSyncIssue()`, `recordSyncIssueAlert()`, `requeueAllSyncIssueAlerts()`, `requeueEligibleSyncIssueAlerts()`, `requeueSyncIssuesOnAppUpdateIfNeeded()`, `getNextSyncIssueRetryAt()`, `validateTransactionPayloadForCloud()`, `buildSyncIssueDiagnostic()`, `flushPendingCloudChanges()`.
  - `src/App.tsx`: efek penjadwal timer `syncRetryNonce`, pemulihan koneksi `online`, dan modal konfirmasi keluar `showSignOutPendingModal` di `handleGoogleSignOut()`.
  - `src/components/SettingsPage.tsx`: tampilan daftar `syncIssueAlerts` dan `txReviewAlerts` di bagian `akun`.
- **Siapa yang meminta:** **Pemilik** (mengeluhkan kendala gagal upload dan mengusulkan agar pengiriman ulang tidak selalu manual), dengan **rincian mekanisme jeda & diagnosa sebagai usulan engineer** yang telah disetujui pemilik.

### 1.2. Perbaikan Bentrok Nomor Nota & Penyatuan Tab Insight ke Laporan + Tombol Kasir Mengambang Desktop
- **Apa yang berubah:**
  - **Perbaikan nomor nota bentrok/tertimpa:** Sebelumnya format nomor nota (`MN<DDMM>-<seq>-<2 huruf/angka>`) mudah bentrok antarperangkat karena memakai urutan harian lokal yang sama dan akhiran pendek. Sekarang format nota diubah memakai tanggal `YYMMDD`, kode perangkat 2 karakter unik per perangkat, urutan 3 digit, dan 4 karakter acak, ditambah pemeriksaan ulang otomatis maksimal 5 kali (`MAX_TRANSACTION_ID_ATTEMPTS = 5`) jika ID sudah ada di database lokal (dan pencegahan duplikasi klik ganda lewat `isSameTransactionPayload`). Selain itu, saat sinkronisasi menemukan isi nota berbeda antara perangkat dan cloud (`!isSameCloudTransaction`), transaksi **tidak** ditimpa otomatis melainkan dicatat ke daftar pemeriksaan (`txReviewAlerts`).
  - **Perbaikan posisi tombol Kasir di HP:** Tab bawah di HP dikembalikan rapi menjadi **5 menu utama** (`Beranda`, `Produk`, `Kasir`, `Laporan`, `Pengaturan`) sehingga tombol bulat **Kasir** kembali tepat di tengah. Menu **Insight** dipindahkan masuk ke dalam halaman **Laporan** sebagai sub-tab ke-3 (`Ringkasan`, `Riwayat`, `Insight`), khusus Akun Bisnis non-staff.
  - **Tombol mengambang Kasir di Desktop:** Ditambahkan tombol mengambang **Kasir** di pojok kanan bawah layar desktop (`>= 1024px`) yang menampilkan ringkasan isi keranjang aktif (`kasirCartSummary`), dan otomatis sembunyi saat sedang di tab Kasir, saat di Beranda mode tampilan desktop, saat ada popup/modal terbuka, atau saat mengetik di kolom input.
  - **Mode Demo dipindah ke memori sementara (RAM):** Mode Demo tidak lagi menulis ke database IndexedDB perangkat (`kasir_esefha_db_demo`) melainkan murni di RAM (`demoMemoryDb`) sehingga otomatis bersih saat halaman dimuat ulang, dan secara aktif menghapus sisa database demo lama (`deleteLegacyDemoIndexedDb`).
- **Alasan:** Pemilik mengirim tangkapan layar transaksi yang gagal kirim berulang dan hilang setelah pembaruan, serta mengeluhkan posisi tombol Kasir mobile menjadi jelek setelah tab Insight ditambahkan. Pemilik meminta audit menyeluruh dan memilih Opsi 1 (Insight masuk ke Laporan + Kasir kembali di tengah).
- **Berkas dan fungsi yang mengerjakan:**
  - `src/db/indexedDb.ts`: `createTransactionId()`, `getOrCreateDeviceNotaCode()`, `createTransaction()`, `isSameTransactionPayload()`, `demoMemoryDb`, `deleteLegacyDemoIndexedDb()`.
  - `src/db/firebaseSync.ts`: `upsertTransactionDoc()`, `isSameCloudTransaction()`, `recordTransactionReviewAlert()`.
  - `src/components/LaporanPage.tsx`: sub-tab `Ringkasan` / `Riwayat` / `Insight` (`LaporanSubTab`).
  - `src/App.tsx`: navigasi bawah 5 kolom (`visibleNavItems`), tombol mengambang `isFloatingKasirVisible`, pelacakan `hasDomOverlayOpen` & `isFormInputFocused`.
  - `src/utils/receiptSettings.ts`: penyimpanan pengaturan struk Mode Demo di RAM (`demoMemoryReceiptSettings`).
- **Siapa yang meminta:** **Pemilik** (melaporkan kendala transaksi, posisi tombol Kasir, memilih Opsi 1, dan meminta audit menyeluruh serta perbaikan/mitigasi), dengan **solusi teknis perbaikan ID, tombol mengambang desktop, dan pemindahan Mode Demo ke RAM sebagai usulan engineer**.

### 1.3. Pengelompokan Menu Pengaturan, Sidebar Desktop, & Tabel Virtual Produk/Riwayat
- **Apa yang berubah:**
  - **Pengaturan dikelompokkan:** Halaman **Pengaturan** tidak lagi berupa daftar panjang ke bawah, melainkan terbagi menjadi 6 grup menu (`Operasional Harian`, `Profil & Struk Toko`, `Tampilan Aplikasi`, `Akun & Tim`, `Data & Keamanan`, `Informasi`) yang membuka sub-halaman masing-masing.
  - **Tampilan Desktop & Preferensi Tata Letak:** Ditambahkan sidebar kiri yang bisa diciutkan/dilebarkan (`isSidebarCollapsed`, lebar `240px` / `76px`) pada layar lebar `>= 1024px`. Ditambahkan juga pilihan **Tata letak** (`Otomatis`, `Seluler`, `Desktop`) di **Pengaturan → Gaya Tampilan** untuk mengatur tampilan daftar pada halaman **Produk** dan **Riwayat**.
  - **Tabel Virtual untuk Produk & Riwayat:** Pada tampilan Desktop, daftar **Produk** (`ProductsPage`) dan **Riwayat** (`HistoryPage`) berubah menjadi tabel sejajar berkolom lengkap (`role="table"`) dengan pengurutan per kolom, navigasi keyboard, serta dukungan virtualisasi baris (agar ribuan data tetap ringan).
- **Alasan:** Pemilik sempat melakukan push & deploy pengelompokan pengaturan (tercatat di permintaan ke-2) agar menu pengaturan lebih rapi di HP maupun desktop dan pengelolaan ribuan data lebih nyaman di layar besar.
- **Berkas dan fungsi yang mengerjakan:**
  - `src/components/SettingsPage.tsx`: `activeSection`, `activeSectionTitleMap`, `renderMenuRow()`.
  - `src/utils/deviceIdentity.ts`: `isDesktopPlatform()`, `resolveIsDesktopView()`, `loadLayoutModePreference()`, `saveLayoutModePreference()`.
  - `src/App.tsx`: sidebar `<aside>`, `isSidebarCollapsed`, `layoutMode`.
  - `src/components/ProductsPage.tsx`: tampilan tabel virtual desktop (`isDesktopView`).
  - `src/components/HistoryPage.tsx`: tampilan tabel virtual desktop (`isDesktopView`).
- **Siapa yang meminta:** Sebagian terkonfirmasi **diminta/diterapkan pemilik** ("pengelompokan di pengaturan"); untuk tanggal awal pembuatan sidebar dan tabel desktop **tidak yakin** karena terjadi sebelum riwayat sesi ini dimulai.

### 1.4. Penataan Menu Stok & Supplier (Opsi B)
- **Apa yang berubah:**
  - Kelima fitur **Stok & Supplier** (`Barang Masuk`, `Barang Keluar`, `Opname`, `Riwayat Mutasi`, `Supplier`) dibuka sebagai 5 baris terpisah yang mudah ditemukan langsung di bawah **Pengaturan → Operasional Harian** (`setActiveStockView`), serta bisa dituju langsung dari **Beranda** (tautan stok menipis) dan **Insight** (tombol restok).
  - Di dalam halaman `StockSupplierPage.tsx`, pengguna juga masih memiliki switcher tab di bagian atas (`Masuk`, `Keluar`, `Opname`, `Mutasi`, `Supplier`) untuk berpindah cepat tanpa harus kembali ke Pengaturan.
- **Alasan:** Pemilik menyetujui **Opsi B** untuk penataan gaya Stok & Supplier agar setiap operasional harian mudah dijangkau langsung dari Pengaturan.
- **Berkas dan fungsi yang mengerjakan:**
  - `src/components/SettingsPage.tsx`: baris menu `stock_in`, `stock_out`, `stock_opname`, `stock_mutasi`, `stock_supplier` dan state `activeStockView`.
  - `src/components/StockSupplierPage.tsx`: `StockSupplierView`, `initialView`, `VIEW_META`, `VIEW_ORDER`.
  - `src/App.tsx`: `handleOpenStockView()`, `stockViewRequest`.
- **Siapa yang meminta:** **Pemilik** (menyetujui Opsi B dari pilihan yang ditawarkan engineer).

### 1.5. Insight Bisnis, Biaya Operasional Bulanan (Opex), Laba Bersih, & Ekspor Laporan CSV
- **Apa yang berubah:**
  - Ditambahkan halaman **Insight Bisnis** (`InsightPage.tsx`, khusus Akun Bisnis non-staff) dengan 4 analisa: **Radar Stok Cerdas** (estimasi habis berdasar kecepatan jual 30 hari), **Pelanggan Setia** (plus tombol kirim promo WhatsApp), **Jam & Hari Ramai** (peta panas/heatmap), dan **Performa Kasir**.
  - Ditambahkan kalkulasi **Biaya Operasional Bulanan / Opex** (`Sewa`, `Listrik`, `Gaji`, `Transport`, `Lain-lain`) yang dipakai menghitung **Perkiraan Laba Bersih** (`hitungLabaBersih`) dan **Pengeluaran Lain** di halaman Laporan, **Ekspor CSV** (`downloadLaporanCsv`), serta analisa produk kurang laku (`hitungProdukTidakLaku`).
- **Alasan:** Membantu pemilik Akun Bisnis membaca kesehatan toko lebih dalam selain sekadar omzet kotor.
- **Berkas dan fungsi yang mengerjakan:**
  - `src/pages/InsightPage.tsx`, `src/utils/insightBisnis.ts`, `src/utils/insight.ts`, `src/utils/opexAndExport.ts`, `src/utils/laba.ts`.
  - `src/components/ReportsPage.tsx`, `src/components/SettingsPage.tsx` (bagian `operasional`).
- **Siapa yang meminta:** **tidak yakin** (berkas dibuat sebelum pemotongan riwayat percakapan terakhir).

### 1.6. Penguatan Keamanan PIN 6 Digit, Sinkronisasi Cloud `owner_security`, Lockout PIN Staff, Penguncian Perangkat Reguler, & Efisiensi Sinkronisasi/Bundel
- **Apa yang berubah:**
  - **PIN Owner & Staff wajib 6 digit untuk PIN baru:** Format PIN baru kini harus 6 digit angka (`isValidNewOwnerPinFormat`, `generateRandomPin(length = 6)`). PIN 4–5 digit lama tetap diterima saat login sambil memunculkan anjuran tingkatkan ke 6 digit (`shouldUpgradeOwnerPin`).
  - **Lockout naik bertahap (5 → 15 → 60 menit):** Setelah 5 kali salah memasukkan PIN Owner, Kode Pemulihan, maupun **PIN Staff**, akses dikunci sementara selama 5 menit, lalu 15 menit, lalu 60 menit (`LOCKOUT_DURATIONS_MS`, `kasir_esefha_staff_pin_attempts_v1_<UID>_<username>`). Sebelumnya PIN Staff belum punya lockout sama sekali.
  - **Sinkronisasi Cloud `owner_security` & Reset Darurat Admin:** PIN Owner dan Kode Pemulihan kini ikut disinkronkan dalam bentuk hash + salt ke `users/{uid}/owner_security/config` (`syncOwnerSecurityWithCloud`), dan Admin dapat melakukan reset darurat (`resetOwnerSecurityAsAdmin` di `AdminPage.tsx`) yang membuka izin buat PIN baru (`allowPinSetup`).
  - **Kunci 1 Perangkat Akun Reguler:** Penegakan aturan 1 perangkat HP/Tablet untuk **Akun Reguler** memakai `users/{uid}/device_binding/reguler` (`checkRegularDeviceBinding`, `transferRegularDeviceBinding`, `DeviceBindingModal.tsx`) dengan masa jeda pindah perangkat **30 hari** (`REGULAR_TRANSFER_COOLDOWN_MS`).
  - **Efisiensi Sinkronisasi Delta & Pemecahan Bundel Build:**
    - Menambahkan `syncDeltaWithCloud()` (penarikan delta berkala hemat kuota), pengumpulan patch perubahan produk per field (`pendingProductPatches`), pengurangan/penambahan stok atomik (`applyProductStockDeltaDoc` pakai transaksi Firestore + `increment` + peringatan stok minus `stockReviewAlerts`), pembatasan tarikan awal transaksi/mutasi **90 hari terakhir** (`FULL_SYNC_TX_LOOKBACK_DAYS = 90` + tombol muat transaksi lebih lama `loadOlderTransactionsFromCloud`), serta penghitung perkiraan baca Firestore lokal untuk Admin (`todayFirestoreReads`).
    - Font diubah ke `@fontsource/archivo` & `@fontsource/space-grotesk` (`src/main.tsx`), bundel dipecah (`vendor-firebase`, `vendor-react`, `vendor-icons` di `vite.config.ts`), dan aset gambar besar di `public/assets/brand/` & `public/assets/aistudio/` dikeluarkan dari daftar pra-simpan offline PWA (`globIgnores`).
    - Catatan khusus: Fungsi `testConnection()` di `src/firebase.ts` (yang sempat dihapus di `LAPORAN-1`) saat ini **ada kembali** di `src/firebase.ts` baris 31–48 dan otomatis berjalan satu kali saat aplikasi dimuat ketika online.
- **Alasan:** Menutup celah keamanan PIN staff tanpa batas salah, menghindari kehilangan PIN Owner saat browser dibersihkan, menegakkan batas 1 perangkat Akun Reguler, menghemat biaya baca Firestore, dan mempercepat muat aplikasi di HP.
- **Berkas dan fungsi yang mengerjakan:**
  - `src/utils/ownerSecurity.ts`, `src/utils/pinCrypto.ts`, `src/components/OwnerSecuritySection.tsx`, `src/components/PwaLoginPage.tsx`, `src/components/AdminPage.tsx`.
  - `src/utils/deviceIdentity.ts`, `src/components/DeviceBindingModal.tsx`.
  - `src/db/firebaseSync.ts`, `src/firebase.ts`, `vite.config.ts`, `src/main.tsx`, `firestore.rules`.
- **Siapa yang meminta:** **tidak yakin** atas pemicu masing-masing (bagian-bagian ini sudah tersusun di kode sebelum riwayat permintaan terbaru, sebagian menjawab temuan kelemahan dari `LAPORAN-2` dan `LAPORAN-3`).

---

## 2. Ringkasan Fitur Baru, Dihapus, Diganti Nama, atau Dipindahkan

### Fitur Baru
- Pengiriman ulang otomatis berjadwal untuk antrean gagal sinkron (`1m → 5m → 15m → 1j → 3j`) + kartu diagnosa di Pengaturan + modal peringatan data belum terkirim saat keluar akun.
- Halaman **Insight Bisnis** (4 sub-fitur: Radar Stok Cerdas, Pelanggan Setia, Jam & Hari Ramai, Performa Kasir) di `src/pages/InsightPage.tsx` dan `src/utils/insightBisnis.ts`.
- **Biaya Operasional Bulanan (Opex)**, **Laba Bersih**, **Pengeluaran Lain**, **Produk Tidak Laku**, dan **Ekspor CSV** (`src/utils/opexAndExport.ts`, `src/utils/insight.ts`, `src/utils/laba.ts`).
- **Penguncian 1 Perangkat Akun Reguler** beserta batas pindah perangkat 30 hari (`DeviceBindingModal.tsx`, `deviceIdentity.ts`, `firebaseSync.ts`, `firestore.rules`).
- **Lockout PIN Staff** bertahap 5 → 15 → 60 menit (`ownerSecurity.ts`, `PwaLoginPage.tsx`).
- **Sinkronisasi cloud PIN Owner & Kode Pemulihan** (`users/{uid}/owner_security/config`) + tombol **Reset PIN Owner Darurat** di `AdminPage.tsx`.
- **Sidebar Desktop** (`min-[1024px]`) yang dapat diciutkan (`isSidebarCollapsed`), **Tombol Kasir Mengambang Desktop**, serta **Tabel Virtual Desktop** di Produk dan Riwayat.
- Pilihan **Tata letak** (`Otomatis` / `Seluler` / `Desktop`) di Pengaturan → Gaya Tampilan.
- Peringatan perbedaan isi nota (`txReviewAlerts`) dan peringatan stok cloud minus (`stockReviewAlerts`).
- Cek koneksi awal `testConnection()` kembali aktif satu kali saat start di `src/firebase.ts`.

### Fitur Dihapus
- Penyimpanan permanen Mode Demo di IndexedDB (`kasir_esefha_db_demo`) dihapus; kini digantikan RAM sementara dan pembersih `deleteLegacyDemoIndexedDb()`.
- Pembuatan bundel font aktif dari `@fontsource/barlow`, `@fontsource/barlow-semi-condensed`, dan `@fontsource/plus-jakarta-sans` dilepas dari `src/main.tsx` (diganti Archivo & Space Grotesk, walau paketnya masih tercatat di `package.json`).
- Paket backend lokal yang tidak dipakai PWA (`express`, `@google/genai`, `dotenv`, `tsx`) dihapus dari `package.json`.

### Fitur Diganti Nama / Diubah Format
- Menu **Laporan Penjualan** kini dibagi di dalam `LaporanPage.tsx` dengan label **`Ringkasan`**, **`Riwayat`**, dan **`Insight`** (saat Akun Bisnis non-staff aktif), atau **`Ringkasan Laporan`** dan **`Riwayat Transaksi`** (non-Bisnis / staff).
- Format ID transaksi berubah dari `MN<DDMM>-<urut>-<2-acak>` menjadi `MN<YYMMDD>-<kode-perangkat-2-karakter>-<urut-3-digit>-<4-acak>`.
- Syarat panjang PIN baru (Owner & Staff) ditingkatkan dari 4–6 digit menjadi **6 digit**.

### Fitur Dipindahkan
- **Pengaturan:** Dari halaman vertikal panjang dipindah menjadi 6 kelompok sub-menu dengan tombol kembali (`activeSection`).
- **Stok & Supplier (5 sub-menu):** Ditempatkan sebagai 5 entri langsung di **Pengaturan → Operasional Harian** (selain tetap memiliki tab di dalam `StockSupplierPage.tsx`).
- **Insight Bisnis:** Sempat tampil sebagai tab bawah terpisah di navigasi utama (menyebabkan tombol Kasir mobile bergeser), lalu dipindahkan ke dalam tab **Laporan** (`LaporanPage.tsx`).

---

## 3. Kondisi Tampilan, Tata Letak, dan Lokasi Simpan Pengaturan

### Aturan Penentu Tampilan Desktop dan Seluler
Ada **tiga lapisan** penentu di kode:
1. **Gerbang izin platform (`isDesktopPlatform()` di `src/utils/deviceIdentity.ts` baris 38–75, dipakai di `src/App.tsx` & `src/components/PwaLoginPage.tsx`):**
   - Menganggap perangkat **Mobile/Tablet** jika User-Agent mengandung `android|iphone|ipod|ipad|iemobile|opera mini|mobile`, atau `macintosh` dengan `maxTouchPoints > 1` (iPadOS modern), atau `userAgentData.mobile === true`, atau Linux tanpa pointer presisi (`pointer: coarse` tanpa `any-pointer: fine`).
   - Menganggap **Desktop** jika Windows, macOS tanpa multi-touch, ChromeOS (`cros`), atau Linux dengan pointer presisi.
   - Efek: Browser non-PWA di platform mana pun dikunci hanya ke `PwaLandingGate` **kecuali** sudah login Google dengan **Akun Bisnis aktif** atau **Admin/Developer** (`canUseBrowserWeb` di `src/App.tsx` baris 2231). Di perangkat Desktop, login Google untuk Trial/Reguler juga diblokir (hanya Owner Bisnis, Admin, atau Mode Demo di PWA Desktop yang diizinkan).
2. **Breakpoint wadah navigasi (`min-[1024px]` di `src/App.tsx` baris 2302–2307 & 3066–3141):**
   - Layar **di bawah 1024 px**: menampilkan **Navigasi Bawah 5 kolom** (`Beranda`, `Produk`, tombol bulat tengah `Kasir`, `Laporan`, `Pengaturan`). Sidebar kiri disembunyikan.
   - Layar **1024 px ke atas**: navigasi bawah disembunyikan, digantikan **Sidebar kiri** (`w-[240px]` saat terbuka atau `w-[76px]` saat diciutkan; pilihan diciutkan disimpan lokal di `kasir_esefha_sidebar_collapsed_v1`).
3. **Mode tata letak daftar/tabel (`resolveIsDesktopView()` di `src/utils/deviceIdentity.ts` baris 109–113, `src/App.tsx` baris 2179):**
   - Membaca pilihan pengguna (`layoutMode`: `'otomatis' | 'seluler' | 'desktop'`).
   - Jika `'desktop'` → `isDesktopView = true`. Jika `'seluler'` → `isDesktopView = false`. Jika `'otomatis'` → mengikuti hasil `isDesktopPlatform()`.
   - Nilai `isDesktopView` menentukan lebar container (`max-w-[1280px]` saat desktop view vs `max-w-4xl`/`6xl`) serta mode render di `ProductsPage` dan `HistoryPage`.

### Tombol Kasir Mengambang
- **Di Layar Seluler (`< 1024px`, `src/App.tsx` baris 3075–3108):** Berbentuk tombol bulat menonjol (`54 x 54 px`, naik `-top-4`) yang selalu berada tepat di posisi **tengah (kolom ke-3 dari 5)** bilah navigasi bawah.
- **Di Layar Desktop (`>= 1024px`, `src/App.tsx` baris 2201–2206 & 3029–3064):** Berbentuk tombol mengambang persegi panjang di **pojok kanan bawah** (`fixed bottom-6 right-6`).
  - **Kapan tampil (`isFloatingKasirVisible`):** Aplikasi selesai dimuat (`isLoaded`), tidak sedang di tab `kasir`, bukan kombinasi `isDesktopView && activeTab === 'beranda'`, tidak ada modal/dialog/overlay terbuka (`!hasBlockingOverlay`), dan pengguna tidak sedang mengetik di `<input>`, `<textarea>`, `<select>`, atau `contentEditable` (`!isFormInputFocused`).
  - Menampilkan teks `Kasir` dan bila keranjang terisi (`kasirCartSummary.itemCount > 0`) ikut menampilkan jumlah item dan total Rupiah keranjang.

### Tabel Produk dan Riwayat
- **Produk (`src/components/ProductsPage.tsx` baris 807–1125):**
  - Saat `isDesktopView === true`: menampilkan **tabel virtual 8–9 kolom** (`role="table"`, `overflow-x-auto`) berisi centang pilih massal (jika non-staff), Nama/Kode, Kategori, Satuan, Stok (plus lencana menipis/habis), Harga Modal (jika Owner), Harga Jual, Estimasi Untung, dan Aksi (edit, favorit, hapus). Mendukung klik judul kolom untuk urutkan, klik baris dua kali untuk edit, dan navigasi keyboard.
  - Saat `isDesktopView === false`: menampilkan **daftar kartu/baris ringkas** khusus layar HP dengan virtualisasi gulir.
- **Riwayat (`src/components/HistoryPage.tsx` baris 580–811):**
  - Saat `isDesktopView === true`: menampilkan **tabel virtual 7–8 kolom** (`role="table"`) berisi Nomor Nota, Waktu, Ringkasan Item, Kasir (muncul jika `hasFullAccess`), Metode Bayar, Total, Status (`Selesai`/`Dibatalkan`), dan Aksi (buka struk / detail). Mendukung klik judul kolom untuk urutkan.
  - Saat `isDesktopView === false`: menampilkan **daftar kartu transaksi ringkas** dengan virtualisasi gulir.

### Pengaturan Disimpan di Perangkat vs Cloud

| Pengaturan | Disimpan di Perangkat | Disimpan di Cloud (Firestore) | Berkas Utama |
|---|---|---|---|
| Profil Toko (Nama, Alamat, WA), Logo, Background Login, Header Banner, Tema Warna (`themeId`), Tata Letak Kasir (`daftar`/`kotak`) | Ya (`IndexedDB` store `settings` + cache login `kasir_esefha_login_branding_v1` & `kasir_esefha_last_theme_id_v1`; Mode Demo hanya di RAM) | Ya, khusus **Akun Bisnis aktif / Admin** di `users/{uid}/store/profile` | `src/db/indexedDb.ts`, `src/db/firebaseSync.ts`, `src/utils/staffAndBranding.ts` |
| Gaya Tampilan (`ringkas`/`nyaman`/`besar`), Mode Warna (`terang`/`gelap`/`ikut`), Ukuran Huruf (`normal`/`besar`/`sangat_besar`) | Ya (`localStorage`); `displayStyle` ikut di backup JSON | Tidak | `src/utils/displayPreferences.ts` |
| Tata Letak Produk/Riwayat (`otomatis`/`seluler`/`desktop`) | Ya (`localStorage`: `kasir_esefha_layout_mode_v1`) | Tidak | `src/utils/deviceIdentity.ts` |
| Lebar/Ciuatnya Sidebar Desktop | Ya (`localStorage`: `kasir_esefha_sidebar_collapsed_v1`) | Tidak | `src/App.tsx` |
| Pengaturan Struk Cetak (logo, ukuran kertas 58/80mm, catatan footer, dll.) | Ya (`localStorage`: `kasir_esefha_receipt_settings_v1`; Mode Demo hanya di RAM; ikut di backup JSON) | Tidak | `src/utils/receiptSettings.ts`, `src/utils/backup.ts` |
| Biaya Operasional Bulanan (Opex) | Ya (`localStorage`: `mn_opex_<UID>` / `mn_opex_demo`) | Tidak | `src/utils/opexAndExport.ts`, `src/components/SettingsPage.tsx` |
| Keamanan Owner (Hash+Salt PIN Owner & Kode Pemulihan) | Ya (`localStorage` per UID) | Ya, khusus **Akun Bisnis aktif / Admin** di `users/{uid}/owner_security/config` | `src/utils/ownerSecurity.ts`, `src/db/firebaseSync.ts` |
| Mode Perangkat Kasir (`0`/`1`) | Ya (`localStorage`: `kasir_esefha_cashier_device_mode_v1_<UID>`) | Tidak | `src/utils/ownerSecurity.ts` |
| Ikatan 1 Perangkat Akun Reguler | Cache status di `localStorage` + ID perangkat (`kasir_esefha_device_id_v1`) | Ya, di `users/{uid}/device_binding/reguler` | `src/utils/deviceIdentity.ts`, `src/db/firebaseSync.ts` |

---

## 4. Cara Kerja Sinkronisasi Delta Terbaru

Semua logika berada di `src/db/firebaseSync.ts` (`syncDeltaWithCloud`, `flushPendingCloudChanges`, `listTransactionsDelta`, `applyProductStockDeltaDoc`) dan penjadwalan di `src/App.tsx` (baris 1546–1745).

### Jadwal Penarikan Delta (`src/App.tsx` baris 1617–1745)
- **Saat pengguna aktif** (interaksi dalam 10 menit terakhir): menarik delta setiap **2 menit** (`120.000 ms`).
- **Saat diam 10–30 menit**: melambat otomatis menjadi setiap **5 menit** (`300.000 ms`).
- **Saat diam 30 menit atau lebih**: **berhenti otomatis** sampai ada sentuhan, klik, atau tombol diketik (`pointerdown`, `click`, `keydown`, `touchstart`).
- **Saat tab tersembunyi atau perangkat offline**: timer dihentikan, lalu langsung menjalankan penarikan saat kembali online atau tab terlihat lagi (`visibilitychange`).
- **Pengaman antar-tab & jarak minimal:** Memakai kunci sementara `kasir_esefha_delta_lock_v1_<UID>` (TTL 15 detik) dan jeda otomatis minimal **5 detik** (`DELTA_MIN_AUTO_GAP_MS`) agar dua tab tidak menarik bersamaan.

### Pemicu Sinkronisasi
1. **Otomatis saat masuk / muat awal:** `syncAllWithCloud()` jika belum pernah sinkron (`getLastCloudSyncAt` null); atau `syncDeltaWithCloud()` jika sudah punya stempel sinkronisasi sebelumnya.
2. **Otomatis tiap perubahan lokal:** `processLocalChangeForCloud()` langsung mengirim antrean outbox saat kasir/admin menyimpan produk, transaksi, stok, supplier, mutasi, atau profil.
3. **Otomatis saat koneksi kembali `online` atau tab aktif lagi (`visibilitychange`):** mengirim antrean outbox + menarik delta (memaksa cek profil toko & `staff_count`).
4. **Jadwal ulang otomatis antrean gagal:** Timer `syncRetryNonce` membangunkan `flushPendingCloudChanges()` tepat saat `nextRetryAt` tercapai.
5. **Manual oleh pengguna:** Tombol **Sinkronkan Sekarang** atau **Segarkan** di Pengaturan / Beranda (`isManual: true`).

### Pembacaan (Read) Firestore yang Dilakukan saat `syncDeltaWithCloud()`
1. **Menguras antrean keluar dulu (`flushPendingCloudChanges`)** jika ada antrean tertunda atau item gagal yang waktunya dicoba ulang.
2. **Produk (`users/{uid}/products`):** Hanya membaca dokumen dengan `clientUpdatedAt > (lastDeltaAt - 2 menit)` (`listUserSubcollection`).
3. **Transaksi (`users/{uid}/transactions`):** Hanya membaca transaksi yang `updatedAt` server-nya lebih baru dari stempel terakhir (`lastTxServerUpdatedAt - 2 detik`), atau jika belum ada stempel, transaksi hari ini (`clientCreatedAt >= todayStartMs`) agar laba hari ini langsung cocok (`listTransactionsDelta`).
4. **Staff (`users/{uid}/staff`):** Jika belum pernah tarik delta staff, tarik semua staff; setelah itu hanya tarik yang `clientUpdatedAt > (lastStaffDeltaAt - 2 menit)`. Jika dicek bahwa `users/{uid}.staff_count` berbeda dari jumlah cache lokal, baru tarik ulang seluruh daftar staff untuk mendeteksi staff yang dihapus.
5. **Profil Toko (`users/{uid}/store/profile`) & Dokumen Akun (`users/{uid}`):** Maksimal dicek setiap **5 menit** (`PROFILE_STAFF_CHECK_INTERVAL_MS`), atau langsung saat pemulihan koneksi / pindah tab / tombol manual.
- **Catatan optimasi:** Sinkronisasi awal penuh (`syncAllWithCloud`) kini default hanya menarik transaksi & mutasi stok **90 hari terakhir** (`FULL_SYNC_TX_LOOKBACK_DAYS = 90`). Data lebih lama ditarik hanya jika pengguna menekan tombol muat riwayat lama (`loadOlderTransactionsFromCloud()`).

### Penanganan Konflik Harga, Stok, dan Nota
- **Konflik Harga & Data Produk:**
  - Saat mengirim dari lokal: perubahan field produk dicatat per kolom yang berubah saja (`pendingProductPatches`), lalu sebelum menulis dibandingkan ulang dengan data cloud (`buildProductDiffPatch`) sehingga mengubah nama di HP tidak menimpa stok yang baru diubah komputer.
  - Saat menarik dari cloud: produk lokal yang masih punya antrean belum terkirim (`dirtyProductIds`) **dilindungi** agar tidak tertimpa data lama dari cloud. Jika produk cloud `updatedAt`-nya lebih baru dan `hargaJual` berubah, harga baru diterapkan ke perangkat sambil melaporkan daftar perubahan harga ke banner/status UI (`priceChangedProducts`).
- **Konflik Stok:**
  - Penjualan, pembatalan, barang masuk/keluar/opname tidak mengirim angka stok bulat yang mudah saling menimpa, melainkan mengirim **selisih/delta stok** (`pendingProductStockDeltas`) yang dijalankan lewat **Firestore Transaction** (`applyProductStockDeltaDoc` dengan `increment(cleanDelta)`).
  - Jika pengurangan stok membuat stok cloud akan menjadi negatif (`resulting < 0`), stok cloud disimpan sebagai `0` (bukan error) dan dicatat peringatan ke pengguna (`recordStockReviewAlert` → `stockReviewAlerts`) untuk dicek ulang.
- **Konflik Nota Transaksi:**
  - Sebelum menimpa nota yang sudah ada di cloud, `upsertTransactionDoc` & `syncDeltaWithCloud` mengecek kesamaan isi (`isSameCloudTransaction`). Jika nomor nota sama tetapi waktu, total, metode bayar, atau itemnya berbeda, data tidak ditimpa otomatis melainkan dicatat ke `txReviewAlerts` agar pemilik memeriksa secara manual. Perubahan status yang diizinkan hanyalah `selesai` → `dibatalkan`.

### Apa yang Masih Belum Ditangani oleh Sinkronisasi
1. **Penghapusan produk & supplier saat delta sync (`syncDeltaWithCloud`):** Penarikan delta setiap 2 menit hanya membaca dokumen yang masih ada dan berubah (`clientUpdatedAt > cutoff`), **tidak** memiliki mekanisme catatan penghapusan (*tombstone*). Akibatnya, jika Perangkat A menghapus produk atau supplier, Perangkat B masih tetap menyimpannya sampai ada sinkronisasi penuh / reset, atau bahkan saat `syncAllWithCloud` berikutnya perangkat B berisiko mengunggah ulang produk/supplier yang tidak ada di cloud (`!cloudRaw` → `productsToUpload` / `suppliersToUpload`).
2. **Data `supplier` dan `stock_movements` tidak ditarik di `syncDeltaWithCloud()`:** Keduanya disinkronkan saat `syncAllWithCloud()` (buka awal / tombol **Sinkronkan Sekarang**), bukan pada penarikan delta otomatis 2 menit.
3. **Data `shifts`, `customers`, relasi nota (`customerId`, `customerName`, `shiftId`), dan `opex`:** Semuanya **masih tersimpan lokal di perangkat saja** dan belum disinkronkan ke Firestore maupun didukung oleh `firestore.rules`.
4. **Pengaturan tampilan lokal & struk:** `displayStyle`, `colorMode`, `fontSize`, `layoutMode`, `receiptSettings`, dan `isCashierDeviceMode` tidak ikut disinkronkan lewat cloud.

---

## 5. Format ID Transaksi Saat Ini & Status Perbaikan Bentrok ID

- **Format ID Transaksi Sekarang (`createTransactionId` di `src/db/indexedDb.ts` baris 808–818):**
  ```text
  MN<YYMMDD>-<KODE_PERANGKAT>-<URUTAN_3_DIGIT>-<ACAK_4_KARAKTER>
  ```
  - Contoh ilustrasi: `MN261222-4K-001-9H7P`
  - Rincian bagian:
    - `MN` + `YYMMDD`: Tanggal lokal 2 digit tahun, bulan, tanggal.
    - `<KODE_PERANGKAT>`: Kode unik **2 karakter** alfanumerik aman (tanpa `0`, `1`, `I`, `O`) per perangkat yang disimpan di `kasir_esefha_device_nota_code_v1` (`getOrCreateDeviceNotaCode`).
    - `<URUTAN_3_DIGIT>`: Nomor urut harian per akun (misal `001`, `002`) yang dihitung dari `kasir_esefha_tx_seq_v1_<UID>` (dan dapat dihitung ulang dari daftar transaksi lewat `recalculateDailySeqFromTransactions`).
    - `<ACAK_4_KARAKTER>`: 4 karakter acak dari `SAFE_NOTA_ALPHABET` (`generateSafeNotaSuffix(4)`).
- **Apakah perbaikan bentrok ID sudah diterapkan?**
  **Sudah diterapkan.** Di dalam `createTransaction()` (`src/db/indexedDb.ts` baris 1008–1031 untuk Demo dan transaksi IndexedDB di baris berikutnya), aplikasi mencoba maksimal `MAX_TRANSACTION_ID_ATTEMPTS = 5` kali:
  1. Jika ID kandidat belum ada di database lokal → dipakai.
  2. Jika ID sudah ada pada percobaan pertama **dan** isinya identik (`isSameTransactionPayload`: waktu, item, total, metode bayar, staf, pelanggan, shift sama) → dianggap klik ganda/ulangan yang aman dan mengembalikan nota tersebut.
  3. Jika ID sudah ada **dan** isinya berbeda (bentrok) → otomatis membuat ID baru dengan `createTransactionId()` hingga 5 kali sebelum menolak jika tetap bentrok.
  4. Selain itu di cloud (`firebaseSync.ts`), nota dengan ID sama tapi isi berbeda tidak saling menimpa (`txReviewAlerts`).

---

## 6. Daftar Semua Pengaturan Penyimpanan Lokal Baru (Sejak `LAPORAN-2`)

### Tabel IndexedDB & Perubahan Mode Demo
- **Jumlah dan nama tabel IndexedDB tetap sama (7 tabel, `DB_VERSION = 5`)**: `settings`, `products`, `transactions`, `suppliers`, `stock_movements`, `shifts`, `customers` (tidak ada tabel baru yang ditambahkan ke IndexedDB sejak `LAPORAN-2`).
- **Perubahan perilaku Mode Demo (`src/db/indexedDb.ts`):** Mode Demo tidak lagi menulis atau membaca ke IndexedDB `kasir_esefha_db_demo`, melainkan memakai penyimpanan sementara di **RAM (`demoMemoryDb`)** dan aktif memanggil `deleteLegacyDemoIndexedDb()` untuk menghapus sisa database demo lama di browser.

### Kunci `localStorage` Baru (Belum Ada di `LAPORAN-2`)

| Kunci `localStorage` | Berkas | Fungsi |
|---|---|---|
| `kasir_esefha_tx_seq_v1_<UID>` (atau `_local`) | `src/db/indexedDb.ts` | Menyimpan tanggal dan nomor urut nota harian terakhir per akun agar urutan tidak kembali ke 1 saat refresh. |
| `kasir_esefha_device_nota_code_v1` | `src/db/indexedDb.ts` | Menyimpan kode unik 2 karakter perangkat agar nomor nota dari HP kasir dan laptop tidak bentrok. |
| `kasir_esefha_cloud_delta_sync_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu penarikan delta produk terakhir per akun. |
| `kasir_esefha_cloud_staff_delta_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu penarikan delta daftar staff terakhir per akun. |
| `kasir_esefha_cloud_profile_check_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu pengecekan profil toko & jumlah staff (`staff_count`) terakhir agar maksimal dicek tiap 5 menit. |
| `kasir_esefha_cloud_tx_delta_v1_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu `updatedAt` server transaksi terbaru untuk penarikan delta transaksi ringan. |
| `kasir_esefha_delta_lock_v1_<UID>` | `src/db/firebaseSync.ts` | Kunci pengaman berumur 15 detik agar beberapa tab browser tidak menarik delta secara bersamaan. |
| `kasir_esefha_firestore_reads_v1_<UID>` | `src/db/firebaseSync.ts` | Perkiraan jumlah pembacaan (*read*) Firestore harian di perangkat ini (reset tiap hari, hanya tampil untuk Admin). |
| `kasir_esefha_stock_review_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Daftar peringatan jika pengurangan stok membuat stok cloud menyentuh `0` untuk dicek ulang. |
| `kasir_esefha_tx_review_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Daftar nota yang terdeteksi berbeda antara lokal dan cloud (tidak ditimpa otomatis, menunggu dicek). |
| `kasir_esefha_sync_issue_alerts_v1_<UID>` | `src/db/firebaseSync.ts` | Daftar data gagal sinkron (nota/produk/stok/supplier/profil) beserta diagnosa dan jadwal coba ulang otomatisnya. |
| `kasir_esefha_sync_issue_build_v1_<UID>` | `src/db/firebaseSync.ts` | Menyimpan ID versi build (`__MEJANOTA_BUILD_ID__`) agar data gagal upload yang tertunda otomatis dicoba ulang setelah aplikasi diperbarui. |
| `kasir_esefha_device_id_v1` | `src/utils/deviceIdentity.ts` | ID unik perangkat untuk pengikatan 1 perangkat Akun Reguler (`dev_...`). |
| `kasir_esefha_reg_binding_ok_v1_<UID>` | `src/utils/deviceIdentity.ts` | Cache bahwa perangkat ini sudah lolos cek ikatan Akun Reguler agar tetap bisa dipakai saat offline. |
| `kasir_esefha_layout_mode_v1` | `src/utils/deviceIdentity.ts` | Pilihan tata letak daftar Produk dan Riwayat (`otomatis`, `seluler`, atau `desktop`) khusus perangkat ini. |
| `kasir_esefha_staff_pin_attempts_v1_<UID>_<username>` | `src/utils/ownerSecurity.ts` | Penghitung percobaan salah, level kunci bertahap (`5 -> 15 -> 60 menit`), dan waktu buka kunci PIN masing-masing staff. |
| `kasir_esefha_owner_security_dirty_v1_<UID>` | `src/utils/ownerSecurity.ts` | Penanda PIN Owner atau Kode Pemulihan lokal perlu dikirim ulang ke cloud (`owner_security/config`). |
| `kasir_esefha_allow_pin_setup_v1_<UID>` | `src/utils/ownerSecurity.ts` | Izin sementara di perangkat kasir untuk membuat PIN Owner baru setelah Admin melakukan reset PIN darurat. |
| `kasir_esefha_staff_cache_at_v1_<UID>` | `src/utils/staffAndBranding.ts` | Waktu terakhir daftar staff diperbarui dari cloud ke cache lokal. |
| `kasir_esefha_sidebar_collapsed_v1` | `src/App.tsx` | Menyimpan pilihan pengguna apakah sidebar kiri desktop dalam keadaan ringkas (`'1'`) atau terbuka lebar (`'0'`). |
| `mn_opex_<UID>` / `mn_opex_demo` | `src/utils/opexAndExport.ts` | Menyimpan nominal Biaya Operasional Bulanan (`sewa`, `listrik`, `gaji`, `transport`, `lain`) per akun di perangkat ini. |
