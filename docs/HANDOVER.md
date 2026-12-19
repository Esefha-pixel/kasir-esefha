# LAPORAN SERAH TERIMA PROYEK — KASIR ESEFHA

Dokumen ini merangkum kondisi terkini proyek **Kasir Esefha** (aplikasi kasir PWA berbasis React + Vite + Tailwind CSS + Firebase Firestore) dalam bahasa sederhana agar mudah dipahami saat serah terima atau dilanjutkan di sesi berikutnya.

> Catatan kejujuran: Repository ini saat ini tidak memiliki folder `.git` di lingkungan kerja, sehingga riwayat commit dan diff pasti sejak titik awal fitur Lisensi **tidak dapat dipastikan sepenuhnya**. Bagian yang tidak dapat diverifikasi langsung dari berkas yang ada ditulis **tidak yakin**.

---

## 1. Perubahan Utama per Fitur

Riwayat rinci per commit sejak awal fitur Lisensi **tidak yakin** karena riwayat Git tidak tersedia di lingkungan kerja ini. Di bawah ini adalah rangkuman fitur dan berkas terkait berdasarkan kondisi kode saat ini (mencakup perbaikan terbaru):

- **Halaman Lisensi & Tier Akun**
  - Apa yang ada / berubah: Mendukung status `trial` (14 hari), `reguler` (sekali bayar), `bisnis` (tahunan), serta kategori khusus `developer` (akses penuh). Terdapat tombol pesan via WhatsApp dengan kode akun (6 karakter terakhir UID).
  - Berkas: `src/config/lisensi.ts`, `src/components/LicensePage.tsx`, `src/components/AdminPage.tsx`, `src/db/firebaseSync.ts`, `src/App.tsx`.

- **Kebijakan Privasi & Ketentuan Layanan**
  - Apa yang ada / berubah: Halaman dokumen hukum (`privasi` dan `ketentuan`) dengan persetujuan checkbox yang menyimpan versi dan waktu persetujuan di `localStorage`. Nilai kontak bisnis dan tanggal berlaku di konfigurasi masih berupa placeholder (`[TANGGAL]`, `[WHATSAPP_BISNIS]`, `[EMAIL_BISNIS]`).
  - Berkas: `src/config/hukum.ts`, `src/components/LegalPage.tsx`, `src/components/LegalConsentCheckbox.tsx`, `src/components/PwaLoginPage.tsx`, `src/components/SettingsPage.tsx`.

- **Minta Hapus Data / Hapus Akun & Cloud**
  - Apa yang ada / berubah: Di menu Pengaturan tersedia sub-menu **Hapus Akun & Cloud** yang menampilkan modal konfirmasi, tombol unduh backup terlebih dahulu, dan tautan WhatsApp permintaan hapus data cloud (diproses manual maksimal 14 hari kalender). Penghapusan otomatis langsung di Firestore belum diaktifkan (`allow delete: if false` pada dokumen user, profil toko, dan transaksi).
  - Berkas: `src/components/SettingsPage.tsx`, `src/config/lisensi.ts` (`buildWhatsAppDeleteRequestUrl`), `src/config/hukum.ts`.

- **Tampilan Pengaturan & Navigasi Utama**
  - Apa yang ada / berubah: Menu Pengaturan dirapikan ke dalam beberapa grup ringkas berjudul pendek (`Akun & Paket`, `Usaha & Tampilan`, `Stok & Supplier` khusus Owner, `Data & Keamanan`, `Informasi`). Tombol **Kasir** di navigasi bawah dibuat menonjol di tengah di antara tombol lain (`Produk`, `Riwayat`, `Kasir`, `Laporan`, `Pengaturan`).
  - Berkas: `src/components/SettingsPage.tsx`, `src/App.tsx`, `src/components/CashierPage.tsx`.

- **Stok & Supplier (Hub Orisinal)**
  - Apa yang ada / berubah: Ditambahkan hub dua tingkat orisinal di Pengaturan (baris atas: **Barang Masuk** & **Barang Keluar**; baris bawah: **Opname**, **Mutasi**, **Supplier**) khusus akun Owner, lengkap dengan tab navigasi cepat di dalam halamannya. Mendukung HPP rata-rata tertimbang (`average`), ganti HPP (`replace`), atau tetap (`none`), pencatatan keluar non-penjualan secara batch, opname fisik batch dengan hitung selisih otomatis, laporan mutasi stok per periode, peringatan stok menipis (`stokMinimum`), serta data dan kontak WhatsApp supplier.
  - Berkas: `src/components/StockSupplierPage.tsx`, `src/components/SettingsPage.tsx`, `src/components/ProductsPage.tsx`, `src/db/indexedDb.ts`, `src/db/firebaseSync.ts`, `src/utils/backup.ts`, `firestore.rules`.

- **Pengaturan Struk & Cetak**
  - Apa yang ada / berubah: Pengaturan tampil/sembunyi logo (ukuran kecil/sedang), nama toko, alamat, WhatsApp, catatan kaki, merek footer, lebar kertas (`58mm` / `80mm`), ukuran huruf (`normal` / `besar`), nomor transaksi, nama kasir, dan tanggal. Disimpan di `localStorage` dan ikut disertakan saat backup/restore.
  - Berkas: `src/utils/receiptSettings.ts`, `src/components/ReceiptSettingsPage.tsx`, `src/components/ReceiptModal.tsx`, `src/utils/backup.ts`.

