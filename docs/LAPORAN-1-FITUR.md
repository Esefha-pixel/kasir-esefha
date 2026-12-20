# LAPORAN 1 — FITUR DAN PERUBAHAN (MejaNota / `kasir-esefha`)

Dokumen ini merupakan bagian pertama dari laporan lengkap kondisi terkini proyek **MejaNota** (nama teknis internal: `kasir-esefha`), ditulis dalam bahasa sederhana untuk pemilik usaha non-programmer.

> Catatan kejujuran: Lingkungan kerja ini tidak memiliki folder `.git`, sehingga riwayat commit tidak bisa diperiksa. Perubahan sejak `docs/HANDOVER-2.md` disimpulkan dari perbandingan isi `docs/HANDOVER-2.md` dengan berkas kode saat ini. Hal yang tidak dapat dipastikan ditulis **tidak yakin**.

---

## A. FITUR DAN FUNGSI

### 1. Daftar Lengkap Menu dan Fitur per Jenis Akun

Legenda status:
- **selesai**: kode sudah ada dan terhubung penuh.
- **setengah jadi**: tersedia sebagian atau masih memakai alur manual / saklar sementara.
- **belum diuji**: kode sudah ada tetapi belum diuji penuh di perangkat fisik atau lingkungan sandbox.

| Fitur / Menu | Demo (tanpa login) | Trial (14 hari) | Reguler (sekali bayar) | Bisnis (tahunan) | Developer / Admin | Staff Kasir | Status | Berkas & Fungsi Utama |
|---|---|---|---|---|---|---|---|---|
| Halaman awal / landing web (`PwaLandingGate`) | Ya (bila browser non-PWA) | Ya | Ya | Ya | Ya | Tidak | belum diuji | `src/components/PwaLandingGate.tsx` |
| Login PWA (tab Owner vs Staff Kasir) | Ya (tombol Mode Demo) | Ya | Ya | Ya | Ya | Ya (Username + PIN) | belum diuji | `src/components/PwaLoginPage.tsx` |
| Beranda ringkasan (`BerandaPage`) | Ya | Ya | Ya | Ya | Ya | Ya (versi ringkas staff) | selesai | `src/components/BerandaPage.tsx` |
| Kasir / transaksi penjualan (`CashierPage`) | Ya (maks 10 transaksi) | Ya (selama aktif) | Ya | Ya | Ya | Ya | selesai | `src/components/CashierPage.tsx`, `src/db/indexedDb.ts` (`createTransaction`) |
| Pilih tata letak kasir (Daftar Padat / Kotak) | Ya | Ya | Ya | Ya | Ya | Ikut toko | selesai | `src/components/SettingsPage.tsx`, `src/db/indexedDb.ts` (`cashierLayout`) |
| Pemindai barcode kamera (`BarcodeScannerModal`) | Ya | Ya | Ya | Ya | Ya | Ya | belum diuji | `src/components/BarcodeScannerModal.tsx` |
| Produk & Jasa (`ProductsPage`) | Ya (maks 10 produk) | Ya (selama aktif) | Ya | Ya | Ya | Ikut toko (tidak yakin pembatasan tombol edit staff) | selesai | `src/components/ProductsPage.tsx` |
| Riwayat transaksi (`HistoryPage` di dalam `LaporanPage`) | Ya | Ya | Ya | Ya | Ya | Ya (otomatis diarahkan ke tab Riwayat) | selesai | `src/components/LaporanPage.tsx`, `src/components/HistoryPage.tsx` |
| Pembatalan transaksi (kembalikan stok otomatis) | Ya | Ya (selama aktif) | Ya | Ya | Ya | Ikut toko (bisa dilacak lewat Monitoring) | selesai | `src/db/indexedDb.ts` (`cancelTransaction`) |
| Laporan penjualan (`ReportsPage` di dalam `LaporanPage`) | Ya | Ya | Ya | Ya | Ya | Disembunyikan sebagai tab bawaan | selesai | `src/components/LaporanPage.tsx`, `src/components/ReportsPage.tsx` |
| Struk transaksi & cetak/bagikan (`ReceiptModal`) | Ya | Ya | Ya | Ya | Ya | Ya | selesai | `src/components/ReceiptModal.tsx` |
| Pengaturan Struk (`ReceiptSettingsPage`) | Ya | Ya | Ya | Ya | Ya | Disembunyikan dari Pengaturan | selesai | `src/components/ReceiptSettingsPage.tsx`, `src/utils/receiptSettings.ts` |
| Stok & Supplier (barang masuk, keluar, opname, mutasi, supplier) | Ya | Ya (selama aktif) | Ya | Ya | Ya | Disembunyikan di menu non-owner / sesuai peran | belum diuji | `src/components/StockSupplierPage.tsx` |
| Shift & Laci Kasir (`ShiftModal`) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Ya (lokal) | belum diuji | `src/components/ShiftModal.tsx`, `src/db/indexedDb.ts` (store `shifts`) |
| Pelanggan & Member (`CustomersModal`) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Ya (lokal) | Disembunyikan di Pengaturan | belum diuji | `src/components/CustomersModal.tsx`, `src/db/indexedDb.ts` (store `customers`) |
| Tema, Mode Warna, Ukuran Huruf, Gaya Tampilan | Ya | Ya | Ya | Ya | Ya | Ikut perangkat | selesai | `src/themes.ts`, `src/utils/displayPreferences.ts`, `src/components/SettingsPage.tsx` |
| Custom Nama & Logo Toko (termasuk di halaman login) | Tidak (terbatas) | Tidak | Ya | Ya | Ya | Tidak (hanya Owner) | selesai | `src/components/SettingsPage.tsx`, `src/utils/staffAndBranding.ts`, `src/components/PwaLoginPage.tsx` |
| Custom Header Banner & Background Logo Login | Tidak | Tidak | Tidak | Ya | Ya | Tidak (hanya Owner) | belum diuji | `src/components/SettingsPage.tsx`, `src/utils/image.ts`, `src/App.tsx` |
| Backup & Pulihkan Data JSON | Ya | Ya | Ya | Ya | Ya | Disembunyikan (`!isStaffSession`) | belum diuji | `src/utils/backup.ts`, `src/components/SettingsPage.tsx` |
| Reset Data lokal | Ya | Ya | Ya | Ya | Ya | Disembunyikan (`!isStaffSession`) | selesai | `src/components/SettingsPage.tsx`, `src/db/indexedDb.ts` (`resetStoreData`) |
| Akses Browser Web penuh (bukan PWA) | Tidak (diarahkan ke PWA) | Tidak | Tidak | Ya (khusus Owner) | Ya | Tidak | belum diuji | `src/App.tsx` (`fromBrowserGate && !detectStandaloneMode()`) |
| Sinkronisasi Cloud otomatis antar perangkat | Tidak | Tidak (aturan menolak tulis) | Tidak (aturan menolak tulis) | Ya (aktif) | Ya (aktif) | Ya (mengikuti sesi Owner yang login) | belum diuji | `src/db/firebaseSync.ts` (`syncAllWithCloud`, `processLocalChangeForCloud`) |
| Manajemen Staff Kasir (maks 9 akun, Username + PIN) | Tidak | Tidak | Tidak | Ya | Ya | Tidak | belum diuji | `src/components/BusinessMonitoringPage.tsx`, `src/utils/pinCrypto.ts` |
| Dashboard Monitoring Penjualan & Pembatalan Staff | Tidak | Tidak | Tidak | Ya (Owner) | Ya | Tidak | belum diuji | `src/components/BusinessMonitoringPage.tsx`, `src/App.tsx` (`canAccessBusinessMonitoring`) |
| Keamanan Owner: PIN Owner + Mode Perangkat Kasir + Kode Pemulihan | Tidak (perlu login) | Tidak diwajibkan | Tidak diwajibkan | Ya (Owner) | Ya (Owner) | Tidak | belum diuji | `src/utils/ownerSecurity.ts`, `src/components/OwnerSecuritySection.tsx`, `src/components/PwaLoginPage.tsx` |
| Ganti Sesi Kasir (khusus PWA standalone) | Tidak | Ya | Ya | Ya | Ya | Ya | belum diuji | `src/App.tsx` (`handleSwitchCashier`), `src/components/SettingsPage.tsx` |
| Halaman Lisensi & Pemesanan via WhatsApp | Ya (menu info) | Ya | Ya | Ya | Ya | Disembunyikan | selesai | `src/components/LicensePage.tsx`, `src/config/lisensi.ts` |
| Checkout Otomatis Mayar API v2 | Tidak | Disiapkan (saklar mati) | Disiapkan (saklar mati) | Disiapkan (saklar mati) | Disiapkan (saklar mati) | Tidak | setengah jadi | `src/config/lisensi.ts` (`MAYAR_CHECKOUT_ENABLED = false`), `src/utils/paymentApi.ts`, `worker/index.ts` |
| Hapus Akun & Data Cloud | Tidak | Ya (manual via WA) | Ya (manual via WA) | Ya (manual via WA) | Ya (manual via WA) | Disembunyikan | setengah jadi | `src/components/SettingsPage.tsx`, `src/config/lisensi.ts` (`buildWhatsAppDeleteRequestUrl`) |
| Dashboard Admin / Developer (`AdminPage`) | Tidak | Tidak | Tidak | Tidak | Ya (khusus UID di `/admins/{uid}`) | Tidak | belum diuji | `src/components/AdminPage.tsx`, `worker/index.ts` (`/api/admin/entitlement`) |
| Kebijakan Privasi & Ketentuan Layanan | Ya | Ya | Ya | Ya | Ya | Ya | selesai | `src/config/hukum.ts`, `src/components/LegalPage.tsx` |
| Panduan / Bantuan (`HelpModal`) | Ya | Ya | Ya | Ya | Ya | Tidak (`!isStaffSession` di menu) | selesai | `src/components/HelpModal.tsx` |
| Proxy autentikasi domain sendiri (`/__/auth/*`, `/__/firebase/init.json`) | Ya | Ya | Ya | Ya | Ya | Ya | belum diuji | `worker/index.ts` (`proxyFirebaseAuth`), `src/firebase.ts`, `vite.config.ts` |

