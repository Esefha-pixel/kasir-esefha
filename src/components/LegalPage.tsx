import {ArrowLeft, FileText, Shield} from 'lucide-react';
import React from 'react';
import {
  EMAIL_BISNIS,
  KEBIJAKAN_PRIVASI,
  KETENTUAN_LAYANAN,
  PENYEDIA_LAYANAN,
  TANGGAL_BERLAKU,
  VERSI_DOKUMEN_HUKUM,
  WHATSAPP_BISNIS,
  type LegalDocType,
} from '../config/hukum';

interface LegalPageProps {
  docType: LegalDocType;
  onChangeDocType?: (nextType: LegalDocType) => void;
  onBack: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  docType,
  onChangeDocType,
  onBack,
}) => {
  const doc = docType === 'privasi' ? KEBIJAKAN_PRIVASI : KETENTUAN_LAYANAN;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink">{doc.judul}</h2>
          <p className="text-xs text-muted">
            {PENYEDIA_LAYANAN} · Berlaku: {TANGGAL_BERLAKU} · Versi {VERSI_DOKUMEN_HUKUM}
          </p>
        </div>
      </div>

      {onChangeDocType && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface border border-line p-1.5">
          <button
            type="button"
            onClick={() => onChangeDocType('privasi')}
            className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              docType === 'privasi'
                ? 'bg-accent text-accent-fg'
                : 'bg-transparent text-muted hover:text-ink'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kebijakan Privasi</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeDocType('ketentuan')}
            className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              docType === 'ketentuan'
                ? 'bg-accent text-accent-fg'
                : 'bg-transparent text-muted hover:text-ink'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ketentuan Layanan</span>
          </button>
        </div>
      )}

      <article className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
        <div className="p-4 bg-surface-subtle space-y-2">
          <p className="text-sm text-ink leading-relaxed">{doc.ringkasan}</p>
          <div className="text-xs text-muted space-y-0.5 pt-1">
            <p>
              <strong className="text-ink">Penyedia:</strong> {PENYEDIA_LAYANAN}
            </p>
            <p>
              <strong className="text-ink">Kontak Resmi:</strong> WhatsApp {WHATSAPP_BISNIS} · Email{' '}
              {EMAIL_BISNIS}
            </p>
            <p>
              <strong className="text-ink">Tanggal Berlaku:</strong> {TANGGAL_BERLAKU} (Versi{' '}
              {VERSI_DOKUMEN_HUKUM})
            </p>
          </div>
        </div>

        <div className="p-4 space-y-5">
          {doc.bagian.map((section) => (
            <section key={section.judul} className="space-y-1.5">
              <h3 className="text-sm sm:text-base font-bold text-ink">{section.judul}</h3>
              <div className="space-y-1.5 text-xs sm:text-sm text-ink/90 leading-relaxed">
                {section.isi.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
};
