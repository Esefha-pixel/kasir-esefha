import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft, X} from 'lucide-react';
import {useBackHandler} from '../utils/mobileBackStack';

let activeScrollLockCount = 0;
let previousBodyOverflow: string | null = null;
let activeViewportSyncCount = 0;

export function useBodyScrollLock(isOpen: boolean): void {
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

/**
 * Menyelaraskan tinggi dan posisi layar nyata secara real-time (visualViewport API)
 * saat keyboard virtual Android/iOS muncul, split-screen, atau address bar bergerak.
 */
export function useVisualViewport(isOpen: boolean): {isShortViewport: boolean} {
  const [isShortViewport, setIsShortViewport] = useState(false);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') return;

    activeViewportSyncCount += 1;
    let rafId: number | null = null;
    const rootStyle = document.documentElement.style;

    const applyMetrics = () => {
      rafId = null;
      const vv = window.visualViewport;
      const height = Math.max(240, Math.round(vv ? vv.height : window.innerHeight));
      const offsetTop = Math.max(0, Math.round(vv ? vv.offsetTop : 0));
      rootStyle.setProperty('--app-vv-height', `${height}px`);
      rootStyle.setProperty('--app-vv-offset-top', `${offsetTop}px`);
      setIsShortViewport(height < 540);
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyMetrics);
    };

    applyMetrics();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      activeViewportSyncCount = Math.max(0, activeViewportSyncCount - 1);
      if (activeViewportSyncCount === 0) {
        rootStyle.removeProperty('--app-vv-height');
        rootStyle.removeProperty('--app-vv-offset-top');
      }
    };
  }, [isOpen]);

  return {isShortViewport};
}

/**
 * Menggulir input yang baru difokuskan ke area terlihat setelah keyboard virtual naik.
 */
function useFocusIntoView(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;
    let timerId: number | null = null;

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        try {
          target.scrollIntoView({block: 'nearest', behavior: 'smooth'});
        } catch {
          // Abaikan jika browser lama tidak mendukung options
        }
      }, 220);
    };

    container.addEventListener('focusin', handleFocusIn);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      container.removeEventListener('focusin', handleFocusIn);
    };
  }, [isOpen, containerRef]);
}

