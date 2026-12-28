import {useCallback, useEffect, useRef, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';

const UPDATE_CHECK_COOLDOWN_MS = 60_000;
const PERIODIC_UPDATE_INTERVAL_MS = 20 * 60_000;
const RELOAD_FALLBACK_TIMEOUT_MS = 4_000;

export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const isUpdatingRef = useRef<boolean>(false);
  const hasReloadedRef = useRef<boolean>(false);
  const fallbackTimerRef = useRef<number | null>(null);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const triggerSingleReload = useCallback(() => {
    if (hasReloadedRef.current) return;
    hasReloadedRef.current = true;
    clearFallbackTimer();
    window.location.reload();
  }, [clearFallbackTimer]);

  const checkForUpdates = useCallback(async (force = false) => {
    const reg = registrationRef.current;
    if (!reg) return;

    if (reg.waiting) {
      setNeedRefresh(true);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < UPDATE_CHECK_COOLDOWN_MS) {
      return;
    }
    lastCheckAtRef.current = now;

    try {
      await reg.update();
      if (reg.waiting) {
        setNeedRefresh(true);
      }
    } catch {
      // Abaikan kegagalan jaringan saat memeriksa pembaruan SW di latar
    }
  }, []);

  useEffect(() => {
    const watchRegistration = (reg: ServiceWorkerRegistration | undefined) => {
      if (!reg) return;
      registrationRef.current = reg;

      if (reg.waiting) {
        setNeedRefresh(true);
      }

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker?.controller) {
            setNeedRefresh(true);
          }
        });
      });
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      // Ambil alih proses reload dari workbox-window agar hanya ada 1 reload aman
      onNeedReload() {
        if (isUpdatingRef.current) {
          triggerSingleReload();
        }
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
      onRegisteredSW(_swUrl, registration) {
        watchRegistration(registration);
      },
    });
    updateSWRef.current = updateSW;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void checkForUpdates(false);
    };

    const handleOnline = () => {
      void checkForUpdates(true);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);

    const intervalId = window.setInterval(() => {
      void checkForUpdates(false);
    }, PERIODIC_UPDATE_INTERVAL_MS);

    return () => {
      clearFallbackTimer();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates, clearFallbackTimer, triggerSingleReload]);

  const applyUpdate = useCallback(
    async (hasActiveTransaction: boolean) => {
      if (hasActiveTransaction || isUpdatingRef.current) {
        return false;
      }

      isUpdatingRef.current = true;
      setIsUpdating(true);

      const swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
      const handleControllerChange = () => {
        triggerSingleReload();
      };
      swContainer?.addEventListener('controllerchange', handleControllerChange, {once: true});

      clearFallbackTimer();
      fallbackTimerRef.current = window.setTimeout(() => {
        swContainer?.removeEventListener('controllerchange', handleControllerChange);
        triggerSingleReload();
      }, RELOAD_FALLBACK_TIMEOUT_MS);

      try {
        const waiting = registrationRef.current?.waiting;
        if (waiting) {
          waiting.addEventListener('statechange', () => {
            if (waiting.state === 'redundant') {
              swContainer?.removeEventListener('controllerchange', handleControllerChange);
              triggerSingleReload();
            }
          });
          waiting.postMessage({type: 'SKIP_WAITING'});
        } else if (updateSWRef.current) {
          await updateSWRef.current(false);
        } else {
          swContainer?.removeEventListener('controllerchange', handleControllerChange);
          triggerSingleReload();
        }
        return true;
      } catch {
        clearFallbackTimer();
        swContainer?.removeEventListener('controllerchange', handleControllerChange);
        isUpdatingRef.current = false;
        setIsUpdating(false);
        return false;
      }
    },
    [clearFallbackTimer, triggerSingleReload],
  );

  return {
    needRefresh,
    offlineReady,
    isUpdating,
    applyUpdate,
    checkForUpdates,
  };
}
