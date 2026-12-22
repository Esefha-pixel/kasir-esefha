# LAPORAN PEMBARUAN 2 — DATA, SECURITY RULES, BACKEND, KEAMANAN, DAN KUALITAS (MejaNota / `kasir-esefha`)

Dokumen ini adalah bagian kedua dari laporan pembaruan kondisi proyek **MejaNota** (nama teknis internal: `kasir-esefha`) sejak laporan dasar `docs/LAPORAN-1-FITUR.md`, `docs/LAPORAN-2-DATA-DAN-RULES.md`, dan `docs/LAPORAN-3-BACKEND-DAN-KONFIGURASI.md`. Ditulis dalam bahasa sederhana, jujur sesuai isi kode yang terverifikasi, tanpa kunci rahasia maupun data pribadi siapa pun, serta tanpa mengubah kode aplikasi apa pun.

---

## 7. Data (IndexedDB, Firestore, dan Dampak pada Backup Lama)

- **Versi IndexedDB (`DB_VERSION`) sekarang:** **`5`** (`src/db/indexedDb.ts`). Masih sama dengan versi yang tercatat di `docs/LAPORAN-2-DATA-DAN-RULES.md` dengan **7 tabel (object store)** yang sama (`settings`, `products`, `transactions`, `suppliers`, `stock_movements`, `shifts`, `customers`).
- **Perubahan penyimpanan lokal & kolom:**
  - Tidak ada penambahan kolom wajib baru pada ketujuh tabel IndexedDB dibanding `LAPORAN-2`, kecuali **Mode Demo** tidak lagi memakai IndexedDB `kasir_esefha_db_demo` (pindah ke RAM sementara `demoMemoryDb` + menghapus sisa IDB demo lama lewat `deleteLegacyDemoIndexedDb()`), serta format isi field `TransactionRecord.id` yang kini memakai format baru ber-kode-perangkat (`MN<YYMMDD>-<kode-perangkat>-<seq>-<acak>`).
  - Tambahan data baru di sisi lokal berada pada `localStorage` (seperti `mn_opex_<UID>` untuk Opex bulanan, `kasir_esefha_layout_mode_v1`, `kasir_esefha_sidebar_collapsed_v1`, serta antrean/diagnosa sinkronisasi).
- **Subkoleksi dan field baru yang dikirim ke Firestore:**
  1. **`users/{uid}/owner_security/config`** (baru): menyimpan `ownerId`, `pinHash`, `pinSalt`, `pinLength`, `pinUpdatedAt`, `recoveryHash`, `recoverySalt`, `recoveryUpdatedAt`, `allowPinSetup`, `createdAt`, `updatedAt`.
  2. **`users/{uid}/device_binding/reguler`** (baru): menyimpan `ownerId`, `activeDeviceId`, `activeDeviceLabel`, `transferCount`, `boundAt`, `lastTransferAt`, `updatedAt` untuk penguncian 1 perangkat Akun Reguler.
  3. **`users/{uid}/transactions/{transactionId}`**: field `staffId` diperketat formatnya (`isValidId`) dan kini divalidasi lebih ketat di klien (`validateTransactionPayloadForCloud`) sebelum dikirim.
  4. Data **`shifts`**, **`customers`** (beserta `customerId`, `customerName`, `shiftId` di transaksi lokal), serta **`mn_opex_<UID>`** masih **belum** dikirim ke Firestore.
- **Dampak pada file backup JSON lama:**
  - Skema backup (`BACKUP_SCHEMA_VERSION = 1` di `src/utils/backup.ts`) **tidak berubah**, sehingga **file backup JSON versi lama tetap dapat dibaca dan dipulihkan tanpa error format**.
  - `recalculateDailySeqFromTransactions()` di `src/db/indexedDb.ts` juga mendukung pembacaan nomor nota berformat lama (`LEGACY_NOTA_ID_REGEX`) maupun format baru (`NEW_NOTA_ID_REGEX`).
  - **Catatan penting dampak backup:**
    - Biaya Operasional Bulanan (`mn_opex_<UID>`), `layoutMode`, status sidebar desktop, PIN Owner, dan Kode Pemulihan **tidak** ikut masuk ke dalam file backup JSON (PIN & Kode Pemulihan Akun Bisnis kini ter-backup otomatis di cloud `owner_security/config`).
    - Jika file backup lama memiliki nota dengan item kosong (`0` item) atau lebih dari `50` baris item, restore lokal tetap berjalan, tetapi saat disinkronkan ke cloud nota tersebut akan otomatis ditahan oleh validasi baru dengan status diagnosa `DT-KOSONG` atau `DT-BANYAK`.

