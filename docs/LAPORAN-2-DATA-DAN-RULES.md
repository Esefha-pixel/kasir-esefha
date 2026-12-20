# LAPORAN 2 — DATA, ATURAN, DAN KEAMANAN (MejaNota / `kasir-esefha`)

Dokumen ini merupakan bagian kedua dari laporan lengkap kondisi terkini proyek **MejaNota** (nama teknis internal: `kasir-esefha`), membahas struktur penyimpanan data lokal, Firestore, backup, aturan keamanan (`firestore.rules`), dan evaluasi keamanan jujur berdasarkan kode.

---

## C. DATA

### 7. Struktur IndexedDB (`src/db/indexedDb.ts`)

- **Nama Database** (`getDatabaseName()` baris 328–339):
  - `kasir_esefha_db_<UID>` saat ada akun Google aktif (`kasir_esefha_active_uid` selain `'demo'`).
  - `kasir_esefha_db_demo` saat mode Demo tanpa login.
  - `kasir_esefha_db` sebagai fallback jika dijalankan di luar browser.
- **Versi Database**: **`DB_VERSION = 5`** (baris 275; naik dari versi 4 di `docs/HANDOVER-2.md`).
- **Daftar Tabel (Object Store)** — total **7 tabel**:

| Object Store | `keyPath` | Index | Kolom / Field Utama | Disinkron ke Cloud? |
|---|---|---|---|---|
| `settings` | `id` (nilai tetap `'store_profile'`) | — | `id`, `namaUsaha`, `logoDataUrl`, `loginBgDataUrl?`, `headerBannerDataUrl?`, `alamat`, `whatsapp`, `themeId`, `cashierLayout?`, `updatedAt` | Ya (Bisnis/Developer) |
| `products` | `id` | `updatedAt` (non-unique) | `id`, `jenis` (`'produk' \| 'jasa'`), `nama`, `kode?`, `barcode?`, `favorit?`, `hargaJual`, `hargaModal` (`number \| null`), `kategori`, `satuan`, `stok` (`number \| null`), `stokMinimum?`, `createdAt`, `updatedAt` | Ya (Bisnis/Developer) |
| `transactions` | `id` | `createdAt` (non-unique) | `id`, `createdAt`, `items[]` (`productId`, `jenis`, `namaSaatDijual`, `satuanSaatDijual`, `hargaJualSaatDijual`, `hargaModalSaatDijual`, `qty`, `subtotal`), `subtotal`, `diskon`, `total`, `metodePembayaran` (`'tunai' \| 'transfer' \| 'qris'`), `jumlahBayar`, `kembalian`, `status?` (`'selesai' \| 'dibatalkan'`), `canceledAt?`, `cancelReason?`, `stockRestored?`, `staffId?`, `staffName?`, `customerId?`, `customerName?`, `shiftId?` | Ya, kecuali `customerId`, `customerName`, `shiftId` (tidak ada di `firebaseSync.ts` maupun `firestore.rules`) |
| `suppliers` | `id` | `updatedAt` (non-unique) | `id`, `nama`, `whatsapp`, `alamat`, `catatan`, `createdAt`, `updatedAt` | Ya (Bisnis/Developer) |
| `stock_movements` | `id` | `createdAt` (non-unique) | `id`, `productId`, `productName`, `type` (`'masuk' \| 'opname' \| 'rusak' \| 'retur' \| 'penjualan' \| 'batal_penjualan'`), `delta`, `stokSebelum`, `stokSesudah`, `hargaModalBaru?`, `supplierId?`, `supplierName?`, `catatan`, `createdAt` | Ya (Bisnis/Developer) |
| `shifts` | `id` | `openedAt` (non-unique) | `id`, `status` (`'open' \| 'closed'`), `openedAt`, `closedAt`, `openedBy`, `staffId`, `openingCash`, `countedCash`, `expectedCash`, `difference`, `cashSales`, `nonCashSales`, `totalSales`, `transactionCount`, `note` | **Tidak (hanya lokal + backup JSON)** |
| `customers` | `id` | `updatedAt` (non-unique) | `id`, `nama`, `whatsapp`, `diskonPersen`, `catatan`, `createdAt`, `updatedAt` | **Tidak (hanya lokal + backup JSON)** |