function renderToViewportRoot(node: React.ReactNode): React.ReactNode {
  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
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
 * Portaled to document.body and bounded by live visualViewport so nothing ever clips behind nav/keyboard.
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
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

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
  const {isShortViewport} = useVisualViewport(isOpen);
  useFocusIntoView(isOpen, scrollBodyRef);
  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return renderToViewportRoot(
    <div
      className="font-kasir fixed left-0 right-0 top-[var(--app-vv-offset-top,0px)] h-[var(--app-vv-height,100dvh)] z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/55 dark:bg-black/75"
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClose();
      }}
      onSubmit={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} ${
          isShortViewport
            ? 'max-h-[calc(var(--app-vv-height,100dvh)-0.5rem)]'
            : 'max-h-[calc(var(--app-vv-height,100dvh)-1rem)] sm:max-h-[min(90dvh,calc(var(--app-vv-height,100dvh)-2rem))]'
        } flex flex-col overflow-hidden rounded-t-3xl rounded-b-none sm:rounded-2xl bg-surface border-t sm:border border-line text-ink shadow-[0_-12px_32px_rgba(15,23,42,0.22)] sm:shadow-[0_24px_48px_-12px_rgba(15,23,42,0.3)] animate-bottom-sheet sm:animate-pop-in`}
      >
        <div
          className={`sm:hidden flex justify-center shrink-0 ${
            isShortViewport ? 'pt-2 pb-0' : 'pt-2.5 pb-0.5'
          }`}
          aria-hidden="true"
        >
          <span className="w-10 h-1.5 rounded-full bg-line" />
        </div>

        <div
          className={`shrink-0 flex items-start justify-between gap-3 px-5 border-b border-line/80 ${
            isShortViewport ? 'pt-2 pb-2.5 sm:pt-3.5 sm:pb-3' : 'pt-3 sm:pt-5 pb-3.5'
          }`}
        >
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
              {subtitle && !isShortViewport && (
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
          ref={scrollBodyRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 ${
            isShortViewport ? 'py-3 space-y-3' : 'py-4 space-y-4'
          } ${
            footer ? '' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div
            className={`shrink-0 border-t border-line bg-surface px-5 ${
              isShortViewport
                ? 'py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]'
                : 'py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4'
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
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
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Full-viewport sheet on mobile (< 1024px) and right-side slide-over drawer on desktop (>= 1024px).
 * Portaled to document.body with live visualViewport height adaptation + sticky header & footer.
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
  headerAction,
  footer,
  children,
}) => {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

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
  const {isShortViewport} = useVisualViewport(isOpen);
  useFocusIntoView(isOpen, scrollBodyRef);
  useBackHandler(isOpen, onClose, busy);

  if (!isOpen) return null;

  return renderToViewportRoot(
    <>
      <div
        aria-hidden="true"
        onClick={(e) => {
          e.stopPropagation();
          if (!busy) onClose();
        }}
        className="hidden min-[1024px]:block fixed inset-0 z-[68] bg-slate-950/45 dark:bg-black/70 transition-opacity"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => e.stopPropagation()}
        className={`font-kasir fixed left-0 right-0 top-[var(--app-vv-offset-top,0px)] h-[var(--app-vv-height,100dvh)] min-[1024px]:top-0 min-[1024px]:h-dvh z-[70] bg-canvas text-ink flex flex-col overflow-hidden min-[1024px]:left-auto min-[1024px]:right-0 min-[1024px]:w-full ${widthClass} min-[1024px]:border-l min-[1024px]:border-line min-[1024px]:shadow-[-18px_0_44px_-12px_rgba(15,23,42,0.24)] animate-module-transition min-[1024px]:animate-drawer-right`}
      >
        {!hideHeader && (
          <div
            className={`shrink-0 bg-surface border-b border-line px-4 min-[1024px]:px-6 ${
              isShortViewport ? 'py-2 min-[1024px]:py-3' : 'py-2.5 min-[1024px]:py-3.5'
            }`}
          >
            <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Kembali"
                  className="min-[1024px]:hidden min-h-[40px] min-w-[40px] -ml-1.5 rounded-xl flex items-center justify-center text-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                {icon && (
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${ICON_TONE_MAP[iconTone]}`}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                )}
                <div className="min-w-0">
                  {title && (
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink truncate">
                      {title}
                    </h2>
                  )}
                  {subtitle && !isShortViewport && (
                    <p className="text-xs text-muted truncate">{subtitle}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {headerAction}
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Tutup panel"
                  className="hidden min-[1024px]:flex min-h-[40px] min-w-[40px] rounded-xl items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-accent transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div
          ref={scrollBodyRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 min-[1024px]:px-6 ${
            isShortViewport ? 'py-3' : 'py-4 min-[1024px]:py-5'
          } ${
            footer
              ? 'pb-5'
              : 'pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] min-[1024px]:pb-10'
          }`}
        >
          <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none ui-stack">
            {children}
          </div>
        </div>

        {footer && (
          <div
            className={`shrink-0 border-t border-line bg-surface px-4 min-[1024px]:px-6 ${
              isShortViewport
                ? 'py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]'
                : 'py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] min-[1024px]:py-4'
            }`}
          >
            <div className="w-full max-w-3xl mx-auto min-[1024px]:max-w-none">
              {footer}
            </div>
          </div>
        )}
      </div>
    </>,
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
 * Full-viewport stage on mobile (< 640px) and centered elevated modal card over dark overlay on tablet/desktop (>= 640px).
 * Portaled to document.body and adapts to visualViewport on mobile.
 */
export const FocusedStageDialog: React.FC<FocusedStageDialogProps> = ({
  isOpen,
  onClose,
  busy = false,
  dismissible = Boolean(onClose),
  zIndexClass = 'z-[65]',
  maxWidthClass = 'sm:max-w-lg',
  labelledBy,
  ariaLabel,
  children,
}) => {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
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
  useVisualViewport(isOpen);
  useFocusIntoView(isOpen, scrollBodyRef);
  useBackHandler(isOpen && canDismiss, () => onClose?.(), busy);

  if (!isOpen) return null;

  return renderToViewportRoot(
    <div
      className={`font-kasir fixed left-0 right-0 top-[var(--app-vv-offset-top,0px)] h-[var(--app-vv-height,100dvh)] sm:top-0 sm:h-dvh ${zIndexClass} flex items-stretch sm:items-center justify-center p-0 sm:p-6 bg-canvas sm:bg-slate-950/55 dark:sm:bg-black/75`}
      onClick={(e) => {
        e.stopPropagation();
        if (canDismiss && onClose) onClose();
      }}
      onSubmit={(e) => e.stopPropagation()}
    >
      <div
        ref={scrollBodyRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} h-full sm:h-auto sm:max-h-[90dvh] bg-canvas text-ink overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:p-6 sm:rounded-2xl sm:border sm:border-line sm:shadow-[0_24px_56px_-12px_rgba(15,23,42,0.34)] sm:animate-pop-in`}
      >
        <div className="w-full max-w-2xl mx-auto sm:max-w-none ui-stack">
          {children}
        </div>
      </div>
    </div>,
  );
};

interface OverlayPortalProps {
  children: React.ReactNode;
}

export const OverlayPortal: React.FC<OverlayPortalProps> = ({children}) => {
  return <>{renderToViewportRoot(children)}</>;
};