- **Tema, Mode Warna, Gaya Tampilan & Ukuran Huruf**
  - Apa yang ada / berubah: 8 tema warna (`biru`, `zamrud`, `merah`, `kopi`, `nila`, `oranye`, `grafit`, `malam`), mode terang/gelap/ikut sistem dengan **default pertama kali `terang`** (tema default `biru`), gaya tampilan (`ringkas`, `nyaman`, `besar`), serta override ukuran huruf (`normal`, `besar`, `sangat_besar`).
  - Berkas: `src/themes.ts`, `src/utils/displayPreferences.ts`, `src/index.css`, `index.html`, `src/components/SettingsPage.tsx`.

- **Login PWA, Branding & Perbaikan Reset Logo/Banner/Background**
  - Apa yang ada / berubah: Halaman login PWA mendukung Owner (Google) dan Staff (username + PIN dengan hash/salt). Perbaikan terbaru mengatasi hilangnya logo, banner header, dan background login setelah aplikasi ditutup lama atau setelah pembaruan PWA:
    1. Menunggu `authReady` dan profil DB akun termuat (`loadedProfileUid`) sebelum memperbarui cache login, serta tidak menimpa cache dengan nilai kosong/demo saat auth memancarkan `null` sementara atau saat sinkronisasi sedang berlangsung.
    2. Memuat ulang pengaturan dari IndexedDB per-UID saat sesi aktif dipulihkan atau berganti.
    3. Menghapus duplikasi `headerBannerDataUrl` dari `localStorage` agar menghemat kuota cache login.
    4. Menyimpan hanya field yang berubah pada `onSaveProfile` di Pengaturan agar state lokal lama tidak menimpa gambar lain dengan `null`.
    5. Kompresi gambar (`image.ts`) kini menurunkan skala dan kualitas secara bertahap dan menampilkan error jelas bila masih melewati batas ukuran (tidak lagi diam-diam mengirim `null` ke Firestore).
    6. `upsertStoreProfileDoc` mempertahankan gambar cloud yang sudah ada bila nilai lokal melewati batas ukuran, dan `parseCloudStoreSettings` menjaga gambar lokal bila dokumen cloud tidak memiliki field gambar opsional tersebut.
    7. Modal onboarding dilindungi agar akun lama yang sedang memulihkan sesi tidak dianggap pengguna baru.
  - Berkas: `src/App.tsx`, `src/components/SettingsPage.tsx`, `src/components/PwaLoginPage.tsx`, `src/utils/staffAndBranding.ts`, `src/utils/image.ts`, `src/db/firebaseSync.ts`.

---

## 2. Daftar Fitur (Selesai, Setengah Jadi, Belum Dibuat)

| Fitur | Status | Keterangan |
|---|---|---|
| Kasir offline & keranjang transaksi (PWA) | Selesai | Tombol Kasir menonjol di tengah navigasi bawah; batas demo 10 produk & 10 transaksi |
| Produk & Jasa (tanpa batas untuk Akun Reguler) | Selesai | Mendukung kode, barcode, favorit, stok, dan batas stok menipis (`stokMinimum`) |
| Riwayat & pembatalan transaksi | Selesai | Membatalkan transaksi mengembalikan stok dan mencatat mutasi `batal_penjualan` |
| Laporan penjualan | Selesai | Terintegrasi dengan data transaksi dan modal |
| Struk & Pengaturan Struk (`58mm` / `80mm`) | Selesai | Konfigurasi lengkap disimpan lokal dan masuk file backup |
| Tema (8 warna), Mode Gelap/Terang, Gaya Tampilan | Selesai | Default pertama kali: tema `biru`, mode `terang` |
| Backup & Pulihkan Manual (JSON) | Setengah jadi | Berjalan untuk produk, transaksi, supplier, mutasi, logo, struk, dan gaya tampilan; **namun** `loginBgDataUrl`, `headerBannerDataUrl`, `staffId`, dan `staffName` belum ikut disalin oleh fungsi normalisasi backup saat pemulihan |
| Hub Stok & Supplier (Owner only) | Selesai | Barang Masuk (+ HPP rata-rata/ganti/tetap), Barang Keluar batch, Opname batch, Mutasi per periode, Supplier + WA |
| Halaman Lisensi & Tier (`trial`/`reguler`/`bisnis`/`developer`) | Selesai | Pemesanan manual via WhatsApp; aktivasi via Dashboard Admin |
| Akun Staff (hingga 9 staff) & Monitoring Owner | Selesai | Khusus Akun Bisnis & Developer |
| Custom Header Banner & Background Logo Login | Selesai | Khusus Akun Bisnis & Developer; bug reset saat idle/update PWA sudah diperbaiki di kode |
| Kebijakan Privasi & Ketentuan Layanan | Setengah jadi | Tampilan dan penyimpanan persetujuan sudah ada, tetapi `TANGGAL_BERLAKU`, `WHATSAPP_BISNIS`, dan `EMAIL_BISNIS` di `src/config/hukum.ts` masih placeholder `[...]` |
| Minta Hapus Akun & Data Cloud | Setengah jadi | Hanya mengarahkan ke pesan WhatsApp untuk diproses manual; belum ada alur penghapusan otomatis di server |
| Perbaikan reset logo/banner/bg setelah update PWA / idle lama | Selesai (kode) | Sudah lolos `tsc --noEmit` dan `vite build`, **belum diuji ulang** langsung di HP/PWA terinstal |
| Fitur Pelanggan (CRM) | Belum dibuat | Pernah muncul di referensi, belum diminta untuk dibangun |
| Pencatatan Pengeluaran Operasional | Belum dibuat | Pernah muncul di referensi, belum diminta untuk dibangun |
| Fitur Hutang / Kasbon (`Izinkan Hutang`) | Belum dibuat | Pernah muncul di referensi, belum diminta untuk dibangun |
| Pembayaran otomatis / payment gateway | Belum dibuat | Saat ini pemesanan paket dilakukan manual lewat WhatsApp |