Catatan: halaman berat (`AdminPage`, `BusinessMonitoringPage`, `LaporanPage`, dan `SettingsPage`) sekarang dimuat secara bertahap (*lazy-loading*) melalui `React.lazy` dan `Suspense` di `src/App.tsx`.

---

### 2. Aturan Batas per Jenis Akun (Nilai Pasti di Kode)

| Jenis Akun | Batas Produk | Batas Transaksi | Batas Staff | Batas Perangkat | Masa Berlaku | Sumber Kode |
|---|---|---|---|---|---|---|
| Demo (tanpa login) | **10** (`DEMO_LIMITS.MAX_PRODUCTS = 10`) | **10** (`DEMO_LIMITS.MAX_TRANSACTIONS = 10`) | 0 (tidak ada) | 1 perangkat lokal (browser/PWA) | Tanpa batas waktu (selama data lokal tidak dihapus) | `src/db/indexedDb.ts` (baris 4–7) |
| Trial (login Google baru) | Tidak dibatasi di kode lokal | Tidak dibatasi di kode lokal | 0 (tidak diizinkan aturan cloud) | Data lokal perangkat; tidak bisa menulis cloud | **14 hari kalender** (`FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000`) | `src/db/firebaseSync.ts` (baris 586, 817–821), `firestore.rules` |
| Reguler (Paket Dasar, `Rp99.500` promo sampai `31 Desember 2027`, normal `Rp199.000`) | Tidak dibatasi | Tidak dibatasi | 0 (tidak diizinkan aturan cloud) | 1 perangkat (data lokal, tanpa cloud) | Sekali bayar, berlaku selama aplikasi tersedia; update & perbaikan error 12 bulan (ketentuan teks) | `src/config/lisensi.ts` (`PAKET_DASAR`), `firestore.rules` |
| Bisnis (Paket Tahunan, `Rp349.000 per tahun`) | Tidak dibatasi (maks 50 item per transaksi di aturan Firestore) | Tidak dibatasi (batas array `items` di rules: 1–50 item, `qty` 1–100.000) | **9** (`MAX_BUSINESS_STAFF = 9`; aturan `staff_count <= 9`) | Multi-perangkat via cloud + akses browser web penuh untuk Owner | **365 hari** per pembayaran/aktivasi (`computeNextBusinessExpiryIso`, `durationDays: 365`) | `src/config/lisensi.ts` (`MAX_BUSINESS_STAFF`, `PAKET_TAHUNAN`), `worker/index.ts`, `firestore.rules` |
| Developer / Admin | Tidak dibatasi | Tidak dibatasi | 9 (sesuai aturan `staff_count <= 9`) | Multi-perangkat + browser web | Tidak kedaluwarsa (`getTrialDaysRemaining()` mengembalikan `-1`) | `src/db/firebaseSync.ts` (baris 798–815, 858), `firestore.rules` |
| Staff Kasir | Mengikuti Owner Bisnis | Mengikuti Owner Bisnis | Tidak bisa menambah staff | Perangkat yang sudah terhubung ke akun Google Owner | Mengikuti status aktif/nonaktif akun staff dan masa aktif Owner Bisnis | `src/components/PwaLoginPage.tsx`, `src/utils/staffAndBranding.ts` |

