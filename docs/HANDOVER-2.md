# LAPORAN PERUBAHAN TERBARU PROYEK — KASIR ESEFHA (KINI MEJANOTA)

Dokumen ini merangkum seluruh perubahan pada proyek sejak laporan serah terima sebelumnya (`docs/HANDOVER.md`), ditulis dalam bahasa sederhana agar mudah dipahami.

> Catatan kejujuran: Lingkungan kerja ini tidak memiliki folder `.git`, sehingga riwayat commit dan perbandingan per-commit **tidak dapat dipastikan sepenuhnya**. Hal yang tidak bisa diverifikasi langsung dari berkas yang ada ditulis **tidak yakin**.

---

## 1. Perubahan per Fitur

Berikut perubahan dan fitur baru yang ditambahkan sejak `docs/HANDOVER.md`:

- **Penggantian Merek ke MejaNota dan Aset Logo/Ikon Baru**
  - Apa yang berubah: Nama tampilan aplikasi diganti dari "Kasir Esefha" menjadi **MejaNota**, lengkap dengan logo baru (versi terang dan gelap transparan), ikon aplikasi PWA berbagai ukuran, dan favicon baru. Logo lama sudah dihapus dari folder `public/`.
  - Alasan: Penyeragaman merek dagang produk agar lebih ringkas dan mudah dikenali pengguna.
  - Berkas: `src/components/BrandLogo.tsx`, `index.html`, `metadata.json`, `vite.config.ts`, `public/logo-mejanota.png`, `public/logo-mejanota-dark.png`, `public/favicon.ico`, `public/icons/*`, serta berkas tampilan lain yang dirinci di Bagian 5.

- **Halaman Awal (Landing Gate) & Kejelasan Paket Dasar**
  - Apa yang berubah: Halaman pembuka sebelum masuk aplikasi (`PwaLandingGate`) dibangun ulang untuk tampilan desktop (latar foto penuh, logo lebih besar, daftar fitur asli, tombol aksi jelas) dan tampilan mobile (kartu efek buram transparan, tata letak kartu bertumpuk, dan jendela pop-up `Lihat detail` berisi teks polos). Rincian Paket Dasar (Akun Reguler) juga diperjelas bahwa berlaku untuk 1 perangkat secara lokal tanpa sinkronisasi cloud.
  - Alasan: Memberikan informasi yang jujur dan mudah dibaca calon pengguna mengenai perbedaan Akun Reguler dan Akun Bisnis.
  - Berkas: `src/components/PwaLandingGate.tsx`, `src/config/lisensi.ts`.

- **Perbaikan Restore Backup JSON**
  - Apa yang berubah: Fungsi pemulihan backup kini ikut menyalin kembali `loginBgDataUrl` dan `headerBannerDataUrl` (hanya jika diawali `data:image/`) serta `staffId` dan `staffName` pada transaksi.
  - Alasan: Menutup kekurangan yang tercatat di `docs/HANDOVER.md`, di mana keempat data tersebut sebelumnya hilang saat pengguna memulihkan file backup JSON.
  - Berkas: `src/utils/backup.ts`.

- **Keamanan Pemilik: PIN Owner & Mode Perangkat Kasir**
  - Apa yang berubah: Fitur baru agar pemilik usaha dapat menetapkan PIN Owner (4–6 digit, disimpan dalam bentuk hash + salt di perangkat lokal) dengan pembatasan percobaan salah (maksimal 5 kali, lalu terkunci sementara 5 menit) serta opsi **Mode Perangkat Kasir** untuk membatasi akses sensitif di perangkat yang dipakai bersama kasir. Ditambahkan juga alur autentikasi ulang Google Owner.
  - Alasan: Melindungi pengaturan penting toko dan akun Owner ketika satu perangkat digunakan bersama karyawan kasir.
  - Berkas: `src/utils/ownerSecurity.ts` (baru), `src/components/OwnerSecuritySection.tsx` (baru), `src/firebase.ts`, `src/components/PwaLoginPage.tsx`, `src/components/SettingsPage.tsx`, `src/App.tsx`.

