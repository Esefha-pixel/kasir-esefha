import {ArrowLeft, HelpCircle} from 'lucide-react';
import React, {useState} from 'react';

interface HelpPageProps {
  onBack: () => void;
}

type HelpTopicKey = 'transaksi' | 'produk' | 'backup' | 'pulihkan';

const HELP_TOPICS: Array<{
  key: HelpTopicKey;
  label: string;
  title: string;
  steps: string[];
  tip: string;
}> = [
  {
    key: 'transaksi',
    label: 'Transaksi',
    title: 'Cara Melakukan Transaksi di Kasir',
    steps: [
      'Cari barang lewat kolom pencarian (nama, kode, atau barcode) atau pilih tab Favorit, Sering terjual, dan kategori.',
      'Ketuk barang untuk menambahkan 1 ke keranjang. Jika ingin mengubah jumlah, ketuk angka jumlah lalu ketik angka yang diinginkan.',
      'Ketuk bar total di bagian bawah untuk membuka struk pembayaran. Isi diskon jika ada, pilih metode bayar (Tunai, Transfer, atau QRIS), lalu masukkan uang diterima untuk pembayaran tunai.',
      'Ketuk tombol Bayar untuk menyimpan transaksi dan mencetak atau membagikan struk ke WhatsApp.',
    ],
    tip: 'Semua transaksi tersimpan aman di perangkat dan kasir tetap berjalan lancar saat koneksi internet terputus.',
  },
  {
    key: 'produk',
    label: 'Tambah Produk',
    title: 'Cara Menambah Produk atau Jasa',
    steps: [
      'Buka menu Produk di bilah bawah, lalu ketuk tombol Tambah.',
      'Pilih jenis Produk (untuk barang dagangan) atau Jasa (untuk layanan tanpa stok).',
      'Isi Nama dan Harga Jual. Kolom Harga Modal, Kategori, Satuan, Stok, Kode, Barcode, dan Favorit bersifat opsional.',
      'Ketuk Simpan. Data barang langsung muncul di menu Kasir.',
    ],
    tip: 'Mengisi harga modal membantu laporan menghitung perkiraan laba kotor usaha Anda dengan lebih akurat.',
  },
  {
    key: 'backup',
    label: 'Backup',
    title: 'Cara Backup Data Usaha',
    steps: [
      'Buka menu Pengaturan, lalu masuk ke bagian Cadangan Data.',
      'Ketuk tombol Backup Data. Satu file cadangan berakhiran .json akan otomatis terunduh ke perangkat Anda.',
      'Simpan file tersebut di tempat aman seperti Google Drive, email, atau kirim ke WhatsApp pribadi.',
    ],
    tip: 'Lakukan backup minimal seminggu sekali agar data usaha aman jika HP hilang, rusak, atau data browser terhapus.',
  },
  {
    key: 'pulihkan',
    label: 'Pulihkan',
    title: 'Cara Pulihkan Data dari File Backup',
    steps: [
      'Buka menu Pengaturan, masuk ke bagian Cadangan Data, lalu ketuk Pulihkan Data.',
      'Pilih file backup (.json) yang sebelumnya pernah Anda simpan.',
      'Periksa nama usaha serta jumlah produk dan transaksi yang terbaca dari file, lalu ketuk Ya, Pulihkan.',
      'Sebelum mengganti data, aplikasi otomatis mengunduh cadangan dari data Anda saat ini agar tidak ada yang hilang jika gagal.',
    ],
    tip: 'Fitur ini juga berguna saat memindahkan data kasir ke HP atau browser baru.',
  },
];

export const HelpPage: React.FC<HelpPageProps> = ({onBack}) => {
  const [activeTopic, setActiveTopic] = useState<HelpTopicKey>('transaksi');
  const current = HELP_TOPICS.find((t) => t.key === activeTopic) ?? HELP_TOPICS[0];

  return (
    <div className="font-kasir ui-stack animate-module-transition">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span
          className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <HelpCircle className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink truncate">Bantuan Penggunaan</h2>
          <p className="text-xs text-muted truncate">Panduan transaksi, produk, dan cadangan data.</p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Topik bantuan"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
      >
        {HELP_TOPICS.map((topic) => {
          const isSelected = activeTopic === topic.key;
          return (
            <button
              key={topic.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTopic(topic.key)}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold transition-colors truncate cursor-pointer ${
                isSelected
                  ? 'bg-surface text-ink border border-line shadow-[0_1px_2px_rgba(23,43,77,0.06)]'
                  : 'text-muted border border-transparent hover:text-ink'
              }`}
            >
              {topic.label}
            </button>
          );
        })}
      </div>

      <div
        key={activeTopic}
        className="animate-module-transition bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4"
      >
        <h3 className="text-base font-bold text-ink">{current.title}</h3>

        <ol className="rounded-xl overflow-hidden divide-y divide-line border border-line bg-surface-subtle">
          {current.steps.map((stepText, idx) => (
            <li key={idx} className="px-3.5 py-3 flex items-start gap-3 text-sm leading-relaxed">
              <span className="w-6 h-6 rounded-lg bg-accent-soft text-accent-soft-fg flex items-center justify-center font-kasir-num text-xs font-bold shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span className="text-ink">{stepText}</span>
            </li>
          ))}
        </ol>

        <p className="rounded-xl border border-dashed border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-muted">
          <strong className="text-ink">Catatan:</strong> {current.tip}
        </p>

        <button
          type="button"
          onClick={onBack}
          className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
        >
          Selesai
        </button>
      </div>
    </div>
  );
};
