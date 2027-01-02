import {ArrowLeft, ExternalLink, HelpCircle, MessageCircle} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  type AccountTier,
  buildWhatsAppSupportUrl,
  type SupportMessageKind,
} from '../config/lisensi';
import {AppRatingForm} from './AppRatingForm';

declare const __MEJANOTA_BUILD_ID__: string | undefined;

const APP_VERSION_LABEL =
  typeof __MEJANOTA_BUILD_ID__ === 'string' && __MEJANOTA_BUILD_ID__.trim()
    ? __MEJANOTA_BUILD_ID__.trim()
    : 'dev';

export interface HelpSupportContext {
  namaUsaha: string;
  userUid?: string | null;
  tier?: AccountTier;
  paketLabel?: string;
  peran?: 'Owner' | 'Staff';
  isOnline?: boolean;
  lastSyncAt?: number | null;
}

interface HelpPageProps {
  onBack: () => void;
  supportContext?: HelpSupportContext;
  onRatingSubmitted?: () => void;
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

function formatLastSyncLabel(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return 'Belum ada';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return 'Belum ada';
  }
}

export const HelpPage: React.FC<HelpPageProps> = ({
  onBack,
  supportContext,
  onRatingSubmitted,
}) => {
  const [activeTopic, setActiveTopic] = useState<HelpTopicKey>('transaksi');
  const [supportKind, setSupportKind] = useState<SupportMessageKind>('kendala');
  const [supportDetail, setSupportDetail] = useState('');
  const current = HELP_TOPICS.find((t) => t.key === activeTopic) ?? HELP_TOPICS[0];

  const isOnline = supportContext?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);

  const waSupportUrl = useMemo(
    () =>
      buildWhatsAppSupportUrl(supportKind, {
        namaUsaha: supportContext?.namaUsaha ?? 'MejaNota',
        uid: supportContext?.userUid,
        paketLabel: supportContext?.paketLabel,
        peran: supportContext?.peran,
        isOnline,
        lastSyncLabel: formatLastSyncLabel(supportContext?.lastSyncAt),
        appVersion: APP_VERSION_LABEL,
        detail: supportDetail,
      }),
    [isOnline, supportContext, supportDetail, supportKind],
  );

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
          <p className="text-xs text-muted truncate">Panduan transaksi, produk, dan hubungi admin.</p>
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
      </div>

      <section
        aria-labelledby="hubungi-admin-title"
        className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-3.5"
      >
        <div className="flex items-start gap-3">
          <span
            className="w-10 h-10 rounded-xl bg-ok-bg text-ok-fg flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <MessageCircle className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 id="hubungi-admin-title" className="text-base font-bold text-ink">
              Hubungi Admin via WhatsApp
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              Laporkan kendala teknis atau kirim usulan fitur baru langsung ke tim MejaNota.
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Jenis pesan"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-subtle border border-line"
        >
          {(
            [
              {key: 'kendala', label: 'Lapor Kendala'},
              {key: 'usulan', label: 'Usulan Fitur'},
            ] as const
          ).map((option) => {
            const selected = supportKind === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSupportKind(option.key)}
                className={`min-h-[40px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  selected
                    ? 'bg-surface text-ink border border-line shadow-[0_1px_2px_rgba(23,43,77,0.06)]'
                    : 'text-muted border border-transparent hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="wa-support-detail" className="block text-xs font-semibold text-ink">
            {supportKind === 'kendala' ? 'Ceritakan kendala Anda (opsional)' : 'Tuliskan usulan fitur Anda (opsional)'}
          </label>
          <textarea
            id="wa-support-detail"
            rows={3}
            maxLength={500}
            value={supportDetail}
            onChange={(e) => setSupportDetail(e.target.value)}
            placeholder={
              supportKind === 'kendala'
                ? 'Contoh: Gagal sinkron produk saat membuka menu Kasir di HP.'
                : 'Contoh: Tambahkan fitur cetak struk ukuran label harga.'
            }
            className="w-full rounded-xl bg-field border border-line px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent resize-none"
          />
          {supportKind === 'kendala' && (
            <p className="text-[11px] text-muted leading-relaxed">
              Info dasar (kode akun, paket, status koneksi, waktu sinkron terakhir, dan versi aplikasi) otomatis disertakan agar admin lebih cepat membantu. Tanpa data rahasia, PIN, atau kata sandi.
            </p>
          )}
        </div>

        {!isOnline && (
          <p className="rounded-xl bg-warn-bg text-warn-fg px-3 py-2 text-xs font-medium">
            Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk mengirim pesan lewat WhatsApp.
          </p>
        )}

        <a
          href={waSupportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[48px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg hover:bg-ok-fg hover:text-surface transition-colors px-4 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {supportKind === 'kendala'
              ? 'Kirim Laporan Kendala via WhatsApp'
              : 'Kirim Usulan Fitur via WhatsApp'}
          </span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
        </a>
      </section>

      {supportContext?.userUid && supportContext.peran !== 'Staff' && (
        <section
          aria-label="Penilaian Aplikasi"
          className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)]"
        >
          <AppRatingForm
            userUid={supportContext.userUid}
            namaUsaha={supportContext.namaUsaha}
            tier={supportContext.tier ?? 'gratis'}
            paketLabel={supportContext.paketLabel ?? 'Akun Gratis'}
            isOnline={isOnline}
            lastSyncLabel={formatLastSyncLabel(supportContext.lastSyncAt)}
            onSubmitted={() => onRatingSubmitted?.()}
          />
        </section>
      )}

      <button
        type="button"
        onClick={onBack}
        className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
      >
        Selesai
      </button>
    </div>
  );
};

