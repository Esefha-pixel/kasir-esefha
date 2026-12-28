import React from 'react';
import {ArrowLeft, Cloud, Database} from 'lucide-react';
import {FocusedStageDialog} from './SurfaceLayer';

interface MigrateDemoDataModalProps {
  isOpen: boolean;
  userEmail: string;
  onConfirmMigrate: () => void;
  onDiscardLocal: () => void;
  onClose: () => void;
}

export const MigrateDemoDataModal: React.FC<MigrateDemoDataModalProps> = ({
  isOpen,
  userEmail,
  onConfirmMigrate,
  onDiscardLocal,
  onClose,
}) => {
  return (
    <FocusedStageDialog
      isOpen={isOpen}
      onClose={onClose}
      zIndexClass="z-50"
      maxWidthClass="sm:max-w-lg"
      labelledBy="migrate-modal-title"
    >
      <div className="w-full ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Database className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="migrate-modal-title" className="text-lg font-bold tracking-tight text-ink truncate">
              Masukkan Data ke Akun Ini?
            </h2>
            <p className="text-xs text-muted truncate">Migrasi Data Lokal</p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-2">
            <p className="text-sm font-semibold text-ink leading-relaxed">
              Anda baru saja masuk menggunakan akun Google <span className="text-accent font-bold">{userEmail}</span>. Terdapat data produk, transaksi, atau pengaturan profil usaha dari mode demo di perangkat ini.
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Apakah Anda ingin memasukkan / memindahkan data demo tersebut ke akun ini, atau mulai bersih (tetap memakai data akun ini / kosong)?
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={onConfirmMigrate}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-accent text-accent-fg font-bold text-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>Ya, Masukkan Data Demo ke Akun Ini</span>
            </button>

            <button
              type="button"
              onClick={onDiscardLocal}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-surface border border-line text-ink font-semibold text-sm hover:bg-surface-subtle active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Tidak, Mulai Bersih (Kosongkan)</span>
            </button>
          </div>
        </div>
      </div>
    </FocusedStageDialog>
  );
};
