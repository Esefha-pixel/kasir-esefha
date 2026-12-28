# LAPORAN PEMBARUAN 2 — DATA, SECURITY RULES, BACKEND, KEAMANAN, DAN KUALITAS (MejaNota / `kasir-esefha`)

Dokumen ini adalah bagian kedua dari laporan pembaruan kondisi proyek **MejaNota** (nama teknis internal: `kasir-esefha`) sejak laporan dasar `docs/LAPORAN-1-FITUR.md`, `docs/LAPORAN-2-DATA-DAN-RULES.md`, dan `docs/LAPORAN-3-BACKEND-DAN-KONFIGURASI.md`. Ditulis dalam bahasa sederhana, jujur berdasarkan kode saat ini, **tanpa kunci rahasia, token, nilai variabel, UID, nomor telepon, maupun email siapa pun**, serta **tanpa mengubah kode aplikasi apa pun**.

---

## 7. Data (IndexedDB, Firestore, dan Dampak pada Backup Lama)

- **Versi IndexedDB (`DB_VERSION`) sekarang:** **`5`** (`src/db/indexedDb.ts` baris 307). Masih 7 tabel yang sama (`settings`, `products`, `transactions`, `suppliers`, `stock_movements`, `shifts`, `customers`).
- **Perubahan penyimpanan lokal & kolom:**
  - Tidak ada perubahan skema kolom wajib pada ketujuh tabel IndexedDB dibanding `LAPORAN-2`.
  - **Mode Demo** tidak lagi menulis ke IndexedDB `kasir_esefha_db_demo` (pindah ke RAM `demoMemoryDb` + pembersih `deleteLegacyDemoIndexedDb()`).
  - Isi field `TransactionRecord.id` kini memakai format baru ber-kode-perangkat (`MN<YYMMDD>-<kode-perangkat>-<urut>-<acak>`).
  - Data tambahan lokal (seperti `mn_opex_<UID>`, `kasir_esefha_layout_mode_v1`, `kasir_esefha_sidebar_collapsed_v1`, `kasir_esefha_pending_order_v1`, serta diagnosa sinkronisasi) disimpan di `localStorage`.
- **Field & subkoleksi baru yang dikirim ke Firestore:**
  1. **`users/{uid}`:** mendukung `account_tier` (`'gratis' | 'trial'` saat dibuat baru; `'reguler' | 'bisnis' | 'gratis'` saat dikelola server/admin), field baru **`regular_expires_at`** (masa aktif Akun Reguler), dan **`business_type`** (`'umum' | 'bengkel' | 'apotek' | 'fnb' | 'lainnya'`).
  2. **`users/{uid}/store/profile`:** field baru **`jenisUsaha`** (`'umum' | 'bengkel' | 'apotek' | 'fnb' | 'lainnya'`).
  3. **`users/{uid}/owner_security/config`** (baru): `ownerId`, `pinHash`, `pinSalt`, `pinLength`, `pinUpdatedAt`, `recoveryHash`, `recoverySalt`, `recoveryUpdatedAt`, `allowPinSetup`, `createdAt`, `updatedAt`.
  4. **`users/{uid}/device_binding/reguler`** (baru & diperluas): `ownerId`, `activeDeviceId`, `activeDeviceLabel`, **`secondaryDeviceId`**, **`secondaryDeviceLabel`**, **`secondaryBoundAt`** (mendukung maks. 2 perangkat aktif untuk Akun Reguler), `transferCount`, `boundAt`, `lastTransferAt`, `updatedAt`.
  5. **`users/{uid}/transactions/{transactionId}`:** format `staffId` diperketat dengan `isValidId`.
  6. Data **`shifts`**, **`customers`** (serta relasinya di transaksi lokal), dan **`mn_opex_<UID>`** masih **belum** dikirim ke Firestore.
- **Dampak pada file backup JSON lama:**
  - `BACKUP_SCHEMA_VERSION` masih **`1`** (`src/utils/backup.ts` baris 29), sehingga backup JSON lama tetap bisa dibaca dan dipulihkan secara lokal.
  - `recalculateDailySeqFromTransactions()` mendukung nomor nota format lama maupun baru.
  - Opex, `layoutMode`, status sidebar, PIN Owner, dan Kode Pemulihan tidak ikut dalam backup JSON.
  - Jika backup lama memuat nota dengan `0` item atau `> 50` item, restore lokal tetap berjalan, tetapi saat dikirim ke cloud nota ditahan dengan kode diagnosa `DT-KOSONG` atau `DT-BANYAK`.

---

## 8. Security Rules (`firestore.rules`)

**Apakah ada perubahan sejak versi di `LAPORAN-2-DATA-DAN-RULES.md`?**
**Ya, ada perubahan besar (`firestore.rules` kini 751 baris, bertambah dari 660 baris di laporan pembaruan sebelumnya):**