- **Backend Cloudflare Worker & Persiapan Pembayaran Otomatis Mayar API v2**
  - Apa yang berubah: Ditambahkan lapisan API server berbasis Cloudflare Worker di bawah jalur `/api/*` yang berdampingan dengan file statis `./dist`. Endpoint yang disiapkan meliputi:
    - `POST /api/checkout`: membuat pesanan berstatus `pending` terlebih dahulu di server lalu membuat tagihan ke Mayar API v2.
    - `POST /api/webhook/mayar`: memverifikasi token webhook, mencocokkan nominal/status lunas, menerapkan idempotency (anti aktivasi ganda) lewat koleksi `payment_events`, dan memperbarui status pesanan serta lisensi pengguna secara atomik.
    - `GET /api/status`: mengembalikan status pesanan dan status lisensi aktual dari server (tidak percaya begitu saja pada parameter redirect URL).
    - `POST /api/admin/entitlement`: aktivasi/pencabutan lisensi manual dari halaman Admin kini wajib melewati backend terverifikasi, bukan menulis langsung dari browser.
  - Alasan: Mencegah celah manipulasi paket/lisensi dari sisi browser dan menjaga agar kunci rahasia Mayar serta kredensial Service Account tidak pernah masuk ke bundle aplikasi frontend.
  - Berkas: `worker/index.ts` (baru), `worker/firebaseAuth.ts` (baru), `worker/firestoreRest.ts` (baru), `src/utils/paymentApi.ts` (baru), `wrangler.jsonc`, `vite.config.ts`, `.gitignore`, `.env.example`, `firebase-blueprint.json`, `firestore.rules`, `src/components/AdminPage.tsx`, `src/components/LicensePage.tsx`, `src/App.tsx`.

- **Saklar Sementara Checkout Mayar (`MAYAR_CHECKOUT_ENABLED = false`)**
  - Apa yang berubah: Ditambahkan konfigurasi `MAYAR_CHECKOUT_ENABLED = false` di `src/config/lisensi.ts`. Selama bernilai `false`, halaman Lisensi tetap menjadikan pemesanan via WhatsApp sebagai tombol utama, menyembunyikan tombol checkout otomatis Mayar, dan tombol segarkan status membaca langsung dari Firestore.
  - Alasan: Akun Mayar masih menunggu proses verifikasi sehingga aplikasi tetap bisa dipakai dan dirilis sementara lewat alur manual WhatsApp.
  - Berkas: `src/config/lisensi.ts`, `src/components/LicensePage.tsx`.

- **Penguatan Cache Status Akun Lokal & Fail-Closed Admin**
  - Apa yang berubah: Fungsi `checkIsAdmin()` sekarang bersifat *fail-closed* (jika pemeriksaan gagal, akses developer lokal langsung direset ke `false`). Cache tier/status lokal kini diikat ke UID akun aktif (`kasir_esefha_tier_owner_uid_v1`) dan dibersihkan saat pengguna keluar akun atau ketika UID berbeda.
  - Alasan: Mencegah sisa status akun sebelumnya terbawa ke akun lain di browser/perangkat yang sama.
  - Berkas: `src/db/firebaseSync.ts`.

- **Dokumen Hukum (Kontak Terisi & Perbaikan Kata Ganti)**
  - Apa yang berubah: Tanggal berlaku, kontak WhatsApp bisnis, dan email bisnis di `src/config/hukum.ts` sudah diisi (tidak lagi berupa placeholder `[...]`). Kata ganti di baris 103 juga diseragamkan menjadi bentuk formal `"Anda"`.
  - Alasan: Melengkapi dokumen Kebijakan Privasi dan Ketentuan Layanan agar siap ditampilkan kepada pengguna.
  - Berkas: `src/config/hukum.ts`.