### 8. Struktur Firestore (`firestore.rules` & `worker/index.ts`)

| Path Koleksi / Subkoleksi | Field & Tipe Utama | Siapa Boleh Membaca | Siapa Boleh Menulis |
|---|---|---|---|
| `/users/{userId}` | `uid` (string), `email` (string <= 320), `displayName` (string <= 120), `trial_started_at` (timestamp), `is_lifetime_licensed` (bool), `account_tier` (`'trial' \| 'reguler' \| 'bisnis'`), `business_expires_at` (timestamp/null), `plan_code` (string/null), `paid_at` (timestamp), `last_order_id` (string), `license_source` (`'mayar' \| 'admin' \| 'revoked'`), `activation_note` (string <= 250), `staff_count` (int 0–9), `createdAt` (timestamp), `updatedAt` (timestamp) | `get`: Owner / Admin. `list`: Admin saja. | `create`: Owner (hanya `trial`, `is_lifetime_licensed == false`, waktu server). `update`: Owner (hanya `displayName`, atau `staff_count` 0–9 jika `hasFullAccess`); Admin klien (hanya `activation_note` + `updatedAt`). Field lisensi/tier **hanya** bisa diubah oleh Worker/Service Account. `delete`: ditolak semua. |
| `/users/{userId}/store/profile` | `ownerId` (string), `namaUsaha` (1–80), `logoDataUrl` (string <= 350.000 / null), `loginBgDataUrl` (string <= 250.000 / null), `headerBannerDataUrl` (string <= 250.000 / null), `alamat` (<= 240), `whatsapp` (<= 30), `themeId` (8 tema), `cashierLayout` (`daftar`/`kotak`), `clientUpdatedAt` (number), `createdAt` (timestamp), `updatedAt` (timestamp) | `get`: Owner / Admin | `create`/`update`: Owner dengan `hasFullAccess(userId)`. `delete`: ditolak semua. |
| `/users/{userId}/staff/{staffId}` | `id`, `ownerId`, `username` (3–32, `^[a-z0-9._-]+$`), `displayName` (1–60), `pinHash` (32–128), `pinSalt` (16–64), `isActive` (bool), `clientCreatedAt` (number), `clientUpdatedAt` (number), `createdAt` (timestamp), `updatedAt` (timestamp) | `get`/`list`: Owner / Admin | `create`/`update`/`delete`: Owner dengan `hasFullAccess(userId)`. |
| `/users/{userId}/products/{productId}` | `id`, `ownerId`, `jenis` (`produk`/`jasa`), `nama` (1–120), `kode` (<= 64), `barcode` (<= 80), `favorit` (bool), `hargaJual` (number >= 0), `hargaModal` (number/null), `kategori` (<= 64), `satuan` (<= 40), `stok` (number/null), `stokMinimum` (number/null), `clientCreatedAt`, `clientUpdatedAt`, `createdAt`, `updatedAt` | `get`/`list`: Owner saja | `create`/`update`/`delete`: Owner dengan `hasFullAccess(userId)`. |
| `/users/{userId}/transactions/{transactionId}` | `id`, `ownerId`, `clientCreatedAt`, `items` (list 1–50; tiap item: `productId`, `jenis`, `namaSaatDijual`, `satuanSaatDijual`, `hargaJualSaatDijual`, `hargaModalSaatDijual`, `qty` int 1–100.000, `subtotal`), `subtotal`, `diskon` (<= subtotal), `total` (`== subtotal - diskon`), `metodePembayaran` (`tunai`/`transfer`/`qris`), `jumlahBayar`, `kembalian`, `status` (`selesai`/`dibatalkan`), `canceledAt` (number/null), `cancelReason` (1–250/null), `stockRestored` (bool), `staffId?`, `staffName?`, `createdAt`, `updatedAt` | `get`/`list`: Owner saja | `create`: Owner dengan `hasFullAccess(userId)`. `update`: Owner dengan `hasFullAccess(userId)` hanya dari `selesai` → `dibatalkan` (`status`, `canceledAt`, `cancelReason`, `stockRestored`, `updatedAt`). `delete`: ditolak semua. |
| `/users/{userId}/suppliers/{supplierId}` | `id`, `ownerId`, `nama` (1–100), `whatsapp` (<= 30), `alamat` (<= 240), `catatan` (<= 250), `clientCreatedAt`, `clientUpdatedAt`, `createdAt`, `updatedAt` | `get`/`list`: Owner saja | `create`/`update`/`delete`: Owner dengan `hasFullAccess(userId)`. |
| `/users/{userId}/stock_movements/{movementId}` | `id`, `ownerId`, `productId`, `productName` (1–120), `type` (6 jenis), `delta` (number), `stokSebelum` (>= 0), `stokSesudah` (>= 0), `hargaModalBaru?`, `supplierId?`, `supplierName?`, `catatan` (<= 200), `clientCreatedAt`, `createdAt` | `get`/`list`: Owner saja | `create`/`delete`: Owner dengan `hasFullAccess(userId)`. `update`: ditolak semua. |
| `/admins/{adminId}` | Keberadaan dokumen menandakan akun admin/developer | `get`: hanya pemilik `adminId` sendiri (`email_verified == true`) | Semua tulis/list/delete dari klien ditolak (`if false`). Diatur manual dari konsol Firebase/Service Account. |
| `/orders/{orderId}` | `orderId`, `uid`, `email`, `plan`, `expectedAmount`, `status`, `mayarInvoiceId`, `mayarTransactionId`, `paymentUrl`, `paidAt`, `expiresAt`, `createdAt`, `updatedAt` | `get`/`list`: pemilik order (`uid == request.auth.uid`, email terverifikasi) atau Admin | Semua tulis dari klien ditolak (`if false`). Hanya Worker/Service Account. |
| `/payment_events/{eventId}` | `orderId`, `mayarInvoiceId`, `mayarTxId`, `amount`, `receivedAt` | Ditolak semua (`if false`) | Ditolak semua (`if false`). Hanya Worker/Service Account (kunci anti duplikat webhook). |