---

## 8. Security Rules (`firestore.rules`)

**Apakah ada perubahan sejak versi di `LAPORAN-2-DATA-DAN-RULES.md`?**
**Ya, ada 5 perubahan penting pada `firestore.rules` (total 660 baris saat ini):**

1. **Penambahan `isRegularOnly(userId)`** (baris 59–66) untuk mengenali akun Reguler non-Bisnis aktif.
2. **Penambahan validasi & aturan `users/{userId}/owner_security/{docId}`** (`isValidOwnerSecurity`, `isOwnerSecurityResetPayload`, baris 129–172 & 427–463): hanya `docId == 'config'` yang diizinkan. Owner Bisnis/Admin dapat menyinkronkan hash PIN & Kode Pemulihan miliknya sendiri (dengan `allowPinSetup == false`), Admin dapat menulis payload reset darurat (`allowPinSetup == true`, hash dikosongkan), dan penghapusan dokumen ini dilarang total (`allow delete: if false`).
3. **Penambahan validasi & aturan `users/{userId}/device_binding/{docId}`** (`isValidDeviceBinding`, baris 174–197 & 465–504): hanya `docId == 'reguler'` yang diizinkan. Owner Akun Reguler hanya dapat mengikat 1 `activeDeviceId` saat awal (`transferCount == 0`) dan hanya dapat memindah perangkat ke ID berbeda jika `lastTransferAt` belum pernah terisi atau sudah melewati **30 hari penuh** di jam server (`request.time >= existing().lastTransferAt + duration.value(30, 'd')`). Hanya Admin yang boleh mereset atau menghapus dokumen ini.
4. **Pengetatan `staffId` di `isValidTransaction`** (baris 362): `data.staffId` kini wajib memenuhi format `isValidId(data.staffId)` (hanya huruf, angka, garis bawah, atau tanda hubung, 1–128 karakter), bukan sekadar string bebas.
5. **Pengetatan `update` di `users/{userId}/store/{docId}`** (baris 417–421): menambahkan batasan eksplisit `incoming().diff(existing()).affectedKeys().hasOnly([...])` agar pembaruan hanya boleh menyentuh daftar field profil toko yang diizinkan.

