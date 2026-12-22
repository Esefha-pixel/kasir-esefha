import {useCallback, useEffect, useRef, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';

const UPDATE_CHECK_COOLDOWN_MS = 60_000;
const PERIODIC_UPDATE_INTERVAL_MS = 20 * 60_000;
const RELOAD_FALLBACK_TIMEOUT_MS = 2_500;

export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef<number>(0);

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
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates]);

  const applyUpdate = useCallback(
    async (hasActiveTransaction: boolean) => {
      if (hasActiveTransaction || isUpdating) {
        return false;
      }
      setIsUpdating(true);

      let reloaded = false;
      const triggerReload = () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      };

      const swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
      swContainer?.addEventListener('controllerchange', triggerReload, {once: true});

      const fallbackTimer = window.setTimeout(() => {
        swContainer?.removeEventListener('controllerchange', triggerReload);
        triggerReload();
      }, RELOAD_FALLBACK_TIMEOUT_MS);

      try {
        if (registrationRef.current?.waiting) {
          registrationRef.current.waiting.postMessage({type: 'SKIP_WAITING'});
        }
        if (updateSWRef.current) {
          await updateSWRef.current(true);
        } else {
          window.clearTimeout(fallbackTimer);
          triggerReload();
        }
        return true;
      } catch {
        window.clearTimeout(fallbackTimer);
        swContainer?.removeEventListener('controllerchange', triggerReload);
        setIsUpdating(false);
        return false;
      }
    },
    [isUpdating],
  );

  return {
    needRefresh,
    offlineReady,
    isUpdating,
    applyUpdate,
    checkForUpdates,
  };
}