---

## 3. Struktur Data Lokal (IndexedDB) & Kompatibilitas Backup Lama

- **Nama Database**:
  - Akun login: `kasir_esefha_db_<UID>` (terpisah per akun Google)
  - Mode demo: `kasir_esefha_db_demo`
  - Fallback tanpa `window`: `kasir_esefha_db`
- **Versi Database**: `DB_VERSION = 4`
- **Daftar Tabel (Object Store) & Kolom**:

  1. **`settings`** (`keyPath: 'id'`, kunci record `'store_profile'`)
     - `id` (`'store_profile'`)
     - `namaUsaha` (`string`)
     - `logoDataUrl` (`string | null`)
     - `loginBgDataUrl?` (`string | null`)
     - `headerBannerDataUrl?` (`string | null`)
     - `alamat` (`string`)
     - `whatsapp` (`string`)
     - `themeId` (`'zamrud' | 'biru' | 'merah' | 'kopi' | 'nila' | 'oranye' | 'grafit' | 'malam'`)
     - `cashierLayout?` (`'daftar' | 'kotak'`)
     - `updatedAt` (`number`)

  2. **`products`** (`keyPath: 'id'`, index: `updatedAt`)
     - `id` (`string`)
     - `jenis` (`'produk' | 'jasa'`)
     - `nama` (`string`)
     - `kode?` (`string`)
     - `barcode?` (`string`)
     - `favorit?` (`boolean`)
     - `hargaJual` (`number`)
     - `hargaModal` (`number | null`)
     - `kategori` (`string`)
     - `satuan` (`string`)
     - `stok` (`number | null`)
     - `stokMinimum?` (`number | null`) — baru
     - `createdAt` (`number`)
     - `updatedAt` (`number`)

  3. **`transactions`** (`keyPath: 'id'`, index: `createdAt`)
     - `id` (`string`)
     - `createdAt` (`number`)
     - `items` (`TransactionLineItem[]`: `productId`, `jenis`, `namaSaatDijual`, `satuanSaatDijual`, `hargaJualSaatDijual`, `hargaModalSaatDijual`, `qty`, `subtotal`)
     - `subtotal` (`number`)
     - `diskon` (`number`)
     - `total` (`number`)
     - `metodePembayaran` (`'tunai' | 'transfer' | 'qris'`)
     - `jumlahBayar` (`number`)
     - `kembalian` (`number`)
     - `status?` (`'selesai' | 'dibatalkan'`)
     - `canceledAt?` (`number | null`)
     - `cancelReason?` (`string | null`)
     - `stockRestored?` (`boolean`)
     - `staffId?` (`string | null`)
     - `staffName?` (`string | null`)

  4. **`suppliers`** (`keyPath: 'id'`, index: `updatedAt`) — baru di v4
     - `id` (`string`)
     - `nama` (`string`)
     - `whatsapp` (`string`)
     - `alamat` (`string`)
     - `catatan` (`string`)
     - `createdAt` (`number`)
     - `updatedAt` (`number`)

  5. **`stock_movements`** (`keyPath: 'id'`, index: `createdAt`) — baru di v4
     - `id` (`string`)
     - `productId` (`string`)
     - `productName` (`string`)
     - `type` (`'masuk' | 'opname' | 'rusak' | 'retur' | 'penjualan' | 'batal_penjualan'`)
     - `delta` (`number`)
     - `stokSebelum` (`number`)
     - `stokSesudah` (`number`)
     - `hargaModalBaru?` (`number | null`)
     - `supplierId?` (`string | null`)
     - `supplierName?` (`string | null`)
     - `catatan` (`string`)
     - `createdAt` (`number`)

- **Apakah ada perubahan yang memengaruhi file backup lama?**
  - **Ya, sebagian aman tetapi ada dua catatan penting**:
    - **Kompatibel mundur**: File backup lama (`version: 1`) yang belum memiliki `suppliers`, `stockMovements`, `stokMinimum`, `receiptSettings`, atau `displayStyle` **tetap bisa dipulihkan** karena fungsi parser memberikan nilai default (`[]` / `null`).
    - **Kekurangan yang perlu diketahui**: Saat memulihkan file backup (baik lama maupun baru), fungsi `normalizeSettings()` di `src/utils/backup.ts` **tidak menyalin** `loginBgDataUrl` dan `headerBannerDataUrl`, dan fungsi `normalizeTransaction()` **tidak menyalin** `staffId` dan `staffName`. Artinya field-field tersebut akan hilang jika pengguna melakukan restore dari file JSON.

---

## 4. Pengaturan Lokal (`localStorage`) dan Data ke Firestore

### A. Disimpan Lokal di `localStorage`
- **Preferensi tampilan** (`src/utils/displayPreferences.ts`):
  - `kasir_esefha_color_mode_v1` (default baru: `'terang'`)
  - `kasir_esefha_font_size_v1`
  - `kasir_esefha_font_size_manual_v1`
  - `kasir_esefha_display_style_v1`
  - `kasir_esefha_last_theme_id_v1`
