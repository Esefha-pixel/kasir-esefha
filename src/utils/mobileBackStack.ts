import {useEffect, useRef} from 'react';

interface BackHandlerEntry {
  id: symbol;
  onBack: () => void;
  busy: boolean;
}

const BACK_GUARD_FLAG = '__mejanotaBackGuard';
const handlerStack: BackHandlerEntry[] = [];

function findEntryIndex(id: symbol): number {
  return handlerStack.findIndex((entry) => entry.id === id);
}

function removeEntry(id: symbol): void {
  const index = findEntryIndex(id);
  if (index !== -1) {
    handlerStack.splice(index, 1);
  }
}

function hasBackGuardState(state: unknown): boolean {
  return Boolean(
    state &&
      typeof state === 'object' &&
      (state as Record<string, unknown>)[BACK_GUARD_FLAG] === true,
  );
}

function pushBackGuard(): void {
  try {
    const current =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.pushState({...current, [BACK_GUARD_FLAG]: true}, '', window.location.href);
  } catch {
    // Abaikan jika browser membatasi history API
  }
}

/**
 * Mendaftarkan lapisan UI (modal, panel, sub-halaman, atau tab non-utama)
 * ke tumpukan tombol Kembali HP. Urutan penutupan mengikuti LIFO
 * (yang terakhir dibuka akan ditutup paling dulu).
 */
export function useBackHandler(
  active: boolean,
  onBack: () => void,
  busy: boolean = false,
): void {
  const idRef = useRef<symbol | null>(null);
  const onBackRef = useRef(onBack);
  const busyRef = useRef(busy);

  if (idRef.current === null) {
    idRef.current = Symbol('back-handler');
  }

  // Perbarui referensi callback & busy tanpa menggeser posisi di tumpukan
  useEffect(() => {
    onBackRef.current = onBack;
    busyRef.current = busy;
    const entry = idRef.current ? handlerStack[findEntryIndex(idRef.current)] : undefined;
    if (entry) {
      entry.onBack = onBack;
      entry.busy = busy;
    }
  }, [onBack, busy]);

  useEffect(() => {
    const id = idRef.current!;
    if (!active) {
      removeEntry(id);
      return;
    }

    const existing = findEntryIndex(id);
    if (existing !== -1) {
      handlerStack[existing].onBack = onBackRef.current;
      handlerStack[existing].busy = busyRef.current;
    } else {
      handlerStack.push({
        id,
        onBack: () => onBackRef.current(),
        busy: busyRef.current,
      });
    }

    return () => {
      removeEntry(id);
    };
  }, [active]);
}

interface MobileBackGuardOptions {
  enabled: boolean;
  /**
   * Dipanggil saat pengguna menekan Kembali ketika tidak ada lagi modal/sub-halaman/tab lain.
   * Kembalikan 'stay' untuk menahan pengguna di aplikasi (mis. tampilkan toast konfirmasi keluar),
   * atau 'exit' untuk mengizinkan aplikasi tertutup.
   */
  onRootBack: () => 'stay' | 'exit';
}

/**
 * Penjaga tombol Kembali (hardware/gesture Back) untuk aplikasi seluler & PWA.
 * Menjaga satu entri penahan pada riwayat browser agar tidak menumpuk entri sampah
 * namun tetap mencegah keluar aplikasi tidak sengaja.
 */
export function useMobileBackGuard({enabled, onRootBack}: MobileBackGuardOptions): void {
  const onRootBackRef = useRef(onRootBack);
  onRootBackRef.current = onRootBack;

  useEffect(() => {
    if (!enabled) return;

    let lastPathname = window.location.pathname;
    let lastHash = window.location.hash;

    if (!hasBackGuardState(window.history.state)) {
      pushBackGuard();
    }

    const handleHashChange = () => {
      lastHash = window.location.hash;
      lastPathname = window.location.pathname;
    };

    const handlePopState = (event: PopStateEvent) => {
      const nextPathname = window.location.pathname;
      const nextHash = window.location.hash;

      // Biarkan perpindahan rute nyata (mis. /admin atau tautan #bagian) berjalan normal
      if (nextPathname !== lastPathname || nextHash !== lastHash) {
        lastPathname = nextPathname;
        lastHash = nextHash;
        return;
      }

      if (hasBackGuardState(event.state)) {
        return;
      }

      if (handlerStack.length > 0) {
        const top = handlerStack[handlerStack.length - 1];
        pushBackGuard();
        if (!top.busy) {
          top.onBack();
        }
        return;
      }

      const decision = onRootBackRef.current();
      if (decision === 'stay') {
        pushBackGuard();
      } else {
        try {
          window.history.back();
        } catch {
          // Biarkan browser menangani keluar secara alami
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [enabled]);
}