Catatan tambahan di kode:
- Akun **Trial** dan **Bisnis** wajib verifikasi online minimal setiap **14 hari** (`isOfflineExpired` di `src/db/firebaseSync.ts` baris 752–759 & 827–836). Akun **Reguler** (`isRegularActive`) dikecualikan dari kunci offline 14 hari.
- Jika jam perangkat terdeteksi mundur lebih dari **60 detik** (`now < lastOpened - 60000`), mode tulis dikunci (`isWriteLocked = true`).
- Pembatasan ukuran file backup atau jumlah produk non-demo tidak ditemukan di kode; yang ada hanya batas panjang string dan batas ukuran gambar Data URL di `firestore.rules` (`logoDataUrl` <= 350.000 karakter, `loginBgDataUrl` <= 250.000 karakter, `headerBannerDataUrl` <= 250.000 karakter).

---

### 3. Pengaturan Tampilan dan Kustomisasi

| Pengaturan | Pilihan / Nilai | Disimpan di Perangkat | Disimpan di Cloud (Firestore) | Berkas |
|---|---|---|---|---|
| Tema warna (`themeId`) | 8 tema: `biru`, `zamrud`, `merah`, `kopi`, `nila`, `oranye`, `grafit`, `malam` | Ya (`IndexedDB` `settings` + cache `localStorage` `kasir_esefha_last_theme_id_v1`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`) | `src/themes.ts`, `src/utils/displayPreferences.ts`, `src/db/indexedDb.ts`, `firestore.rules` |
| Mode warna (`colorMode`) | `terang`, `gelap`, `ikut` (mengikuti sistem) | Ya (`localStorage` `kasir_esefha_color_mode_v1`) | Tidak | `src/utils/displayPreferences.ts` |
| Ukuran huruf (`fontSize` & override manual) | `normal`, `besar`, `sangat_besar` | Ya (`localStorage` `kasir_esefha_font_size_v1`, `kasir_esefha_font_size_manual_v1`) | Tidak | `src/utils/displayPreferences.ts` |
| Gaya tampilan (`displayStyle`) | `ringkas` (15 px), `nyaman` (16 px), `besar` (18 px) | Ya (`localStorage` `kasir_esefha_display_style_v1`) | Tidak (tapi ikut tersimpan di file backup JSON) | `src/utils/displayPreferences.ts`, `src/utils/backup.ts` |
| Tata letak kasir (`cashierLayout`) | `daftar`, `kotak` | Ya (`IndexedDB` `settings`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`) | `src/db/indexedDb.ts`, `firestore.rules` |
| Nama usaha, alamat, WhatsApp toko | Teks (nama <= 80, alamat <= 240, WA <= 30 karakter) | Ya (`IndexedDB` `settings` + cache branding login `localStorage`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`) | `src/db/indexedDb.ts`, `src/utils/staffAndBranding.ts`, `firestore.rules` |
| Logo toko (`logoDataUrl`) | Gambar Data URL (Reguler, Bisnis, Developer) | Ya (`IndexedDB` `settings` + cache branding login `localStorage`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`, <= 350.000 karakter) | `src/components/SettingsPage.tsx`, `src/utils/image.ts`, `firestore.rules` |
| Background logo halaman login (`loginBgDataUrl`) | Gambar Data URL (Bisnis, Developer) | Ya (`IndexedDB` `settings` + cache branding login `localStorage`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`, <= 250.000 karakter) | `src/components/SettingsPage.tsx`, `src/utils/staffAndBranding.ts`, `firestore.rules` |
| Header banner (`headerBannerDataUrl`) | Gambar Data URL (Bisnis, Developer) | Ya (`IndexedDB` `settings`; sengaja tidak diduplikasi ke `localStorage`) | Ya (khusus Bisnis/Developer di `users/{uid}/store/profile`, <= 250.000 karakter) | `src/components/SettingsPage.tsx`, `src/utils/staffAndBranding.ts`, `firestore.rules` |
| Pengaturan struk (`receiptSettings`) | Logo, ukuran logo (`kecil`/`sedang`), nama toko, alamat, WA, catatan footer (maks 120 karakter), footer merek, lebar kertas (`58mm`/`80mm`), ukuran huruf (`normal`/`besar`), nomor transaksi, nama kasir, tanggal | Ya (`localStorage` `kasir_esefha_receipt_settings_v1`) | Tidak (tapi ikut tersimpan di file backup JSON) | `src/utils/receiptSettings.ts`, `src/components/ReceiptSettingsPage.tsx`, `src/utils/backup.ts` |

---

### 4. Alur Pengguna Utama

1. **Login**:
   - Di browser biasa (non-PWA), pengguna diarahkan ke `PwaLandingGate`. Hanya **Owner Akun Bisnis** atau **Admin/Developer** yang boleh masuk penuh lewat browser web (`src/App.tsx`).
   - Di PWA terinstal (standalone), muncul `PwaLoginPage` dengan 2 tab: **Owner** dan **Staff Kasir**.
   - **Owner**: centang persetujuan dokumen hukum → **Masuk dengan Google** (`signInWithGoogle` di `src/firebase.ts`). Jika login segar berhasil, Owner langsung masuk ke sesi aplikasi (`setSessionEnteredPersisted(true)`). Saat memuat ulang di PWA dengan sesi Google tersimpan, aplikasi menampilkan layar pemulihan sesi (`!authReady && hasRememberedGoogleSession`) agar tidak berkedip ke "Mode Demo".
   - **Staff Kasir**: hanya tersedia bila perangkat sudah terhubung ke akun Google Owner Bisnis dan ada minimal 1 staff aktif. Staff cukup memilih **Pilih Cepat** atau mengisi **Username + PIN** (input Kode Akun sudah dihapus).
   - **Mode Perangkat Kasir**: menyembunyikan tab Owner, email Google, dan tombol Mode Demo di layar login; akses Owner dibuka lewat tombol gembok + PIN.
   - **Pengaturan PIN Owner**: tidak lagi bisa dibuat dari layar login; hanya tersedia di **Pengaturan → Keamanan Owner & Kasir** saat sesi Owner. Reset/lupa PIN memakai **Kode Pemulihan Owner** (16 karakter), bukan klik popup Google.
2. **Trial**:
   - Saat akun Google baru pertama kali login, `ensureUserRootDocument()` di `src/db/firebaseSync.ts` membuat dokumen `users/{uid}` dengan `account_tier: 'trial'`, `is_lifetime_licensed: false`, dan `trial_started_at = request.time` (waktu server).
   - Masa trial berlangsung 14 hari kalender. Setelah habis, fitur tulis (buat transaksi, tambah/ubah/hapus produk) dikunci (`isWriteLocked`), tetapi riwayat, laporan, dan backup tetap bisa dibuka.
3. **Aktivasi Lisensi**:
   - Saat ini saklar `MAYAR_CHECKOUT_ENABLED` bernilai `false` di `src/config/lisensi.ts`, sehingga pengguna memesan lewat tombol WhatsApp (`buildWhatsAppOrderUrl`) dengan menyertakan nama usaha dan Kode Akun (6 karakter terakhir UID).
   - Admin/Developer mengaktifkan lisensi lewat **Dashboard Admin** (`src/components/AdminPage.tsx`) yang memanggil `POST /api/admin/entitlement` di Cloudflare Worker (`worker/index.ts`).
4. **Pembelian Otomatis Mayar (sudah siap di kode, masih dimatikan)**:
   - Jika `MAYAR_CHECKOUT_ENABLED` diaktifkan, `createMayarCheckout()` memanggil `POST /api/checkout` → Worker membuat order `pending` di `/orders/{orderId}` → membuat invoice Mayar → mengarahkan pengguna ke halaman bayar → Mayar mengirim webhook ke `POST /api/webhook/mayar` → Worker memverifikasi token dan nominal langsung ke Mayar API v2 → commit atomik `payment_events`, `orders`, dan `users/{uid}`.
   - Saat kembali ke aplikasi (`?checkout_order=...`), aplikasi hanya menjadikan parameter URL sebagai petunjuk untuk mengecek `GET /api/status` (tidak pernah langsung mengaktifkan paket dari URL).
5. **Pembatalan Transaksi**:
   - Dijalankan oleh `cancelTransaction()` di `src/db/indexedDb.ts`: mengubah status transaksi menjadi `dibatalkan`, menyimpan `canceledAt` dan `cancelReason`, mengembalikan stok produk (jika produk fisik dan belum dikembalikan), dan mencatat pergerakan stok bertipe `batal_penjualan`.
   - Untuk akun Bisnis/Developer yang tersinkron, pembaruan status disinkronkan ke Firestore (hanya transisi `selesai` → `dibatalkan`).
6. **Backup dan Pulihkan**:
   - Ekspor (`buildBackupPayload` + `downloadBackupFile` di `src/utils/backup.ts`): menghasilkan file JSON `backup-<slug>-<YYYY-MM-DD>.json` berisi seluruh isi IndexedDB (`settings`, `products`, `transactions`, `suppliers`, `stockMovements`, `shifts`, `customers`), ditambah `receiptSettings` dan `displayStyle`.
   - Pulihkan (`parseAndValidateBackup` di `src/utils/backup.ts`): mendukung mode `replace` (ganti seluruh data) dan `append_products` (tambahkan produk saja), serta validasi opsional `restrictedEmail` jika file dikunci ke email tertentu.
7. **Reset Data**:
   - Hanya tersedia untuk sesi non-staff (`!isStaffSession`) di `src/components/SettingsPage.tsx`, memanggil `resetStoreData()` di `src/db/indexedDb.ts`. Mengosongkan riwayat transaksi atau menghapus bersama produk/data terkait sesuai pilihan mode reset, tanpa menghapus pengaturan dasar usaha/logo/tema (sesuai keterangan UI).
8. **Hapus Akun**:
   - Belum otomatis di server. Di `src/components/SettingsPage.tsx` (modal **Minta Hapus Akun dan Data Cloud**), pengguna disarankan mengunduh backup, mengetik `HAPUS`, lalu diarahkan ke tautan WhatsApp pengelola (`buildWhatsAppDeleteRequestUrl` di `src/config/lisensi.ts`) untuk diproses manual maksimal 14 hari kalender. Data lokal di perangkat tidak otomatis terhapus.

---

## B. PERUBAHAN

### 5. Ringkasan Perubahan sejak `docs/HANDOVER-2.md`

| Fitur / Area | Ringkasan Perubahan | Berkas |
|---|---|---|
| Perbaikan flash "Mode Demo" saat refresh/tarik-kebawah | Menambahkan cek `hasRememberedGoogleSession = hasPreviousGoogleLogin()` sehingga `isDemoMode` tidak lagi langsung `true` ketika sesi Google sedang dipulihkan, serta menghapus pengecualian `!isStandaloneMode` pada layar pemulihan sesi. | `src/App.tsx` |
| Proxy autentikasi Firebase di domain sendiri (`mejanota.web.id`) | Menambahkan domain produksi pada `wrangler.jsonc`, menambahkan proxy reverse `/__/auth/*` dan `/__/firebase/init.json` di Worker, menambahkan pengecualian `NetworkOnly` & `navigateFallbackDenylist` di Workbox, serta meng-override `authDomain` secara dinamis hanya saat hostname `mejanota.web.id`. | `wrangler.jsonc`, `worker/index.ts`, `vite.config.ts`, `src/firebase.ts` |
| Perampingan `BerandaPage` & perbaikan ikon | `BerandaPage` diringkas ke tata letak satu elevasi dengan garis pemisah tipis; warna ikon pelangi dibatalkan kembali ke `currentColor` tema; typo `.rx={layer.rx}` pada `EsefhaIcon` diperbaiki (menurut riwayat kerja sesi ini). | `src/components/BerandaPage.tsx`, `src/components/icons/EsefhaIcon.tsx` |
| Pengetatan PIN Owner (hanya di Pengaturan & tahan relogin) | Pembuatan PIN Owner dicabut dari layar login sehingga hanya ada di **Pengaturan → Keamanan Owner & Kasir** saat sesi Owner. Pemanggilan `clearOwnerPin(prevUid)` dihapus dari proses logout Google agar PIN per-UID tidak hilang setiap keluar-masuk akun. | `src/components/PwaLoginPage.tsx`, `src/App.tsx` |
| Penggantian metode Lupa PIN ke **Kode Pemulihan Owner** | Verifikasi klik popup Google (`reauthenticateWithPopup`) dicabut total karena lemah di perangkat kasir bersama. Diganti dengan Kode Pemulihan 16 karakter acak (`XXXX-XXXX-XXXX-XXXX`) disimpan sebagai hash + salt dengan batas 5 percobaan salah (kunci 5 menit), tampil sekali, bisa dirotasi, dan otomatis dirotasi setelah dipakai reset. Akun Bisnis/Developer tanpa PIN maupun Kode Pemulihan di layar login kini terkunci penuh. | `src/utils/ownerSecurity.ts`, `src/components/OwnerSecuritySection.tsx`, `src/components/PwaLoginPage.tsx` |
| Penyederhanaan login staff (hapus input Kode Akun) | Menghapus input, state, efek, dan validasi `storeCode` (`Kode Akun Pemilik Usaha`) dari form login staff. Pesan salin kredensial staff di Monitoring Bisnis ikut diselaraskan (cukup Username + PIN). | `src/components/PwaLoginPage.tsx`, `src/components/BusinessMonitoringPage.tsx` |
| Pembersihan efisiensi menyeluruh (poin 1–7) | Menghapus `testConnection()` ke `test/connection`, menghapus `removeSeededTestProducts()`, menghapus `reauthenticateOwnerWithGoogle()`, menghapus `clearOwnerPin()`, menghapus `ESEFHA_ICON_SIGNATURE_COLORS` dan `EsefhaIconPreview`, menghapus kunci legacy `v1` outbox/last-sync, serta mengaktifkan *lazy-loading* (`React.lazy` + `Suspense`) untuk `AdminPage`, `BusinessMonitoringPage`, `LaporanPage`, dan `SettingsPage`. | `src/firebase.ts`, `src/db/indexedDb.ts`, `src/utils/ownerSecurity.ts`, `src/components/icons/EsefhaIconRegistry.ts`, `src/components/SettingsPage.tsx`, `src/components/OwnerSecuritySection.tsx`, `src/components/PwaLoginPage.tsx`, `src/db/firebaseSync.ts`, `src/App.tsx` |
| Penambahan tabel lokal `shifts` & `customers` | Dibanding `docs/HANDOVER-2.md` (yang mencatat `DB_VERSION = 4` dan 5 tabel), saat ini `DB_VERSION` sudah **`5`** dengan **7 tabel** (`shifts` dan `customers` ditambahkan) serta ikut masuk ke format backup JSON. (Kapan tepatnya kedua fitur ini ditambahkan: tidak yakin karena tidak ada `.git`.) | `src/db/indexedDb.ts`, `src/utils/backup.ts`, `src/components/ShiftModal.tsx`, `src/components/CustomersModal.tsx` |

### 6. Hal yang Dihapus, Diganti Nama, atau Dipindahkan

**Dihapus:**
- `src/components/icons/EsefhaIconPreview.tsx` (halaman pratinjau ikon khusus masa desain) beserta tombol dan state `showIconPreviewPage` di `src/components/SettingsPage.tsx`.
- `ESEFHA_ICON_SIGNATURE_COLORS` di `src/components/icons/EsefhaIconRegistry.ts`.
- `testConnection()` (serta import `doc` dan `getDocFromServer`) di `src/firebase.ts`.
- `reauthenticateOwnerWithGoogle()` (serta import `reauthenticateWithPopup`) di `src/firebase.ts` dan prop `onVerifyOwnerGoogleForPinReset` di `App.tsx`, `SettingsPage.tsx`, `OwnerSecuritySection.tsx`, dan `PwaLoginPage.tsx`.
- `clearOwnerPin()` di `src/utils/ownerSecurity.ts` dan pemanggilannya di `performGoogleSignOut()` di `src/App.tsx`.
- `removeSeededTestProducts()`, `TEST_SEED_KEY`, dan `TEST_CLEANED_KEY` di `src/db/indexedDb.ts` beserta pemanggilannya di `src/App.tsx`.
- Input, state, dan pengecekan `storeCode` (Kode Akun Pemilik Usaha) dari form login staff di `src/components/PwaLoginPage.tsx`, serta baris Kode Akun dari kartu kredensial sekali tampil & teks salin di `src/components/BusinessMonitoringPage.tsx`.
- Kunci legacy `LEGACY_OUTBOX_STORAGE_KEY` dan `LEGACY_LAST_SYNC_STORAGE_KEY` di `src/db/firebaseSync.ts`.
- Prop `onToggleCashierDeviceMode` yang tidak lagi digunakan di `PwaLoginPage.tsx`.

**Diganti nama:**
- Tidak ada penggantian nama berkas atau merek baru sejak `docs/HANDOVER-2.md` (nama merek sudah **MejaNota**, nama teknis internal tetap `kasir-esefha`).
- `skipCurrentAfterGoogle` di `OwnerSecuritySection.tsx` diganti menjadi `skipCurrentAfterRecovery` mengikuti perubahan metode pemulihan.

**Dipindahkan:**
- Pembuatan PIN Owner pertama kali dipindahkan dari layar login (`PwaLoginPage.tsx`) agar **hanya** tersedia di dalam **Pengaturan → Keamanan Owner & Kasir** (`OwnerSecuritySection.tsx`) saat sesi Owner.
- Impor halaman `AdminPage`, `BusinessMonitoringPage`, `LaporanPage`, dan `SettingsPage` di `src/App.tsx` dipindahkan dari impor langsung ke `React.lazy(...)` dengan `Suspense` agar bundle utama lebih ringan.