- **Pengaturan struk** (`src/utils/receiptSettings.ts`):
  - `kasir_esefha_receipt_settings_v1`
- **Hukum & onboarding & pengingat backup**:
  - `kasir_esefha_legal_consent_v1` (`version`, `acceptedAt`, `acceptedAtIso`)
  - `kasir_esefha_onboarding_done_v1`
  - `kasir_esefha_last_backup_at_v1`
  - `kasir_esefha_backup_snooze_until_v1`
  - `kasir_esefha_first_activity_at_v1`
- **Sesi, branding login & cache staff**:
  - `kasir_esefha_session_entered_v1`
  - `kasir_esefha_has_logged_in`
  - `kasir_esefha_active_uid`
  - `kasir_esefha_login_branding_v1` (kini hanya menyimpan `namaUsaha`, `logoDataUrl`, `loginBgDataUrl`, `accountTier`, `ownerUid`, `kodeAkun`; `headerBannerDataUrl` tidak diduplikasi ke `localStorage`)
  - `kasir_esefha_active_cashier_v1`
  - `kasir_esefha_staff_cache_v1_<UID>`
- **Status sinkronisasi, trial, lisensi & developer**:
  - `kasir_esefha_cloud_outbox_v1`
  - `kasir_esefha_cloud_last_sync_v1`
  - `kasir_esefha_trial_started_at_v2`
  - `kasir_esefha_is_lifetime_v2`
  - `kasir_esefha_account_tier_v1`
  - `kasir_esefha_business_expires_at_v1`
  - `kasir_esefha_is_developer_v1`
  - `kasir_esefha_last_app_opened_at_v1`
  - `kasir_esefha_last_online_check_at_v1`

### B. Disimpan / Dikirim ke Firestore (Khusus Akun Bisnis Aktif & Developer)
- **`users/{userId}`**: `uid`, `email`, `displayName`, `trial_started_at`, `is_lifetime_licensed`, `account_tier` (`trial`/`reguler`/`bisnis`), `business_expires_at`, `activation_note`, `staff_count`, `createdAt`, `updatedAt`.
- **`users/{userId}/store/profile`**: `ownerId`, `namaUsaha`, `logoDataUrl` (maks 350.000 karakter), `loginBgDataUrl` (opsional, maks 250.000 karakter), `headerBannerDataUrl` (opsional, maks 250.000 karakter), `alamat`, `whatsapp`, `themeId`, `cashierLayout`, `clientUpdatedAt`, `createdAt`, `updatedAt`.
- **`users/{userId}/staff/{staffId}`**: `id`, `ownerId`, `username`, `displayName`, `pinHash`, `pinSalt`, `isActive`, `clientCreatedAt`, `clientUpdatedAt`, `createdAt`, `updatedAt`.
- **`users/{userId}/products/{productId}`**: field produk ditambah field opsional baru **`stokMinimum`**.
- **`users/{userId}/transactions/{transactionId}`**: field transaksi termasuk `staffId`, `staffName`, status pembatalan, `cancelReason`, `canceledAt`, `stockRestored`.
- **`users/{userId}/suppliers/{supplierId}`** (koleksi baru): `id`, `ownerId`, `nama`, `whatsapp`, `alamat`, `catatan`, `clientCreatedAt`, `clientUpdatedAt`, `createdAt`, `updatedAt`.
- **`users/{userId}/stock_movements/{movementId}`** (koleksi baru, append-only): `id`, `ownerId`, `productId`, `productName`, `type`, `delta`, `stokSebelum`, `stokSesudah`, `hargaModalBaru`, `supplierId`, `supplierName`, `catatan`, `clientCreatedAt`, `createdAt`.
- **`admins/{adminId}`**: dibaca untuk memverifikasi status admin/developer (tidak bisa ditulis dari klien).

**Field baru yang dikirim ke Firestore dibanding versi awal tanpa Stok & Branding Bisnis**:
- Pada `store/profile`: `loginBgDataUrl`, `headerBannerDataUrl`.
- Pada `products`: `stokMinimum`.
- Pada `users`: `account_tier`, `business_expires_at`, `activation_note`, `staff_count`.
- Pada `transactions`: `staffId`, `staffName`.
- Koleksi baru penuh: `suppliers` dan `stock_movements`.
- Preferensi lokal seperti `colorMode`, `displayStyle`, `fontSize`, `receiptSettings`, dan `legal_consent` **tidak** dikirim ke Firestore.

---

## 5. Security Rules Firestore

- **Apakah Security Rules berubah?** **Ya** (sudah diperluas untuk mendukung `account_tier`, `business_expires_at`, `staff_count`, `loginBgDataUrl`, `headerBannerDataUrl`, `staff`, `stokMinimum`, update `stok` + `hargaModal`, serta koleksi baru `suppliers` dan `stock_movements`). Rules terakhir sebelumnya telah lolos `eslint firestore.rules` dan sudah di-deploy pada sesi sebelumnya.
- **Apakah ada perubahan Rules pada perbaikan reset logo/banner/bg terbaru?** **Tidak ada.**
- **Isi `firestore.rules` yang dipakai sekarang**:

