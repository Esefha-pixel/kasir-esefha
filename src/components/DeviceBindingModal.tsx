import React, {useState} from 'react';
import {AlertTriangle, ArrowRightLeft, LogOut, Smartphone} from 'lucide-react';
import type {RegularDeviceSlot} from '../db/firebaseSync';
import {FocusedStageDialog} from './SurfaceLayer';

export interface RegularDeviceConflictInfo {
  ownerUid: string;
  boundDeviceLabel: string;
  boundAtMs: number | null;
  secondaryDeviceLabel: string | null;
  secondaryBoundAtMs: number | null;
  lastTransferAtMs: number | null;
  nextTransferAtMs: number | null;
  canTransfer: boolean;
  transferCount: number;
}

interface DeviceBindingModalProps {
  conflict: RegularDeviceConflictInfo | null;
  isTransferring: boolean;
  errorMessage: string | null;
  onTransferToThisDevice: (slot: RegularDeviceSlot) => void;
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
  const [selectedSlot, setSelectedSlot] = useState<RegularDeviceSlot>('secondary');

  if (!conflict) return null;

  const remainingDays =
    conflict.nextTransferAtMs && conflict.nextTransferAtMs > Date.now()
      ? Math.max(1, Math.ceil((conflict.nextTransferAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  return (
    <FocusedStageDialog
      isOpen={Boolean(conflict)}
      dismissible={false}
      busy={isTransferring}
      zIndexClass="z-[70]"
      maxWidthClass="sm:max-w-lg"
      labelledBy="device-binding-title"
    >
      <div className="w-full ui-stack">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-xl bg-warn-bg border border-warn-line text-warn-fg flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Smartphone className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="device-binding-title" className="text-lg font-bold tracking-tight text-ink leading-snug">
              Batas 2 Perangkat Akun Reguler Terpenuhi
            </h2>
            <p className="text-xs text-muted">
              Akun Reguler maksimal 2 perangkat aktif (1 Owner + 1 Kasir).
            </p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-ink">
              {conflict.canTransfer
                ? 'Pilih perangkat lama yang ingin diganti:'
                : 'Perangkat aktif saat ini:'}
            </p>

            {/* Slot 1 */}
            <button
              type="button"
              disabled={!conflict.canTransfer || isTransferring}
              onClick={() => setSelectedSlot('primary')}
              className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                conflict.canTransfer && selectedSlot === 'primary'
                  ? 'border-accent bg-accent-soft/45'
                  : 'border-line bg-surface-subtle'
              } ${conflict.canTransfer ? 'cursor-pointer hover:border-accent/60' : 'cursor-default'}`}
            >
              <div className="flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-ink truncate">
                    Perangkat 1 · {conflict.boundDeviceLabel}
                  </p>
                  {conflict.boundAtMs && (
                    <p className="text-[11px] text-muted">
                      Terdaftar {formatDateId(conflict.boundAtMs)}
                    </p>
                  )}
                </div>
                {conflict.canTransfer && (
                  <span
                    className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 ${
                      selectedSlot === 'primary'
                        ? 'border-accent bg-accent'
                        : 'border-line bg-surface'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>
            </button>

            {/* Slot 2 */}
            <button
              type="button"
              disabled={!conflict.canTransfer || isTransferring}
              onClick={() => setSelectedSlot('secondary')}
              className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                conflict.canTransfer && selectedSlot === 'secondary'
                  ? 'border-accent bg-accent-soft/45'
                  : 'border-line bg-surface-subtle'
              } ${conflict.canTransfer ? 'cursor-pointer hover:border-accent/60' : 'cursor-default'}`}
            >
              <div className="flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-ink truncate">
                    Perangkat 2 · {conflict.secondaryDeviceLabel || 'Perangkat Kedua'}
                  </p>
                  {conflict.secondaryBoundAtMs && (
                    <p className="text-[11px] text-muted">
                      Terdaftar {formatDateId(conflict.secondaryBoundAtMs)}
                    </p>
                  )}
                </div>
                {conflict.canTransfer && (
                  <span
                    className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 ${
                      selectedSlot === 'secondary'
                        ? 'border-accent bg-accent'
                        : 'border-line bg-surface'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>
            </button>

            {conflict.lastTransferAtMs && (
              <p className="text-[11px] text-muted pt-0.5">
                Pemindahan terakhir: <strong className="text-ink">{formatDateId(conflict.lastTransferAtMs)}</strong>
              </p>
            )}
          </div>

          {conflict.canTransfer ? (
            <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3 text-xs text-ink leading-relaxed space-y-1">
              <p className="font-bold">Ganti dengan perangkat ini?</p>
              <p className="text-muted">
                Perangkat yang Anda pilih akan otomatis dilepas saat kembali online. Penggantian perangkat dibatasi{' '}
                <strong className="text-ink">1 kali setiap 30 hari</strong>.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-3 text-xs text-warn-fg leading-relaxed flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Batas ganti perangkat (1x per 30 hari) sudah terpakai. Penggantian berikutnya tersedia mulai{' '}
                <strong>{formatDateId(conflict.nextTransferAtMs)}</strong> ({remainingDays} hari lagi).
                Jika butuh lebih dari 2 perangkat sekaligus, upgrade ke <strong>Akun Bisnis</strong>.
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
                onClick={() => onTransferToThisDevice(selectedSlot)}
                className="flex-1 min-h-[46px] rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isTransferring
                    ? 'Memindahkan...'
                    : `Ganti Perangkat ${selectedSlot === 'primary' ? '1' : '2'}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </FocusedStageDialog>
  );
};
