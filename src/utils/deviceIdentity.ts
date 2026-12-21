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

export function getCurrentDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Perangkat PWA';
  const ua = navigator.userAgent || '';

  let os = 'Perangkat';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone/i.test(ua)) os = 'iPhone';
  else if (/ipad/i.test(ua)) os = 'iPad';
  else if (/windows/i.test(ua)) os = 'Windows';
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
