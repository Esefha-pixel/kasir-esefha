# Review Ulang Aplikasi Kasir Esefha

Tanggal review: 18 Desember 2026
Lingkup: Arsitektur, Keamanan & Firestore Rules, Autentikasi & Platform Gate, UX/Konsistensi Bahasa, PWA, Performa & Maintainability.
Database Firestore: `(default)` (project `kasir-esefha`).

---

## 1. Status Verifikasi Teknis

| Pemeriksaan | Hasil | Catatan |
| --- | --- | --- |
| Build produksi (`vite build`) | Lulus | Tidak ada error kompilasi maupun bundling |
| Pengecekan TypeScript (`tsc --noEmit`) | Lulus | Nol error tipe |
| Audit ESLint `firestore.rules` | Lulus | Nol error/peringatan dari `@firebase/eslint-plugin-security-rules` |
| Cek emoji di `src/` | Bersih | Tidak ditemukan emoji |
| Cek nama kompetitor (`Kasir Pintar`) | Bersih | Tidak ditemukan |
| Cek API berbahaya (`window.alert`, `window.confirm`, `window.open`, `dangerouslySetInnerHTML`) | Bersih | Tidak ditemukan |
| Cek `console.log` / `TODO` / `FIXME` di `src/` | Bersih | Tidak ditemukan |

---

## 2. Hal yang Sudah Sangat Baik

1. **Pemisahan data lokal per akun** — `kasir_esefha_db_${activeUid}` dan `kasir_esefha_db_demo` di IndexedDB mencegah kebocoran produk atau transaksi antar akun saat berganti login.
2. **Penanganan error yang ramah pengguna** — `src/firebase.ts` menyaring error teknis (`DBTimeout`, `authInfo`, `permission-denied`, pembatalan popup) melalui `getUserFriendlyErrorMessage`, dan `src/main.tsx` sudah membungkus `<App />` dengan `ErrorBoundary`.
3. **Pencegahan sinkronisasi ganda & loop** — `clearAllLocalDataForAccountSwitch()` tidak lagi memicu event perubahan cloud, serta `isSwitchingAccountRef` dan `hasRunInitialSyncForUidRef` mencegah sinkronisasi ganda saat transisi auth.
4. **Keamanan PIN staff** — PIN disimpan dalam bentuk hash SHA-256 dengan salt acak (`src/utils/pinCrypto.ts`), bukan teks asli, dan hanya ditampilkan satu kali saat dibuat atau direset.
5. **Pembatasan sesi staff** — Saat masuk dengan mode shift staff, menu Admin, reset data, pengaturan cloud, permintaan hapus akun, dan dashboard monitoring Owner disembunyikan.
6. **Persistensi sesi & akses Logout** — Sesi aktif (`isSessionEntered`) bertahan saat refresh di PWA, tidak berkedip ke Landing Page saat memulihkan sesi Owner di browser, dan tombol keluar tersedia di header (mode browser/PWA), halaman login PWA, serta Pengaturan.
7. **Kesiapan offline & kompresi aset** — Gambar logo, background login, dan header banner `1200x300` (rasio 4:1) otomatis di-crop dan dikompres di bawah batas ukuran dokumen Firestore (`<= 220 KB`).
8. **Query Firestore berbatas & terpaginasi** — `listUserSubcollection` di `src/db/firebaseSync.ts` memakai `orderBy(documentId())`, `startAfter`, dan `limit(500)`, serta `listCloudStaff` dibatasi `limit(9)`.
9. **Dashboard Admin & Owner Monitoring** — Fitur filter, pencarian kode akun, catatan aktivasi, perpanjangan Akun Bisnis `+12 bulan`, ekspor CSV metadata (tanpa membuka data transaksi pribadi pelanggan), serta performa per kasir sudah tersedia lengkap.

---

## 3. Temuan Masalah & Risiko (Prioritas)

### Prioritas Tinggi

1. **Ketidaksesuaian batas karakter `activation_note` (Bug Nyata)**
   - `src/components/AdminPage.tsx` (baris 342 & 852) mengizinkan admin menulis catatan hingga **300 karakter** (`maxLength={300}` / `.slice(0, 300)`).
   - `firestore.rules` (baris 96) menolak catatan lebih dari **250 karakter** (`data.activation_note.size() <= 250`).
   - Dampak: Jika admin menyimpan catatan antara 251–300 karakter, penyimpanan ke Firestore akan ditolak.
   - Solusi: Samakan batas menjadi `250` di `AdminPage.tsx` (atau naikkan ke `300` di `firestore.rules` lalu deploy ulang).