```rules
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$');
    }

    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }

    function isSignedIn() {
      return request.auth != null;
    }

    function isVerified() {
      return isSignedIn() && (request.auth.token.email_verified == true);
    }

    function isOwner(userId) {
      return isVerified() && request.auth.uid == userId;
    }

    function isAdmin() {
      return isVerified()
        && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }

    function userExists(userId) {
      return exists(/databases/$(database)/documents/users/$(userId));
    }

    function isBusinessActiveData(data) {
      return ('account_tier' in data)
        && data.account_tier == 'bisnis'
        && ('business_expires_at' in data)
        && data.business_expires_at is timestamp
        && data.business_expires_at > request.time;
    }

    function isBusinessActive(userId) {
      let userDoc = get(/databases/$(database)/documents/users/$(userId));
      return isBusinessActiveData(userDoc.data);
    }

    function hasFullAccess(userId) {
      return (isOwner(userId) && isAdmin()) || isBusinessActive(userId);
    }

    function isValidNewUserDoc(data, userId) {
      return data.keys().hasAll([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'account_tier', 'staff_count', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.uid)
        && data.uid == request.auth.uid
        && data.uid == userId
        && data.email is string && data.email.size() <= 320
        && data.email == request.auth.token.email
        && request.auth.token.email_verified == true
        && data.displayName is string && data.displayName.size() <= 120
        && data.is_lifetime_licensed == false
        && (!('account_tier' in data) || data.account_tier == 'trial')
        && (!('staff_count' in data) || (data.staff_count is int && data.staff_count == 0))
        && data.trial_started_at == request.time
        && data.createdAt == request.time
        && data.updatedAt == request.time;
    }

    function isValidUserUpdateByAdmin(data) {
      return data.keys().hasOnly([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'account_tier', 'business_expires_at',
          'activation_note', 'staff_count', 'createdAt', 'updatedAt'
        ])
        && data.is_lifetime_licensed is bool
        && (!('account_tier' in data) || data.account_tier in ['trial', 'reguler', 'bisnis'])
        && (!('business_expires_at' in data) || data.business_expires_at == null || data.business_expires_at is timestamp)
        && (!('activation_note' in data) || (data.activation_note is string && data.activation_note.size() <= 250))
        && data.updatedAt == request.time;
    }

    function isValidStoreProfile(data, userId) {
      return data.keys().hasAll([
          'ownerId', 'namaUsaha', 'logoDataUrl', 'alamat', 'whatsapp',
          'themeId', 'cashierLayout', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'ownerId', 'namaUsaha', 'logoDataUrl', 'loginBgDataUrl', 'headerBannerDataUrl',
          'alamat', 'whatsapp', 'themeId', 'cashierLayout',
          'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.namaUsaha is string && data.namaUsaha.size() >= 1 && data.namaUsaha.size() <= 80
        && (data.logoDataUrl == null || (data.logoDataUrl is string && data.logoDataUrl.size() <= 350000))
        && (!('loginBgDataUrl' in data) || data.loginBgDataUrl == null || (data.loginBgDataUrl is string && data.loginBgDataUrl.size() <= 250000))
        && (!('headerBannerDataUrl' in data) || data.headerBannerDataUrl == null || (data.headerBannerDataUrl is string && data.headerBannerDataUrl.size() <= 250000))
        && data.alamat is string && data.alamat.size() <= 240
        && data.whatsapp is string && data.whatsapp.size() <= 30
        && data.themeId in ['zamrud', 'biru', 'merah', 'kopi', 'nila', 'oranye', 'grafit', 'malam']
        && data.cashierLayout in ['daftar', 'kotak']
        && data.clientUpdatedAt is number && data.clientUpdatedAt >= 0
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isValidStaffMember(data, userId, staffId) {
      return data.keys().hasAll([
          'id', 'ownerId', 'username', 'displayName', 'pinHash', 'pinSalt',
          'isActive', 'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'id', 'ownerId', 'username', 'displayName', 'pinHash', 'pinSalt',
          'isActive', 'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.id)
        && data.id == staffId
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.username is string && data.username.size() >= 3 && data.username.size() <= 32
        && data.username.matches('^[a-z0-9._\\-]+$')
        && data.displayName is string && data.displayName.size() >= 1 && data.displayName.size() <= 60
        && data.pinHash is string && data.pinHash.size() >= 32 && data.pinHash.size() <= 128
        && data.pinSalt is string && data.pinSalt.size() >= 16 && data.pinSalt.size() <= 64
        && data.isActive is bool
        && data.clientCreatedAt is number && data.clientCreatedAt >= 0
        && data.clientUpdatedAt is number && data.clientUpdatedAt >= 0
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isValidProduct(data, userId, productId) {
      return data.keys().hasAll([
          'id', 'ownerId', 'jenis', 'nama', 'kode', 'barcode', 'favorit',
          'hargaJual', 'hargaModal', 'kategori', 'satuan', 'stok',
          'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'id', 'ownerId', 'jenis', 'nama', 'kode', 'barcode', 'favorit',
          'hargaJual', 'hargaModal', 'kategori', 'satuan', 'stok', 'stokMinimum',
          'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.id)
        && data.id == productId
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.jenis in ['produk', 'jasa']
        && data.nama is string && data.nama.size() >= 1 && data.nama.size() <= 120
        && data.kode is string && data.kode.size() <= 64
        && data.barcode is string && data.barcode.size() <= 80
        && data.favorit is bool
        && data.hargaJual is number && data.hargaJual >= 0
        && (data.hargaModal == null || (data.hargaModal is number && data.hargaModal >= 0))
        && data.kategori is string && data.kategori.size() <= 64
        && data.satuan is string && data.satuan.size() <= 40
        && (data.stok == null || (data.stok is number && data.stok >= 0))
        && (!('stokMinimum' in data) || data.stokMinimum == null || (data.stokMinimum is number && data.stokMinimum >= 0))
        && data.clientCreatedAt is number && data.clientCreatedAt >= 0
        && data.clientUpdatedAt is number && data.clientUpdatedAt >= 0
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isValidSupplier(data, userId, supplierId) {
      return data.keys().hasAll([
          'id', 'ownerId', 'nama', 'whatsapp', 'alamat', 'catatan',
          'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'id', 'ownerId', 'nama', 'whatsapp', 'alamat', 'catatan',
          'clientCreatedAt', 'clientUpdatedAt', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.id)
        && data.id == supplierId
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.nama is string && data.nama.size() >= 1 && data.nama.size() <= 100
        && data.whatsapp is string && data.whatsapp.size() <= 30
        && data.alamat is string && data.alamat.size() <= 240
        && data.catatan is string && data.catatan.size() <= 250
        && data.clientCreatedAt is number && data.clientCreatedAt >= 0
        && data.clientUpdatedAt is number && data.clientUpdatedAt >= 0
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isValidStockMovement(data, userId, movementId) {
      return data.keys().hasAll([
          'id', 'ownerId', 'productId', 'productName', 'type', 'delta',
          'stokSebelum', 'stokSesudah', 'catatan', 'clientCreatedAt', 'createdAt'
        ])
        && data.keys().hasOnly([
          'id', 'ownerId', 'productId', 'productName', 'type', 'delta',
          'stokSebelum', 'stokSesudah', 'hargaModalBaru', 'supplierId', 'supplierName',
          'catatan', 'clientCreatedAt', 'createdAt'
        ])
        && isValidId(data.id)
        && data.id == movementId
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && isValidId(data.productId)
        && data.productName is string && data.productName.size() >= 1 && data.productName.size() <= 120
        && data.type in ['masuk', 'opname', 'rusak', 'retur', 'penjualan', 'batal_penjualan']
        && data.delta is number
        && data.stokSebelum is number && data.stokSebelum >= 0
        && data.stokSesudah is number && data.stokSesudah >= 0
        && (!('hargaModalBaru' in data) || data.hargaModalBaru == null || (data.hargaModalBaru is number && data.hargaModalBaru >= 0))
        && (!('supplierId' in data) || data.supplierId == null || isValidId(data.supplierId))
        && (!('supplierName' in data) || data.supplierName == null || (data.supplierName is string && data.supplierName.size() <= 100))
        && data.catatan is string && data.catatan.size() <= 200
        && data.clientCreatedAt is number && data.clientCreatedAt >= 0
        && data.createdAt is timestamp;
    }

    function isValidTransactionItem(item) {
      return item is map
        && item.keys().hasOnly([
          'productId', 'jenis', 'namaSaatDijual', 'satuanSaatDijual',
          'hargaJualSaatDijual', 'hargaModalSaatDijual', 'qty', 'subtotal'
        ])
        && isValidId(item.productId)
        && item.jenis in ['produk', 'jasa']
        && item.namaSaatDijual is string && item.namaSaatDijual.size() >= 1 && item.namaSaatDijual.size() <= 120
        && item.satuanSaatDijual is string && item.satuanSaatDijual.size() <= 40
        && item.hargaJualSaatDijual is number && item.hargaJualSaatDijual >= 0
        && (item.hargaModalSaatDijual == null || (item.hargaModalSaatDijual is number && item.hargaModalSaatDijual >= 0))
        && item.qty is int && item.qty >= 1 && item.qty <= 100000
        && item.subtotal is number && item.subtotal >= 0;
    }

    function isValidTransaction(data, userId, transactionId) {
      return data.keys().hasAll([
          'id', 'ownerId', 'clientCreatedAt', 'items', 'subtotal', 'diskon', 'total',
          'metodePembayaran', 'jumlahBayar', 'kembalian', 'status',
          'canceledAt', 'cancelReason', 'stockRestored', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'id', 'ownerId', 'clientCreatedAt', 'items', 'subtotal', 'diskon', 'total',
          'metodePembayaran', 'jumlahBayar', 'kembalian', 'status',
          'canceledAt', 'cancelReason', 'stockRestored', 'staffId', 'staffName',
          'createdAt', 'updatedAt'
        ])
        && isValidId(data.id)
        && data.id == transactionId
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.clientCreatedAt is number && data.clientCreatedAt >= 0
        && data.items is list && data.items.size() >= 1 && data.items.size() <= 50
        && isValidTransactionItem(data.items[0])
        && (data.items.size() < 2 || isValidTransactionItem(data.items[1]))
        && (data.items.size() < 3 || isValidTransactionItem(data.items[2]))
        && (data.items.size() < 4 || isValidTransactionItem(data.items[3]))
        && (data.items.size() < 5 || isValidTransactionItem(data.items[4]))
        && data.subtotal is number && data.subtotal >= 0
        && data.diskon is number && data.diskon >= 0 && data.diskon <= data.subtotal
        && data.total is number && data.total >= 0
        && data.total == data.subtotal - data.diskon
        && data.metodePembayaran in ['tunai', 'transfer', 'qris']
        && data.jumlahBayar is number && data.jumlahBayar >= 0
        && data.kembalian is number && data.kembalian >= 0
        && data.status in ['selesai', 'dibatalkan']
        && (data.canceledAt == null || (data.canceledAt is number && data.canceledAt >= 0))
        && (data.cancelReason == null || (data.cancelReason is string && data.cancelReason.size() >= 1 && data.cancelReason.size() <= 250))
        && data.stockRestored is bool
        && (!('staffId' in data) || data.staffId == null || (data.staffId is string && data.staffId.size() >= 1 && data.staffId.size() <= 128))
        && (!('staffName' in data) || data.staffName == null || (data.staffName is string && data.staffName.size() >= 1 && data.staffName.size() <= 80))
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    match /users/{userId} {
      allow get: if (isOwner(userId) || isAdmin()) && isValidId(userId);
      allow list: if isAdmin();
      allow create: if isOwner(userId) && isValidId(userId)
        && isValidNewUserDoc(incoming(), userId);
      allow update: if isValidId(userId) && (
        (isOwner(userId)
          && incoming().uid == existing().uid
          && incoming().email == existing().email
          && incoming().trial_started_at == existing().trial_started_at
          && incoming().is_lifetime_licensed == existing().is_lifetime_licensed
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt == request.time
          && (
            (incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'updatedAt'])
              && incoming().displayName is string && incoming().displayName.size() <= 120)
            ||
            (incoming().diff(existing()).affectedKeys().hasOnly(['staff_count', 'updatedAt'])
              && incoming().staff_count is int && incoming().staff_count >= 0 && incoming().staff_count <= 9
              && hasFullAccess(userId))
          ))
        ||
        (isAdmin()
          && isValidUserUpdateByAdmin(incoming())
          && incoming().uid == existing().uid
          && incoming().email == existing().email
          && incoming().displayName == existing().displayName
          && incoming().trial_started_at == existing().trial_started_at
          && incoming().createdAt == existing().createdAt
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'is_lifetime_licensed', 'account_tier', 'business_expires_at',
            'activation_note', 'updatedAt'
          ]))
      );
      allow delete: if false;

      match /store/{docId} {
        allow get: if (isOwner(userId) || isAdmin()) && isValidId(userId) && docId == 'profile';
        allow create: if isOwner(userId) && isValidId(userId) && docId == 'profile'
          && isValidStoreProfile(incoming(), userId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && docId == 'profile'
          && isValidStoreProfile(incoming(), userId)
          && incoming().ownerId == existing().ownerId
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt is timestamp
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'namaUsaha', 'logoDataUrl', 'loginBgDataUrl', 'headerBannerDataUrl',
            'alamat', 'whatsapp', 'themeId', 'cashierLayout',
            'clientUpdatedAt', 'updatedAt'
          ])
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if false;
      }

      match /staff/{staffId} {
        allow get: if (isOwner(userId) || isAdmin()) && isValidId(userId) && isValidId(staffId);
        allow list: if (isOwner(userId) || isAdmin()) && isValidId(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(staffId)
          && isValidStaffMember(incoming(), userId, staffId)
          && incoming().createdAt == request.time
          && incoming().updatedAt == request.time
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && isValidId(staffId)
          && isValidStaffMember(incoming(), userId, staffId)
          && incoming().id == existing().id
          && incoming().ownerId == existing().ownerId
          && incoming().clientCreatedAt == existing().clientCreatedAt
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt == request.time
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'username', 'displayName', 'pinHash', 'pinSalt', 'isActive',
            'clientUpdatedAt', 'updatedAt'
          ])
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(staffId)
          && userExists(userId)
          && hasFullAccess(userId);
      }

      match /products/{productId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(productId);
        allow list: if isOwner(userId) && isValidId(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && isValidProduct(incoming(), userId, productId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && isValidProduct(incoming(), userId, productId)
          && incoming().id == existing().id
          && incoming().ownerId == existing().ownerId
          && incoming().clientCreatedAt == existing().clientCreatedAt
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt is timestamp
          && (
            incoming().diff(existing()).affectedKeys().hasOnly([
              'jenis', 'nama', 'kode', 'barcode', 'favorit',
              'hargaJual', 'hargaModal', 'kategori', 'satuan', 'stok', 'stokMinimum',
              'clientUpdatedAt', 'updatedAt'
            ]) ||
            incoming().diff(existing()).affectedKeys().hasOnly([
              'stok', 'clientUpdatedAt', 'updatedAt'
            ]) ||
            incoming().diff(existing()).affectedKeys().hasOnly([
              'stok', 'hargaModal', 'clientUpdatedAt', 'updatedAt'
            ])
          )
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && userExists(userId)
          && hasFullAccess(userId);
      }

      match /transactions/{transactionId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(transactionId);
        allow list: if isOwner(userId) && isValidId(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(transactionId)
          && isValidTransaction(incoming(), userId, transactionId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && (
            incoming().status == 'selesai' ||
            (incoming().status == 'dibatalkan' && incoming().cancelReason is string)
          )
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && isValidId(transactionId)
          && isValidTransaction(incoming(), userId, transactionId)
          && existing().status == 'selesai'
          && incoming().status == 'dibatalkan'
          && incoming().cancelReason is string
          && incoming().canceledAt is number
          && incoming().id == existing().id
          && incoming().ownerId == existing().ownerId
          && incoming().clientCreatedAt == existing().clientCreatedAt
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt is timestamp
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'status', 'canceledAt', 'cancelReason', 'stockRestored', 'updatedAt'
          ])
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if false;
      }

      match /suppliers/{supplierId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(supplierId);
        allow list: if isOwner(userId) && isValidId(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && isValidSupplier(incoming(), userId, supplierId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && isValidSupplier(incoming(), userId, supplierId)
          && incoming().id == existing().id
          && incoming().ownerId == existing().ownerId
          && incoming().clientCreatedAt == existing().clientCreatedAt
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt is timestamp
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'nama', 'whatsapp', 'alamat', 'catatan', 'clientUpdatedAt', 'updatedAt'
          ])
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && userExists(userId)
          && hasFullAccess(userId);
      }

      match /stock_movements/{movementId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(movementId);
        allow list: if isOwner(userId) && isValidId(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(movementId)
          && isValidStockMovement(incoming(), userId, movementId)
          && incoming().createdAt is timestamp
          && userExists(userId)
          && hasFullAccess(userId);
        allow update: if false;
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(movementId)
          && userExists(userId)
          && hasFullAccess(userId);
      }
    }

    match /admins/{adminId} {
      allow get: if isVerified() && request.auth.uid == adminId;
      allow list, create, update, delete: if false;
    }
  }
}
```