1. **Akses cloud untuk Akun Reguler aktif:** ditambahkan fungsi `isRegularActiveData`, `isRegularActive`, `hasCloudAccess`, dan `isRegularBindingAllowed`. Subkoleksi `store/profile`, `owner_security/config`, `staff`, `products`, `transactions`, `suppliers`, dan `stock_movements` kini menggunakan `hasCloudAccess(userId)` sehingga **Akun Reguler aktif** (tidak hanya Bisnis/Admin) dapat mengakses cloud miliknya (termasuk batas `allow get`/`list` yang kini ikut memeriksa `hasCloudAccess`).
2. **Dukungan `account_tier` `'gratis'` & `regular_expires_at`:** `isValidNewUserDoc` menerima `'gratis'` maupun `'trial'`; `isValidUserUpdateByAdmin` menambahkan `regular_expires_at`; `isRegularOnly` mengecualikan akun yang sudah masuk `isRegularActiveData`.
3. **Batas `staff_count` per paket:** `staff_count <= 9` untuk `hasFullAccess` (Bisnis/Admin), dan **`staff_count <= 1`** untuk `isRegularActive`.
4. **Dukungan Jenis Usaha:** `business_type` ditambahkan di `users/{userId}` (owner boleh memperbarui `business_type` + `updatedAt`) dan `jenisUsaha` ditambahkan di `store/profile`.
5. **Penguncian maks. 2 perangkat Akun Reguler (`device_binding/reguler`):** `isValidDeviceBinding` mendukung `secondaryDeviceId`, `secondaryDeviceLabel`, dan `secondaryBoundAt` (harus berbeda dari `activeDeviceId`). Pemilik boleh mendaftarkan perangkat kedua satu kali tanpa memakan cooldown, sedangkan pergantian perangkat utama atau kedua wajib melewati cooldown **30 hari** (`duration.value(30, 'd')`).
6. **Subkoleksi `owner_security/config`:** sinkronisasi hash+salt PIN Owner dan Kode Pemulihan, reset darurat khusus Admin (`allowPinSetup == true`), dan dilarang dihapus.
7. **Pengetatan `isValidTransaction` & `store/profile`:** `staffId` wajib `isValidId`; `update` pada `store/profile` dibatasi `affectedKeys().hasOnly(...)`.