### Isi Lengkap `firestore.rules` Saat Ini (660 Baris)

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

    function isRegularOnly(userId) {
      let data = get(/databases/$(database)/documents/users/$(userId)).data;
      return !isBusinessActiveData(data)
        && (
          (('account_tier' in data) && data.account_tier == 'reguler')
          || (('is_lifetime_licensed' in data) && data.is_lifetime_licensed == true)
        );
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
          && incoming().diff(existing()).affectedKeys().hasOnly([
            'ownerId', 'namaUsaha', 'logoDataUrl', 'loginBgDataUrl', 'headerBannerDataUrl',
            'alamat', 'whatsapp', 'themeId', 'cashierLayout', 'clientUpdatedAt',
            'createdAt', 'updatedAt'
          ])
          && userExists(userId)
          && hasFullAccess(userId);
        allow delete: if false;
      }

      match /owner_security/{docId} {
        allow get: if isOwner(userId) && isValidId(userId) && docId == 'config';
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
              && hasFullAccess(userId))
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
              && hasFullAccess(userId))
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
          && incoming().transferCount == 0
          && incoming().lastTransferAt == null
          && incoming().boundAt == request.time
          && incoming().updatedAt == request.time
          && userExists(userId)
          && isRegularOnly(userId);
        allow update: if isValidId(userId) && docId == 'reguler' && (
          (isOwner(userId)
            && isValidDeviceBinding(incoming(), userId)
            && incoming().ownerId == existing().ownerId
            && incoming().boundAt == existing().boundAt
            && incoming().activeDeviceId != existing().activeDeviceId
            && incoming().transferCount == existing().transferCount + 1
            && incoming().lastTransferAt == request.time
            && incoming().updatedAt == request.time
            && incoming().diff(existing()).affectedKeys().hasOnly([
              'activeDeviceId', 'activeDeviceLabel', 'transferCount', 'lastTransferAt', 'updatedAt'
            ])
            && (
              existing().lastTransferAt == null
              || request.time >= existing().lastTransferAt + duration.value(30, 'd')
            )
            && userExists(userId)
            && isRegularOnly(userId))
          ||
          (isAdmin()
            && incoming().ownerId == existing().ownerId
            && incoming().boundAt == existing().boundAt
            && incoming().updatedAt == request.time
            && incoming().diff(existing()).affectedKeys().hasOnly([
              'activeDeviceId', 'activeDeviceLabel', 'transferCount', 'lastTransferAt', 'updatedAt'
            ]))
        );
        allow delete: if isAdmin() && isValidId(userId) && docId == 'reguler';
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

## 9. Backend (Cloudflare Worker)

- **Apakah `worker/*.ts`, `wrangler.jsonc`, atau daftar endpoint `/api/*` berubah sejak `LAPORAN-3-BACKEND-DAN-KONFIGURASI.md`?**
  **Tidak ada perubahan** pada `worker/index.ts`, `worker/firebaseAuth.ts`, `worker/firestoreRest.ts`, `wrangler.jsonc`, maupun daftar endpoint (`/api/checkout`, `/api/webhook/mayar`, `/api/status`, `/api/admin/entitlement`, dan proxy `/__/auth/*` + `/__/firebase/init.json`). Saklar `MAYAR_CHECKOUT_ENABLED` di `src/config/lisensi.ts` juga masih `false`.

### Daftar Nama Variabel dan Rahasia yang Dibutuhkan (Tanpa Nilai)

| Nama | Jenis | Sumber | Wajib Untuk |
|---|---|---|---|
| `FIREBASE_PROJECT_ID` | Variabel (`Vars`) | `wrangler.jsonc` | Verifikasi Token, jalur Firestore REST, proxy `/__/auth/*` |
| `FIREBASE_DATABASE_ID` | Variabel (`Vars`) | `wrangler.jsonc` | Pemilihan database Firestore |
| `MAYAR_BASE_URL` | Variabel (`Vars`) | `wrangler.jsonc` | Alamat API Mayar v2 (checkout & verifikasi invoice) |
| `APP_ORIGIN` | Variabel (`Vars`, opsional) | `wrangler.jsonc` | Alamat tujuan `redirectUrl` setelah bayar Mayar |
| `ALLOWED_ORIGINS` | Variabel (`Vars`, opsional) | `wrangler.jsonc` | Daftar asal (*origin*) CORS yang diizinkan |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Rahasia (`Secret`) | Cloudflare Secret | Semua endpoint `/api/*` |
| `MAYAR_API_KEY` | Rahasia (`Secret`) | Cloudflare Secret | `/api/checkout`, `/api/webhook/mayar` |
| `MAYAR_WEBHOOK_TOKEN` | Rahasia (`Secret`) | Cloudflare Secret | `/api/webhook/mayar` |

---

## 10. Keamanan (PIN, Pemulihan, Perangkat Kasir, & Login Staff)

Perubahan sejak `LAPORAN-2-DATA-DAN-RULES.md`:

