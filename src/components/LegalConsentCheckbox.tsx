import {X} from 'lucide-react';
import React, {useState} from 'react';
import type {LegalDocType} from '../config/hukum';
import {LegalPage} from './LegalPage';

interface LegalConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  idPrefix?: string;
}

export const LegalConsentCheckbox: React.FC<LegalConsentCheckboxProps> = ({
  checked,
  onChange,
  idPrefix = 'login-legal',
}) => {
  const [viewingDoc, setViewingDoc] = useState<LegalDocType | null>(null);
  const inputId = `${idPrefix}-consent`;

  return (
    <>
      <div className="bg-surface-subtle border border-line px-3 py-2.5">
        <label htmlFor={inputId} className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            id={inputId}
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-accent cursor-pointer"
          />
          <span className="text-xs text-ink leading-relaxed">
            Saya menyetujui{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setViewingDoc('ketentuan');
              }}
              className="font-bold text-accent underline hover:opacity-80 cursor-pointer"
            >
              Ketentuan Layanan
            </button>{' '}
            dan{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setViewingDoc('privasi');
              }}
              className="font-bold text-accent underline hover:opacity-80 cursor-pointer"
            >
              Kebijakan Privasi
            </button>
            .
          </span>
        </label>
      </div>

      {viewingDoc && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={viewingDoc === 'privasi' ? 'Kebijakan Privasi' : 'Ketentuan Layanan'}
        >
          <div className="w-full max-w-2xl max-h-[88dvh] bg-canvas border border-line flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-2.5 bg-surface border-b border-line flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                Dokumen Hukum
              </span>
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                aria-label="Tutup dokumen hukum"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <LegalPage
                docType={viewingDoc}
                onChangeDocType={setViewingDoc}
                onBack={() => setViewingDoc(null)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
