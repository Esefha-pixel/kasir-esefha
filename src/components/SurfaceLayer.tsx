import React, {useEffect} from 'react';
import {ArrowLeft, X} from 'lucide-react';
import {useBackHandler} from '../utils/mobileBackStack';

let activeScrollLockCount = 0;
let previousBodyOverflow: string | null = null;

function useBodyScrollLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    if (activeScrollLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeScrollLockCount += 1;
    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow ?? '';
        previousBodyOverflow = null;
      }
    };
  }, [isOpen]);
}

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
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const ICON_TONE_MAP: Record<NonNullable<CompactDialogProps['iconTone']>, string> = {
  default: 'bg-accent-soft text-accent border-accent/15',
  danger: 'bg-danger-bg text-danger-fg border-danger-line',
  warn: 'bg-warn-bg text-warn-fg border-warn-line',
  ok: 'bg-ok-bg text-ok-fg border-ok-line',
};

/**
 * Bottom sheet on mobile (< 640px) and centered elevated dialog on tablet/desktop (>= 640px).
 * Uses sticky header + scrollable body + optional sticky footer with body scroll lock.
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
  footer,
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

  useBodyScrollLock(isOpen);
  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return (
    <div
      className="font-kasir fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 dark:bg-black/70"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl rounded-b-none sm:rounded-2xl bg-surface border-t sm:border border-line text-ink shadow-[0_-12px_32px_rgba(15,23,42,0.2)] sm:shadow-[0_24px_48px_-12px_rgba(15,23,42,0.28)] animate-bottom-sheet sm:animate-pop-in`}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
          <span className="w-10 h-1.5 rounded-full bg-line" />
        </div>

        <div className="shrink-0 flex items-start justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3.5 border-b border-line/80">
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
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] -mr-1.5 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4 ${
            footer ? '' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-line bg-surface px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
            {footer}
          </div>
        )}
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
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Full-page view on mobile (< 1024px) and right-side slide-over drawer on desktop (>= 1024px).
 * Features sticky header, overscroll-contained body, and optional sticky footer with safe-area padding.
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
  footer,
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

  useBodyScrollLock(isOpen);
  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => {
          if (!busy) onClose();
        }}
        className="hidden min-[1024px]:block fixed inset-0 z-[55] bg-slate-950/40 dark:bg-black/65 transition-opacity"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        className={`font-kasir fixed inset-0 z-[60] bg-canvas text-ink flex flex-col overflow-hidden min-[1024px]:left-auto min-[1024px]:right-0 min-[1024px]:w-full ${widthClass} min-[1024px]:border-l min-[1024px]:border-line min-[1024px]:shadow-[-18px_0_44px_-12px_rgba(15,23,42,0.22)] animate-module-transition min-[1024px]:animate-drawer-right`}
      >
        {!hideHeader && (
          <div className="shrink-0 bg-canvas border-b border-line px-4 py-3 min-[1024px]:px-6 min-[1024px]:py-4">
            <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Kembali"
                  className="min-[1024px]:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer shrink-0 disabled:opacity-50"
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
                className="hidden min-[1024px]:flex min-h-[40px] min-w-[40px] rounded-xl items-center justify-center bg-surface border border-line text-muted hover:text-ink hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 min-[1024px]:px-6 min-[1024px]:py-5 ${
            footer
              ? 'pb-6'
              : 'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] min-[1024px]:pb-10'
          }`}
        >
          <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none ui-stack">
            {children}
          </div>
        </div>

        {footer && (
          <div className="shrink-0 border-t border-line bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] min-[1024px]:px-6 min-[1024px]:py-4">
            <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none">
              {footer}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

interface FocusedStageDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  busy?: boolean;
  dismissible?: boolean;
  zIndexClass?: string;
  maxWidthClass?: string;
  labelledBy?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Full-screen focused stage on mobile (< 640px) and centered elevated modal card over dark overlay on tablet/desktop (>= 640px).
 * Ideal for onboarding, device binding, migration prompts, and focused subpages.
 */
export const FocusedStageDialog: React.FC<FocusedStageDialogProps> = ({
  isOpen,
  onClose,
  busy = false,
  dismissible = Boolean(onClose),
  zIndexClass = 'z-[60]',
  maxWidthClass = 'sm:max-w-lg',
  labelledBy,
  ariaLabel,
  children,
}) => {
  const canDismiss = dismissible && Boolean(onClose) && !busy;

  useEffect(() => {
    if (!isOpen || !canDismiss || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canDismiss, onClose]);

  useBodyScrollLock(isOpen);
  useBackHandler(isOpen && canDismiss, () => onClose?.(), busy);

  if (!isOpen) return null;

  return (
    <div
      className={`font-kasir fixed inset-0 ${zIndexClass} flex items-stretch sm:items-center justify-center p-0 sm:p-6 bg-canvas sm:bg-slate-950/55 dark:sm:bg-black/75`}
      onClick={() => {
        if (canDismiss && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} h-full sm:h-auto sm:max-h-[90dvh] bg-canvas text-ink overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:p-6 sm:rounded-2xl sm:border sm:border-line sm:shadow-[0_24px_56px_-12px_rgba(15,23,42,0.34)] sm:animate-pop-in`}
      >
        <div className="w-full max-w-2xl mx-auto sm:max-w-none ui-stack">
          {children}
        </div>
      </div>
    </div>
  );
};
