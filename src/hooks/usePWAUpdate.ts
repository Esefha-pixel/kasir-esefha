import {useCallback, useEffect, useRef, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';

export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
    });
    updateSWRef.current = updateSW;
  }, []);

  const applyUpdate = useCallback(async (hasActiveTransaction: boolean) => {
    if (hasActiveTransaction || !updateSWRef.current || isUpdating) {
      return false;
    }
    setIsUpdating(true);
    try {
      await updateSWRef.current(true);
      return true;
    } catch {
      setIsUpdating(false);
      return false;
    }
  }, [isUpdating]);

  return {
    needRefresh,
    offlineReady,
    isUpdating,
    applyUpdate,
  };
}