- **PIN Owner (`src/utils/ownerSecurity.ts`, `OwnerSecuritySection.tsx`):**
  - PIN baru **wajib 6 digit angka** (`isValidNewOwnerPinFormat`). PIN lama 4–6 digit tetap bisa dipakai masuk, disertai anjuran ganti ke 6 digit (`shouldUpgradeOwnerPin`).
  - Hash tetap 1 putaran SHA-256 + salt acak 16 byte (`hashStaffPin` di `src/utils/pinCrypto.ts`).
  - Sekarang **disinkronkan ke Firestore** (`users/{uid}/owner_security/config`) untuk Akun Bisnis/Admin agar tidak hilang saat berpindah perangkat atau browser dibersihkan.
  - **Admin** memiliki tombol reset darurat (`resetOwnerSecurityAsAdmin` di `AdminPage.tsx`) yang mengosongkan hash PIN/Recovery di cloud dan menyalakan `allowPinSetup = true`.
- **PIN Staff (`src/utils/pinCrypto.ts`, `BusinessMonitoringPage.tsx`, `PwaLoginPage.tsx`):**
  - Pembuatan PIN staff otomatis (`generateRandomPin`) dan input manual kini berstandar **6 digit** (kompatibel untuk staff lama 4–6 digit).
  - **Sekarang sudah memiliki lockout percobaan salah** per akun staff (`getStaffPinLockoutStatus`, `recordStaffPinFailure`, `resetStaffPinLockout` di `src/utils/ownerSecurity.ts` & `PwaLoginPage.tsx`), menutup kelemahan utama yang dicatat di `LAPORAN-2`.
- **Kode Pemulihan Owner (`src/utils/ownerSecurity.ts`):**
  - Tetap 16 karakter acak (hash SHA-256 + salt), otomatis dirotasi setelah dipakai reset PIN, dan ikut disinkronkan ke `users/{uid}/owner_security/config`.
- **Batas Percobaan Salah & Kunci Sekarang (Berlaku Sama untuk PIN Owner, Kode Pemulihan, dan PIN Staff):**
  - Batas percobaan sebelum terkunci: **5 kali salah** (`MAX_OWNER_PIN_ATTEMPTS = 5`).
  - Durasi kunci **naik bertahap (`LOCKOUT_DURATIONS_MS`)**:
    - Kunci ke-1: **5 menit** (`300.000 ms`)
    - Kunci ke-2: **15 menit** (`900.000 ms`)
    - Kunci ke-3 dan seterusnya: **60 menit** (`3.600.000 ms`)
  - Status `lockLevel` tetap bertahan di `localStorage` meski waktu tunggu habis, dan baru kembali ke 0 jika berhasil masuk/verifikasi benar (`resetKeyedAttemptState`).
- **Mode Perangkat Kasir & Login Staff:**
  - Mode Perangkat Kasir tetap disimpan lokal per akun (`kasir_esefha_cashier_device_mode_v1_<UID>`) untuk menyembunyikan tab Owner, email Google, dan Mode Demo.
  - Staff kasir tetap menggunakan sesi autentikasi Google milik Owner di perangkat tersebut (pembatasan menu dan akses berada di lapis aplikasi dan PIN lokal, bukan pemisahan akun Google per staff).

---

## 11. Jawaban Jujur Berdasarkan Kode