- **Fitur Layar Pelanggan & Add-on**
  - Apakah ada fitur baru terkait **layar pelanggan** (*customer display*) atau **add-on**? **Tidak ada** di dalam kode `src/` saat ini.

---

## 2. Perubahan Data

### A. Struktur IndexedDB Lokal
- **Apakah berubah?** **Tidak.**
- **Versi Database**: tetap `DB_VERSION = 4` (`kasir_esefha_db_<UID>`, `kasir_esefha_db_demo`, `kasir_esefha_db`).
- **Daftar Tabel (Object Store)**: tetap 5 tabel yang sama:
  1. `settings` (`keyPath: 'id'`)
  2. `products` (`keyPath: 'id'`)
  3. `transactions` (`keyPath: 'id'`)
  4. `suppliers` (`keyPath: 'id'`)
  5. `stock_movements` (`keyPath: 'id'`)

### B. Kunci Baru di `localStorage`
- `kasir_esefha_owner_pin_v1_<UID>` — hash + salt PIN Owner per akun (`src/utils/ownerSecurity.ts`).
- `kasir_esefha_owner_pin_attempts_v1_<UID>` — hitungan salah & waktu kunci sementara PIN Owner (`src/utils/ownerSecurity.ts`).
- `kasir_esefha_cashier_device_mode_v1_<UID>` — status aktif/nonaktif Mode Perangkat Kasir (`src/utils/ownerSecurity.ts`).
- `kasir_esefha_pending_order_v1` — menyimpan ID order Mayar terakhir yang masih menunggu verifikasi (`src/utils/paymentApi.ts`).
- `kasir_esefha_tier_owner_uid_v1` — mengikat cache tier/lisensi lokal ke UID akun yang sedang login (`src/db/firebaseSync.ts`).

### C. Field Baru & Koleksi Baru di Firestore
- **Field baru pada dokumen `users/{userId}`** (ditulis oleh backend Worker/Service Account, tidak bisa diubah dari browser):
  - `plan_code` (`'regular' | 'business'` atau `null`)
  - `paid_at` (`timestamp`)
  - `last_order_id` (`string`)
  - `license_source` (`'mayar' | 'admin' | 'revoked'`)
- **Koleksi baru `/orders/{orderId}`**: menyimpan catatan pesanan pembayaran otomatis (`orderId`, `uid`, `email`, `plan`, `expectedAmount`, `status`, `mayarInvoiceId`, `mayarTransactionId`, `paymentUrl`, `paidAt`, `expiresAt`, `createdAt`, `updatedAt`).
- **Koleksi baru `/payment_events/{eventId}`**: menyimpan kunci idempotensi webhook agar satu pembayaran tidak pernah mengaktifkan lisensi dua kali (`orderId`, `mayarInvoiceId`, `mayarTxId`, `amount`, `receivedAt`).

### D. Dampak pada Backup Lama
- **Tidak merusak backup lama** (format tetap kompatibel mundur untuk file backup `version: 1`; field yang belum ada di file lama akan diberi nilai bawaan).
- **Malah lebih lengkap saat restore**: pemulihan file backup sekarang sudah ikut mengembalikan `loginBgDataUrl`, `headerBannerDataUrl`, `staffId`, dan `staffName`.

---

## 3. Security Rules Firestore

- **Apakah ada perubahan sejak `docs/HANDOVER.md`?** **Ya.**

### Perbedaan Utama dari Versi Sebelumnya
1. **Field entitlement/lisensi kini read-only untuk semua klien (termasuk admin di browser)**:
   - Di `isValidUserUpdateByAdmin()`, ditambahkan field `plan_code`, `paid_at`, `last_order_id`, dan `license_source` ke daftar `hasOnly`, serta dihapus validasi tulis untuk `is_lifetime_licensed`, `account_tier`, dan `business_expires_at`.
   - Di `match /users/{userId}` cabang `isAdmin()`, ditambahkan syarat `incoming().is_lifetime_licensed == existing().is_lifetime_licensed` dan daftar `affectedKeys().hasOnly(...)` dipersempit dari `['is_lifetime_licensed', 'account_tier', 'business_expires_at', 'activation_note', 'updatedAt']` menjadi hanya **`['activation_note', 'updatedAt']`**. Artinya perubahan paket/lisensi hanya bisa dilakukan lewat backend Worker (Service Account).