### 9. Format File Backup (`src/utils/backup.ts`)

- **Identitas & Versi**: `BACKUP_APP_ID = 'kasir-esefha'`, `BACKUP_SCHEMA_VERSION = 1`.
- **Nama file bawaan**: `backup-<slug-nama-usaha>-<YYYY-MM-DD>.json`.
- **Struktur JSON**:
  - `app`: `'kasir-esefha'`
  - `version`: `1`
  - `exportedAt`: timestamp (ms)
  - `restrictedEmail?`: opsional, mengunci file agar hanya diimpor akun tertentu
  - `importMode?`: `'replace'` atau `'append_products'`
  - `data`: objek berisi `settings`, `products`, `transactions`, `suppliers`, `stockMovements`, `shifts`, `customers`
  - `receiptSettings?`: pengaturan struk
  - `displayStyle?`: gaya tampilan (`ringkas` / `nyaman` / `besar`)
- **Apa yang ikut dipulihkan**:
  - `settings` (termasuk `logoDataUrl`, `loginBgDataUrl`, `headerBannerDataUrl` bila diawali `'data:image/'`, `themeId`, `cashierLayout`, `namaUsaha`, `alamat`, `whatsapp`)
  - `products` (termasuk `kode`, `barcode`, `favorit`, `stokMinimum`, `hargaModal`)
  - `transactions` (termasuk `status`, `canceledAt`, `cancelReason`, `stockRestored`, `staffId`, `staffName`, `customerId`, `customerName`, `shiftId`)
  - `suppliers`, `stockMovements`, `shifts`, `customers`
  - `receiptSettings` dan `displayStyle` (juga tetap terbaca jika berada di dalam `data.receiptSettings` atau `data.displayStyle` dari format lama)
