import {type AccountTier} from '../config/lisensi';

export interface StaffMemberRecord {
  id: string;
  ownerId: string;
  username: string;
  displayName: string;
  pinHash: string;
  pinSalt: string;
  isActive: boolean;
  clientCreatedAt: number;
  clientUpdatedAt: number;
}

export interface ActiveCashierSession {
  role: 'owner' | 'staff' | 'demo';
  staffId: string | null;
  staffName: string;
  username: string | null;
  ownerUid: string | null;
}

export interface CachedLoginBranding {
  namaUsaha: string;
  logoDataUrl: string | null;
  loginBgDataUrl: string | null;
  headerBannerDataUrl: string | null;
  accountTier: AccountTier | 'demo' | 'developer';
  ownerUid: string | null;
  kodeAkun: string;
}

const LOGIN_BRANDING_KEY = 'kasir_esefha_login_branding_v1';
const ACTIVE_CASHIER_KEY = 'kasir_esefha_active_cashier_v1';
const STAFF_CACHE_PREFIX = 'kasir_esefha_staff_cache_v1_';
const STAFF_CACHE_AT_PREFIX = 'kasir_esefha_staff_cache_at_v1_';

export const DEFAULT_CASHIER_SESSION: ActiveCashierSession = {
  role: 'owner',
  staffId: null,
  staffName: 'Owner',
  username: null,
  ownerUid: null,
};

export function loadCachedLoginBranding(): CachedLoginBranding {
  const fallback: CachedLoginBranding = {
    namaUsaha: 'MejaNota',
    logoDataUrl: null,
    loginBgDataUrl: null,
    headerBannerDataUrl: null,
    accountTier: 'demo',
    ownerUid: null,
    kodeAkun: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LOGIN_BRANDING_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CachedLoginBranding>;
    const tier: AccountTier | 'demo' | 'developer' =
      parsed.accountTier === 'reguler' ||
      parsed.accountTier === 'bisnis' ||
      parsed.accountTier === 'trial' ||
      parsed.accountTier === 'developer'
        ? parsed.accountTier
        : 'demo';
    return {
      namaUsaha:
        typeof parsed.namaUsaha === 'string' && parsed.namaUsaha.trim()
          ? parsed.namaUsaha
          : fallback.namaUsaha,
      logoDataUrl:
        (tier === 'reguler' || tier === 'bisnis' || tier === 'developer') &&
        typeof parsed.logoDataUrl === 'string'
          ? parsed.logoDataUrl
          : null,
      loginBgDataUrl:
        (tier === 'bisnis' || tier === 'developer') && typeof parsed.loginBgDataUrl === 'string'
          ? parsed.loginBgDataUrl
          : null,
      headerBannerDataUrl:
        (tier === 'bisnis' || tier === 'developer') && typeof parsed.headerBannerDataUrl === 'string'
          ? parsed.headerBannerDataUrl
          : null,
      accountTier: tier,
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : null,
      kodeAkun: typeof parsed.kodeAkun === 'string' ? parsed.kodeAkun : '',
    };
  } catch {
    return fallback;
  }
}

export function saveCachedLoginBranding(branding: CachedLoginBranding): void {
  if (typeof window === 'undefined') return;
  const tier = branding.accountTier;
  const sanitized: CachedLoginBranding = {
    namaUsaha: branding.namaUsaha.trim() || 'MejaNota',
    logoDataUrl:
      tier === 'reguler' || tier === 'bisnis' || tier === 'developer'
        ? branding.logoDataUrl
        : null,
    loginBgDataUrl:
      tier === 'bisnis' || tier === 'developer' ? branding.loginBgDataUrl : null,
    // Header banner hanya tampil setelah masuk (sudah tersimpan di IndexedDB),
    // tidak diduplikasi ke localStorage agar tidak memenuhi kuota cache login.
    headerBannerDataUrl: null,
    accountTier: tier,
    ownerUid: branding.ownerUid,
    kodeAkun: branding.kodeAkun,
  };
  try {
    window.localStorage.setItem(LOGIN_BRANDING_KEY, JSON.stringify(sanitized));
  } catch {
    try {
      window.localStorage.setItem(
        LOGIN_BRANDING_KEY,
        JSON.stringify({...sanitized, loginBgDataUrl: null}),
      );
    } catch {
      try {
        window.localStorage.setItem(
          LOGIN_BRANDING_KEY,
          JSON.stringify({...sanitized, logoDataUrl: null, loginBgDataUrl: null}),
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }
}

export function clearCachedLoginBranding(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOGIN_BRANDING_KEY);
  } catch {
    // ignore
  }
}

export function loadActiveCashierSession(): ActiveCashierSession {
  if (typeof window === 'undefined') return {...DEFAULT_CASHIER_SESSION};
  try {
    const raw = window.localStorage.getItem(ACTIVE_CASHIER_KEY);
    if (!raw) return {...DEFAULT_CASHIER_SESSION};
    const parsed = JSON.parse(raw) as Partial<ActiveCashierSession>;
    const role =
      parsed.role === 'staff' || parsed.role === 'demo' || parsed.role === 'owner'
        ? parsed.role
        : 'owner';
    return {
      role,
      staffId: typeof parsed.staffId === 'string' ? parsed.staffId : null,
      staffName:
        typeof parsed.staffName === 'string' && parsed.staffName.trim()
          ? parsed.staffName
          : role === 'owner'
            ? 'Owner'
            : role === 'demo'
              ? 'Demo'
              : 'Staff',
      username: typeof parsed.username === 'string' ? parsed.username : null,
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : null,
    };
  } catch {
    return {...DEFAULT_CASHIER_SESSION};
  }
}

export function saveActiveCashierSession(session: ActiveCashierSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_CASHIER_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function clearActiveCashierSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_CASHIER_KEY);
  } catch {
    // ignore
  }
}

export function loadCachedStaffList(ownerUid: string | null | undefined): StaffMemberRecord[] {
  if (typeof window === 'undefined' || !ownerUid) return [];
  try {
    const raw = window.localStorage.getItem(`${STAFF_CACHE_PREFIX}${ownerUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StaffMemberRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StaffMemberRecord).id === 'string' &&
        typeof (item as StaffMemberRecord).username === 'string' &&
        typeof (item as StaffMemberRecord).pinHash === 'string' &&
        typeof (item as StaffMemberRecord).pinSalt === 'string',
    );
  } catch {
    return [];
  }
}

export function getStaffCacheUpdatedAt(ownerUid: string | null | undefined): number | null {
  if (typeof window === 'undefined' || !ownerUid) return null;
  try {
    const raw = window.localStorage.getItem(`${STAFF_CACHE_AT_PREFIX}${ownerUid}`);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function isStaffCacheStale(
  ownerUid: string | null | undefined,
  maxAgeMs = 5 * 60 * 1000,
): boolean {
  const updatedAt = getStaffCacheUpdatedAt(ownerUid);
  if (updatedAt === null) return true;
  return Date.now() - updatedAt > maxAgeMs;
}

export function saveCachedStaffList(
  ownerUid: string | null | undefined,
  staff: StaffMemberRecord[],
  fetchedAt: number = Date.now(),
): void {
  if (typeof window === 'undefined' || !ownerUid) return;
  try {
    window.localStorage.setItem(`${STAFF_CACHE_PREFIX}${ownerUid}`, JSON.stringify(staff));
    window.localStorage.setItem(`${STAFF_CACHE_AT_PREFIX}${ownerUid}`, String(fetchedAt));
  } catch {
    // ignore
  }
}
