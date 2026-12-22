import React from 'react';
import {RefreshCw} from 'lucide-react';

interface PwaUpdateBannerProps {
  hasActiveTransaction: boolean;
  isUpdating: boolean;
  onApplyUpdate: () => void;
  className?: string;
}

export const PwaUpdateBanner: React.FC<PwaUpdateBannerProps> = ({
  hasActiveTransaction,
  isUpdating,
  onApplyUpdate,
  className = '',
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`bg-surface border border-accent/40 rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.05)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">Versi baru tersedia</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          {hasActiveTransaction
            ? 'Selesaikan transaksi yang sedang berjalan terlebih dahulu sebelum memperbarui.'
            : 'Perbarui untuk memakai versi terbaru. Data usaha, produk, dan transaksi tidak akan terhapus.'}
        </p>
      </div>
      <button
        type="button"
        onClick={onApplyUpdate}
        disabled={hasActiveTransaction || isUpdating}
        className="min-h-[44px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2 text-xs sm:text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw
          className={`w-4 h-4 shrink-0 ${isUpdating ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isUpdating ? 'Memperbarui...' : 'Perbarui'}</span>
      </button>
    </div>
  );
};