- **Apa yang TIDAK ikut dibackup / dipulihkan**:
  - Akun staff (`staff` list & hash PIN staff — disimpan di cloud / cache per-UID)
  - PIN Owner & Kode Pemulihan Owner (khusus perangkat lokal)
  - Mode Perangkat Kasir (`cashier_device_mode`)
  - Status lisensi/trial dan data pesanan Mayar
  - Mode warna (`colorMode`: terang/gelap/ikut), ukuran huruf (`fontSize`), status persetujuan hukum, status onboarding
- **Apakah backup lama tetap terbaca?** **Ya.** `parseAndValidateBackup()` menerima semua file `version: 1` (dan menolak bila `version > 1`). Field yang belum ada di backup lama (seperti `suppliers`, `stockMovements`, `shifts`, `customers`, `loginBgDataUrl`, `headerBannerDataUrl`, `staffId`, `staffName`, `customerId`, `customerName`, `shiftId`, `receiptSettings`, `displayStyle`) otomatis diisi nilai bawaan atau array kosong tanpa menyebabkan gagal restore.

### 10. Daftar Kunci Penyimpanan Lokal

**IndexedDB:**
- `kasir_esefha_db_<UID>` — database utama per akun Google.
- `kasir_esefha_db_demo` — database mode Demo tanpa login.
- `kasir_esefha_db` — fallback non-browser.

**`localStorage`:**