> Disarankan untuk tetap meninjau dan menguji ulang rules ini (misalnya lewat Firebase Emulator) sebelum dibagikan luas, karena validasi item transaksi saat ini memeriksa secara eksplisit hingga 5 elemen pertama (`items[0]`..`items[4]`) meskipun batas ukuran array `items.size() <= 50`.

---

## 6. Isi Konfigurasi Lisensi (`src/config/lisensi.ts`)

- **Tanggal Promo**: `31 Desember 2027`
- **Nomor WhatsApp (disamarkan)**: `+62858****9394`
- **Maksimum Staff Akun Bisnis**: `9`
- **Paket Dasar (`Akun Reguler`)**:
  - Skema bayar: `Sekali bayar`
  - Harga normal: `Rp199.000`
  - Harga promo: `Rp99.500`
  - Label promo: `Harga perkenalan sampai 31 Desember 2027`
- **Paket Tahunan (`Akun Bisnis`)**:
  - Harga: `Rp349.000 per tahun`
  - Label: `Tersedia`
- **Label Kategori Akun**: `trial` (`Trial`), `reguler` (`Akun Reguler`), `bisnis` (`Akun Bisnis`), khusus `Developer`.
- **Kode Akun**: diambil dari 6 karakter terakhir UID pengguna (huruf kapital).