2. **Sinkronisasi cloud `products`, `transactions`, dan `staff_count` belum dikunci ketat ke `isBusinessActive` di sisi server**
   - Di UI dan `src/db/firebaseSync.ts`, sinkronisasi cloud penuh hanya berjalan untuk **Akun Bisnis aktif**.
   - Namun di `firestore.rules`:
     - `products` (baris 332, 351, 354) dan `transactions` (baris 369, 385) masih memakai `isTrialActive(userId)` (mengizinkan Trial dan Akun Reguler jika memanggil API langsung).
     - `staff_count` pada `users/{userId}` (baris 258–259) tidak memeriksa `isBusinessActive(userId)`.
   - Dampak: Tidak berbahaya bagi pengguna biasa, tetapi aturan server belum 100% mencerminkan kebijakan paket produk.
   - Solusi: Ubah pemeriksaan `isTrialActive(userId)` pada koleksi `products` dan `transactions` menjadi `isBusinessActive(userId)`, dan tambahkan `&& isBusinessActive(userId)` pada pembaruan `staff_count`. (Catatan: jika nanti ada rencana membuka cloud sync untuk Trial/Reguler, pertahankan `isTrialActive`).

### Prioritas Sedang

3. **Alur login staff masih terbatas pada perangkat toko yang sudah login Owner**
   - Di `src/components/PwaLoginPage.tsx` (baris 77–82), login staff memverifikasi hash PIN terhadap cache staff milik Owner yang sedang terhubung di perangkat tersebut.
   - Dampak: Staff tidak bisa membuka aplikasi dari HP pribadinya sendiri tanpa akun Google Owner pernah login di HP itu.
   - Catatan arsitektur: Ini memang konsekuensi wajar dari paket client-side Firebase tanpa backend server/Cloud Functions dan tanpa membuka daftar hash PIN ke publik. Jika nanti ingin login staff lintas perangkat tanpa login Owner, diperlukan backend API (mis. Cloud Functions) + Firebase Custom Token.

4. **Validasi `items` transaksi di Firestore Rules terbatas 5 item pertama**
   - Di `firestore.rules` (baris 219–223), `isValidTransaction` memvalidasi `items[0]` sampai `items[4]` saja, walaupun batas array adalah `50` item.
   - Dampak: Keterbatasan bahasa aturan Firestore (CEL tidak memiliki perulangan). Risiko rendah untuk alur normal aplikasi, tetapi baik untuk tetap dicatat.

5. **Konsistensi tema warna default dan `theme-color`**
   - `index.html` (baris 18): `<meta name="theme-color" content="#087DEB" />` (biru).
   - `src/main.tsx` (baris 25): menerapkan tema awal `'biru'`.
   - `vite.config.ts` (baris 36): manifest PWA menggunakan `theme_color: '#0F766E'` (hijau/zamrud).
   - `src/db/firebaseSync.ts` (baris 333): fallback themeId memakai `'zamrud'`.
   - Solusi: Seragamkan warna tema bawaan di keempat tempat tersebut (mis. semua ke biru `#087DEB` atau semua ke zamrud `#0F766E`).

6. **Sisa penggunaan kata "Anda" di `SettingsPage.tsx`**
   - Masih ditemukan 5 kalimat dengan kata "Anda" (baris 525, 564, 816, 2024, 2209) di `src/components/SettingsPage.tsx`, sedangkan bagian lain sudah memakai gaya ramah `-mu` / `kamu`.
   - Solusi: Ganti ke `-mu` / `kamu` agar gaya bahasa konsisten di seluruh aplikasi.

7. **Penggantian `is_business` saat Admin mengelola catatan dan `business_expires_at`**
   - Pada `AdminPage.tsx`, status **Bisnis Aktif** dihitung memakai `Date.now()` perangkat admin, sedangkan `firestore.rules` memakai `request.time` server. Pada perangkat dengan jam tidak akurat, sisa hari yang tampil bisa selisih tipis.

8. **Fallback `hashStaffPin` non-WebCrypto**
   - `src/utils/pinCrypto.ts` menyediakan fallback deterministik sederhana jika `crypto.subtle` tidak tersedia. Pada PWA HTTPS produksi `crypto.subtle` selalu tersedia, sehingga fallback hampir tidak pernah dipakai. Sebaiknya beri peringatan atau batasi login PIN hanya di secure context (`window.isSecureContext`) untuk keamanan maksimal.