| Kunci | Berkas | Fungsi |
|---|---|---|
| `kasir_esefha_has_logged_in` | `src/App.tsx`, `src/db/indexedDb.ts`, `src/db/firebaseSync.ts` | Penanda bahwa perangkat pernah login Google (mencegah flash Mode Demo saat refresh). |
| `kasir_esefha_active_uid` | `src/App.tsx`, `src/db/indexedDb.ts`, `src/db/firebaseSync.ts` | Menentukan database IndexedDB & outbox mana yang sedang aktif (`<UID>` atau `'demo'`). |
| `kasir_esefha_session_entered_v1` | `src/App.tsx` | Penanda apakah sesi PWA standalone sudah melewati halaman login. |
| `kasir_esefha_cloud_outbox_v2_<UID>` | `src/db/firebaseSync.ts` | Antrean perubahan offline yang belum terkirim ke Firestore per akun. |
| `kasir_esefha_cloud_last_sync_v2_<UID>` | `src/db/firebaseSync.ts` | Stempel waktu sinkronisasi cloud terakhir per akun. |
| `kasir_esefha_trial_started_at_v2` | `src/db/firebaseSync.ts` | Cache lokal tanggal mulai trial (dari server). |
| `kasir_esefha_is_lifetime_v2` | `src/db/firebaseSync.ts` | Cache lokal flag lisensi sekali bayar (`'1'`/`'0'`). |
| `kasir_esefha_account_tier_v1` | `src/db/firebaseSync.ts` | Cache lokal tier akun (`trial`/`reguler`/`bisnis`). |
| `kasir_esefha_business_expires_at_v1` | `src/db/firebaseSync.ts` | Cache lokal tanggal kedaluwarsa Akun Bisnis. |
| `kasir_esefha_last_app_opened_at_v1` | `src/db/firebaseSync.ts` | Deteksi jam perangkat dimundurkan (`isClockTampered`). |
| `kasir_esefha_last_online_check_at_v1` | `src/db/firebaseSync.ts` | Stempel waktu verifikasi online terakhir (aturan offline 14 hari). |
| `kasir_esefha_is_developer_v1` | `src/db/firebaseSync.ts` | Cache lokal status developer/admin (diikat ke UID aktif). |
| `kasir_esefha_tier_owner_uid_v1` | `src/db/firebaseSync.ts` | Mengikat cache status tier/developer ke UID agar tidak terbawa ke akun lain. |
| `kasir_esefha_trial_info_v1` | `src/db/firebaseSync.ts` | Kunci legacy yang hanya dibersihkan otomatis saat `clearCloudLocalState()` / `cacheTrialStatusLocally()`. |
| `kasir_esefha_pending_order_v1` | `src/utils/paymentApi.ts`, `src/db/firebaseSync.ts` | ID order Mayar terakhir yang sedang menunggu verifikasi pembayaran. |
| `kasir_esefha_owner_pin_v1_<UID>` | `src/utils/ownerSecurity.ts` | Hash + salt PIN Owner per akun (tetap disimpan saat keluar akun Google). |
| `kasir_esefha_owner_pin_attempts_v1_<UID>` | `src/utils/ownerSecurity.ts` | Hitungan salah & waktu kunci sementara PIN Owner (5 menit setelah 5 salah). |
| `kasir_esefha_owner_recovery_v1_<UID>` | `src/utils/ownerSecurity.ts` | Hash + salt Kode Pemulihan Owner (16 karakter) per akun. |
| `kasir_esefha_owner_recovery_attempts_v1_<UID>` | `src/utils/ownerSecurity.ts` | Hitungan salah & waktu kunci sementara Kode Pemulihan (5 menit setelah 5 salah). |
| `kasir_esefha_cashier_device_mode_v1_<UID>` | `src/utils/ownerSecurity.ts` | Status aktif/nonaktif Mode Perangkat Kasir per akun. |
| `kasir_esefha_login_branding_v1` | `src/utils/staffAndBranding.ts` | Cache logo, nama usaha, tier, kode akun, dan background login (tanpa header banner). |
| `kasir_esefha_active_cashier_v1` | `src/utils/staffAndBranding.ts` | Sesi aktif kasir (`owner` / `staff` / `demo`). |
| `kasir_esefha_staff_cache_v1_<UID>` | `src/utils/staffAndBranding.ts` | Cache daftar akun staff (termasuk hash+salt PIN) untuk login offline di perangkat kasir. |
| `kasir_esefha_receipt_settings_v1` | `src/utils/receiptSettings.ts` | Preferensi cetak & tampilan struk. |
| `kasir_esefha_color_mode_v1` | `src/utils/displayPreferences.ts` | Pilihan mode warna (`terang`/`gelap`/`ikut`). |
| `kasir_esefha_font_size_v1` | `src/utils/displayPreferences.ts` | Pilihan ukuran huruf (`normal`/`besar`/`sangat_besar`). |
| `kasir_esefha_font_size_manual_v1` | `src/utils/displayPreferences.ts` | Penanda apakah ukuran huruf diatur manual oleh pengguna. |
| `kasir_esefha_display_style_v1` | `src/utils/displayPreferences.ts` | Gaya tampilan (`ringkas`/`nyaman`/`besar`). |
| `kasir_esefha_last_theme_id_v1` | `src/utils/displayPreferences.ts` | Tema warna terakhir agar tidak berkedip saat memuat ulang. |
| `kasir_esefha_legal_consent_v1` | `src/config/hukum.ts` | Bukti lokal persetujuan dokumen hukum (versi + waktu). |
| `kasir_esefha_onboarding_done_v1` | `src/utils/storagePersistence.ts` | Penanda panduan awal sudah selesai/dilewati. |
| `kasir_esefha_last_backup_at_v1` | `src/utils/storagePersistence.ts` | Waktu terakhir pengguna mengunduh backup JSON. |
| `kasir_esefha_backup_snooze_until_v1` | `src/utils/storagePersistence.ts` | Waktu tunda pengingat backup (24 jam). |
| `kasir_esefha_first_activity_at_v1` | `src/utils/storagePersistence.ts` | Waktu aktivitas pertama untuk pengingat backup 7 hari. |

