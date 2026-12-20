# LAPORAN 3 — BACKEND, KONFIGURASI, DAN STATUS (MejaNota / `kasir-esefha`)

Dokumen ini merupakan bagian ketiga dari laporan lengkap kondisi terkini proyek **MejaNota** (nama teknis internal: `kasir-esefha`), mencakup backend Cloudflare Worker, konfigurasi build/deploy, hasil uji kualitas terakhir, dokumen hukum, status pengujian, dan rekomendasi sebelum rilis komersial.

---

## E. BACKEND (CLOUDFLARE WORKER)

### 14. Daftar Endpoint di `worker/index.ts`

Selain melayani berkas statis `./dist` (SPA), Worker mencegat jalur berikut (`run_worker_first` di `wrangler.jsonc`):

| Jalur & Method | Fungsi | Siapa yang Boleh Memanggil | Cara Verifikasi |
|---|---|---|---|
| `GET/POST /__/auth/*` dan `/__/firebase/init.json` | Proxy reverse ke `https://<projectId>.firebaseapp.com` agar login Google berjalan di domain sendiri (`mejanota.web.id`) tanpa menampilkan domain `*.firebaseapp.com`. | Publik (browser pengguna saat login Google) | Validasi format `projectId` (`^[a-z0-9-]+$`), hanya meneruskan header aman, `redirect: 'manual'`, membuang header hop-by-hop, menulis ulang header `Location` ke origin sendiri. |
| `POST /api/checkout` | Membuat pesanan `pending` di Firestore (`/orders/{orderId}`) lalu membuat invoice di Mayar API v2 (`regular` Rp99.500 / `business` Rp349.000). | Pengguna yang sudah login Google dengan email terverifikasi | `verifyFirebaseIdToken(Authorization)` (`worker/firebaseAuth.ts`). Validasi `plan` hanya `'regular'` atau `'business'`. Harga dan durasi selalu diambil dari konstanta server `PRICING`, bukan dari input klien. |
| `POST /api/webhook/mayar` | Menerima notifikasi pembayaran dari Mayar, memeriksa ulang invoice ke Mayar API v2, mencegah proses ganda, lalu mengaktifkan lisensi secara atomik. | Server Mayar (tidak ada login Firebase) | Perbandingan *constant-time* header `x-callback-token` / `x-mayar-token` / query `token` dengan secret `MAYAR_WEBHOOK_TOKEN`. Memanggil balik `GET {MAYAR_BASE_URL}/invoice/{mayarInvoiceId}` memakai `MAYAR_API_KEY` dan mencocokkan status lunas + nominal + plan. |
| `GET /api/status?orderId=...` | Mengembalikan status pesanan (opsional bila `orderId` diberikan) dan status lisensi/entitlement terbaru milik pengguna langsung dari Firestore. | Pengguna yang sudah login Google dengan email terverifikasi | `verifyFirebaseIdToken(Authorization)`. Bila `orderId` diisi, formatnya divalidasi (`^MN-[A-F0-9]{16}$`) dan field `order.uid` wajib sama dengan `user.uid`. |
| `POST /api/admin/entitlement` | Mengaktifkan paket Reguler, mengaktifkan/memperpanjang paket Bisnis (+365 hari), atau mencabut lisensi kembali ke Trial. | Khusus Admin/Developer | `verifyFirebaseIdToken(Authorization)` **dan** verifikasi dokumen `/admins/{caller.uid}` ada di Firestore lewat Service Account. |

### 15. Alur Pembayaran Mayar dari Checkout sampai Lisensi Aktif

*(Saat ini saklar `MAYAR_CHECKOUT_ENABLED = false` di `src/config/lisensi.ts`, sehingga tombol checkout di UI masih disembunyikan sampai akun Mayar terverifikasi.)*

