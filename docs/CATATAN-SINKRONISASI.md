# Catatan Sinkronisasi Produk

Dokumen ini merangkum cara kerja penarikan perubahan produk di MejaNota agar tidak bergantung pada jam perangkat.

## Penanda Waktu Server

- Penarikan berkala (delta) produk memakai filter `updatedAt` (stempel waktu server Firestore `serverTimestamp()`), bukan `clientUpdatedAt` (jam perangkat).
- Saat produk baru dibuat atau diubah, `createdAt` dan `updatedAt` di cloud selalu diisi `serverTimestamp()`.
- Antrean lokal lama yang dibuat sebelum pembaruan ini tetap boleh dikirim seperti biasa.
- Penanda disimpan per akun di penyimpanan lokal (`kasir_esefha_cloud_product_delta_v1_<uid>`) sebagai waktu server terbesar (`updatedAt`) yang pernah diterima, dikurangi jendela tumpang-tindih 5 menit.
- Jika penanda belum ada (migrasi sekali jalan), aplikasi tidak menjalankan query `clientUpdatedAt` lama, melainkan menjalankan penyegaran katalog lengkap menggunakan seluruh pengaman tombol `Segarkan Katalog`, lalu menyimpan penanda dari hasil tersebut.
- Jika cloud kosong saat migrasi, penanda disimpan sebagai `0` agar migrasi tidak terulang terus pada setiap putaran delta.

## Jendela Tumpang-Tindih 5 Menit

- Nilai penanda selalu dikurangi 5 menit (`PRODUCT_DELTA_OVERLAP_MS`) agar dokumen yang baru ditulis di sekitar batas waktu penarikan tidak terlewat.
- Akibatnya, dokumen yang sama bisa tertarik dua kali dalam rentang 5 menit tersebut.
- Dokumen yang tertarik ulang diabaikan dengan aman:
  - Daftar hasil delta dikelompokkan berdasarkan ID dokumen.
  - Produk aktif yang versi cloud-nya tidak lebih baru dari data lokal tidak ditulis ulang dan tidak dihitung sebagai perubahan baru (stok tidak pernah dijumlahkan ganda).
  - Produk bertanda hapus (`isDeleted: true`) yang sudah dihapus di lokal tidak ditulis, tidak dihitung, dan tidak memicu peringatan ulang.

## Masa Simpan Tanda Hapus (90 Hari)

- Dokumen produk yang dihapus disimpan sebagai tanda hapus (`isDeleted: true` dan `deletedAt`).
- Tanda hapus wajib dipertahankan di cloud minimal **90 hari** (`TOMBSTONE_RETENTION_DAYS = 90`).
- Aplikasi tidak pernah menghapus dokumen tanda hapus secara otomatis.

## Batas 60 Hari Tanpa Penarikan Berhasil

- Aplikasi mencatat waktu terakhir perangkat berhasil menarik perubahan produk (delta, sinkron penuh, atau `Segarkan Katalog`) pada `kasir_esefha_cloud_product_delta_ok_at_v1_<uid>`.
- Selama perangkat rutin menarik perubahan (walau tidak ada produk yang berubah), waktu keberhasilan ini tetap diperbarui sehingga tidak memicu penyegaran katalog penuh.
- Jika perangkat tidak berhasil menarik perubahan produk lebih dari **60 hari** (`STALE_PRODUCT_CURSOR_DAYS = 60`), perangkat otomatis menjalankan penyegaran katalog lengkap dengan seluruh pengaman `Segarkan Katalog`:
  1. Mengirim dulu perubahan lokal yang tertunda.
  2. Menunda penyegaran jika keranjang kasir sedang berisi hingga transaksi selesai.
  3. Menghentikan penghapusan lokal dan menampilkan peringatan bila pembacaan cloud mencapai batas halaman maksimum.
  4. Meminta konfirmasi jumlah produk lokal vs cloud (dan konfirmasi tambahan dengan tombol "Batal" sebagai pilihan utama bila cloud kosong tetapi lokal berisi).

## Jadwal Penarikan

- Penarikan berkala tetap mengikuti jadwal adaptif yang sudah ada: hanya berjalan saat aplikasi terlihat, perangkat online, dan ada aktivitas pengguna (aktif tiap 120 detik, diam 10-30 menit tiap 5 menit, berhenti setelah diam lebih dari 30 menit).
