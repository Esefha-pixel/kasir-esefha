const RECOVERY_TIMESTAMP_KEY = 'mejanota_last_asset_recovery_at';
const RECOVERY_COOLDOWN_MS = 30_000;
const REACHABILITY_TIMEOUT_MS = 3_500;
const STEP_TIMEOUT_MS = 3_000;

let recoveryInFlight = false;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    Promise.resolve(promise)
      .then((value) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

/**
 * Mengenali error akibat file JS/CSS lama yang sudah tidak ada di server
 * setelah aplikasi diperbarui.
 */
export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk') ||
    lower.includes('failed to load module script') ||
    lower.includes('strict mime type checking')
  );
}

export function canAttemptAutoRecovery(): boolean {
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_TIMESTAMP_KEY);
    if (!raw) return true;
    const lastAt = Number(raw);
    if (!Number.isFinite(lastAt)) return true;
    return Date.now() - lastAt > RECOVERY_COOLDOWN_MS;
  } catch {
    return true;
  }
}

function markRecoveryAttempt(): void {
  try {
    window.sessionStorage.setItem(RECOVERY_TIMESTAMP_KEY, String(Date.now()));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

async function pingSw(method: 'HEAD' | 'GET'): Promise<{ok: boolean; status: number}> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer =
    controller !== null
      ? window.setTimeout(() => controller.abort(), REACHABILITY_TIMEOUT_MS)
      : null;
  try {
    const res = await fetch('/sw.js', {
      method,
      cache: 'no-store',
      signal: controller?.signal,
    });
    return {ok: res.ok, status: res.status};
  } catch {
    return {ok: false, status: 0};
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

async function isServerReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  if (typeof fetch !== 'function') {
    return false;
  }
  const headRes = await pingSw('HEAD');
  if (headRes.ok) return true;
  if (headRes.status === 405 || headRes.status === 403 || headRes.status === 0) {
    const getRes = await pingSw('GET');
    return getRes.ok;
  }
  return false;
}

function getCleanReloadInfo(): {url: string; hasLegacyParam: boolean} {
  try {
    const url = new URL(window.location.href);
    const hasLegacyParam = url.searchParams.has('_r');
    url.searchParams.delete('_r');
    return {
      url: `${url.pathname}${url.search}${url.hash}` || '/',
      hasLegacyParam,
    };
  } catch {
    return {url: '/', hasLegacyParam: false};
  }
}

/**
 * Membersihkan Service Worker & Cache Storage dengan urutan aman dan timeout ketat:
 * 1) Pastikan server benar-benar dapat dijangkau (jangan hapus cache saat offline).
 * 2) Unregister Service Worker LEBIH DAHULU (dibatasi timeout agar tidak pernah macet).
 * 3) Hapus Cache Storage (aset HTML/JS/CSS lama saja — IndexedDB & localStorage aman).
 * 4) Segarkan cache HTTP dokumen utama, lalu muat ulang secara bersih.
 */
export async function performCleanAssetReload(options?: {
  force?: boolean;
}): Promise<boolean> {
  if (recoveryInFlight) return false;
  const force = options?.force ?? false;
  if (!force && !canAttemptAutoRecovery()) {
    return false;
  }

  recoveryInFlight = true;
  const unlockTimer = window.setTimeout(() => {
    recoveryInFlight = false;
  }, 12_000);

  try {
    const reachable = await isServerReachable();
    if (!reachable) {
      return false;
    }

    markRecoveryAttempt();

    if ('serviceWorker' in navigator) {
      await withTimeout(
        navigator.serviceWorker.getRegistrations().then((registrations) =>
          Promise.all(
            registrations.map((reg) => withTimeout(reg.unregister(), 2_500, false)),
          ),
        ),
        STEP_TIMEOUT_MS,
        null,
      );
    }

    if ('caches' in window) {
      await withTimeout(
        window.caches.keys().then((keys) =>
          Promise.all(keys.map((key) => withTimeout(window.caches.delete(key), 2_500, false))),
        ),
        STEP_TIMEOUT_MS,
        null,
      );
    }

    const {url: cleanUrl, hasLegacyParam} = getCleanReloadInfo();
    if (typeof fetch === 'function') {
      await withTimeout(fetch(cleanUrl, {method: 'GET', cache: 'reload'}), STEP_TIMEOUT_MS, null);
    }

    if (hasLegacyParam) {
      try {
        window.location.replace(cleanUrl);
      } catch {
        window.location.reload();
      }
    } else {
      window.location.reload();
    }
    return true;
  } finally {
    window.clearTimeout(unlockTimer);
    recoveryInFlight = false;
  }
}

/**
 * Membersihkan parameter _r lama dari URL jika masih tersimpan di bookmark/riwayat.
 */
export function cleanupRecoveryUrlParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_r')) return;
    url.searchParams.delete('_r');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  } catch {
    // Abaikan jika history API tidak tersedia
  }
}
