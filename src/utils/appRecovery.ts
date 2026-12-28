const RECOVERY_TIMESTAMP_KEY = 'mejanota_last_asset_recovery_at';
const RECOVERY_COOLDOWN_MS = 30_000;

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

/**
 * Membersihkan HANYA Cache Storage (aset HTML/JS/CSS lama) dan memperbarui
 * pendaftaran Service Worker, lalu memuat ulang halaman dengan versi terbaru.
 * Tidak pernah menyentuh IndexedDB maupun localStorage (data usaha aman).
 */
export async function performCleanAssetReload(options?: {
  force?: boolean;
  bustUrlCache?: boolean;
}): Promise<boolean> {
  const force = options?.force ?? false;
  if (!force && !canAttemptAutoRecovery()) {
    return false;
  }
  markRecoveryAttempt();

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Lanjutkan walau penghapusan cache gagal
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
            reg.waiting?.postMessage({type: 'SKIP_WAITING'});
          } catch {
            // Abaikan error pembaruan SW saat jaringan tidak stabil
          }
        }),
      );
    }
  } catch {
    // Abaikan jika browser membatasi Service Worker
  }

  if (options?.bustUrlCache) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_r', String(Date.now()));
      window.location.replace(url.toString());
      return true;
    } catch {
      // Jatuh ke reload standar
    }
  }

  window.location.reload();
  return true;
}

/**
 * Membersihkan parameter _r sementara dari URL setelah berhasil pulih
 * agar alamat aplikasi tetap rapi.
 */
export function cleanupRecoveryUrlParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_r')) return;
    url.searchParams.delete('_r');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Abaikan jika history API tidak tersedia
  }
}
