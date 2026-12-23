import React from 'react';
import {AlertTriangle, ArrowRightLeft, LogOut, Smartphone} from 'lucide-react';

export interface RegularDeviceConflictInfo {
  ownerUid: string;
  boundDeviceLabel: string;
  boundAtMs: number | null;
  lastTransferAtMs: number | null;
  nextTransferAtMs: number | null;
  canTransfer: boolean;
  transferCount: number;
}

interface DeviceBindingModalProps {
  conflict: RegularDeviceConflictInfo | null;
  isTransferring: boolean;
  errorMessage: string | null;
  onTransferToThisDevice: () => void;
  onSignOut: () => void;
}

function formatDateId(ms: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '-';
  }
}

export const DeviceBindingModal: React.FC<DeviceBindingModalProps> = ({
  conflict,
  isTransferring,
  errorMessage,
  onTransferToThisDevice,
  onSignOut,
}) => {
  if (!conflict) return null;

  const remainingDays =
    conflict.nextTransferAtMs && conflict.nextTransferAtMs > Date.now()
      ? Math.max(1, Math.ceil((conflict.nextTransferAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  return (
    <div
      role="region"
      aria-labelledby="device-binding-title"
      className="font-kasir fixed inset-0 z-[70] bg-canvas overflow-y-auto px-4 py-6 pb-20 text-ink"
    >
      <div className="w-full max-w-lg mx-auto ui-stack">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-xl bg-warn-bg border border-warn-line text-warn-fg flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Smartphone className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="device-binding-title" className="text-lg font-bold tracking-tight text-ink leading-snug">
              Akun Reguler Terdaftar di Perangkat Lain
            </h2>
            <p className="text-xs text-muted">
              1 lisensi Akun Reguler berlaku untuk 1 perangkat aktif.
            </p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Perangkat aktif saat ini</span>
              <span className="font-bold text-ink text-right">{conflict.boundDeviceLabel}</span>
            </div>
            {conflict.boundAtMs && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Terdaftar sejak</span>
                <span className="font-semibold text-ink">{formatDateId(conflict.boundAtMs)}</span>
              </div>
            )}
            {conflict.lastTransferAtMs && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Pemindahan terakhir</span>
                <span className="font-semibold text-ink">{formatDateId(conflict.lastTransferAtMs)}</span>
              </div>
            )}
          </div>

          {conflict.canTransfer ? (
            <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3 text-xs text-ink leading-relaxed space-y-1">
              <p className="font-bold">Ingin memindahkan lisensi ke perangkat ini?</p>
              <p className="text-muted">
                Perangkat lama akan otomatis dilepas saat kembali online. Pemindahan perangkat dibatasi{' '}
                <strong className="text-ink">1 kali setiap 30 hari</strong>. Data usaha lokal di perangkat lama tidak ikut pindah.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-3 text-xs text-warn-fg leading-relaxed flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Batas pindah perangkat (1x per 30 hari) sudah terpakai. Pemindahan berikutnya tersedia mulai{' '}
                <strong>{formatDateId(conflict.nextTransferAtMs)}</strong> ({remainingDays} hari lagi).
                Jika butuh beberapa perangkat sekaligus, pertimbangkan upgrade ke <strong>Akun Bisnis</strong>.
              </p>
            </div>
          )}

          {errorMessage && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {errorMessage}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={isTransferring}
              onClick={onSignOut}
              className="flex-1 min-h-[46px] rounded-xl bg-surface border border-line text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:border-danger-line hover:text-danger-fg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Keluar Akun</span>
            </button>
            {conflict.canTransfer && (
              <button
                type="button"
                disabled={isTransferring}
                onClick={onTransferToThisDevice}
                className="flex-1 min-h-[46px] rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isTransferring ? 'Memindahkan...' : 'Pindahkan ke Sini'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
