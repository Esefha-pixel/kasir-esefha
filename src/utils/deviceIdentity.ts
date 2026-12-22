const DEVICE_ID_STORAGE_KEY = 'kasir_esefha_device_id_v1';
const REGULAR_BINDING_OK_PREFIX = 'kasir_esefha_reg_binding_ok_v1_';

function generateSafeDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const raw = `dev_${crypto.randomUUID().replace(/-/g, '')}`;
    return raw.slice(0, 48);
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `dev_${hex}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') {
    return 'dev_server_unavailable_0000';
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
      return existing;
    }
    const created = generateSafeDeviceId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSafeDeviceId();
  }
}

export function isDesktopPlatform(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const ua = (navigator.userAgent || '').toLowerCase();
  const nav = navigator as Navigator & {
    userAgentData?: {mobile?: boolean; platform?: string};
  };

  // HP dan Tablet Android/iOS selalu dihitung sebagai perangkat mobile
  if (/android|iphone|ipod|ipad|iemobile|opera mini|mobile/i.test(ua)) {
    return false;
  }

  // iPadOS Safari modern melaporkan "Macintosh", tetapi memiliki layar sentuh multi-touch
  if (/macintosh|mac os x/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) {
    return false;
  }

  if (nav.userAgentData?.mobile === true) {
    return false;
  }

  if (/windows|macintosh|mac os x|cros/i.test(ua)) {
    return true;
  }

  if (/linux/i.test(ua)) {
    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(any-pointer: fine)').matches;
    return !isCoarsePointer;
  }

  return false;
}

export type LayoutModePreference = 'otomatis' | 'seluler' | 'desktop';

const LAYOUT_MODE_STORAGE_KEY = 'kasir_esefha_layout_mode_v1';

export function normalizeLayoutModePreference(raw: unknown): LayoutModePreference {
  if (raw === 'seluler' || raw === 'desktop' || raw === 'otomatis') {
    return raw;
  }
  return 'otomatis';
}

export function loadLayoutModePreference(): LayoutModePreference {
  if (typeof window === 'undefined') return 'otomatis';
  try {
    return normalizeLayoutModePreference(window.localStorage.getItem(LAYOUT_MODE_STORAGE_KEY));
  } catch {
    return 'otomatis';
  }
}

export function saveLayoutModePreference(mode: LayoutModePreference): LayoutModePreference {
  const normalized = normalizeLayoutModePreference(mode);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAYOUT_MODE_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function resolveIsDesktopView(pref: LayoutModePreference = loadLayoutModePreference()): boolean {
  if (pref === 'desktop') return true;
  if (pref === 'seluler') return false;
  return isDesktopPlatform();
}

export function getCurrentDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Perangkat PWA';
  const ua = navigator.userAgent || '';

  let os = 'Perangkat';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone/i.test(ua)) os = 'iPhone';
  else if (/ipad/i.test(ua) || (/macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1)) {
    os = 'iPad';
  } else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return `${os} - ${browser}`.slice(0, 80);
}

export function cacheRegularBindingOk(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${REGULAR_BINDING_OK_PREFIX}${uid}`, '1');
  } catch {
    // ignore storage errors
  }
}

export function isRegularBindingCachedOk(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${REGULAR_BINDING_OK_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function clearRegularBindingCache(uid: string | null | undefined): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${REGULAR_BINDING_OK_PREFIX}${uid}`);
  } catch {
    // ignore storage errors
  }
}
