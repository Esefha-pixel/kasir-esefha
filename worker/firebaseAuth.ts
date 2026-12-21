const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkKey extends JsonWebKey {
  kid: string;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const JWKS_FORCE_REFRESH_COOLDOWN_MS = 60_000;

let cachedJwks: {keys: JwkKey[]; expiresAt: number} | null = null;
let lastJwksFetchAt = 0;
let lastJwksForceRefreshAt = 0;
let inFlightJwksFetch: Promise<JwkKey[]> | null = null;

function base64UrlToArrayBuffer(input: string): ArrayBuffer {
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function decodeJwtPart<T>(part: string): T {
  const buffer = base64UrlToArrayBuffer(part);
  const text = new TextDecoder().decode(buffer);
  return JSON.parse(text) as T;
}

async function fetchGoogleJwks(): Promise<JwkKey[]> {
  if (inFlightJwksFetch) {
    return inFlightJwksFetch;
  }

  inFlightJwksFetch = (async () => {
    const res = await fetch(GOOGLE_JWKS_URL);
    if (!res.ok) {
      throw new Error('AUTH_JWKS_UNAVAILABLE');
    }
    const cacheControl = res.headers.get('cache-control') ?? '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
    const data = (await res.json()) as {keys?: JwkKey[]};
    if (!Array.isArray(data.keys) || data.keys.length === 0) {
      throw new Error('AUTH_JWKS_EMPTY');
    }
    const now = Date.now();
    cachedJwks = {keys: data.keys, expiresAt: now + ttlMs};
    lastJwksFetchAt = now;
    return data.keys;
  })();

  try {
    return await inFlightJwksFetch;
  } finally {
    inFlightJwksFetch = null;
  }
}

async function getGoogleJwks(forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();

  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }

  if (forceRefresh) {
    const lastAttemptAt = Math.max(lastJwksFetchAt, lastJwksForceRefreshAt);
    if (cachedJwks && now - lastAttemptAt < JWKS_FORCE_REFRESH_COOLDOWN_MS) {
      return cachedJwks.keys;
    }
    if (inFlightJwksFetch) {
      return inFlightJwksFetch;
    }
    lastJwksForceRefreshAt = now;
    try {
      return await fetchGoogleJwks();
    } catch (err) {
      if (cachedJwks) {
        return cachedJwks.keys;
      }
      throw err;
    }
  }

  return fetchGoogleJwks();
}

export class AuthVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthVerificationError';
  }
}

export async function verifyFirebaseIdToken(
  authHeader: string | null,
  projectId: string,
): Promise<VerifiedFirebaseToken> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthVerificationError('Token autentikasi tidak ditemukan.');
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AuthVerificationError('Format token tidak valid.');
  }

  let header: {alg?: string; kid?: string};
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    throw new AuthVerificationError('Token tidak dapat dibaca.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new AuthVerificationError('Header token tidak valid.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !projectId ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub) ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 60
  ) {
    throw new AuthVerificationError('Sesi tidak valid atau sudah kedaluwarsa.');
  }

  let keys = await getGoogleJwks(false);
  let jwk = keys.find((item) => item.kid === header.kid);
  if (!jwk) {
    keys = await getGoogleJwks(true);
    jwk = keys.find((item) => item.kid === header.kid);
  }
  if (!jwk) {
    throw new AuthVerificationError('Kunci verifikasi token tidak ditemukan.');
  }

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'},
    false,
    ['verify'],
  );

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signatureBuffer = base64UrlToArrayBuffer(parts[2]);
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    signatureBuffer,
    signedBytes,
  );
  if (!isValid) {
    throw new AuthVerificationError('Tanda tangan token tidak valid.');
  }

  if (payload.email_verified !== true) {
    throw new AuthVerificationError('Email Google belum terverifikasi.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: true,
  };
}