2. **Stempel waktu `updatedAt` diperketat ke waktu server (`request.time`)**:
   - Pada operasi `update` di subkoleksi `store/profile`, `products`, `transactions`, dan `suppliers`, syarat `incoming().updatedAt is timestamp` diperketat menjadi `incoming().updatedAt == request.time`.
3. **Koleksi baru `/orders/{orderId}`**:
   - `get` dan `list` hanya diizinkan untuk pemilik pesanan (`isVerified() && resource.data.uid == request.auth.uid`) atau `isAdmin()`.
   - `create`, `update`, dan `delete` ditutup total (`if false`).
4. **Koleksi baru `/payment_events/{eventId}`**:
   - Seluruh operasi `read` dan `write` ditutup total untuk klien (`if false`), hanya diakses oleh backend Worker/Service Account.

### Isi Lengkap `firestore.rules` yang Dipakai Sekarang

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
          'plan_code', 'paid_at', 'last_order_id', 'license_source',
          'activation_note', 'staff_count', 'createdAt', 'updatedAt'
        ])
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
          && incoming().is_lifetime_licensed == existing().is_lifetime_licensed
          && incoming().createdAt == existing().createdAt
          && incoming().diff(existing()).affectedKeys().hasOnly([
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
          && incoming().updatedAt == request.time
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
          && incoming().updatedAt == request.time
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
          && incoming().updatedAt == request.time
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
          && incoming().updatedAt == request.time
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

    match /orders/{orderId} {
      allow get: if isValidId(orderId) && (
        (isVerified() && resource.data.uid == request.auth.uid) || isAdmin()
      );
      allow list: if isAdmin() || (isVerified() && resource.data.uid == request.auth.uid);
      allow create, update, delete: if false;
    }

    match /payment_events/{eventId} {
      allow read, write: if false;
    }
  }
}
```

---

## 4. Jawaban Pertanyaan Berdasarkan Kode

### a. Apakah akun `trial` dan akun `reguler` (sekali bayar) masih bisa menulis produk dan transaksi ke Firestore?
- **Tidak bisa.**
- Pada `firestore.rules`, seluruh penulisan (`create`, `update`, `delete`) pada koleksi `store`, `staff`, `products`, `transactions`, `suppliers`, dan `stock_movements` wajib lolos syarat `userExists(userId)` **dan** `hasFullAccess(userId)`.
- **Kondisi yang mengizinkan** di `hasFullAccess(userId)` hanya dua:
  1. Pemilik adalah admin/developer (`isOwner(userId) && isAdmin()`, yaitu email terverifikasi dan ada dokumen di `/admins/{uid}`), **atau**
  2. Akun Bisnis aktif (`account_tier == 'bisnis'`, `business_expires_at` bertipe `timestamp`, dan `business_expires_at > request.time`).
- **Kondisi yang menolak**:
  - Akun `trial`, akun `reguler` (`account_tier == 'reguler'`, meskipun `is_lifetime_licensed == true`), atau akun `bisnis` yang masa aktifnya sudah habis (`business_expires_at <= request.time`).
  - Pengguna yang belum login, UID tidak cocok, atau email belum terverifikasi (`email_verified != true`).
  - Data yang tidak lolos validasi skema atau gagal memenuhi `updatedAt == request.time` pada operasi `update`.
- **Pengecualian kecil**: Akun `trial` / `reguler` tetap boleh membuat dokumen root `/users/{uid}` saat pertama mendaftar (wajib `is_lifetime_licensed == false` dan `account_tier == 'trial'`), mengubah `displayName` di `/users/{uid}`, serta membaca (`get`/`list`) koleksi miliknya sendiri.

### b. Fungsi mana yang menggantikan `isTrialActive`, jika sudah dihapus?
- `isTrialActive` saat ini **tidak dihapus** — ia masih ada sebagai variabel lokal (`const isTrialActive`) di `src/components/AdminPage.tsx` (baris 688, 692, 727) hanya untuk menampilkan badge status di daftar pengguna admin.
- Untuk pengecekan status akses/trial di aplikasi, fungsi yang dipakai sekarang adalah **`getTrialStatus()`** dan **`getTrialDaysRemaining()`** di `src/db/firebaseSync.ts`, serta aturan **`hasFullAccess(userId)`** / **`isBusinessActive(userId)`** di `firestore.rules`.
- Apakah dulu pernah ada fungsi ekspor bernama `isTrialActive` sebelum `docs/HANDOVER.md`: **tidak yakin**, karena tidak ada riwayat `.git` di lingkungan kerja ini.

### c. Apakah restore backup sekarang sudah memulihkan `loginBgDataUrl`, `headerBannerDataUrl`, `staffId`, dan `staffName`?
- **Ya, keempatnya sudah dipulihkan.**
  - `normalizeSettings()` di `src/utils/backup.ts` memulihkan `loginBgDataUrl` (baris 144–147) dan `headerBannerDataUrl` (baris 148–152) bila nilainya bertipe string dan diawali `'data:image/'`.
  - `normalizeTransaction()` di `src/utils/backup.ts` memulihkan `staffId` (baris 381–384 & 404, maks 128 karakter) dan `staffName` (baris 385–388 & 405, maks 80 karakter).

### d. Apakah placeholder di `src/config/hukum.ts` sudah diisi?
- **Ya, sudah diisi semua.** `TANGGAL_BERLAKU`, `WHATSAPP_BISNIS`, dan `EMAIL_BISNIS` tidak lagi memakai teks placeholder `[...]`. Nomor WhatsApp dan email asli sengaja tidak dicantumkan di laporan ini.

---

## 5. Penggantian Nama

Teks dan konfigurasi tampilan produk sudah diganti dari **"Kasir Esefha"** menjadi **"MejaNota"**.

- **Daftar berkas yang memuat nama `MejaNota`** (21 berkas):
  1. `index.html`
  2. `metadata.json`
  3. `vite.config.ts`
  4. `src/App.tsx`
  5. `src/config/lisensi.ts`
  6. `src/config/hukum.ts`
  7. `src/db/indexedDb.ts`
  8. `src/utils/backup.ts`
  9. `src/utils/staffAndBranding.ts`
  10. `src/components/BrandLogo.tsx`
  11. `src/components/PwaLandingGate.tsx`
  12. `src/components/PwaLoginPage.tsx`
  13. `src/components/OnboardingModal.tsx`
  14. `src/components/LicensePage.tsx`
  15. `src/components/AdminPage.tsx`
  16. `src/components/SettingsPage.tsx`
  17. `src/components/BusinessMonitoringPage.tsx`
  18. `src/components/StockSupplierPage.tsx`
  19. `src/components/ReceiptModal.tsx`
  20. `src/components/HelpModal.tsx`
  21. `src/components/icons/EsefhaIconPreview.tsx`
- **Sisa teks `"Kasir Esefha"` yang sengaja dipertahankan** (1 lokasi):
  - `src/components/OnboardingModal.tsx` baris 30 (`settings.namaUsaha === 'Kasir Esefha' || settings.namaUsaha === 'MejaNota'`), agar nama toko bawaan dari versi lama tetap dikenali sebagai belum diisi.
- **Nama teknis internal yang sengaja tidak diganti** agar tidak memutus data lama: awalan kunci `localStorage` (`kasir_esefha_*`), nama database IndexedDB (`kasir_esefha_db*`), `BACKUP_APP_ID` (`kasir-esefha`), nama penerbit/penyedia layanan (`Esefha Labs`), dan `FIREBASE_PROJECT_ID` di `wrangler.jsonc`.

---

## 6. Masalah yang Diketahui, Peringatan Build, dan Hal yang Belum Diuji

### Hasil Terakhir `tsc --noEmit` dan `vite build`
- **`npx tsc --noEmit`**: **berhasil** (kode keluar `0`, tanpa error).
- **`npx vite build`**: **berhasil** (kode keluar `0`, selesai dalam `1.82s`).
  - Output PWA: `mode generateSW`, `precache 107 entries (6590.62 KiB)`, menghasilkan `dist/sw.js` dan `dist/workbox-2cde83c0.js`.
  - **Peringatan build yang muncul**:
    1. Vite memberi peringatan penggunaan `__dirname` di `vite.config.ts:98:40` (disarankan memakai `import.meta.dirname`).
    2. Ukuran bundle JS utama melewati ambang 500 kB setelah minifikasi: `dist/assets/index-1ctmNVfy.js` berukuran **`1,682.32 kB │ gzip: 435.69 kB`**.

### Masalah / Catatan yang Diketahui
1. Validasi array item transaksi di `firestore.rules` hanya memeriksa secara eksplisit 5 elemen pertama (`items[0]` sampai `items[4]`), sementara batas ukuran array mengizinkan hingga 50 item.
2. Pada `wrangler.jsonc`, nilai `APP_ORIGIN` dan `ALLOWED_ORIGINS` masih kosong (`""`) karena domain final aplikasi belum ditentukan.
3. Pembayaran otomatis Mayar sengaja masih dinonaktifkan (`MAYAR_CHECKOUT_ENABLED = false`) menunggu verifikasi akun Mayar dan pemasangan secret di Cloudflare (`MAYAR_API_KEY`, `MAYAR_WEBHOOK_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`).
4. Hasil pemeriksaan paket (`bun audit`) sebelumnya melaporkan **4 kerentanan tingkat sedang (*moderate*)** pada paket dependensi bantu build/dev (`glob@11.1.0` dan `minimatch` lewat `vite-plugin-pwa`, `workbox-build`, `eslint`, dan `@firebase/eslint-plugin-security-rules`), bukan pada kode runtime browser pengguna akhir.
5. Fitur hapus akun & data cloud masih berupa tautan pesan WhatsApp untuk diproses manual (maksimal 14 hari kalender), belum otomatis di server.

### Hal yang Belum Diuji
- Uji end-to-end Worker Cloudflare + Mayar sandbox (`POST /api/checkout`, `POST /api/webhook/mayar`, `GET /api/status`, dan `POST /api/admin/entitlement`) setelah akun Mayar aktif dan secret terpasang.
- Uji **PIN Owner** dan **Mode Perangkat Kasir** di perangkat fisik yang dipakai bergantian antara owner dan kasir.
- Uji **restore backup JSON** (baik file backup lama maupun baru) langsung lewat UI untuk memastikan `loginBgDataUrl`, `headerBannerDataUrl`, `staffId`, dan `staffName` tampil kembali sempurna.
- Uji `PwaLandingGate`, logo/ikon baru **MejaNota**, dan pembaruan Service Worker langsung di perangkat Android PWA dan iOS Safari PWA.
- Uji alur **Stok & Supplier** serta sinkronisasi cloud antar dua perangkat secara penuh.
- Uji `firestore.rules` menggunakan Firebase Emulator untuk semua skenario penolakan akses (`trial`, `reguler`, `bisnis` kadaluarsa, admin dari klien, dan koleksi `orders`/`payment_events`).

---

## 7. Commit Terakhir

**tidak yakin.** Lingkungan kerja ini tidak memiliki repositori `.git`, sehingga hash commit terakhir maupun daftar riwayat commit tidak dapat dibaca.