---

## 7. Masalah yang Diketahui, Peringatan Build, dan Hal yang Belum Diuji

- **Masalah yang Diketahui**:
  1. `src/config/hukum.ts` masih memakai teks placeholder `[TANGGAL]`, `[WHATSAPP_BISNIS]`, dan `[EMAIL_BISNIS]` yang perlu diisi sebelum dirilis resmi.
  2. `src/utils/backup.ts`: `normalizeSettings()` belum memulihkan `loginBgDataUrl` dan `headerBannerDataUrl`, dan `normalizeTransaction()` belum memulihkan `staffId` dan `staffName` saat melakukan restore file backup JSON.
  3. Validasi array transaksi di `firestore.rules` hanya memeriksa secara eksplisit `items[0]` sampai `items[4]` untuk daftar yang boleh berisi hingga 50 item.
  4. Jika logo/banner/background login sudah sempat tertimpa `null` di IndexedDB atau Firestore sebelum perbaikan terbaru diterapkan, gambar tersebut harus diunggah ulang satu kali oleh pemilik akun.
  5. Berkas `docs/HANDOVER.md` dibuat setelah `REVIEW.md` dihapus di sesi lain (perhatikan bila masih membutuhkan catatan review lama).
- **Peringatan Build**:
  - Pemeriksaan terakhir lulus bersih: `tsc --noEmit` sukses tanpa error dan `vite build` sukses (`Build succeeded - the applet is compiled`).
  - Peringatan non-fatal spesifik (seperti ukuran bundle/chunk jika ada): **tidak yakin** karena output peringatan rinci tidak ditampilkan oleh alat kompilasi terakhir.
- **Hal yang Belum Diuji**:
  - Uji coba langsung di perangkat fisik (Android PWA & iOS Safari PWA) untuk memastikan logo, banner header, dan background login benar-benar bertahan setelah aplikasi ditutup berhari-hari dan setelah update Service Worker.
  - Uji skenario offline penuh setelah perubahan `authReady` dan cache login branding.
  - Uji unggah gambar beresolusi/ukuran sangat besar untuk memastikan loop kompresi bertahap dan pesan error berjalan baik di browser ponsel.
  - Uji alur Barang Masuk (HPP rata-rata/ganti), Barang Keluar batch, Opname batch, Mutasi Stok, dan Supplier end-to-end dengan sinkronisasi Firestore antar dua perangkat.
  - Uji pemulihan (restore) file backup versi lama secara langsung di UI.

---

## 8. Commit Terakhir

**Tidak yakin.** Lingkungan kerja ini tidak memiliki repositori `.git`, sehingga hash commit terakhir maupun daftar commit tidak dapat dibaca dari sini. Silakan cek langsung pada panel GitHub atau halaman repository GitHub milikmu untuk melihat commit terbaru setelah kamu melakukan push.
