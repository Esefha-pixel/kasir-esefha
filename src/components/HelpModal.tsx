import {HelpCircle, X} from 'lucide-react';
import React, {useState} from 'react';

interface HelpModalProps {
  onClose: () => void;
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
    tip: 'Semua transaksi tersimpan di perangkat dan tetap berjalan lancar walau tanpa internet.',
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
      'Buka menu Pengaturan, lalu gulir ke bagian Cadangan Data.',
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

export const HelpModal: React.FC<HelpModalProps> = ({onClose}) => {
  const [activeTopic, setActiveTopic] = useState<HelpTopicKey>('transaksi');
  const current = HELP_TOPICS.find((t) => t.key === activeTopic) ?? HELP_TOPICS[0];

  return (
    <div
      className="font-kasir fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-kasir-esefha.png"
              alt="Logo Kasir Esefha"
              width={855}
              height={335}
              referrerPolicy="no-referrer"
              className="h-6 sm:h-7 w-auto object-contain shrink-0"
            />
            <div className="flex items-center gap-1.5 min-w-0 border-l border-line pl-2.5">
              <HelpCircle className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h2 id="help-modal-title" className="text-sm sm:text-base font-bold text-ink truncate">
                Bantuan Penggunaan
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu bantuan"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="flex items-center border-b border-line overflow-x-auto no-scrollbar shrink-0"
          role="tablist"
          aria-label="Topik bantuan"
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
                className={`min-h-[42px] px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-accent text-accent font-bold'
                    : 'border-transparent text-muted hover:text-ink font-medium'
                }`}
              >
                {topic.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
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
        </div>

        <div className="p-4 pt-3 pb-safe border-t border-line shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
          >
            Tutup Bantuan
          </button>
        </div>
      </div>
    </div>
  );
};
