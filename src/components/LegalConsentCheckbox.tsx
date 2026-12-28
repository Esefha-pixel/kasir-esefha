import React, {useState} from 'react';
import type {LegalDocType} from '../config/hukum';
import {LegalPage} from './LegalPage';
import {FocusedStageDialog} from './SurfaceLayer';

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

      <FocusedStageDialog
        isOpen={Boolean(viewingDoc)}
        onClose={() => setViewingDoc(null)}
        zIndexClass="z-[75]"
        maxWidthClass="sm:max-w-2xl"
        ariaLabel={viewingDoc === 'privasi' ? 'Kebijakan Privasi' : 'Ketentuan Layanan'}
      >
        {viewingDoc && (
          <LegalPage
            docType={viewingDoc}
            onChangeDocType={setViewingDoc}
            onBack={() => setViewingDoc(null)}
          />
        )}
      </FocusedStageDialog>
    </>
  );
};