### Isi Lengkap `firestore.rules` Saat Ini (751 Baris)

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

    function isRegularActiveData(data) {
      return ('account_tier' in data)
        && data.account_tier == 'reguler'
        && ('regular_expires_at' in data)
        && data.regular_expires_at is timestamp
        && data.regular_expires_at > request.time;
    }

    function isBusinessActive(userId) {
      let userDoc = get(/databases/$(database)/documents/users/$(userId));
      return isBusinessActiveData(userDoc.data);
    }

    function isRegularActive(userId) {
      let userDoc = get(/databases/$(database)/documents/users/$(userId));
      return isRegularActiveData(userDoc.data);
    }

    function hasFullAccess(userId) {
      return (isOwner(userId) && isAdmin()) || isBusinessActive(userId);
    }

    function hasCloudAccess(userId) {
      return (isOwner(userId) && isAdmin()) || isBusinessActive(userId) || isRegularActive(userId);
    }

    function isRegularOnly(userId) {
      let data = get(/databases/$(database)/documents/users/$(userId)).data;
      return !isBusinessActiveData(data)
        && !isRegularActiveData(data)
        && (
          (('account_tier' in data) && data.account_tier == 'reguler')
          || (('is_lifetime_licensed' in data) && data.is_lifetime_licensed == true)
        );
    }

    function isRegularBindingAllowed(userId) {
      return isRegularActive(userId) || isRegularOnly(userId);
    }

    function isValidNewUserDoc(data, userId) {
      return data.keys().hasAll([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'account_tier', 'staff_count', 'business_type', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.uid)
        && data.uid == request.auth.uid
        && data.uid == userId
        && data.email is string && data.email.size() <= 320
        && data.email == request.auth.token.email
        && request.auth.token.email_verified == true
        && data.displayName is string && data.displayName.size() <= 120
        && data.is_lifetime_licensed == false
        && (!('account_tier' in data) || data.account_tier in ['gratis', 'trial'])
        && (!('staff_count' in data) || (data.staff_count is int && data.staff_count == 0))
        && (!('business_type' in data) || data.business_type in ['umum', 'bengkel', 'apotek', 'fnb', 'lainnya'])
        && data.trial_started_at == request.time
        && data.createdAt == request.time
        && data.updatedAt == request.time;
    }

    function isValidUserUpdateByAdmin(data) {
      return data.keys().hasOnly([
          'uid', 'email', 'displayName', 'trial_started_at',
          'is_lifetime_licensed', 'account_tier', 'regular_expires_at', 'business_expires_at',
          'plan_code', 'paid_at', 'last_order_id', 'license_source',
          'activation_note', 'staff_count', 'business_type', 'createdAt', 'updatedAt'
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
          'alamat', 'whatsapp', 'themeId', 'cashierLayout', 'jenisUsaha',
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
        && (!('jenisUsaha' in data) || data.jenisUsaha in ['umum', 'bengkel', 'apotek', 'fnb', 'lainnya'])
        && data.clientUpdatedAt is number && data.clientUpdatedAt >= 0
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isValidOwnerSecurity(data, userId) {
      return data.keys().hasAll([
          'ownerId', 'pinHash', 'pinSalt', 'pinLength', 'pinUpdatedAt',
          'recoveryHash', 'recoverySalt', 'recoveryUpdatedAt',
          'createdAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'ownerId', 'pinHash', 'pinSalt', 'pinLength', 'pinUpdatedAt',
          'recoveryHash', 'recoverySalt', 'recoveryUpdatedAt',
          'allowPinSetup', 'createdAt', 'updatedAt'
        ])
        && isValidId(data.ownerId)
        && data.ownerId == userId
        && (
          (data.pinHash == null && data.pinSalt == null && data.pinLength == null)
          || (
            data.pinHash is string && data.pinHash.size() >= 32 && data.pinHash.size() <= 128
            && data.pinSalt is string && data.pinSalt.size() >= 16 && data.pinSalt.size() <= 64
            && data.pinLength is int && data.pinLength >= 4 && data.pinLength <= 6
          )
        )
        && data.pinUpdatedAt is number && data.pinUpdatedAt >= 0
        && (
          (data.recoveryHash == null && data.recoverySalt == null)
          || (
            data.recoveryHash is string && data.recoveryHash.size() >= 32 && data.recoveryHash.size() <= 128
            && data.recoverySalt is string && data.recoverySalt.size() >= 16 && data.recoverySalt.size() <= 64
          )
        )
        && data.recoveryUpdatedAt is number && data.recoveryUpdatedAt >= 0
        && (!('allowPinSetup' in data) || data.allowPinSetup is bool)
        && data.createdAt is timestamp
        && data.updatedAt is timestamp;
    }

    function isOwnerSecurityResetPayload(data) {
      return data.pinHash == null
        && data.pinSalt == null
        && data.pinLength == null
        && data.recoveryHash == null
        && data.recoverySalt == null
        && ('allowPinSetup' in data)
        && data.allowPinSetup == true;
    }

    function isValidDeviceBinding(data, userId) {
      return data.keys().hasAll([
          'ownerId', 'activeDeviceId', 'activeDeviceLabel',
          'transferCount', 'boundAt', 'lastTransferAt', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'ownerId', 'activeDeviceId', 'activeDeviceLabel',
          'secondaryDeviceId', 'secondaryDeviceLabel', 'secondaryBoundAt',
          'transferCount', 'boundAt', 'lastTransferAt', 'updatedAt'
        ])
        && isValidId(data.ownerId)
        && data.ownerId == request.auth.uid
        && data.ownerId == userId
        && data.activeDeviceId is string
        && data.activeDeviceId.size() >= 16
        && data.activeDeviceId.size() <= 128
        && data.activeDeviceId.matches('^[a-zA-Z0-9_\\-]+$')
        && data.activeDeviceLabel is string
        && data.activeDeviceLabel.size() >= 1
        && data.activeDeviceLabel.size() <= 80
        && (!('secondaryDeviceId' in data) || data.secondaryDeviceId == null || (
          data.secondaryDeviceId is string
          && data.secondaryDeviceId.size() >= 16
          && data.secondaryDeviceId.size() <= 128
          && data.secondaryDeviceId.matches('^[a-zA-Z0-9_\\-]+$')
          && data.secondaryDeviceId != data.activeDeviceId
        ))
        && (!('secondaryDeviceLabel' in data) || data.secondaryDeviceLabel == null || (
          data.secondaryDeviceLabel is string
          && data.secondaryDeviceLabel.size() >= 1
          && data.secondaryDeviceLabel.size() <= 80
        ))
        && (!('secondaryBoundAt' in data) || data.secondaryBoundAt == null || data.secondaryBoundAt is timestamp)
        && data.transferCount is int && data.transferCount >= 0
        && data.boundAt is timestamp
        && (data.lastTransferAt == null || data.lastTransferAt is timestamp)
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
        && (!('staffId' in data) || data.staffId == null || isValidId(data.staffId))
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
            (incoming().diff(existing()).affectedKeys().hasOnly(['business_type', 'updatedAt'])
              && incoming().business_type in ['umum', 'bengkel', 'apotek', 'fnb', 'lainnya'])
            ||
            (incoming().diff(existing()).affectedKeys().hasOnly(['staff_count', 'updatedAt'])
              && incoming().staff_count is int && incoming().staff_count >= 0
              && (
                (incoming().staff_count <= 9 && hasFullAccess(userId))
                || (incoming().staff_count <= 1 && isRegularActive(userId))
              ))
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
        allow get: if isValidId(userId) && docId == 'profile'
          && ((isOwner(userId) && userExists(userId) && hasCloudAccess(userId)) || isAdmin());
        allow create: if isOwner(userId) && isValidId(userId) && docId == 'profile'
          && isValidStoreProfile(incoming(), userId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasCloudAccess(userId);
        allow update: if isOwner(userId) && isValidId(userId) && docId == 'profile'
          && isValidStoreProfile(incoming(), userId)
          && (!('ownerId' in existing()) || incoming().ownerId == existing().ownerId)
          && (!('createdAt' in existing()) || incoming().createdAt == existing().createdAt)
          && incoming().updatedAt == request.time
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'ownerId', 'namaUsaha', 'logoDataUrl', 'loginBgDataUrl', 'headerBannerDataUrl',
            'alamat', 'whatsapp', 'themeId', 'cashierLayout', 'jenisUsaha', 'clientUpdatedAt',
            'createdAt', 'updatedAt'
          ])
          && userExists(userId)
          && hasCloudAccess(userId);
        allow delete: if false;
      }

      match /owner_security/{docId} {
        allow get: if isOwner(userId) && isValidId(userId) && docId == 'config'
          && userExists(userId)
          && hasCloudAccess(userId);
        allow list: if false;
        allow create: if isValidId(userId) && docId == 'config'
          && isValidOwnerSecurity(incoming(), userId)
          && incoming().createdAt == request.time
          && incoming().updatedAt == request.time
          && userExists(userId)
          && (
            (isOwner(userId)
              && incoming().ownerId == request.auth.uid
              && (!('allowPinSetup' in incoming()) || incoming().allowPinSetup == false)
              && hasCloudAccess(userId))
            ||
            (isAdmin() && isOwnerSecurityResetPayload(incoming()))
          );
        allow update: if isValidId(userId) && docId == 'config'
          && isValidOwnerSecurity(incoming(), userId)
          && incoming().ownerId == existing().ownerId
          && incoming().createdAt == existing().createdAt
          && incoming().updatedAt == request.time
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'pinHash', 'pinSalt', 'pinLength', 'pinUpdatedAt',
            'recoveryHash', 'recoverySalt', 'recoveryUpdatedAt',
            'allowPinSetup', 'updatedAt'
          ])
          && userExists(userId)
          && (
            (isOwner(userId)
              && incoming().ownerId == request.auth.uid
              && (!('allowPinSetup' in incoming()) || incoming().allowPinSetup == false)
              && hasCloudAccess(userId))
            ||
            (isAdmin() && isOwnerSecurityResetPayload(incoming()))
          );
        allow delete: if false;
      }

      match /device_binding/{docId} {
        allow get: if (isOwner(userId) || isAdmin()) && isValidId(userId) && docId == 'reguler';
        allow list: if false;
        allow create: if isOwner(userId) && isValidId(userId) && docId == 'reguler'
          && isValidDeviceBinding(incoming(), userId)
          && incoming().get('secondaryDeviceId', null) == null
          && incoming().transferCount == 0
          && incoming().lastTransferAt == null
          && incoming().boundAt == request.time
          && incoming().updatedAt == request.time
          && userExists(userId)
          && isRegularBindingAllowed(userId);
        allow update: if isValidId(userId) && docId == 'reguler' && (
          (isOwner(userId)
            && isValidDeviceBinding(incoming(), userId)
            && incoming().ownerId == existing().ownerId
            && incoming().boundAt == existing().boundAt
            && incoming().updatedAt == request.time
            && userExists(userId)
            && isRegularBindingAllowed(userId)
            && (
              (existing().get('secondaryDeviceId', null) == null
                && ('secondaryDeviceId' in incoming()) && incoming().secondaryDeviceId is string
                && ('secondaryDeviceLabel' in incoming()) && incoming().secondaryDeviceLabel is string
                && ('secondaryBoundAt' in incoming()) && incoming().secondaryBoundAt == request.time
                && incoming().activeDeviceId == existing().activeDeviceId
                && incoming().transferCount == existing().transferCount
                && incoming().lastTransferAt == existing().lastTransferAt
                && incoming().diff(existing()).affectedKeys().hasOnly([
                  'secondaryDeviceId', 'secondaryDeviceLabel', 'secondaryBoundAt', 'updatedAt'
                ]))
              ||
              (incoming().activeDeviceId != existing().activeDeviceId
                && incoming().activeDeviceId != existing().get('secondaryDeviceId', null)
                && incoming().get('secondaryDeviceId', null) == existing().get('secondaryDeviceId', null)
                && incoming().transferCount == existing().transferCount + 1
                && incoming().lastTransferAt == request.time
                && incoming().diff(existing()).affectedKeys().hasOnly([
                  'activeDeviceId', 'activeDeviceLabel', 'transferCount', 'lastTransferAt', 'updatedAt'
                ])
                && (
                  existing().lastTransferAt == null
                  || request.time >= existing().lastTransferAt + duration.value(30, 'd')
                ))
              ||
              (existing().get('secondaryDeviceId', null) != null
                && ('secondaryDeviceId' in incoming()) && incoming().secondaryDeviceId is string
                && incoming().secondaryDeviceId != existing().secondaryDeviceId
                && incoming().secondaryDeviceId != existing().activeDeviceId
                && incoming().activeDeviceId == existing().activeDeviceId
                && incoming().transferCount == existing().transferCount + 1
                && incoming().lastTransferAt == request.time
                && incoming().diff(existing()).affectedKeys().hasOnly([
                  'secondaryDeviceId', 'secondaryDeviceLabel', 'secondaryBoundAt',
                  'transferCount', 'lastTransferAt', 'updatedAt'
                ])
                && (
                  existing().lastTransferAt == null
                  || request.time >= existing().lastTransferAt + duration.value(30, 'd')
                ))
            ))
          ||
          (isAdmin()
            && incoming().ownerId == existing().ownerId
            && incoming().boundAt == existing().boundAt
            && incoming().updatedAt == request.time
            && incoming().diff(existing()).affectedKeys().hasOnly([
              'activeDeviceId', 'activeDeviceLabel',
              'secondaryDeviceId', 'secondaryDeviceLabel', 'secondaryBoundAt',
              'transferCount', 'lastTransferAt', 'updatedAt'
            ]))
        );
        allow delete: if isAdmin() && isValidId(userId) && docId == 'reguler';
      }

      match /staff/{staffId} {
        allow get: if isValidId(userId) && isValidId(staffId)
          && ((isOwner(userId) && userExists(userId) && hasCloudAccess(userId)) || isAdmin());
        allow list: if isValidId(userId)
          && ((isOwner(userId) && userExists(userId) && hasCloudAccess(userId)) || isAdmin());
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(staffId)
          && isValidStaffMember(incoming(), userId, staffId)
          && incoming().createdAt == request.time
          && incoming().updatedAt == request.time
          && userExists(userId)
          && hasCloudAccess(userId);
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
          && hasCloudAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(staffId)
          && userExists(userId)
          && hasCloudAccess(userId);
      }

      match /products/{productId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && userExists(userId) && hasCloudAccess(userId);
        allow list: if isOwner(userId) && isValidId(userId)
          && userExists(userId) && hasCloudAccess(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && isValidProduct(incoming(), userId, productId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasCloudAccess(userId);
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
          && hasCloudAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(productId)
          && userExists(userId)
          && hasCloudAccess(userId);
      }

      match /transactions/{transactionId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(transactionId)
          && userExists(userId) && hasCloudAccess(userId);
        allow list: if isOwner(userId) && isValidId(userId)
          && userExists(userId) && hasCloudAccess(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(transactionId)
          && isValidTransaction(incoming(), userId, transactionId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && (
            incoming().status == 'selesai' ||
            (incoming().status == 'dibatalkan' && incoming().cancelReason is string)
          )
          && userExists(userId)
          && hasCloudAccess(userId);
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
          && hasCloudAccess(userId);
        allow delete: if false;
      }

      match /suppliers/{supplierId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && userExists(userId) && hasCloudAccess(userId);
        allow list: if isOwner(userId) && isValidId(userId)
          && userExists(userId) && hasCloudAccess(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && isValidSupplier(incoming(), userId, supplierId)
          && incoming().createdAt is timestamp
          && incoming().updatedAt is timestamp
          && userExists(userId)
          && hasCloudAccess(userId);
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
          && hasCloudAccess(userId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(supplierId)
          && userExists(userId)
          && hasCloudAccess(userId);
      }

      match /stock_movements/{movementId} {
        allow get: if isOwner(userId) && isValidId(userId) && isValidId(movementId)
          && userExists(userId) && hasCloudAccess(userId);
        allow list: if isOwner(userId) && isValidId(userId)
          && userExists(userId) && hasCloudAccess(userId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(movementId)
          && isValidStockMovement(incoming(), userId, movementId)
          && incoming().createdAt is timestamp
          && userExists(userId)
          && hasCloudAccess(userId);
        allow update: if false;
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(movementId)
          && userExists(userId)
          && hasCloudAccess(userId);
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

## 9. Backend (Cloudflare Worker)

- **Apakah `worker/*.ts`, `wrangler.jsonc`, atau daftar endpoint `/api/*` berubah?**
  - **Ya, `worker/index.ts` berubah** untuk mendukung skema paket 3 tingkat (`gratis`/`reguler`/`bisnis`) dan **pilihan langganan bulanan vs tahunan**:
    - `PRICING` menambah kode `regular_monthly` (`30` hari), `regular_annual` (`365` hari), `business_monthly` (`30` hari), dan `business_annual` (`365` hari).
    - `POST /api/checkout` menerima keenam kode paket tersebut (`regular`, `business`, `regular_monthly`, `regular_annual`, `business_monthly`, `business_annual`).
    - `POST /api/webhook/mayar` memakai `spec.tier === 'reguler'`, menulis `regular_expires_at` / `business_expires_at`, dan memanggil `computeNextBusinessExpiryIso(existingExpiryIso, nowMs, spec.durationDays ?? 365)`.
    - `GET /api/status` dan `POST /api/admin/entitlement` mendukung tier default `'gratis'`, `regular_expires_at`, serta aksi `set_regular`, `activate_regular`, `activate_business`, `revoke_trial`, `revoke_free`.
  - **`wrangler.jsonc` dan daftar rute endpoint `/api/*` tidak berubah:** tetap `/api/checkout`, `/api/webhook/mayar`, `/api/status`, `/api/admin/entitlement`, dan proxy `/__/auth/*` + `/__/firebase/init.json`.
  - Saklar **`MAYAR_CHECKOUT_ENABLED`** di `src/config/lisensi.ts` baris 10 masih **`false`**.

### Daftar Nama Variabel dan Rahasia yang Dibutuhkan (Tanpa Nilai)

| Nama | Jenis | Lokasi Konfigurasi | Dipakai Untuk |
|---|---|---|---|
| `FIREBASE_PROJECT_ID` | Variabel (`vars`) | `wrangler.jsonc` | Verifikasi token, jalur Firestore REST, proxy `/__/auth/*` |
| `FIREBASE_DATABASE_ID` | Variabel (`vars`) | `wrangler.jsonc` | Pemilihan database Firestore |
| `MAYAR_BASE_URL` | Variabel (`vars`) | `wrangler.jsonc` | Alamat API Mayar v2 |
| `APP_ORIGIN` | Variabel (`vars`, opsional) | `wrangler.jsonc` | Alamat kembali setelah bayar Mayar |
| `ALLOWED_ORIGINS` | Variabel (`vars`, opsional) | `wrangler.jsonc` | Daftar asal (*origin*) CORS yang diizinkan |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Rahasia (`Secret`) | Cloudflare Secret | Semua endpoint `/api/*` |
| `MAYAR_API_KEY` | Rahasia (`Secret`) | Cloudflare Secret | `/api/checkout`, `/api/webhook/mayar` |
| `MAYAR_WEBHOOK_TOKEN` | Rahasia (`Secret`) | Cloudflare Secret | `/api/webhook/mayar` |

---

## 10. Keamanan (PIN, Pemulihan, Perangkat Kasir, & Login Staff)

- **PIN Owner (`src/utils/ownerSecurity.ts`, `OwnerSecuritySection.tsx`):** PIN baru wajib **6 digit angka** (`isValidNewOwnerPinFormat`), PIN 4–5 digit lama tetap diterima sambil menganjurkan ganti (`shouldUpgradeOwnerPin`). Disinkronkan ke `users/{uid}/owner_security/config` untuk akun dengan `hasCloudAccess` (Reguler aktif, Bisnis aktif, Admin). Admin dapat melakukan reset darurat (`resetOwnerSecurityAsAdmin`).
- **PIN Staff (`src/utils/pinCrypto.ts`, `PwaLoginPage.tsx`):** pembuatan PIN otomatis kini **6 digit** (`generateRandomPin(length = 6)`). Sudah dilengkapi lockout bertahap per staff (`getStaffPinLockoutStatus`, `recordStaffPinFailure`, `resetStaffPinLockout`).
- **Kode Pemulihan Owner:** 16 karakter acak (hash + salt), otomatis dirotasi setelah dipakai reset PIN, dan ikut disinkronkan ke `owner_security/config`.
- **Metode Hash:** **masih 1 putaran SHA-256 + salt acak** (`hashStaffPin` di `src/utils/pinCrypto.ts`), belum ditingkatkan ke PBKDF2/scrypt/Argon2.
- **Batas percobaan salah & durasi kunci (PIN Owner, Kode Pemulihan, dan PIN Staff):**
  - Batas percobaan: **5 kali salah** (`MAX_OWNER_PIN_ATTEMPTS = 5`).
  - Durasi kunci naik bertahap (`LOCKOUT_DURATIONS_MS`): **5 menit → 15 menit → 60 menit** (dan seterusnya). `lockLevel` bertahan di `localStorage` sampai pengguna berhasil login/verifikasi benar.
- **Mode Perangkat Kasir & Login Staff:** Mode perangkat kasir disimpan lokal per UID (`kasir_esefha_cashier_device_mode_v1_<UID>`). Staff tetap berbagi sesi autentikasi Google milik Owner di perangkat tersebut, sehingga pemisahan hak akses dilakukan di lapis aplikasi dan PIN lokal.

---

## 11. Jawaban Jujur Berdasarkan Kode

### 11a. Apakah ada informasi teknis (`Firestore`, `read`, `kuota`, `UID`, email admin) yang masih bisa terlihat pengguna biasa?
- **`Perkiraan read hari ini`:** **Tidak terlihat** oleh pengguna biasa (dikunci oleh `isAdminUser && Boolean(firebaseUser?.emailVerified)` di `src/components/SettingsPage.tsx` baris 2816–2819).
- **`Status kuota 30 hari`:** **Tidak terlihat** oleh pengguna biasa (hanya di `src/components/AdminPage.tsx` baris 1204).
- **Email admin & UID penuh:** **Tidak ditampilkan** di antarmuka pengguna biasa.
- **Yang MASIH terlihat pengguna biasa:**
  1. **Kode diagnosa sinkronisasi** (`Kode: CR-IZIN`, `UP-IZIN`, `RD-IZIN`, `DL-IZIN`, `SY-IZIN`, `DT-KOSONG`, `DT-BANYAK`, `DT-INVALID`) di `src/components/SettingsPage.tsx` baris 2934 & 2960.
  2. **Kode Akun** (6 karakter terakhir UID) di halaman Lisensi, Login, Hapus Akun, dan Monitoring.
  3. Sisa label `'Akun Gratis (Offline)'` (`SettingsPage.tsx` baris 2813) dan teks `'Kamu sedang offline...'` (`LicensePage.tsx` baris 371, `SettingsPage.tsx` baris 1121).
  4. Saat mode `DEV` saja, `src/firebase.ts` mencetak `Cloud diagnostic` ke konsol browser (tidak aktif di build produksi).

### 11b. Apakah ada berkas di `public/` yang tidak seharusnya tayang ke publik?
**Tidak ada.** Pemeriksaan langsung terhadap seluruh isi `public/` menunjukkan berkas screenshot lampiran sebelumnya sudah **tidak ada** (folder `public/assets/aistudio/` dan `dist/assets/aistudio/` keduanya kosong). Berkas yang ada di `public/` saat ini hanya:
- `public/favicon.ico`
- `public/logo-mejanota.png` dan `public/logo-mejanota-dark.png`
- `public/icons/` (`icon-16x16.png`, `icon-32x32.png`, `icon-48x48.png`, `icon-64x64.png`, `icon-128x128.png`, `icon-180x180.png`, `icon-192x192.png`, `icon-256x256.png`, `icon-512x512.png`, `maskable-192x192.png`, `maskable-512x512.png`)
- `public/assets/brand/Modern_Warung_Checkout_Moment_9259a27e.webp` (dipakai sengaja sebagai foto hero di `PwaLandingGate.tsx`).

### 11c. Apakah ada kunci API, token, atau rahasia di kode, `.env.example`, atau `vite.config.ts`?
- **Rahasia server:** **Tidak ada** nilai rahasia apa pun di kode klien, `.env.example`, `wrangler.jsonc`, maupun `vite.config.ts`. Di `.env.example` hanya terdapat nama variabel kosong atau teks placeholder (`MY_GEMINI_API_KEY`, `MY_APP_URL`).
- **Konfigurasi klien Firebase Web (`firebase-applet-config.json`):** dibundel ke aplikasi web sebagaimana standar Firebase Web; isinya tidak dicantumkan di laporan ini. Keamanannya bergantung pada `firestore.rules` dan pembatasan domain di Google Cloud.

### 11d. Apakah ada paket di `package.json` yang tidak dipakai?
**Ya, ada 6 paket yang tidak terimpor langsung di kode aplikasi maupun konfigurasi:**
1. `@fontsource/barlow`
2. `@fontsource/barlow-semi-condensed`
3. `@fontsource/plus-jakarta-sans`
4. `autoprefixer` (Tailwind CSS v4 memakai `@tailwindcss/vite`)
5. `esbuild` (Vite 8 memakai Rolldown)
6. `@types/node` *(Catatan: `eslint` dan `@firebase/eslint-plugin-security-rules` dipakai oleh `eslint.config.js` saat menjalankan `npx eslint .`.)*

---

## 12. Kualitas (Lint, Build, Lockfile, Bundel, PWA, & Peringatan)

Seluruh perintah berikut dijalankan langsung pada kondisi kode saat ini dan semuanya lulus (exit 0):

- **`bun install --frozen-lockfile`:** **Lulus** (`bun install v1.4.5`, `Checked 576 installs across 682 packages (no changes) [57.00ms]`).
- **`npx tsc --noEmit`:** **Lulus** (`0 error`).
- **`npx eslint .`:** **Lulus** (`0 error`, `0 peringatan`).
- **`npx vite build`:** **Lulus** (`vite v8.4.4`, `1777 modules transformed`, selesai dalam **`1.96s`**).
- **Ukuran bundel hasil build (`dist/`):**
  - `manifest.webmanifest`: `0.67 kB`
  - `index.html`: `2.25 kB` (gzip `0.83 kB`)
  - `index-DaExNX79.css`: `104.83 kB` (gzip `17.43 kB`)
  - `index-BJN5BEzc.js` (inti aplikasi): `587.13 kB` (gzip `128.82 kB`)
  - `vendor-firebase-CmHVeCMH.js`: `585.11 kB` (gzip `174.92 kB`)
  - `vendor-react-D3JrtNLj.js`: `404.00 kB` (gzip `122.76 kB`)
  - `SettingsPage-D8MoT11Q.js`: `234.50 kB` (gzip `40.12 kB`)
  - `LaporanPage-DJbOIUpq.js`: `79.67 kB` (gzip `16.60 kB`)
  - `format-n8K5AQLS.js`: `47.49 kB` (gzip `12.01 kB`)
  - `AdminPage-BUwf2d1Q.js`: `41.88 kB` (gzip `8.50 kB`)
  - `vendor-icons-CR7-k44b.js`: `41.11 kB` (gzip `14.23 kB`)
  - `BusinessMonitoringPage-BL1N8WzI.js`: `40.19 kB` (gzip `7.67 kB`)
  - `InsightPage-B1XYBY9X.js`: `26.67 kB` (gzip `5.40 kB`)
  - `workbox-window.prod.es5-Bd17z0YL.js`: `5.65 kB` (gzip `2.20 kB`)
  - `opexAndExport-GSMm31f6.js`: `2.75 kB` (gzip `1.19 kB`)
  - `rolldown-runtime-Dl_DZoUm.js`: `0.59 kB` (gzip `0.35 kB`)
  - Plus 16 berkas font `.woff2`/`.woff` (`Archivo` & `Space Grotesk`).
- **Ukuran pra-simpan PWA (`Workbox generateSW`):** **`32 entries (2260.09 KiB)`**, menghasilkan `dist/sw.js` dan `dist/workbox-d667eb67.js`.
- **Peringatan yang masih tersisa:**
  - `Some chunks are larger than 500 kB after minification` karena `vendor-firebase` (`585.11 kB`) dan `index` (`587.13 kB`) melampaui batas peringatan default `500 kB`.

---

## 13. Status Verifikasi: Terverifikasi vs Dugaan vs Belum Diuji

### Sudah Diverifikasi Langsung di Kode, Lint, & Build
- `bun install --frozen-lockfile`, `npx tsc --noEmit`, `npx eslint .`, dan `npx vite build` semuanya lulus tanpa error.
- `firestore.rules` (751 baris) lolos validasi `@firebase/eslint-plugin-security-rules`.
- Isi `public/` bebas dari berkas screenshot lampiran.
- Tidak ada nilai kunci rahasia di kode klien, `.env.example`, maupun `vite.config.ts`.
- Perubahan copy gangguan koneksi, headline **"Satu Meja untuk Semua Nota"**, toggle Bulanan/Tahunan, anjuran QRIS, dan pembaruan `worker/index.ts` sudah terpasang rapi di kode.

### Masih Berupa Dugaan / Perlu Pemeriksaan Lanjutan
- Dampak nyata penghematan kuota baca Firestore dari `syncDeltaWithCloud()` dalam pemakaian toko harian yang ramai (hanya terhitung lokal lewat `todayFirestoreReads`, belum diukur di dasbor tagihan Firebase).
- Perilaku nyata bentrok hapus produk/supplier saat 2 perangkat aktif bersamaan dan melakukan sinkronisasi penuh setelahnya.
- Kesesuaian isi dokumen `src/config/hukum.ts` terhadap aturan perlindungan data & langganan bulanan/Mayar saat diluncurkan resmi.

### Belum Diuji di Perangkat Nyata atau Konsol Produksi
- Alur pembayaran **Mayar API v2** dari ujung ke ujung (`/api/checkout` → bayar QRIS/VA → `/api/webhook/mayar` → aktivasi paket bulanan 30 hari & tahunan 365 hari → `/api/status`), karena API key Mayar belum selesai diverifikasi dan `MAYAR_CHECKOUT_ENABLED` masih `false`.
- Apakah `firestore.rules` versi terbaru (751 baris) sudah benar-benar di-**deploy** ke project produksi Firebase (perlu dicek/dijalankan di konsol/CLI).
- Pengujian lapangan **Akun Reguler 2 perangkat** (`activeDeviceId` + `secondaryDeviceId` + jeda 30 hari ganti perangkat) di dua HP fisik berbeda.
- Pengujian **instalasi & pembaruan PWA** di Chrome Android, Safari iOS, dan Windows/macOS Desktop, termasuk cetak struk Bluetooth thermal 58/80 mm dan uji putus koneksi lalu sambung kembali.

---

## 14. Sepuluh Risiko / Kelemahan Terpenting Sebelum Dijual (Terberat ke Ringan)

1. **Pembayaran otomatis Mayar belum aktif dan belum teruji end-to-end.** `MAYAR_CHECKOUT_ENABLED` masih `false`, sedangkan transaksi bulanan (Rp15rb/Rp45rb) akan merepotkan bila ditagih/diaktifkan manual lewat WhatsApp. *Rekomendasi:* selesaikan verifikasi Mayar, pasang secret di Cloudflare, uji di sandbox untuk paket bulanan & tahunan (termasuk QRIS & duplikasi webhook), lalu aktifkan saklar.
2. **Tidak ada *tombstone* untuk penghapusan produk dan supplier di sinkronisasi delta.** Produk/supplier yang dihapus di Perangkat A masih bertahan di Perangkat B dan berisiko terunggah ulang. *Rekomendasi:* tambahkan penanda `deletedAt` (*soft delete*) agar penghapusan tersinkronisasi aman antarperangkat.
3. **Naskah legal (`src/config/hukum.ts`) belum diperbarui untuk paket bulanan, Mayar, dan koleksi baru.** Masih tertulis `"Akun Reguler dan Akun Bisnis (Tahunan)"` serta belum mencantumkan pemrosesan pembayaran Mayar, koleksi `orders`, `owner_security`, dan `device_binding`. *Rekomendasi:* perbarui Kebijakan Privasi dan Syarat & Ketentuan sebelum mulai menjual.
4. **Hash PIN Owner, Kode Pemulihan, dan PIN Staff masih 1 putaran SHA-256.** Jika hash bocor, PIN 6 digit relatif cepat ditebak secara offline. *Rekomendasi:* tingkatkan ke PBKDF2 (`crypto.subtle`) minimal 100.000 iterasi dengan salt per akun saat transisi login.
5. **Validasi item transaksi di `firestore.rules` hanya memeriksa 5 item pertama** (`data.items[0]` sampai `data.items[4]`), padahal batasnya 50 item. *Rekomendasi:* pertimbangkan pembatasan atau validasi di sisi server bila diperlukan di skala besar, dan pastikan klien selalu memvalidasi seluruh item (`validateTransactionPayloadForCloud`).
6. **Data `shifts`, `customers`, dan `opex` masih lokal di perangkat saja.** Bila pengguna berganti HP atau membersihkan browser, data ini hilang dari cloud. *Rekomendasi:* beri keterangan jelas di UI atau jadwalkan sinkronisasi cloud pada rilis berikutnya.
7. **Status deploy `firestore.rules` versi 751 baris belum dipastikan di produksi.** Jika aturan lama masih aktif di Firebase, fitur Akun Reguler cloud, 2 perangkat, dan `business_type` akan ditolak server. *Rekomendasi:* deploy ulang `firestore.rules` segera sebelum uji coba pengguna.
8. **Fungsi `testConnection()` kembali aktif di `src/firebase.ts`.** Setiap pembukaan aplikasi saat online melakukan 1 baca ekstra ke dokumen `test/connection` yang tidak ada. *Rekomendasi:* hapus kembali pemanggilan otomatis `testConnection()` agar menghemat kuota baca.
9. **Masih ada sisa label teknis dan kata `"Offline"` di antarmuka pengguna biasa.** `Kode: {alert.detailCode}` terlihat di Pengaturan; `SettingsPage.tsx:2813` masih tertulis `'Akun Gratis (Offline)'`. *Rekomendasi:* rapikan teks agar konsisten dengan pesan *"Aman Saat Gangguan Koneksi"* dan sembunyikan kode teknis di balik tombol *"Salin Info Bantuan"*.
10. **Peringatan bundel > 500 kB dan 6 paket tak terpakai di `package.json`.** `index` (`587.13 kB`) dan `vendor-firebase` (`585.11 kB`) sedikit berat di jaringan seluler lambat, dan 6 paket lama menambah beban instalasi. *Rekomendasi:* bersihkan 6 paket tak terpakai dan pecah modul halaman awal/pengaturan besar dengan *lazy import* tambahan.

---

## 15. Commit Terakhir

**tidak yakin** — ruang kerja ini tidak memiliki folder `.git`, sehingga hash, pesan, maupun tanggal commit terakhir tidak dapat dibaca.