---

## D. ATURAN DAN KEAMANAN

### 11. Isi Lengkap `firestore.rules` dan Ringkasan Bahasa Sederhana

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
          && (!('ownerId' in existing()) || incoming().ownerId == existing().ownerId)
          && (!('createdAt' in existing()) || incoming().createdAt == existing().createdAt)
          && incoming().updatedAt == request.time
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

**Ringkasan bahasa sederhana:**
- Secara bawaan, **semua akses ditutup** (`allow read, write: if false`).
- **Pengguna biasa (pemilik toko)** hanya boleh membaca dan menulis datanya sendiri, dan **hanya** jika email Google sudah terverifikasi.
- **Menulis data bisnis ke cloud** (`store`, `staff`, `products`, `transactions`, `suppliers`, `stock_movements`) **hanya** boleh dilakukan oleh akun **Bisnis aktif** atau **Admin/Developer**. Akun `trial`, `reguler`, dan `bisnis` kadaluarsa ditolak menulis ke cloud.
- **Transaksi tidak bisa dihapus** (`allow delete: if false`) dan hanya bisa diubah statusnya dari `selesai` menjadi `dibatalkan` (anti manipulasi angka penjualan).
- **Mutasi stok tidak bisa diedit** (`allow update: if false`), hanya bisa dibuat atau dihapus oleh Owner Bisnis/Admin.
- **Admin** boleh melihat daftar akun, profil toko, daftar staff, dan pesanan, serta mengubah catatan `activation_note`. Admin **tidak bisa** membaca daftar produk, transaksi penjualan, supplier, atau mutasi stok milik pengguna.
- **Status lisensi, paket, dan masa aktif** terkunci total dari browser (termasuk browser admin); hanya bisa diubah oleh backend **Cloudflare Worker** (memakai Service Account).
- **Log webhook pembayaran** (`payment_events`) tertutup total untuk semua klien.

Catatan kecil perbandingan dengan `docs/HANDOVER-2.md`: aturan `match /store/{docId}` pada versi berkas sekarang menggunakan `(!('ownerId' in existing()) || incoming().ownerId == existing().ownerId)` dan tidak memiliki baris `affectedKeys().hasOnly(...)` pada `update` (validasi tetap dikontrol oleh `isValidStoreProfile`).

### 12. Jawaban Jujur Berdasarkan Kode

- **a. Di mana dan bagaimana PIN pemilik dan PIN staff disimpan? Berapa digit minimalnya? Apakah ada pembatasan percobaan salah?**
  - **PIN Owner**: disimpan lokal di `localStorage` per akun (`kasir_esefha_owner_pin_v1_<UID>`) dalam bentuk **hash SHA-256 + salt acak 16 byte** (`src/utils/pinCrypto.ts` + `src/utils/ownerSecurity.ts`). Tidak dikirim ke Firestore. Panjang: **4 sampai 6 digit angka** (`^\d{4,6}$`). Pembatasan percobaan salah: **ya**, maksimal **5 kali** salah lalu dikunci **5 menit** (`MAX_OWNER_PIN_ATTEMPTS = 5`, `OWNER_PIN_LOCKOUT_MS = 5 * 60 * 1000`). PIN Owner tidak lagi dihapus saat logout Google.
  - **PIN Staff**: disimpan di Firestore (`users/{uid}/staff/{staffId}`) dan dicache di `localStorage` (`kasir_esefha_staff_cache_v1_<UID>`) dalam bentuk **hash SHA-256 + salt acak 16 byte** (`src/utils/pinCrypto.ts`). Panjang: **4 sampai 6 digit** (sesuai UI login dan `generateRandomPin(length = 4)`). Pembatasan percobaan salah untuk PIN Staff: **tidak ada** di kode `PwaLoginPage.tsx` (`handleStaffSubmit` tidak memiliki penghitung lockout).

