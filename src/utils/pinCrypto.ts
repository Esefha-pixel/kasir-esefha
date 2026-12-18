function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generatePinSalt(): string {
  const arr = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(arr);
}

export async function hashStaffPin(pin: string, salt: string): Promise<string> {
  const cleanPin = pin.trim();
  const payload = `${salt}:${cleanPin}:esefha_v1`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  }
  // Fallback deterministik sederhana jika Web Crypto tidak tersedia (konteks non-secure)
  let h1 = 0xdeadbeef ^ data.length;
  let h2 = 0x41c6ce57 ^ data.length;
  for (let i = 0; i < data.length; i += 1) {
    const ch = data[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`.repeat(4);
}

export async function verifyStaffPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!pin || !salt || !expectedHash) return false;
  const computed = await hashStaffPin(pin, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function generateRandomPin(length = 4): string {
  const safeLen = Math.min(6, Math.max(4, Math.round(length)));
  let result = '';
  const buf = new Uint8Array(safeLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
    for (let i = 0; i < safeLen; i += 1) {
      result += String(buf[i] % 10);
    }
    return result;
  }
  for (let i = 0; i < safeLen; i += 1) {
    result += String(Math.floor(Math.random() * 10));
  }
  return result;
}

export function generateStaffUsername(displayName: string, existingUsernames: string[] = []): string {
  const baseRaw = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  const base = baseRaw.length >= 3 ? baseRaw : 'kasir';
  const taken = new Set(existingUsernames.map((u) => u.toLowerCase()));
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const suffix = String(Math.floor(10 + Math.random() * 89));
    const candidate = `${base}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}${Date.now().toString().slice(-4)}`;
}
