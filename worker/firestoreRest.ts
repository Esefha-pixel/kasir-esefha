interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

export type FirestoreValue =
  | {stringValue: string}
  | {integerValue: string}
  | {doubleValue: number}
  | {booleanValue: boolean}
  | {timestampValue: string}
  | {nullValue: null};

let cachedAccessToken: {
  token: string;
  clientEmail: string;
  expiresAt: number;
} | null = null;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem
    .replace(/\\n/g, '\n')
    .replace(/-----[^-]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(rawServiceAccountJson: string): Promise<string> {
  const cleaned = rawServiceAccountJson.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_MISSING');
  }
  let sa: ServiceAccountJson;
  try {
    sa = JSON.parse(cleaned) as ServiceAccountJson;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_INVALID_JSON');
  }
  if (!sa || typeof sa !== 'object' || !sa.client_email || !sa.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_INCOMPLETE');
  }

  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === sa.client_email &&
    Date.now() < cachedAccessToken.expiresAt - 60_000
  ) {
    return cachedAccessToken.token;
  }

  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const nowSec = Math.floor(Date.now() / 1000);
  const encoder = new TextEncoder();
  const headerB64 = bytesToBase64Url(encoder.encode(JSON.stringify({alg: 'RS256', typ: 'JWT'})));
  const claimB64 = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: tokenUri,
        iat: nowSec,
        exp: nowSec + 3600,
      }),
    ),
  );

  let signingKey: CryptoKey;
  try {
    signingKey = await crypto.subtle.importKey(
      'pkcs8',
      pemToArrayBuffer(sa.private_key),
      {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'},
      false,
      ['sign'],
    );
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY_INVALID');
  }

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    encoder.encode(`${headerB64}.${claimB64}`),
  );
  const assertion = `${headerB64}.${claimB64}.${bytesToBase64Url(new Uint8Array(signature))}`;

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`GOOGLE_TOKEN_EXCHANGE_FAILED_${tokenRes.status}`);
  }
  const tokenPayload = (await tokenRes.json()) as {access_token?: string; expires_in?: number};
  if (!tokenPayload.access_token) {
    throw new Error('GOOGLE_TOKEN_EMPTY');
  }
  const expiresInMs = Math.max(300, Number(tokenPayload.expires_in ?? 3600)) * 1000;
  cachedAccessToken = {
    token: tokenPayload.access_token,
    clientEmail: sa.client_email,
    expiresAt: Date.now() + expiresInMs,
  };
  return tokenPayload.access_token;
}

export function buildFirestoreDocPath(projectId: string, databaseId: string, path: string): string {
  const safeDb = databaseId || '(default)';
  return `projects/${projectId}/databases/${safeDb}/documents/${path}`;
}

export async function fsGetDoc(
  projectId: string,
  databaseId: string,
  serviceAccountJson: string,
  path: string,
): Promise<FirestoreRestDocument | null> {
  const token = await getGoogleAccessToken(serviceAccountJson);
  const safeDb = databaseId || '(default)';
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${safeDb}/documents/${path}`,
    {
      headers: {Authorization: `Bearer ${token}`},
    },
  );
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`FIRESTORE_GET_FAILED_${res.status}`);
  }
  return (await res.json()) as FirestoreRestDocument;
}

export async function fsCommitWrites(
  projectId: string,
  databaseId: string,
  serviceAccountJson: string,
  writes: Array<Record<string, unknown>>,
): Promise<Response> {
  const token = await getGoogleAccessToken(serviceAccountJson);
  const safeDb = databaseId || '(default)';
  return fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${safeDb}/documents:commit`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({writes}),
    },
  );
}

export function readFsString(doc: FirestoreRestDocument | null, field: string): string | null {
  const v = doc?.fields?.[field];
  if (!v || !('stringValue' in v)) return null;
  return v.stringValue;
}

export function readFsNumber(doc: FirestoreRestDocument | null, field: string): number | null {
  const v = doc?.fields?.[field];
  if (!v) return null;
  if ('integerValue' in v) {
    const n = Number(v.integerValue);
    return Number.isFinite(n) ? n : null;
  }
  if ('doubleValue' in v) {
    return Number.isFinite(v.doubleValue) ? v.doubleValue : null;
  }
  return null;
}

export function readFsBoolean(doc: FirestoreRestDocument | null, field: string): boolean {
  const v = doc?.fields?.[field];
  return Boolean(v && 'booleanValue' in v && v.booleanValue);
}

export function readFsTimestamp(doc: FirestoreRestDocument | null, field: string): string | null {
  const v = doc?.fields?.[field];
  if (!v || !('timestampValue' in v)) return null;
  return v.timestampValue;
}