1. Pengguna menekan tombol beli di `src/components/LicensePage.tsx` → `createMayarCheckout(plan)` di `src/utils/paymentApi.ts` mengirim `POST /api/checkout` dengan Firebase ID Token.
2. Worker memverifikasi token, membuat ID acak `MN-<16 hex>`, lalu menyimpan dokumen `/orders/{orderId}` berstatus `pending` (`currentDocument: {exists: false}`) memakai nominal tetap server (`PRICING`).
3. Worker memanggil Mayar API v2 (`POST {MAYAR_BASE_URL}/invoice/create`) dengan `redirectUrl: {APP_ORIGIN}/?checkout_order={orderId}` dan `extraData: {orderId, plan, uid}`. Bila gagal, status order diubah menjadi `failed`.
4. Jika sukses, Worker menyimpan `mayarInvoiceId`, `mayarTransactionId`, dan `paymentUrl` ke dokumen order, lalu mengembalikan tautan pembayaran ke browser. Browser juga menyimpan `orderId` di `localStorage` (`kasir_esefha_pending_order_v1`).
5. Setelah pembeli membayar, Mayar memanggil `POST /api/webhook/mayar`.
6. Worker:
   - Memverifikasi `MAYAR_WEBHOOK_TOKEN` secara *constant-time*.
   - Mengabaikan event selain `payment.received`.
   - Mengecek `/payment_events/mayar_{safeTxId}`; jika sudah ada → kembalikan `200 duplicate: true`.
   - Mengecek `/orders/{orderId}`; jika `status === 'paid'` → kembalikan `200 duplicate: true`.
   - Melakukan **rekonsiliasi langsung ke Mayar API v2** (`GET /invoice/{mayarInvoiceId}`), memastikan status salah satu dari `paid` / `settled` / `success` dan nominal tepat sama dengan `expectedAmount` & `PRICING[plan].amount`.
   - Menjalankan **commit atomik** (`fsCommitWrites`): membuat `/payment_events/mayar_{safeTxId}` dengan syarat **`exists: false`** (pengaman utama anti balapan/duplikat), mengubah `/orders/{orderId}` ke `paid`, dan memperbarui `/users/{uid}` (`account_tier`, `is_lifetime_licensed`, `business_expires_at`, `plan_code`, `paid_at`, `last_order_id`, `license_source: 'mayar'`, `updatedAt`).
7. Ketika browser pembeli kembali dengan `?checkout_order=...`, `consumeCheckoutOrderFromUrl()` di `src/utils/paymentApi.ts` menghapus parameter dari URL dan hanya memanggil `GET /api/status` untuk membaca kebenaran dari server (tidak pernah mengaktifkan lisensi dari parameter URL).

### 16. Cara Admin Mengaktifkan dan Mencabut Lisensi

1. Admin membuka halaman rahasia `AdminPage` (`src/components/AdminPage.tsx`), yang hanya bisa dijalankan bila UID pengguna memiliki dokumen di `/admins/{uid}`.
2. Tombol aksi di `AdminPage.tsx` memanggil `updateEntitlementAsAdmin(targetUid, action)` di `src/utils/paymentApi.ts`, yang mengirim `POST /api/admin/entitlement` dengan Firebase ID Token.
3. Tiga aksi yang didukung Worker:
   - `set_regular`: mengatur `account_tier: 'reguler'`, `is_lifetime_licensed: true`, `business_expires_at: null`, `plan_code: 'regular'`, `license_source: 'admin'`.
   - `activate_business`: mengatur `account_tier: 'bisnis'`, `is_lifetime_licensed: true`, `plan_code: 'business'`, `license_source: 'admin'`, serta menambah/memperpanjang `business_expires_at` selama **365 hari** (`computeNextBusinessExpiryIso`).
   - `revoke_trial`: mengembalikan `account_tier: 'trial'`, `is_lifetime_licensed: false`, `business_expires_at: null`, `plan_code: null`, `license_source: 'revoked'`.
4. Admin di browser **tidak** lagi dapat menulis langsung field lisensi ke Firestore karena sudah diblokir oleh `firestore.rules`.

### 17. Daftar Nama Variabel & Rahasia Worker (`worker/index.ts` & `wrangler.jsonc`)

*(Tanpa nilai rahasia.)*