### Prioritas Rendah (Maintainability & Kebersihan)

9. **Ukuran file komponen terlalu besar (monolith)**
   - `src/components/SettingsPage.tsx`: 2.343 baris
   - `src/components/CashierPage.tsx`: 1.488 baris
   - `src/App.tsx`: 1.436 baris
   - `src/db/firebaseSync.ts`: 1.413 baris
   - `src/components/BusinessMonitoringPage.tsx`: 1.215 baris
   - `src/db/indexedDb.ts`: 1.115 baris
   - `src/components/AdminPage.tsx`: 881 baris
   - Solusi bertahap: Pecah `SettingsPage.tsx` menjadi sub-komponen (Profil & Branding, Tema & Tampilan, Backup & Reset, Akun & Cloud) dan pecah `BusinessMonitoringPage.tsx` menjadi tab Performa dan tab Kelola Staff agar jauh lebih mudah dirawat.

10. **Dependensi tidak terpakai di `package.json`**
    - Terlihat paket bawaan template yang tidak dibutuhkan untuk SPA kasir client-side: `@google/genai`, `express`, `dotenv`, `@types/express`, dan `tsx`.
    - Solusi: Hapus paket yang tidak dipakai jika proyek tidak menggunakan backend server/AI, agar instalasi dan audit keamanan lebih ringkas.

11. **Pengujian otomatis end-to-end belum ada**
    - Belum ada suite tes unit/integrasi (Vitest/Playwright) untuk alur kritis: perhitungan diskon/kembalian, pemulihan stok saat void transaksi, verifikasi PIN staff, dan skenario gate Browser vs PWA.

12. **Optimasi ukuran gambar & backup**
    - Saat ini gambar logo, background login, dan header banner disimpan sebagai data URL base64 langsung di dokumen `users/{uid}/store/profile`. Selama ukuran tetap di bawah batas (`<= 220 KB` per aset, total `< 1 MB`), ini aman untuk Firestore, namun jika di masa depan ditambah galeri atau banyak aset, sebaiknya pindahkan ke Cloud Storage.

---

## 4. Saran Rencana Tindak Lanjut (Urutan Pengerjaan)

1. **Quick Fix (15 menit)**
   - Samakan batas `activation_note` (250 karakter di `AdminPage.tsx` atau 300 karakter di `firestore.rules`).
   - Ganti 5 sisa kata `"Anda"` di `SettingsPage.tsx` menjadi `"-mu"` / `"kamu"`.
   - Seragamkan `theme-color` default antara `index.html`, `vite.config.ts`, `src/main.tsx`, dan `src/db/firebaseSync.ts`.
2. **Penguatan Aturan Firestore (15 menit)**
   - Kaji ulang apakah `products` dan `transactions` cloud harus dikunci khusus `isBusinessActive(userId)` di `firestore.rules`, dan tambahkan pengecekan `isBusinessActive(userId)` pada pembaruan `staff_count`.
   - Deploy ulang rules setelah perubahan dan uji langsung di Firebase Console Rules Playground.
3. **Refactoring & Testing (Jangka Menengah)**
   - Pecah `SettingsPage.tsx` dan `BusinessMonitoringPage.tsx` menjadi komponen lebih kecil.
   - Tambahkan unit test untuk `pinCrypto.ts`, perhitungan transaksi/diskon, dan format backup JSON.
   - Bersihkan dependensi template yang tidak terpakai di `package.json`.
   - Pertimbangkan backend API (Cloud Functions) jika kelak ingin login staff dari HP masing-masing tanpa perangkat Owner.

---

## 5. Catatan Akhir

Secara fungsional dan keamanan dasar, Kasir Esefha sudah rapi, lolos build produksi, lolos pengecekan TypeScript, dan lolos ESLint aturan keamanan Firestore. Perbaikan paling penting yang perlu segera dibereskan sebelum rilis luas adalah **sinkronisasi batas panjang `activation_note`** dan **pengetatan rule `products`/`transactions`/`staff_count` ke `isBusinessActive`**. Tetap tinjau dan uji kembali aturan Firestore secara langsung di Firebase Console sebelum menerima banyak pelanggan aktif.
