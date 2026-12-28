import React, {useEffect} from 'react';
import {ArrowLeft, X} from 'lucide-react';
import {useBackHandler} from '../utils/mobileBackStack';

interface CompactDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconTone?: 'default' | 'danger' | 'warn' | 'ok';
  busy?: boolean;
  maxWidthClass?: string;
  labelledBy?: string;
  children: React.ReactNode;
}

const ICON_TONE_MAP: Record<NonNullable<CompactDialogProps['iconTone']>, string> = {
  default: 'bg-accent-soft text-accent border-accent/15',
  danger: 'bg-danger-bg text-danger-fg border-danger-line',
  warn: 'bg-warn-bg text-warn-fg border-warn-line',
  ok: 'bg-ok-bg text-ok-fg border-ok-line',
};

/**
 * Centered compact confirmation/alert card.
 * Uses a light solid scrim without heavy blur so underlying content stays calm and readable.
 */
export const CompactDialog: React.FC<CompactDialogProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = 'default',
  busy = false,
  maxWidthClass = 'max-w-md',
  labelledBy,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, onClose]);

  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return (
    <div
      className="font-kasir fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/35"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-2xl bg-surface border border-line text-ink shadow-[0_24px_48px_-12px_rgba(15,23,42,0.28)] p-5 space-y-4 animate-pop-in`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <span
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${ICON_TONE_MAP[iconTone]}`}
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2
                id={labelledBy}
                className="text-base font-bold tracking-tight text-ink leading-snug"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-muted mt-0.5 truncate">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

interface AdaptivePanelProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconTone?: 'default' | 'danger' | 'warn' | 'ok';
  busy?: boolean;
  widthClass?: string;
  hideHeader?: boolean;
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Full-page view on mobile (< 1024px) and right-side slide-over drawer on desktop (>= 1024px).
 * Keeps list context visible on larger screens while avoiding bottom-sheet collisions on mobile.
 */
export const AdaptivePanel: React.FC<AdaptivePanelProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = 'default',
  busy = false,
  widthClass = 'min-[1024px]:max-w-xl',
  hideHeader = false,
  ariaLabel,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, onClose]);

  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => {
          if (!busy) onClose();
        }}
        className="hidden min-[1024px]:block fixed inset-0 z-[55] bg-slate-950/25 transition-opacity"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        className={`font-kasir fixed inset-0 z-[60] bg-canvas text-ink overflow-y-auto px-4 py-4 pb-20 min-[1024px]:left-auto min-[1024px]:right-0 min-[1024px]:w-full ${widthClass} min-[1024px]:border-l min-[1024px]:border-line min-[1024px]:shadow-[-18px_0_44px_-12px_rgba(15,23,42,0.18)] min-[1024px]:px-6 min-[1024px]:py-5 min-[1024px]:pb-10 animate-module-transition`}
      >
        <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none ui-stack">
          {!hideHeader && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Kembali"
                  className="min-[1024px]:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/40 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                {icon && (
                  <span
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${ICON_TONE_MAP[iconTone]}`}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                )}
                <div className="min-w-0">
                  {title && (
                    <h2 className="text-lg font-bold tracking-tight text-ink truncate">
                      {title}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="text-xs text-muted truncate mt-0.5">{subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Tutup panel"
                className="hidden min-[1024px]:flex min-h-[40px] min-w-[40px] rounded-xl items-center justify-center bg-surface border border-line text-muted hover:text-ink hover:border-ink/40 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </>
  );
};