| Nama Variabel / Secret | Jenis | Status | Fungsi |
|---|---|---|---|
| `FIREBASE_PROJECT_ID` | Var (`wrangler.jsonc`) | Wajib (ada fallback kode) | Menentukan ID proyek Firebase untuk verifikasi ID Token, path Firestore REST, dan upstream proxy `/__/auth/*`. |
| `FIREBASE_DATABASE_ID` | Var (`wrangler.jsonc`) | Wajib (ada fallback kode) | Menentukan nama database Firestore yang diakses Worker. |
| `MAYAR_BASE_URL` | Var (`wrangler.jsonc`) | Wajib untuk checkout/webhook (ada fallback kode) | Base URL Mayar API v2 (dibatasi hanya domain `https://api.mayar.io/` atau `https://api.mayar.id/`). |
| `APP_ORIGIN` | Var (`wrangler.jsonc`) | Opsional (fallback ke origin request) | Origin utama aplikasi untuk `redirectUrl` pembayaran Mayar. |
| `ALLOWED_ORIGINS` | Var (`wrangler.jsonc`) | Opsional | Daftar origin CORS yang diizinkan memanggil `/api/*` (dipisahkan koma). |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Secret Cloudflare | Wajib untuk `/api/checkout`, `/api/webhook/mayar`, `/api/status`, `/api/admin/entitlement` | Kredensial Service Account Firebase untuk membaca/menulis Firestore dari Worker (melewati rules klien). |
| `MAYAR_API_KEY` | Secret Cloudflare | Wajib untuk `/api/checkout` dan `/api/webhook/mayar` | Kunci API Mayar untuk membuat invoice dan memverifikasi status pembayaran. |
| `MAYAR_WEBHOOK_TOKEN` | Secret Cloudflare | Wajib untuk `/api/webhook/mayar` | Token rahasia untuk memvalidasi bahwa panggilan webhook benar-benar berasal dari Mayar. |

---

## F. KONFIGURASI DAN KUALITAS

### 18. Konfigurasi Utama, Perintah, dan Dependensi

**Isi `wrangler.jsonc`:**
```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "kasir",
  "main": "worker/index.ts",
  "compatibility_date": "2026-12-17",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*", "/__/auth/*", "/__/firebase/init.json"]
  },
  "vars": {
    "FIREBASE_PROJECT_ID": "kasir-esefha",
    "FIREBASE_DATABASE_ID": "(default)",
    "MAYAR_BASE_URL": "https://api.mayar.io/hl/v2",
    "APP_ORIGIN": "https://mejanota.web.id",
    "ALLOWED_ORIGINS": "https://mejanota.web.id"
  }
}
```

**Isi `vite.config.ts`:**
```ts
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'favicon.ico',
          'logo-mejanota.png',
          'logo-mejanota-dark.png',
          'icons/icon-16x16.png',
          'icons/icon-32x32.png',
          'icons/icon-48x48.png',
          'icons/icon-64x64.png',
          'icons/icon-128x128.png',
          'icons/icon-180x180.png',
          'icons/icon-192x192.png',
          'icons/icon-256x256.png',
          'icons/icon-512x512.png',
          'icons/maskable-192x192.png',
          'icons/maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'MejaNota',
          short_name: 'MejaNota',
          description:
            'MejaNota adalah aplikasi kasir PWA untuk UMKM, freelance, warung, dan minimarket yang cepat, teliti, dan praktis.',
          theme_color: '#1652E5',
          background_color: '#FAFAF7',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'id',
          icons: [
            {src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/icons/maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable'},
            {src: '/icons/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/__\/auth\//, /^\/__\/firebase\//],
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                url.pathname.startsWith('/api/') ||
                url.pathname.startsWith('/__/auth/') ||
                url.pathname.startsWith('/__/firebase/'),
              handler: 'NetworkOnly',
            },
          ],
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {'@': path.resolve(__dirname, '.')},
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
```

