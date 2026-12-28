import {AuthVerificationError, verifyFirebaseIdToken} from './firebaseAuth';
import {
  buildFirestoreDocPath,
  fsCommitWrites,
  fsGetDoc,
  readFsBoolean,
  readFsNumber,
  readFsString,
  readFsTimestamp,
} from './firestoreRest';

interface AssetFetcher {
  fetch(request: Request | string): Promise<Response>;
}

interface Env {
  ASSETS: AssetFetcher;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_DATABASE_ID: string;
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  MAYAR_BASE_URL: string;
  MAYAR_API_KEY: string;
  MAYAR_WEBHOOK_TOKEN: string;
  APP_ORIGIN?: string;
  ALLOWED_ORIGINS?: string;
}

type PlanCode =
  | 'regular'
  | 'business'
  | 'regular_monthly'
  | 'regular_annual'
  | 'business_monthly'
  | 'business_annual';

interface PlanSpec {
  amount: number;
  tier: 'reguler' | 'bisnis';
  durationDays: number | null;
  label: string;
}

const PRICING: Record<PlanCode, PlanSpec> = {
  regular: {
    amount: 99500,
    tier: 'reguler',
    durationDays: 365,
    label: 'MejaNota Akun Reguler (1 Tahun)',
  },
  regular_annual: {
    amount: 99500,
    tier: 'reguler',
    durationDays: 365,
    label: 'MejaNota Akun Reguler (1 Tahun)',
  },
  regular_monthly: {
    amount: 15000,
    tier: 'reguler',
    durationDays: 30,
    label: 'MejaNota Akun Reguler (1 Bulan)',
  },
  business: {
    amount: 349000,
    tier: 'bisnis',
    durationDays: 365,
    label: 'MejaNota Akun Bisnis (1 Tahun)',
  },
  business_annual: {
    amount: 349000,
    tier: 'bisnis',
    durationDays: 365,
    label: 'MejaNota Akun Bisnis (1 Tahun)',
  },
  business_monthly: {
    amount: 45000,
    tier: 'bisnis',
    durationDays: 30,
    label: 'MejaNota Akun Bisnis (1 Bulan)',
  },
};

const ORDER_ID_REGEX = /^MN-[A-F0-9]{16}$/;
const SAFE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.byteLength !== bb.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < ab.byteLength; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function sanitizeSafeId(value: string): string | null {
  const trimmed = value.trim();
  return SAFE_DOC_ID_REGEX.test(trimmed) ? trimmed : null;
}

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowList = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const requestOrigin = new URL(request.url).origin;
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin && (origin === requestOrigin || allowList.includes(origin))) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
  }
  return headers;
}