- **b. Bagaimana metode lupa PIN dan pemulihannya sekarang?**
  - Metode klik-popup Google **sudah dicabut total** karena rentan di perangkat kasir bersama.
  - Sekarang menggunakan **Kode Pemulihan Owner** 16 karakter acak (`XXXX-XXXX-XXXX-XXXX`) yang di-hash dengan SHA-256 + salt dan disimpan di `localStorage` (`kasir_esefha_owner_recovery_v1_<UID>`).
  - Kode otomatis dibuat dan ditampilkan **satu kali** saat Owner membuat PIN pertama kali di **Pengaturan → Keamanan Owner & Kasir** (atau bisa dibuat ulang lewat PIN Owner saat ini).
  - Saat lupa PIN, masukkan Kode Pemulihan (dibatasi **5 kali salah → kunci 5 menit**) → buat PIN baru → Kode Pemulihan otomatis dirotasi ke kode baru.
  - Jika akun Bisnis/Developer **belum** punya PIN maupun Kode Pemulihan di perangkat kasir, tab Owner di layar login dikunci penuh tanpa opsi klik-Google maupun keluar akun sepihak.

- **c. Apakah perangkat kasir masuk memakai akun Google pemilik, dan apa yang mencegah staff memakai sesi pemilik?**
  - **Ya.** Perangkat kasir tetap memegang sesi login Google pemilik agar data cloud bisa disinkronkan.
  - Pencegahannya murni di lapisan aplikasi/perangkat lokal:
    1. **PIN Owner** untuk masuk ke tab Owner dan untuk keluar akun Google.
    2. **Mode Perangkat Kasir** (`kasir_esefha_cashier_device_mode_v1_<UID>`) yang menyembunyikan tab Owner, email Google, dan tombol Mode Demo.
    3. **Penghapusan form buat PIN dari layar login** + **Kode Pemulihan Owner** untuk reset PIN.
    4. **Penyembunyian menu sensitif** (`!isStaffSession`) di `SettingsPage.tsx`, `LaporanPage.tsx`, dan `App.tsx`.
  - Secara jujur: karena sesi Google Owner masih hidup di browser perangkat itu, pembatasan ini **bukan** pemisahan izin di server Firestore. Orang yang mahir teknis dan memegang tablet fisik dengan akses DevTools atau hapus data browser tetap bisa menyentuh penyimpanan lokal.

- **d. Bagaimana status lisensi dan jenis akun ditentukan, dan siapa yang bisa mengubahnya?**
  - Sumber kebenaran di server adalah dokumen `/users/{uid}` (`account_tier`, `is_lifetime_licensed`, `business_expires_at`, `plan_code`, `license_source`).
  - Di sisi lokal, status dicache ke `localStorage` (diikat ke `TIER_OWNER_UID_KEY`) untuk pemakaian offline.
  - **Yang bisa mengubahnya di Firestore**: **hanya** backend **Cloudflare Worker** (`worker/index.ts`) menggunakan kredensial Service Account — melalui webhook pembayaran Mayar (`POST /api/webhook/mayar`) atau endpoint admin (`POST /api/admin/entitlement`). Baik pengguna biasa maupun admin di browser tidak diizinkan mengubah field lisensi langsung lewat `firestore.rules`.

- **e. Cara pengecekan trial, jam perangkat mundur, dan wajib cek online.**
  - Di `getTrialStatus()` (`src/db/firebaseSync.ts` baris 697–854):
    - **Trial**: dihitung dari `trial_started_at` (diisi waktu server saat dokumen user dibuat) + `14 hari` (`FOURTEEN_DAYS_MS`). Lewat dari itu → `isExpired = true`, `isWriteLocked = true`.
    - **Jam perangkat mundur**: membandingkan `Date.now()` dengan `kasir_esefha_last_app_opened_at_v1`. Jika mundur lebih dari 60 detik (`now < lastOpened - 60000`) → `isClockTampered = true`, `isWriteLocked = true`.
    - **Wajib cek online**: membandingkan `Date.now()` dengan `kasir_esefha_last_online_check_at_v1`. Jika selisih > 14 hari → `isOfflineExpired = true`. Akun **Trial** dan **Bisnis** dikunci tulis sampai terhubung internet; akun **Reguler** dikecualikan.

