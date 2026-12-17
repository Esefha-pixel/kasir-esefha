# Kasir Esefha — PWA Asset Pack

Isi folder:
- `icons/` — ikon PNG ukuran 16, 32, 48, 64, 128, 180, 192, 256, 512 px
- `favicon.ico` — favicon multi-resolusi
- `logo-kasir-esefha.png` — logo horizontal
- `manifest.webmanifest` — contoh manifest PWA

## Cara pasang
1. Salin folder `icons` ke folder `public/icons` pada project.
2. Salin `favicon.ico` ke `public/favicon.ico`.
3. Salin `manifest.webmanifest` ke `public/manifest.webmanifest`.
4. Salin `logo-kasir-esefha.png` ke `public/` (atau folder aset pilihan).

Tambahkan di bagian `<head>` HTML:
```html
<link rel="icon" href="/favicon.ico">
<link rel="apple-touch-icon" href="/icons/icon-180x180.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#087DEB">
```

Catatan:
- Manifest ini contoh awal. Sesuaikan `start_url`, `scope`, dan path aset jika aplikasi dipasang di subpath.
- Ikon 512 dipakai juga sebagai `maskable` pada manifest contoh. Sebelum rilis, uji tampilan di Android/iOS karena safe-area maskable dapat berbeda antar launcher.
- Service worker, offline caching, dan instalasi PWA tetap perlu dikonfigurasi di aplikasi; aset ini tidak mengaktifkannya sendiri.