function jsonResponse(body: unknown, status: number, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

async function readFirestoreErrorStatus(res: Response): Promise<string> {
  try {
    const payload = (await res.json()) as {error?: {status?: unknown}};
    const status = typeof payload.error?.status === 'string' ? payload.error.status.trim() : '';
    if (/^[A-Z0-9_]{2,32}$/.test(status)) {
      return status;
    }
  } catch {
    // ignore parse failure
  }
  return `HTTP_${res.status}`;
}

function classifyWorkerError(error: unknown): {code: string; message: string; status: number} {
  const msg = error instanceof Error ? error.message : '';
  if (msg === 'FIREBASE_SERVICE_ACCOUNT_MISSING') {
    return {
      code: 'SA_MISSING',
      status: 503,
      message: 'Backend admin belum dikonfigurasi (secret FIREBASE_SERVICE_ACCOUNT_JSON kosong).',
    };
  }
  if (msg === 'FIREBASE_SERVICE_ACCOUNT_INVALID_JSON') {
    return {
      code: 'SA_INVALID_JSON',
      status: 500,
      message: 'Format secret FIREBASE_SERVICE_ACCOUNT_JSON tidak valid (bukan JSON utuh).',
    };
  }
  if (msg === 'FIREBASE_SERVICE_ACCOUNT_INCOMPLETE') {
    return {
      code: 'SA_INCOMPLETE',
      status: 500,
      message: 'Secret FIREBASE_SERVICE_ACCOUNT_JSON tidak lengkap (client_email atau private_key kosong).',
    };
  }
  if (msg === 'FIREBASE_SERVICE_ACCOUNT_KEY_INVALID') {
    return {
      code: 'SA_KEY_INVALID',
      status: 500,
      message: 'Kunci privat pada secret FIREBASE_SERVICE_ACCOUNT_JSON tidak bisa dibaca.',
    };
  }
  const oauthMatch = msg.match(/^GOOGLE_TOKEN_EXCHANGE_FAILED_(\d{3})$/);
  if (oauthMatch) {
    return {
      code: `OAUTH_${oauthMatch[1]}`,
      status: 502,
      message: 'Gagal menukar token akses Google untuk Service Account.',
    };
  }
  const fsGetMatch = msg.match(/^FIRESTORE_GET_FAILED_(\d{3})$/);
  if (fsGetMatch) {
    const httpCode = fsGetMatch[1];
    const detail =
      httpCode === '403'
        ? 'Izin baca database ditolak untuk Service Account (beri peran Cloud Datastore User).'
        : 'Gagal membaca data dari database.';
    return {
      code: `FS_GET_${httpCode}`,
      status: 502,
      message: detail,
    };
  }
  if (msg === 'AUTH_JWKS_UNAVAILABLE' || msg === 'AUTH_JWKS_EMPTY') {
    return {
      code: 'AUTH_JWKS',
      status: 502,
      message: 'Layanan verifikasi login sedang tidak dapat dijangkau.',
    };
  }
  if (msg === 'INVALID_MAYAR_BASE_URL') {
    return {
      code: 'MAYAR_URL_INVALID',
      status: 500,
      message: 'Konfigurasi alamat API Mayar tidak valid.',
    };
  }
  return {
    code: 'INTERNAL_ERROR',
    status: 500,
    message: 'Terjadi kendala saat memproses permintaan.',
  };
}

function resolveAppOrigin(request: Request, env: Env): string {
  const candidate = (env.APP_ORIGIN ?? '').trim().replace(/\/+$/, '');
  if (candidate.startsWith('https://') || candidate.startsWith('http://')) {
    return candidate;
  }
  return new URL(request.url).origin;
}

function resolveMayarBaseUrl(env: Env): string {
  const raw = (env.MAYAR_BASE_URL ?? 'https://api.mayar.io/hl/v2').trim().replace(/\/+$/, '');
  if (!raw.startsWith('https://api.mayar.io/') && !raw.startsWith('https://api.mayar.id/')) {
    throw new Error('INVALID_MAYAR_BASE_URL');
  }
  return raw;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractVerifiedInvoiceAmount(verified: Record<string, unknown>): number {
  const directAmount = Number(verified.amount ?? verified.total ?? verified.grandTotal ?? NaN);
  if (Number.isFinite(directAmount) && directAmount > 0) {
    return Math.round(directAmount);
  }
  if (Array.isArray(verified.items)) {
    const sum = verified.items.reduce((acc: number, item: unknown) => {
      if (!item || typeof item !== 'object') return acc;
      const row = item as {quantity?: unknown; rate?: unknown};
      const qty = Number(row.quantity ?? 0);
      const rate = Number(row.rate ?? 0);
      if (!Number.isFinite(qty) || !Number.isFinite(rate)) return acc;
      return acc + qty * rate;
    }, 0);
    return Math.round(sum);
  }
  return 0;
}

function computeNextBusinessExpiryIso(
  existingExpiryIso: string | null,
  paidAtMs: number,
  durationDays = 365,
): string {
  const existingMs = existingExpiryIso ? Date.parse(existingExpiryIso) : 0;
  const baseMs = Number.isFinite(existingMs) && existingMs > paidAtMs ? existingMs : paidAtMs;
  return new Date(baseMs + durationDays * ONE_DAY_MS).toISOString();
}

function generateOrderId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `MN-${hex.toUpperCase()}`;
}

function isFirebaseAuthProxyPath(pathname: string): boolean {
  return pathname.startsWith('/__/auth/') || pathname === '/__/firebase/init.json';
}

async function proxyFirebaseAuth(request: Request, url: URL, projectId: string): Promise<Response> {
  if (!/^[a-z0-9-]+$/.test(projectId)) {
    return new Response('Konfigurasi proyek tidak valid.', {status: 500});
  }

  const upstreamOrigin = `https://${projectId}.firebaseapp.com`;
  const upstreamUrl = `${upstreamOrigin}${url.pathname}${url.search}`;

  const forwardHeaders = new Headers();
  const allowedRequestHeaders = [
    'accept',
    'accept-language',
    'content-type',
    'cookie',
    'origin',
    'referer',
    'user-agent',
  ];
  for (const name of allowedRequestHeaders) {
    const value = request.headers.get(name);
    if (value) {
      forwardHeaders.set(name, value);
    }
  }

  const method = request.method.toUpperCase();
  const canHaveBody = method !== 'GET' && method !== 'HEAD';

  const upstreamResponse = await fetch(upstreamUrl, {
    method,
    headers: forwardHeaders,
    body: canHaveBody ? request.body : undefined,
    redirect: 'manual',
  });

  const responseHeaders = new Headers(upstreamResponse.headers);
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');
  responseHeaders.delete('transfer-encoding');
  responseHeaders.delete('connection');

  const location = responseHeaders.get('location');
  if (location && location.startsWith(upstreamOrigin)) {
    responseHeaders.set('location', `${url.origin}${location.slice(upstreamOrigin.length)}`);
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const projectId = env.FIREBASE_PROJECT_ID || 'kasir-esefha';
    const databaseId = env.FIREBASE_DATABASE_ID || '(default)';

    if (isFirebaseAuthProxyPath(url.pathname)) {
      return proxyFirebaseAuth(request, url, projectId);
    }

    if (!url.pathname.startsWith('/api/')) {
      const assetRes = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith('/assets/')) {
        const contentType = (assetRes.headers.get('content-type') ?? '').toLowerCase();
        if (!assetRes.ok || contentType.includes('text/html')) {
          return new Response('Asset not found', {
            status: 404,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }
      }
      return assetRes;
    }

    const cors = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: cors});
    }

    let isVerifiedAdminCaller = false;
    try {
      // 0) GET/HEAD /api/clear-http-cache (hapus HTTP cache browser tanpa menyentuh IndexedDB/localStorage)
      if (
        url.pathname === '/api/clear-http-cache' &&
        (request.method === 'GET' || request.method === 'HEAD')
      ) {
        const cacheHeaders = {
          ...cors,
          'Clear-Site-Data': '"cache"',
        };
        if (request.method === 'HEAD') {
          return new Response(null, {status: 204, headers: cacheHeaders});
        }
        return jsonResponse({ok: true, cleared: 'cache'}, 200, cacheHeaders);
      }

      // 1) POST /api/checkout
      if (url.pathname === '/api/checkout' && request.method === 'POST') {
        if (!env.MAYAR_API_KEY || !env.FIREBASE_SERVICE_ACCOUNT_JSON) {
          return jsonResponse({error: 'Layanan pembayaran belum dikonfigurasi.'}, 503, cors);
        }

        const user = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId);
        const body = (await request.json().catch(() => ({}))) as {plan?: unknown};
        if (
          body.plan !== 'regular' &&
          body.plan !== 'business' &&
          body.plan !== 'regular_monthly' &&
          body.plan !== 'regular_annual' &&
          body.plan !== 'business_monthly' &&
          body.plan !== 'business_annual'
        ) {
          return jsonResponse({error: 'Pilihan paket tidak valid.'}, 400, cors);
        }

        const plan: PlanCode = body.plan;
        const spec = PRICING[plan];
        const orderId = generateOrderId();
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const expiresIso = new Date(nowMs + ONE_DAY_MS).toISOString();
        const appOrigin = resolveAppOrigin(request, env);
        const mayarBaseUrl = resolveMayarBaseUrl(env);

        // Simpan order pending sebelum memanggil Mayar
        const createOrderRes = await fsCommitWrites(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          [
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `orders/${orderId}`),
                fields: {
                  orderId: {stringValue: orderId},
                  uid: {stringValue: user.uid},
                  email: {stringValue: user.email},
                  plan: {stringValue: plan},
                  expectedAmount: {integerValue: String(spec.amount)},
                  status: {stringValue: 'pending'},
                  createdAt: {timestampValue: nowIso},
                  updatedAt: {timestampValue: nowIso},
                  expiresAt: {timestampValue: expiresIso},
                },
              },
              currentDocument: {exists: false},
            },
          ],
        );

        if (!createOrderRes.ok) {
          return jsonResponse({error: 'Gagal membuat pesanan baru.'}, 500, cors);
        }

        // Buat invoice di Mayar API v2
        const mayarRes = await fetch(`${mayarBaseUrl}/invoice/create`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.MAYAR_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: spec.label,
            email: user.email,
            mobile: '0800000000',
            redirectUrl: `${appOrigin}/?checkout_order=${encodeURIComponent(orderId)}`,
            description: `${spec.label} [${orderId}]`,
            expiredAt: expiresIso,
            items: [
              {
                quantity: 1,
                rate: spec.amount,
                description: spec.label,
              },
            ],
            extraData: {
              orderId,
              plan,
              uid: user.uid,
            },
          }),
        });

        if (!mayarRes.ok) {
          await fsCommitWrites(projectId, databaseId, env.FIREBASE_SERVICE_ACCOUNT_JSON, [
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `orders/${orderId}`),
                fields: {
                  status: {stringValue: 'failed'},
                  updatedAt: {timestampValue: new Date().toISOString()},
                },
              },
              updateMask: {fieldPaths: ['status', 'updatedAt']},
            },
          ]);
          return jsonResponse({error: 'Gagal membuat tagihan di Mayar.'}, 502, cors);
        }

        const mayarPayload = (await mayarRes.json()) as {
          data?: {
            id?: unknown;
            transactionId?: unknown;
            link?: unknown;
          };
        };
        const paymentUrl = typeof mayarPayload.data?.link === 'string' ? mayarPayload.data.link : '';
        const mayarInvoiceId =
          typeof mayarPayload.data?.id === 'string' ? mayarPayload.data.id.trim() : '';
        const mayarTransactionId =
          typeof mayarPayload.data?.transactionId === 'string'
            ? mayarPayload.data.transactionId.trim()
            : '';

        if (!paymentUrl || !isValidHttpUrl(paymentUrl) || !mayarInvoiceId) {
          return jsonResponse({error: 'Respons tautan pembayaran Mayar tidak lengkap.'}, 502, cors);
        }

        await fsCommitWrites(projectId, databaseId, env.FIREBASE_SERVICE_ACCOUNT_JSON, [
          {
            update: {
              name: buildFirestoreDocPath(projectId, databaseId, `orders/${orderId}`),
              fields: {
                mayarInvoiceId: {stringValue: mayarInvoiceId},
                mayarTransactionId: {stringValue: mayarTransactionId},
                paymentUrl: {stringValue: paymentUrl},
                updatedAt: {timestampValue: new Date().toISOString()},
              },
            },
            updateMask: {
              fieldPaths: ['mayarInvoiceId', 'mayarTransactionId', 'paymentUrl', 'updatedAt'],
            },
          },
        ]);

        return jsonResponse({orderId, paymentUrl, status: 'pending'}, 200, cors);
      }

      // 2) POST /api/webhook/mayar
      if (url.pathname === '/api/webhook/mayar' && request.method === 'POST') {
        if (!env.MAYAR_WEBHOOK_TOKEN || !env.MAYAR_API_KEY || !env.FIREBASE_SERVICE_ACCOUNT_JSON) {
          return jsonResponse({error: 'Webhook belum dikonfigurasi.'}, 503, cors);
        }

        const providedToken =
          request.headers.get('x-callback-token') ??
          request.headers.get('x-mayar-token') ??
          url.searchParams.get('token') ??
          '';
        if (!providedToken || !constantTimeEqual(providedToken, env.MAYAR_WEBHOOK_TOKEN)) {
          return jsonResponse({error: 'Unauthorized'}, 401, cors);
        }

        // Baca raw body sebelum parsing JSON
        const rawBody = await request.text();
        let payload: {
          event?: unknown;
          data?: {
            id?: unknown;
            transactionId?: unknown;
            description?: unknown;
            productDescription?: unknown;
            extraData?: {orderId?: unknown};
          };
        };
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return jsonResponse({error: 'Invalid JSON payload'}, 400, cors);
        }

        const eventName = typeof payload.event === 'string' ? payload.event : '';
        if (eventName && eventName !== 'payment.received') {
          return jsonResponse({received: true, ignored: eventName}, 200, cors);
        }

        const data = payload.data ?? {};
        const rawTxId =
          typeof data.transactionId === 'string' && data.transactionId.trim()
            ? data.transactionId.trim()
            : typeof data.id === 'string'
              ? data.id.trim()
              : '';
        const safeTxId = sanitizeSafeId(rawTxId);
        if (!safeTxId) {
          return jsonResponse({error: 'Missing valid transaction id'}, 400, cors);
        }

        const extraOrderId =
          typeof data.extraData?.orderId === 'string' ? data.extraData.orderId.trim() : '';
        const descriptionText = `${typeof data.description === 'string' ? data.description : ''} ${
          typeof data.productDescription === 'string' ? data.productDescription : ''
        }`;
        const regexOrderMatch = descriptionText.match(/MN-[A-F0-9]{16}/);
        const orderId = ORDER_ID_REGEX.test(extraOrderId)
          ? extraOrderId
          : regexOrderMatch
            ? regexOrderMatch[0]
            : '';

        if (!orderId) {
          return jsonResponse({error: 'Order reference missing'}, 400, cors);
        }

        const eventId = `mayar_${safeTxId}`;
        const existingEvent = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `payment_events/${eventId}`,
        );
        if (existingEvent) {
          return jsonResponse({received: true, duplicate: true}, 200, cors);
        }

        const orderDoc = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `orders/${orderId}`,
        );
        if (!orderDoc) {
          return jsonResponse({error: 'Order not found'}, 404, cors);
        }
        if (readFsString(orderDoc, 'status') === 'paid') {
          return jsonResponse({received: true, duplicate: true}, 200, cors);
        }

        const mayarInvoiceId = readFsString(orderDoc, 'mayarInvoiceId') ?? '';
        if (!mayarInvoiceId) {
          return jsonResponse({error: 'Invoice reference missing'}, 400, cors);
        }

        // Rekonsiliasi otoritatif langsung ke Mayar API v2
        const mayarBaseUrl = resolveMayarBaseUrl(env);
        const verifyRes = await fetch(
          `${mayarBaseUrl}/invoice/${encodeURIComponent(mayarInvoiceId)}`,
          {
            headers: {Authorization: `Bearer ${env.MAYAR_API_KEY}`},
          },
        );
        if (!verifyRes.ok) {
          return jsonResponse({error: 'Mayar verification unavailable'}, 502, cors);
        }

        const verifiedPayload = (await verifyRes.json()) as {data?: Record<string, unknown>};
        const verifiedData = verifiedPayload.data ?? {};
        const verifiedStatus = String(verifiedData.status ?? '').toLowerCase();
        if (!['paid', 'settled', 'success'].includes(verifiedStatus)) {
          return jsonResponse({received: true, status: verifiedStatus || 'unpaid'}, 200, cors);
        }

        const verifiedAmount = extractVerifiedInvoiceAmount(verifiedData);
        const expectedAmount = readFsNumber(orderDoc, 'expectedAmount') ?? -1;
        const plan = readFsString(orderDoc, 'plan') as PlanCode | null;
        const uid = sanitizeSafeId(readFsString(orderDoc, 'uid') ?? '');
        const spec = plan && Object.prototype.hasOwnProperty.call(PRICING, plan) ? PRICING[plan] : null;

        if (!spec || !uid || verifiedAmount !== expectedAmount || verifiedAmount !== spec.amount) {
          return jsonResponse({error: 'Amount or plan mismatch'}, 400, cors);
        }

        const userDoc = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `users/${uid}`,
        );
        if (!userDoc) {
          return jsonResponse({error: 'User record not found'}, 404, cors);
        }

        const nowMs = Date.now();
        const paidAtIso = new Date(nowMs).toISOString();
        const isRegularPlan = spec.tier === 'reguler';
        const existingExpiryIso = readFsTimestamp(
          userDoc,
          isRegularPlan ? 'regular_expires_at' : 'business_expires_at',
        );
        const nextExpiryIso = computeNextBusinessExpiryIso(
          existingExpiryIso,
          nowMs,
          spec.durationDays ?? 365,
        );

        // Commit atomik: kunci idempotensi (exists: false), tandai order lunas, update entitlement
        const commitRes = await fsCommitWrites(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          [
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `payment_events/${eventId}`),
                fields: {
                  orderId: {stringValue: orderId},
                  mayarInvoiceId: {stringValue: mayarInvoiceId},
                  mayarTxId: {stringValue: safeTxId},
                  amount: {integerValue: String(verifiedAmount)},
                  receivedAt: {timestampValue: paidAtIso},
                },
              },
              currentDocument: {exists: false},
            },
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `orders/${orderId}`),
                fields: {
                  status: {stringValue: 'paid'},
                  paidAt: {timestampValue: paidAtIso},
                  mayarTransactionId: {stringValue: safeTxId},
                  updatedAt: {timestampValue: paidAtIso},
                },
              },
              updateMask: {
                fieldPaths: ['status', 'paidAt', 'mayarTransactionId', 'updatedAt'],
              },
            },
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `users/${uid}`),
                fields: {
                  account_tier: {stringValue: spec.tier},
                  is_lifetime_licensed: {booleanValue: false},
                  regular_expires_at: isRegularPlan
                    ? {timestampValue: nextExpiryIso}
                    : {nullValue: null},
                  business_expires_at: isRegularPlan
                    ? {nullValue: null}
                    : {timestampValue: nextExpiryIso},
                  plan_code: {stringValue: plan},
                  paid_at: {timestampValue: paidAtIso},
                  last_order_id: {stringValue: orderId},
                  license_source: {stringValue: 'mayar'},
                  updatedAt: {timestampValue: paidAtIso},
                },
              },
              updateMask: {
                fieldPaths: [
                  'account_tier',
                  'is_lifetime_licensed',
                  'regular_expires_at',
                  'business_expires_at',
                  'plan_code',
                  'paid_at',
                  'last_order_id',
                  'license_source',
                  'updatedAt',
                ],
              },
            },
          ],
        );

        if (commitRes.status === 409 || commitRes.status === 400) {
          return jsonResponse({received: true, duplicate: true}, 200, cors);
        }
        if (!commitRes.ok) {
          return jsonResponse({error: 'Failed to activate entitlement'}, 500, cors);
        }
        return jsonResponse({received: true, activated: true, orderId}, 200, cors);
      }

      // 3) GET /api/status?orderId=...
      if (url.pathname === '/api/status' && request.method === 'GET') {
        if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
          return jsonResponse({error: 'Layanan status belum dikonfigurasi.'}, 503, cors);
        }

        const user = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId);
        const rawOrderId = (url.searchParams.get('orderId') ?? '').trim();
        let order: Record<string, unknown> | null = null;

        if (rawOrderId) {
          if (!ORDER_ID_REGEX.test(rawOrderId)) {
            return jsonResponse({error: 'Kode pesanan tidak valid.'}, 400, cors);
          }
          const orderDoc = await fsGetDoc(
            projectId,
            databaseId,
            env.FIREBASE_SERVICE_ACCOUNT_JSON,
            `orders/${rawOrderId}`,
          );
          if (!orderDoc || readFsString(orderDoc, 'uid') !== user.uid) {
            return jsonResponse({error: 'Pesanan tidak ditemukan.'}, 404, cors);
          }
          order = {
            orderId: rawOrderId,
            plan: readFsString(orderDoc, 'plan'),
            status: readFsString(orderDoc, 'status'),
            paidAt: readFsTimestamp(orderDoc, 'paidAt'),
            expiresAt: readFsTimestamp(orderDoc, 'expiresAt'),
          };
        }

        const userDoc = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `users/${user.uid}`,
        );

        return jsonResponse(
          {
            order,
            entitlement: {
              account_tier: readFsString(userDoc, 'account_tier') ?? 'gratis',
              is_lifetime_licensed: readFsBoolean(userDoc, 'is_lifetime_licensed'),
              regular_expires_at: readFsTimestamp(userDoc, 'regular_expires_at'),
              business_expires_at: readFsTimestamp(userDoc, 'business_expires_at'),
              plan_code: readFsString(userDoc, 'plan_code'),
              paid_at: readFsTimestamp(userDoc, 'paid_at'),
              last_order_id: readFsString(userDoc, 'last_order_id'),
            },
          },
          200,
          cors,
        );
      }

      // 4) POST /api/admin/entitlement (aktivasi manual terproteksi untuk AdminPage)
      if (url.pathname === '/api/admin/entitlement' && request.method === 'POST') {
        if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
          console.error('Worker API error:', 'SA_MISSING');
          return jsonResponse({error: 'Terjadi kendala saat memproses permintaan.'}, 503, cors);
        }

        const caller = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId);
        const adminDoc = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `admins/${caller.uid}`,
        );
        if (!adminDoc) {
          return jsonResponse({error: 'Akses admin ditolak.'}, 403, cors);
        }
        isVerifiedAdminCaller = true;

        const body = (await request.json().catch(() => ({}))) as {
          targetUid?: unknown;
          action?: unknown;
        };
        const targetUid = typeof body.targetUid === 'string' ? sanitizeSafeId(body.targetUid) : null;
        if (
          !targetUid ||
          (body.action !== 'set_regular' &&
            body.action !== 'activate_regular' &&
            body.action !== 'activate_business' &&
            body.action !== 'revoke_trial' &&
            body.action !== 'revoke_free')
        ) {
          return jsonResponse({error: 'Parameter admin tidak valid.'}, 400, cors);
        }

        const targetDoc = await fsGetDoc(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          `users/${targetUid}`,
        );
        if (!targetDoc) {
          return jsonResponse({error: 'Akun target tidak ditemukan.'}, 404, cors);
        }

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        let nextTier = 'gratis';
        const nextLicensed = false;
        let nextRegularExpiryIso: string | null = null;
        let nextBusinessExpiryIso: string | null = null;
        let nextPlanCode: string | null = null;

        if (body.action === 'set_regular' || body.action === 'activate_regular') {
          nextTier = 'reguler';
          nextPlanCode = 'regular';
          const prevExpiryIso =
            readFsString(targetDoc, 'account_tier') === 'reguler'
              ? readFsTimestamp(targetDoc, 'regular_expires_at')
              : null;
          nextRegularExpiryIso = computeNextBusinessExpiryIso(prevExpiryIso, nowMs);
        } else if (body.action === 'activate_business') {
          nextTier = 'bisnis';
          nextPlanCode = 'business';
          const prevExpiryIso =
            readFsString(targetDoc, 'account_tier') === 'bisnis'
              ? readFsTimestamp(targetDoc, 'business_expires_at')
              : null;
          nextBusinessExpiryIso = computeNextBusinessExpiryIso(prevExpiryIso, nowMs);
        }

        const isRevoke = body.action === 'revoke_trial' || body.action === 'revoke_free';
        const commitRes = await fsCommitWrites(
          projectId,
          databaseId,
          env.FIREBASE_SERVICE_ACCOUNT_JSON,
          [
            {
              update: {
                name: buildFirestoreDocPath(projectId, databaseId, `users/${targetUid}`),
                fields: {
                  account_tier: {stringValue: nextTier},
                  is_lifetime_licensed: {booleanValue: nextLicensed},
                  regular_expires_at: nextRegularExpiryIso
                    ? {timestampValue: nextRegularExpiryIso}
                    : {nullValue: null},
                  business_expires_at: nextBusinessExpiryIso
                    ? {timestampValue: nextBusinessExpiryIso}
                    : {nullValue: null},
                  plan_code: nextPlanCode ? {stringValue: nextPlanCode} : {nullValue: null},
                  license_source: {stringValue: isRevoke ? 'revoked' : 'admin'},
                  updatedAt: {timestampValue: nowIso},
                },
              },
              updateMask: {
                fieldPaths: [
                  'account_tier',
                  'is_lifetime_licensed',
                  'regular_expires_at',
                  'business_expires_at',
                  'plan_code',
                  'license_source',
                  'updatedAt',
                ],
              },
            },
          ],
        );

        if (!commitRes.ok) {
          const fsStatus = await readFirestoreErrorStatus(commitRes);
          console.error('Admin entitlement commit failed:', commitRes.status, fsStatus);
          const message =
            commitRes.status === 403
              ? 'Service Account belum punya izin menulis database (beri peran Cloud Datastore User).'
              : 'Gagal menyimpan perubahan paket ke database.';
          return jsonResponse({error: message, code: `FS_COMMIT_${commitRes.status}`}, 500, cors);
        }

        return jsonResponse(
          {
            ok: true,
            account_tier: nextTier,
            is_lifetime_licensed: nextLicensed,
            regular_expires_at: nextRegularExpiryIso,
            business_expires_at: nextBusinessExpiryIso,
          },
          200,
          cors,
        );
      }

      return jsonResponse({error: 'Endpoint tidak ditemukan.'}, 404, cors);
    } catch (error) {
      if (error instanceof AuthVerificationError) {
        return jsonResponse({error: 'Sesi tidak valid atau sudah kedaluwarsa.'}, 401, cors);
      }
      const classified = classifyWorkerError(error);
      console.error('Worker API error:', classified.code);
      if (!isVerifiedAdminCaller) {
        return jsonResponse(
          {error: 'Terjadi kendala saat memproses permintaan.'},
          500,
          cors,
        );
      }
      return jsonResponse({error: classified.message, code: classified.code}, classified.status, cors);
    }
  },
};
