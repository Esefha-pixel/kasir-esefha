const RECOVERY_TIMESTAMP_KEY = 'mejanota_last_asset_recovery_at';
const RECOVERY_COOLDOWN_MS = 30_000;
const REACHABILITY_TIMEOUT_MS = 4_000;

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

async function isServerReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  if (typeof fetch !== 'function') {
    return false;
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer =
    controller !== null
      ? window.setTimeout(() => controller.abort(), REACHABILITY_TIMEOUT_MS)
      : null;
  try {
    const res = await fetch('/sw.js', {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

function getCleanReloadUrl(): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('_r');
    return `${url.pathname}${url.search}${url.hash}` || '/';
  } catch {
    return '/';
  }
}

/**
 * Membersihkan Service Worker & Cache Storage dengan urutan yang aman:
 * 1) Pastikan server benar-benar dapat dijangkau (jangan hapus cache saat offline).
 * 2) Unregister Service Worker LEBIH DAHULU agar tidak ada SW zombie yang
 *    mencegat navigasi ketika cache kosong (penyebab ERR_FAILED).
 * 3) Hapus Cache Storage (aset HTML/JS/CSS lama saja — IndexedDB & localStorage aman).
 * 4) Muat ulang ke URL bersih tanpa parameter ?_r=.
 */
export async function performCleanAssetReload(options?: {
  force?: boolean;
}): Promise<boolean> {
  const force = options?.force ?? false;
  if (!force && !canAttemptAutoRecovery()) {
    return false;
  }

  const reachable = await isServerReachable();
  if (!reachable) {
    return false;
  }

  markRecoveryAttempt();

  // Wajib unregister SW terlebih dahulu sebelum menghapus cache
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((reg) => reg.unregister().catch(() => false)),
      );
    }
  } catch {
    // Abaikan jika browser membatasi Service Worker
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // Lanjutkan walau penghapusan cache gagal
  }

  const cleanUrl = getCleanReloadUrl();
  try {
    window.location.replace(cleanUrl);
  } catch {
    window.location.reload();
  }
  return true;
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