**Perintah build & deploy (`package.json`):**
- Pengembangan lokal: `npm run dev` (`vite --port=3000 --host=0.0.0.0`)
- Build produksi: `npm run build` (`vite build` — menghasilkan folder `dist/`)
- Pemeriksaan tipe: `npm run lint` (`tsc --noEmit`)
- Preview hasil build: `npm run preview` (`vite preview`)
- Deploy Cloudflare Workers: tidak ada skrip khusus di `package.json`; dijalankan melalui Cloudflare Workers Builds (integrasi Git) atau `npx wrangler deploy` setelah `npm run build` (tidak yakin perintah persis yang disetel di dashboard Cloudflare pengguna).

**Dependensi utama (`package.json`):**
- Runtime/UI: `react` `^19.0.1`, `react-dom` `^19.0.1`, `lucide-react` `^0.546.0`
- Styling & Font: `@tailwindcss/vite` `^4.3.3`, `tailwindcss` `^4.3.3`, `@fontsource/barlow` `^5.3.1`, `@fontsource/barlow-semi-condensed` `^5.3.1`, `@fontsource/plus-jakarta-sans` `^5.3.1`
- Firebase: `firebase` `^13.5.1`
- Build & PWA: `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, `vite-plugin-pwa` `^2.0.0`, `typescript` `^7.0.2`
- Paket lain yang terpasang (sebagian tidak tampak dipakai langsung oleh runtime PWA): `express`, `@google/genai`, `dotenv`, `eslint`, `@firebase/eslint-plugin-security-rules`, `tsx`.

### 19. Hasil Terakhir Pemeriksaan Kualitas & Build

Dijalankan langsung pada kondisi terkini proyek (`npx tsc --noEmit && npx vite build`):
- **`tsc --noEmit` (dan `npm run lint`)**: **Berhasil**, kode keluar `0` (tanpa error).
- **`vite build`**: **Berhasil**, selesai dalam **`1.41s`** (dengan 1.743 modul ditransformasi).
- **Ukuran bundle JS & CSS utama**:
  - `dist/assets/index-CxccqiMY.js`: **`1,456.11 kB │ gzip: 398.88 kB`** (turun dari `1,682.32 kB │ gzip: 435.69 kB` sebelum lazy-loading).
  - `dist/assets/index-JZd9Z30b.css`: **`120.26 kB │ gzip: 25.83 kB`**.
  - `dist/assets/SettingsPage-BhDUeKf3.js`: **`216.28 kB │ gzip: 36.45 kB`** (lazy).
  - `dist/assets/LaporanPage-B1enhYJ5.js`: **`51.57 kB │ gzip: 10.65 kB`** (lazy).
  - `dist/assets/BusinessMonitoringPage-DRMn0Bk1.js`: **`40.90 kB │ gzip: 7.82 kB`** (lazy).
  - `dist/assets/AdminPage-B7VK02Pk.js`: **`29.19 kB │ gzip: 6.44 kB`** (lazy).
  - `dist/assets/workbox-window.prod.es5-Bd17z0YL.js`: **`5.65 kB │ gzip: 2.20 kB`**.
  - `dist/index.html`: **`1.53 kB │ gzip: 0.61 kB`**.
  - `dist/manifest.webmanifest`: **`0.67 kB`**.
- **Ukuran pra-simpan PWA**: **`precache 114 entries (6702.95 KiB)`**, menghasilkan `dist/sw.js` dan `dist/workbox-2cde83c0.js`.
- **Peringatan build yang muncul**:
  1. Penggunaan `__dirname` di `vite.config.ts:101:40` (Vite menyarankan `import.meta.dirname`).
  2. Bundle JS utama masih melewati ambang 500 kB setelah minifikasi.

### 20. Daftar Teks Hukum (`src/config/hukum.ts`)

- **Versi**: `1.0`, **Tanggal berlaku**: `17/12/2026`, **Penyedia layanan**: `Esefha Labs`.
- **Kebijakan Privasi** (7 bagian):
  1. Data yang Kami Kumpulkan
  2. Tempat Penyimpanan Data (menyebut penyimpanan lokal IndexedDB dan **data cloud di wilayah Jakarta / `asia-southeast2`**)
  3. Tujuan Penggunaan Data
  4. Hak Pengguna atas Data (backup dan permintaan hapus akun maksimal 14 hari kalender)
  5. Keamanan dan Keterbatasan Penyimpanan Lokal
  6. Akses Pengelola Layanan (admin hanya melihat daftar akun/lisensi, tidak membaca produk/transaksi)
  7. Perubahan Kebijakan dan Cara Menghubungi Kami
- **Ketentuan Layanan** (8 bagian):
  1. Cakupan Lisensi Penggunaan
  2. Masa Uji Coba (Trial 14 Hari)
  3. Akun Reguler dan Akun Bisnis (menyebut **hingga 9 akun staff dengan PIN**, sinkronisasi cloud, custom header & background logo)
  4. Kebijakan Pengembalian Dana (Refund 7 hari kalender)
  5. Tanggung Jawab Pengguna
  6. Batasan Tanggung Jawab
  7. Pencabutan Lisensi (menyebut **pembatalan pembayaran / chargeback**)
  8. Hukum yang Berlaku (Indonesia)
- **Kelengkapan cakupan:**
  - **Data cloud**: **Ya**, disebut jelas (lokasi Jakarta `asia-southeast2`, backup, hapus data cloud).
  - **Staff**: **Ya**, disebut di Ketentuan Layanan bagian 3 (9 akun staff dengan PIN). Belum dijelaskan rinci di Kebijakan Privasi mengenai penyimpanan data nama/username/hash PIN staff atau catatan nama staff pada transaksi.
  - **Pembayaran**: **Sebagian**. Hanya menyebut harga/paket, refund 7 hari, dan *chargeback*. Belum menyebut **pemroses pembayaran pihak ketiga (Mayar)** maupun penyimpanan data pesanan/riwayat pembayaran (`/orders`) karena checkout otomatis memang masih dimatikan.

---

## G. STATUS

### 21. Hal yang Sudah Diuji, Belum Diuji, dan Masalah yang Diketahui

**Sudah diuji:**
- Kompilasi TypeScript (`npx tsc --noEmit` / `npm run lint`) — lulus tanpa error.
- Build produksi (`npx vite build`) dan pembuatan Service Worker PWA — lulus.
- Pengguna mengonfirmasi domain `mejanota.web.id` sudah dapat diakses dan diinstal sebagai PWA (sebelum pembaruan kode terakhir dalam sesi ini).

**Belum diuji (terutama setelah perubahan terbaru):**
- Build & deploy ulang versi terbaru ke Cloudflare (`mejanota.web.id`) agar semua perubahan terbaru aktif di produksi.
- Proxy login Google `/__/auth/*` & `/__/firebase/init.json` setelah penambahan redirect URI di Google Cloud Console.
- Hilangnya flash "Mode Demo" saat tarik-kebawah / refresh di perangkat fisik PWA Android dan iOS.
- Alur **PIN Owner**, **Kode Pemulihan Owner** (pembuatan, salin, lupa PIN, rotasi otomatis, kunci 5 menit), dan **Mode Perangkat Kasir** di perangkat fisik.
- Form login **Staff Kasir** tanpa input Kode Akun & penyalinan kredensial staff di `BusinessMonitoringPage`.
- *Lazy-loading* `AdminPage`, `BusinessMonitoringPage`, `LaporanPage`, dan `SettingsPage` dalam kondisi offline setelah PWA terinstal.
- Fitur **Shift & Laci Kasir** serta **Pelanggan & Member**.
- Restore backup JSON (file lama & baru) lewat antarmuka UI untuk memastikan semua field baru dan gambar kembali normal.
- End-to-end **Mayar API v2** (sandbox/produksi) + secret Cloudflare (`POST /api/checkout`, `POST /api/webhook/mayar`, `GET /api/status`, `POST /api/admin/entitlement`).
- Pengujian `firestore.rules` memakai Firebase Emulator untuk seluruh skenario penolakan akses.

**Masalah yang diketahui:**
- `items` pada transaksi di `firestore.rules` hanya memvalidasi 5 elemen pertama dari maks 50 item.
- `shifts` dan `customers` (serta relasinya di transaksi) hanya tersimpan lokal dan belum disinkronkan ke cloud.
- Tidak ada lockout percobaan salah pada PIN Staff.
- Hash PIN menggunakan 1 putaran SHA-256 + salt (bukan PBKDF2/scrypt).
- `vite.config.ts` memicu peringatan `__dirname` pada Vite 8.
- Bundle utama masih berukuran `1,456 kB` (`399 kB` gzip) sehingga muncul peringatan > 500 kB.
- Hapus akun masih manual lewat WhatsApp.
- Menurut `docs/HANDOVER-2.md`, hasil audit paket sebelumnya melaporkan 4 peringatan *moderate* pada dependensi build/dev (`glob`/`minimatch`); tidak dijalankan ulang di putaran ini (**tidak yakin** status terbarunya).

### 22. Rekomendasi Berurutan — 10 Hal Terpenting Sebelum Aplikasi Dijual

1. **Deploy versi terbaru dan uji login Google di `mejanota.web.id`** (termasuk verifikasi redirect URI `/__/auth/handler` di Google Cloud Console dan hilangnya flash "Mode Demo" di PWA Android/iOS).
2. **Uji menyeluruh alur keamanan Owner & Staff di perangkat fisik** (membuat PIN di Pengaturan, menyimpan Kode Pemulihan di HP lain, menguji lupa PIN + rotasi kode, Mode Perangkat Kasir, dan login staff tanpa Kode Akun).
3. **Tambahkan pembatasan percobaan salah (lockout) pada PIN Staff** di `PwaLoginPage.tsx` agar PIN staff 4 digit tidak mudah ditebak.
4. **Perkuat fungsi hash PIN ke PBKDF2** (atau iterasi lambat lewat Web Crypto API) untuk PIN Owner, PIN Staff, dan Kode Pemulihan dengan tetap menjaga kompatibilitas mundur.
5. **Uji `firestore.rules` di Firebase Emulator dan perbaiki validasi `items`** (pastikan akun `trial`, `reguler`, dan `bisnis` kadaluarsa benar-benar ditolak menulis cloud, serta tinjau validasi elemen array transaksi di atas indeks 4).
6. **Selesaikan integrasi dan uji sandbox Mayar API v2** (pasang secret `FIREBASE_SERVICE_ACCOUNT_JSON`, `MAYAR_API_KEY`, `MAYAR_WEBHOOK_TOKEN` di Cloudflare, uji checkout → webhook → duplikat webhook → aktivasi → perpanjangan, lalu nyalakan `MAYAR_CHECKOUT_ENABLED`).
7. **Perbarui dokumen hukum (`src/config/hukum.ts`)** sebelum checkout otomatis dinyalakan agar mencantumkan pemroses pembayaran pihak ketiga (Mayar), penyimpanan data pesanan, dan pemrosesan data akun staff (username + hash PIN).
8. **Tentukan & komunikasikan status sinkronisasi `shifts` dan `customers`** (sinkronkan ke Firestore untuk Akun Bisnis, atau beri keterangan jelas di UI bahwa keduanya hanya tersimpan lokal di perangkat).
9. **Kurangi ukuran bundle awal & perbaiki peringatan `__dirname` di `vite.config.ts`** (ganti ke `import.meta.dirname`, dan pecah chunk besar seperti Firebase/ikon/SettingsPage lebih jauh bila diperlukan agar ringan di HP kelas bawah).
10. **Siapkan prosedur operasional pelanggan & penghapusan akun** (SOP verifikasi hapus akun 14 hari kalender, SOP bantuan jika Owner lupa PIN **dan** kehilangan Kode Pemulihan, serta uji restore backup file lama dan baru sebelum rilis publik).

### 23. Commit Terakhir

**tidak yakin.** Lingkungan kerja ini tidak memiliki repositori `.git`, sehingga hash commit terakhir maupun riwayat commit tidak tersedia.