### 11a. Apakah masih ada info teknis (`Firestore`, `read`, `kuota`, `UID`, email admin) yang bisa terlihat pengguna biasa?
- **`Perkiraan read hari ini` & `Status kuota 30 hari`:** **Tidak terlihat** oleh pengguna biasa. Di `SettingsPage.tsx` baris 2412–2424, tampilan perkiraan read dikunci dengan `isAdminUser && Boolean(firebaseUser?.emailVerified)`, sedangkan `Status kuota 30 hari` hanya ada di `AdminPage.tsx`.
- **Email admin & UID penuh:** **Tidak ditampilkan** di antarmuka pengguna biasa (Admin UID hanya terlihat di `AdminPage.tsx`; email admin pribadi tidak pernah dicetak di UI; `hukum.ts` hanya menampilkan alamat kontak resmi layanan).
- **Yang MASIH terlihat oleh pengguna biasa (Akun Bisnis & pengguna berlogin):**
  1. **Kode diagnosa sinkronisasi** (`Kode: CR-IZIN`, `UP-IZIN`, `RD-IZIN`, `DL-IZIN`, `SY-IZIN`, `DT-KOSONG`, `DT-BANYAK`, `DT-INVALID`) pada kotak peringatan **Ada X data yang belum terkirim** di **Pengaturan → Akun & Cloud** (`SettingsPage.tsx` baris 2528–2532).
  2. **Kode Akun** (6 karakter terakhir UID, misalnya ditampilkan di `LicensePage.tsx`, `PwaLoginPage.tsx`, modal hapus akun di `SettingsPage.tsx`, dan `BusinessMonitoringPage.tsx`).
  3. Di **Developer Tools Console** browser saat mode `DEV` (`import.meta.env.DEV`), `firebase.ts` mencetak `Cloud diagnostic` (`handleFirestoreError`). Di build produksi, JSON teknis itu tidak dicetak dan pesan error disederhanakan oleh `getUserFriendlyErrorMessage`.

### 11b. Apakah ada berkas di `public/` yang tidak seharusnya tayang ke publik?
**Ya, ada 1 berkas lampiran screenshot yang masih berada di folder `public/`:**
- **`public/assets/aistudio/Screenshot_2026-12-22-18-42-21-048_com.android.chrome_488e5176.jpg`** (ukuran sekitar 676 KB).
- Penjelasan jujur: Meskipun `vite.config.ts` sudah mengecualikan `assets/aistudio/**` dari daftar pra-simpan offline PWA (`globIgnores`), Vite **tetap menyalin seluruh isi `public/` ke folder `dist/`** saat `vite build` dijalankan (terverifikasi file hasil build `dist/assets/aistudio/Screenshot_2026-12-22-18-42-21-048_com.android.chrome_488e5176.jpg` memang ikut tercipta). Jika `dist/` langsung diunggah ke domain produksi, berkas screenshot tersebut bisa dibuka siapa saja melalui URL publik.
- Sementara berkas **`public/assets/brand/Modern_Warung_Checkout_Moment_9259a27e.webp`** memang dipakai secara sengaja sebagai foto hero di halaman awal `src/components/PwaLandingGate.tsx`.

