import {
  getDataCounts,
  loadProducts,
  loadTransactions,
} from '../db/indexedDb';

const ONBOARDING_DONE_KEY = 'kasir_esefha_onboarding_done_v1';
const LAST_BACKUP_KEY = 'kasir_esefha_last_backup_at_v1';
const SNOOZE_BACKUP_KEY = 'kasir_esefha_backup_snooze_until_v1';
const FIRST_ACTIVITY_KEY = 'kasir_esefha_first_activity_at_v1';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return false;
  }
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) return true;
    }
    if (typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export function isOnboardingDone(uid?: string | null): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (uid && uid !== 'demo') {
      const userKey = `${ONBOARDING_DONE_KEY}_${uid}`;
      return window.localStorage.getItem(userKey) === '1';
    }
    return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingDone(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid && uid !== 'demo') {
      window.localStorage.setItem(`${ONBOARDING_DONE_KEY}_${uid}`, '1');
    }
    window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function recordBackupCompleted(timestamp = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, String(timestamp));
    window.localStorage.removeItem(SNOOZE_BACKUP_KEY);
  } catch {
    // ignore
  }
}

export function snoozeBackupReminder(hours = 24): void {
  if (typeof window === 'undefined') return;
  try {
    const until = Date.now() + hours * 60 * 60 * 1000;
    window.localStorage.setItem(SNOOZE_BACKUP_KEY, String(until));
  } catch {
    // ignore
  }
}

function readTimestamp(key: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export interface BackupReminderInfo {
  shouldRemind: boolean;
  daysSinceBackup: number;
  hasNeverBackedUp: boolean;
}

export async function evaluateBackupReminder(): Promise<BackupReminderInfo> {
  const empty: BackupReminderInfo = {
    shouldRemind: false,
    daysSinceBackup: 0,
    hasNeverBackedUp: true,
  };

  if (typeof window === 'undefined') return empty;

  const now = Date.now();
  const snoozeUntil = readTimestamp(SNOOZE_BACKUP_KEY);
  if (snoozeUntil !== null && now < snoozeUntil) {
    return empty;
  }

  try {
    const counts = await getDataCounts();
    if (counts.productCount === 0 && counts.transactionCount === 0) {
      return empty;
    }

    const lastBackupAt = readTimestamp(LAST_BACKUP_KEY);
    if (lastBackupAt !== null) {
      const elapsed = now - lastBackupAt;
      if (elapsed >= SEVEN_DAYS_MS) {
        return {
          shouldRemind: true,
          daysSinceBackup: Math.max(7, Math.floor(elapsed / ONE_DAY_MS)),
          hasNeverBackedUp: false,
        };
      }
      return empty;
    }

    let firstActivityAt = readTimestamp(FIRST_ACTIVITY_KEY);
    if (firstActivityAt === null) {
      const [products, transactions] = await Promise.all([loadProducts(), loadTransactions()]);
      let earliest = now;
      for (const p of products) {
        if (typeof p.createdAt === 'number' && p.createdAt > 0 && p.createdAt < earliest) {
          earliest = p.createdAt;
        }
      }
      for (const t of transactions) {
        if (typeof t.createdAt === 'number' && t.createdAt > 0 && t.createdAt < earliest) {
          earliest = t.createdAt;
        }
      }
      firstActivityAt = earliest;
      try {
        window.localStorage.setItem(FIRST_ACTIVITY_KEY, String(firstActivityAt));
      } catch {
        // ignore
      }
    }

    const elapsed = now - firstActivityAt;
    if (elapsed >= SEVEN_DAYS_MS) {
      return {
        shouldRemind: true,
        daysSinceBackup: Math.max(7, Math.floor(elapsed / ONE_DAY_MS)),
        hasNeverBackedUp: true,
      };
    }

    return empty;
  } catch {
    return empty;
  }
}