- **f. Apakah ada data yang bisa dibaca atau ditulis pengguna lain?**
  - Di **Firestore**: **tidak ada** data toko (produk, transaksi, supplier, stok) yang bisa dibaca atau ditulis oleh pengguna lain; hanya Owner pemilik UID (email terverifikasi) yang bisa mengaksesnya. Admin hanya bisa membaca metadata user, profil toko, daftar staff, dan order (tidak bisa membaca produk/transaksi/supplier/stok).
  - Di **perangkat yang sama** (`localStorage` / `IndexedDB`): hash PIN Owner, Kode Pemulihan, dan cache staff tersimpan lokal di browser yang sama (berpotensi terhapus atau terbaca hash-nya jika seseorang memiliki akses fisik penuh + DevTools ke browser tersebut).

### 13. Daftar Kelemahan Keamanan atau Kekurangan yang Diketahui

1. **PIN Owner dan Kode Pemulihan hanya disimpan di `localStorage` perangkat** — jika seseorang menghapus data aplikasi/browser, PIN & Kode Pemulihan ikut hilang (walau layar login tetap mengunci tab Owner untuk akun Bisnis/Developer yang belum punya PIN).
2. **Staff belum memiliki pembatasan percobaan salah (lockout)** pada input PIN staff di `src/components/PwaLoginPage.tsx` (`handleStaffSubmit`).
3. **Hashing PIN memakai satu putaran SHA-256 + salt** (`src/utils/pinCrypto.ts`) — cukup untuk mencegah pembacaan langsung, namun untuk PIN 4–6 digit yang pendek jauh lebih lemah dibanding *key derivation* lambat (seperti PBKDF2/scrypt) bila seseorang berhasil menyalin hash dari DevTools.
4. **Sesi staff hanya dijaga di sisi UI/klien** — karena perangkat kasir memegang token Google Owner penuh, staff yang mahir teknis (memakai DevTools di browser desktop/Android) secara teori bisa membaca/menulis data sesuai hak Owner selama masih ada akses fisik.
5. **Validasi elemen array `items` pada transaksi di `firestore.rules` hanya memeriksa 5 elemen pertama (`items[0]` sampai `items[4]`)**, padahal array mengizinkan hingga 50 item.
6. **Sinkronisasi cloud belum mencakup `shifts` dan `customers`** (serta field `customerId`, `customerName`, `shiftId` di transaksi) — data ini hanya lokal dan ikut backup JSON.
7. **Tidak ada mekanisme pemulihan PIN Owner lintas perangkat** (mis. email pemulihan berbeda atau reset dari perangkat pribadi Owner lewat cloud). Jika Owner lupa PIN **dan** kehilangan Kode Pemulihan, pemulihan saat ini belum memiliki alur mandiri.
8. **Hapus akun & data cloud masih manual via WhatsApp** (maksimal 14 hari kalender), belum ada endpoint penghapusan otomatis.
9. **Pembayaran otomatis Mayar masih dimatikan (`MAYAR_CHECKOUT_ENABLED = false`)**, sehingga aktivasi masih manual.
10. **Pencegahan `allow delete` di `localStorage` / jam mundur**: semua penanda di `localStorage` (`last_app_opened_at`, `last_online_check_at`, cache trial) tetap bisa dimanipulasi di browser lokal oleh pengguna yang mahir, meskipun server Firestore tetap menolak penulisan ilegal.
11. **Kontak resmi di `src/config/hukum.ts` dan `src/config/lisensi.ts` ditulis langsung di kode klien** (wajar untuk kontak dukungan publik, namun pastikan memang nomor/email khusus bisnis).
