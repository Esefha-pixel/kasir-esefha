import React from 'react';
import {Cloud, Database, Sparkles, X} from 'lucide-react';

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
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="migrate-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-line text-ink p-5 sm:p-6 space-y-4 shadow-xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-lg text-[11px] font-bold px-2 py-0.5 bg-accent-soft text-accent-soft-fg uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>Migrasi Data Lokal</span>
              </span>
              <h2 id="migrate-modal-title" className="text-base sm:text-lg font-bold text-ink mt-0.5">
                Masukkan Data ke Akun Ini?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-muted hover:text-ink rounded-xl min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-accent text-white font-bold text-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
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
  );
};