### 11c. Apakah ada kunci API, token, atau rahasia di kode, `.env.example`, atau `vite.config.ts`?
- **Kunci rahasia server (`MAYAR_API_KEY`, `MAYAR_WEBHOOK_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `GEMINI_API_KEY`):** **Tidak ada** nilai rahasia apa pun yang tertanam di kode klien, `.env.example` (hanya berisi nama variabel kosong atau placeholder), `wrangler.jsonc`, maupun `vite.config.ts`. Worker membacanya hanya dari `env.*` di server Cloudflare.
- **Konfigurasi publik Firebase Web (`firebase-applet-config.json`):** Diimpor oleh `src/firebase.ts` dan dibundel ke aplikasi web. Sesuai arsitektur Firebase Web, `apiKey` dan `projectId` ini memang konfigurasi klien publik (bukan rahasia server), keamanannya ditopang oleh `firestore.rules` dan pengaturan pembatasan domain di Google Cloud.

### 11d. Apakah ada paket di `package.json` yang tidak dipakai?
**Ya, ada 6 paket di `package.json` yang tidak lagi digunakan langsung:**
1. `@fontsource/barlow` — sudah diganti `@fontsource/archivo` & `@fontsource/space-grotesk` di `src/main.tsx`.
2. `@fontsource/barlow-semi-condensed` — sudah diganti.
3. `@fontsource/plus-jakarta-sans` — sudah diganti.
4. `autoprefixer` — tidak dipakai karena Tailwind CSS v4 sudah memakai `@tailwindcss/vite`.
5. `esbuild` — Vite 8 memakai Rolldown dan tidak ada skrip yang memanggil `esbuild` langsung.
6. `@types/node` — tidak ada berkas TypeScript aplikasi maupun config yang mengimpor modul tipe Node secara langsung (dan `tsconfig.json` tidak terdeteksi memerlukan paket ini saat `tsc --noEmit`). *(Catatan: `eslint` dan `@firebase/eslint-plugin-security-rules` dipakai oleh `eslint.config.js` saat menjalankan `npx eslint .`.)*

---

## 12. Kualitas (Lint, Build, Lockfile, Bundel, PWA, & Peringatan)

Semua pemeriksaan berikut dijalankan langsung di ruang kerja pada kondisi berkas saat ini:

- **`bun install --frozen-lockfile`**: **Lulus** (`Checked 557 installs across 663 packages (no changes) [36.00ms]`).
- **Pemeriksaan tipe TypeScript (`npx tsc --noEmit` / `npm run lint`)**: **Lulus, 0 error**.
- **Pemeriksaan keamanan Rules (`npx eslint .`)**: **Lulus, 0 error, 0 peringatan**.
- **Build produksi (`npx vite build`)**: **Lulus dalam `1.72s`** (`1747` modul ditransformasi).
- **Ukuran bundel utama hasil build (`dist/assets/`):**
  - `vendor-firebase-*.js`: `584.21 kB` (gzip `174.64 kB`)
  - `index-*.js` (inti aplikasi): `519.41 kB` (gzip `111.37 kB`)
  - `vendor-react-*.js`: `404.00 kB` (gzip `122.76 kB`)
  - `SettingsPage-*.js` (lazy): `229.27 kB` (gzip `38.90 kB`)
  - `LaporanPage-*.js` (lazy): `79.74 kB` (gzip `16.92 kB`)
  - `format-*.js`: `46.04 kB` (gzip `11.49 kB`)
  - `vendor-icons-*.js`: `41.76 kB` (gzip `14.44 kB`)
  - `AdminPage-*.js` (lazy): `41.58 kB` (gzip `8.20 kB`)
  - `BusinessMonitoringPage-*.js` (lazy): `40.60 kB` (gzip `7.64 kB`)
  - `InsightPage-*.js` (lazy): `26.67 kB` (gzip `5.40 kB`)
  - `opexAndExport-*.js` (lazy): `2.75 kB` (gzip `1.19 kB`)
  - `index-*.css`: `105.54 kB` (gzip `17.17 kB`)
  - `index.html`: `1.95 kB` (gzip `0.71 kB`), `manifest.webmanifest`: `0.67 kB`.
- **Ukuran pra-simpan PWA (`Workbox generateSW`):** **`32 entries (2187.75 KiB)`** (jauh lebih ringan dibanding `114 entries / 6702.95 KiB` pada `LAPORAN-3`).
- **Peringatan build yang masih tersisa:**
  - `Some chunks are larger than 500 kB after minification` karena `vendor-firebase` (`584.21 kB`) dan `index` (`519.41 kB`) sedikit di atas `500 kB`. Peringatan `__dirname` di `vite.config.ts` sudah hilang karena diganti `import.meta.dirname`.

---

## 13. Ringkasan Status Verifikasi (Terverifikasi vs Dugaan vs Belum Diuji)

### SUDAH DIVERIFIKASI (Lewat Lint & Build pada Sesi Ini)
- Konsistensi tipe TypeScript di seluruh aplikasi dan sinkronisasi (`npx tsc --noEmit` lulus 0 error).
- Aturan ESLint keamanan `firestore.rules` (`npx eslint .` lulus 0 error & 0 peringatan).
- Build produksi Vite + pemecahan chunk + generasi Service Worker PWA + daftar aset `dist/` (`npx vite build` berhasil, precache `32 entries`, tetapi juga membuktikan berkas screenshot di `public/assets/aistudio/` masih tersalin ke `dist/`).
- Kecocokan kunci lockfile (`bun install --frozen-lockfile` lulus tanpa perubahan).

### DUGAAN (Berdasarkan Pembacaan Kode, Belum Terkonfirmasi Eksekusi Nyata)
- Perbaikan bentrok nota (`createTransactionId` + retry 5x) serta penarikan delta 2 menit diduga kuat menuntaskan nota bentrok dan boros baca Firestore, tetapi efektivitas penuh di banyak perangkat aktif bersamaan tetap baru terukur setelah diuji nyata.
- Perilaku timer kirim ulang otomatis (`1m → 5m → 15m → 1j → 3j`) saat browser PWA Android/iOS tertidur (*backgrounded*) — diduga bekerja saat PWA kembali dibuka atau online, namun jeda timer di *background* biasanya dibekukan oleh OS HP.
- Pembaruan teks `LAPORAN-1/2/3` untuk hal-hal di luar riwayat sesi ini (seperti asal permintaan fitur pra-sesi).

### BELUM DIUJI (Di Perangkat Nyata / Konsol / Emulator)
- Deploy hasil build terbaru ke Cloudflare (`mejanota.web.id`) dan deploy `firestore.rules` terbaru (yang berisi aturan `owner_security`, `device_binding`, `isRegularOnly`, dan `isValidId(staffId)`) ke Firebase Console.
- Uji nyata login Google + proxy `/__/auth/*`, pemulihan sesi tanpa flash Mode Demo, serta tombol Kasir bawah di HP Android & iOS (termasuk iOS Safari standalone).
- Uji multi-perangkat Akun Bisnis (HP + Desktop bersamaan) untuk transaksi simultan, auto-retry gagal upload, pembatalan, deteksi konflik nota (`txReviewAlerts`), stok minus (`stockReviewAlerts`), serta penguncian 1 perangkat Akun Reguler + pindah perangkat 30 hari.
- Uji keamanan lengkap `firestore.rules` di **Firebase Emulator** (khususnya blokir penulisan `trial`/`reguler`, `device_binding`, dan `owner_security` reset darurat admin).
- Uji pembuatan **PIN Owner 6 digit**, lockout berjenjang **5 → 15 → 60 menit** pada Owner & Staff, sinkronisasi `owner_security` ke cloud, dan reset PIN darurat oleh Admin.
- Uji alur transaksi & webhook **Mayar API v2** secara end-to-end dengan secret terpasang.
- Uji restore file backup JSON lama vs baru di perangkat nyata, serta pemeriksaan kelengkapan halaman **Insight Bisnis**, **Opex**, **Ekspor CSV**, dan tabel virtual Desktop untuk ribuan item.
- Uji navigasi **Shift & Laci Kasir** serta **Pelanggan & Member**.

---

## 14. Sepuluh Risiko atau Kelemahan Terpenting Sebelum Aplikasi Dijual

Diurutkan dari yang **paling berat/berisiko**:

1. **Penghapusan produk/supplier antar-perangkat tidak punya penanda hapus (*tombstone*) & data `supplier`/`stock_movements` tidak ditarik di delta sync.** Jika Perangkat A menghapus produk, Perangkat B tidak tahu dan saat sinkronisasi penuh berikutnya justru bisa mengunggah ulang produk yang sudah dihapus. **Rekomendasi:** Tambahkan tanda `deletedAt` (*soft delete*) di Firestore/IndexedDB atau sinkronkan daftar ID yang dihapus secara terkontrol sebelum rilis multi-perangkat.
2. **Keamanan PIN lokal tetap bergantung pada 1 putaran SHA-256 + sesi Google Owner masih aktif di tablet kasir.** Secara teknis di komputer/perangkat dengan akses penuh ke penyimpanan browser, hash SHA-256 cepat jauh lebih mudah dicoba secara offline dibanding PBKDF2, dan penghentian staff masuk ke tab Owner bersifat pengamanan di lapisan aplikasi. **Rekomendasi:** Tingkatkan fungsi hash ke `PBKDF2` lewat Web Crypto API (tetap mendukung verifikasi hash lama saat migrasi) serta lengkapi panduan SOP pemasangan Mode Perangkat Kasir yang aman.
3. **Validasi `items` transaksi di `firestore.rules` hanya memeriksa 5 item pertama (`items[0]` sampai `items[4]`) dari batas maksimal 50 item.** Item ke-6 hingga ke-50 tidak divalidasi bentuknya oleh aturan server. **Rekomendasi:** Tinjau pengamanan server-side (atau batasan rules tambahan jika memungkinkan di CEL Firestore / verifikasi backend) dan uji di Firebase Emulator.
4. **Berkas screenshot pengguna di `public/assets/aistudio/` masih ikut tersalin ke hasil build `dist/`.** Siapa pun bisa mengakses URL langsung gambar tersebut setelah deploy jika tidak dibersihkan sebelum rilis. **Rekomendasi:** Pindahkan/hapus berkas di luar `public/assets/aistudio/` sebelum build produksi, atau keluarkan dari folder `public/` setelah audit selesai.
5. **Fitur `shifts`, `customers`, relasi pelanggan/shift pada nota, dan `opex` hanya tersimpan lokal (belum sinkron ke cloud).** Pemilik Akun Bisnis yang mengganti HP/membuka di laptop bisa mengira semua data itu ikut tersinkron, padahal tidak ada di Firestore. **Rekomendasi:** Sinkronkan ke Firestore untuk Akun Bisnis atau tampilkan peringatan yang sangat jelas di setiap halaman terkait bahwa data tersebut hanya lokal perangkat.
6. **Integrasi pembayaran Mayar API v2 & secret produksi masih nonaktif dan belum diuji end-to-end.** Tanpa ini, penjualan masih manual via WhatsApp yang rawan tertunda di luar jam kerja. **Rekomendasi:** Pasang semua secret di Cloudflare, uji penuh di lingkungan sandbox (termasuk duplikat webhook dan perpanjangan Bisnis), barulah nyalakan `MAYAR_CHECKOUT_ENABLED`.
7. **Dokumen Hukum (`src/config/hukum.ts`) belum diperbarui untuk mencakup pihak ketiga Mayar, pencatatan `/orders`, `owner_security`, dan `device_binding`.** Sebelum checkout otomatis dan sistem ikatan perangkat dijual luas, syarat dan kebijakan privasi harus sesuai praktik nyata agar tidak melanggar aturan perlindungan data. **Rekomendasi:** Revisi `Kebijakan Privasi` & `Ketentuan Layanan` di `hukum.ts` sebelum peluncuran komersial.
8. **Permintaan hapus akun masih manual lewat WhatsApp & `testConnection()` ke `test/connection` berjalan setiap aplikasi dibuka saat online.** Hapus akun manual berisiko terlambat melewati janji 14 hari kalender saat pengguna ramai, sementara `testConnection()` menghabiskan tambahan read/permintaan tidak perlu saat awal buka. **Rekomendasi:** Siapkan SOP/otomatisasi hapus data akun dan pertimbangkan menyingkirkan pemanggilan `testConnection()` ke dokumen `test/connection`.
9. **Ukuran bundel awal `vendor-firebase` (`584 kB`) dan `index` (`519 kB`) masih memicu peringatan > 500 kB, serta 6 paket tidak terpakai masih ada di `package.json`.** Bisa memperlambat pembukaan pertama di jaringan seluler lambat dan menambah beban dependensi. **Rekomendasi:** Hapus 6 paket tidak terpakai dan lanjutkan pemecahan chunk Firebase / modul berat jika perlu.
10. **Diagnosa teknis kecil (`Kode: CR-IZIN`, `DT-INVALID`, dll.) tampil ke pengguna serta belum ada uji perangkat nyata setelah banyak perubahan beruntun.** Kode internal bisa membingungkan pemilik toko biasa, sementara perilaku PWA di Safari iOS dan Android Chrome nyata belum diuji pasca-perubahan. **Rekomendasi:** Lakukan checklist uji langsung di HP Android, iPhone, dan Desktop sebelum dipublikasikan ke pembeli pertama.

---

## 15. Commit Terakhir

**tidak yakin.** Lingkungan kerja ini tidak memiliki repositori `.git`, sehingga hash commit maupun riwayat commit Git tidak dapat diperiksa.
