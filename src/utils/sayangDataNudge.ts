const SAYANG_DATA_SNOOZE_KEY = 'mejanota_sayang_data_snooze_until';
const SAYANG_DATA_FIRST_SEEN_KEY = 'mejanota_sayang_data_first_seen_at';

export const SAYANG_DATA_TX_THRESHOLD = 50;
export const SAYANG_DATA_DAYS_THRESHOLD = 14;
export const SAYANG_DATA_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export type SayangDataTriggerReason = 'transactions' | 'days' | null;

export interface SayangDataNudgeState {
  shouldShow: boolean;
  triggerReason: SayangDataTriggerReason;
  transactionCount: number;
  daysActive: number;
}

export function getOrInitFirstSeenAt(nowMs = Date.now()): number {
  try {
    const raw = localStorage.getItem(SAYANG_DATA_FIRST_SEEN_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    localStorage.setItem(SAYANG_DATA_FIRST_SEEN_KEY, String(nowMs));
    return nowMs;
  } catch {
    return nowMs;
  }
}

export function isSayangDataSnoozed(nowMs = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(SAYANG_DATA_SNOOZE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > nowMs;
  } catch {
    return false;
  }
}

export function snoozeSayangDataNudge(nowMs = Date.now()): void {
  try {
    localStorage.setItem(SAYANG_DATA_SNOOZE_KEY, String(nowMs + SAYANG_DATA_SNOOZE_MS));
  } catch {
    // Ignore storage errors (e.g. private browsing quota)
  }
}

export function getSayangDataNudgeState(params: {
  isFreeMode: boolean;
  isStaffSession: boolean;
  transactionCount: number;
  firstLoginAtMs?: number | null;
  nowMs?: number;
}): SayangDataNudgeState {
  const {isFreeMode, isStaffSession, transactionCount, firstLoginAtMs} = params;
  const nowMs = params.nowMs ?? Date.now();
  const safeTxCount = Math.max(0, Math.floor(transactionCount));

  if (!isFreeMode || isStaffSession) {
    return {
      shouldShow: false,
      triggerReason: null,
      transactionCount: safeTxCount,
      daysActive: 0,
    };
  }

  const baseMs =
    typeof firstLoginAtMs === 'number' && Number.isFinite(firstLoginAtMs) && firstLoginAtMs > 0
      ? firstLoginAtMs
      : getOrInitFirstSeenAt(nowMs);
  const daysActive = Math.max(0, Math.floor((nowMs - baseMs) / (24 * 60 * 60 * 1000)));

  if (isSayangDataSnoozed(nowMs)) {
    return {
      shouldShow: false,
      triggerReason: null,
      transactionCount: safeTxCount,
      daysActive,
    };
  }

  if (safeTxCount >= SAYANG_DATA_TX_THRESHOLD) {
    return {
      shouldShow: true,
      triggerReason: 'transactions',
      transactionCount: safeTxCount,
      daysActive,
    };
  }

  if (daysActive >= SAYANG_DATA_DAYS_THRESHOLD) {
    return {
      shouldShow: true,
      triggerReason: 'days',
      transactionCount: safeTxCount,
      daysActive,
    };
  }

  return {
    shouldShow: false,
    triggerReason: null,
    transactionCount: safeTxCount,
    daysActive,
  };
}
