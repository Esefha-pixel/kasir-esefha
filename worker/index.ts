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

type PlanCode = 'regular' | 'business';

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
    durationDays: null,
    label: 'MejaNota Akun Reguler',
  },
  business: {
    amount: 349000,
    tier: 'bisnis',
    durationDays: 365,
    label: 'MejaNota Akun Bisnis (1 Tahun)',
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

function computeNextBusinessExpiryIso(existingExpiryIso: string | null, paidAtMs: number): string {
  const existingMs = existingExpiryIso ? Date.parse(existingExpiryIso) : 0;
  const baseMs = Number.isFinite(existingMs) && existingMs > paidAtMs ? existingMs : paidAtMs;
  return new Date(baseMs + 365 * ONE_DAY_MS).toISOString();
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
      return env.ASSETS.fetch(request);
    }

    const cors = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: cors});
    }

    try {
      // 1) POST /api/checkout
      if (url.pathname === '/api/checkout' && request.method === 'POST') {
        if (!env.MAYAR_API_KEY || !env.FIREBASE_SERVICE_ACCOUNT_JSON) {
          return jsonResponse({error: 'Layanan pembayaran belum dikonfigurasi.'}, 503, cors);
        }

        const user = await verifyFirebaseIdToken(request.headers.get('Authorization'), projectId);
        const body = (await request.json().catch(() => ({}))) as {plan?: unknown};
        if (body.plan !== 'regular' && body.plan !== 'business') {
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
        const spec = plan && (plan === 'regular' || plan === 'business') ? PRICING[plan] : null;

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
        const existingExpiryIso = readFsTimestamp(userDoc, 'business_expires_at');
        const nextExpiryField =
          spec.durationDays === null
            ? {nullValue: null}
            : {timestampValue: computeNextBusinessExpiryIso(existingExpiryIso, nowMs)};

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
                  is_lifetime_licensed: {booleanValue: true},
                  business_expires_at: nextExpiryField,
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
              account_tier: readFsString(userDoc, 'account_tier') ?? 'trial',
              is_lifetime_licensed: readFsBoolean(userDoc, 'is_lifetime_licensed'),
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
          return jsonResponse({error: 'Backend admin belum dikonfigurasi.'}, 503, cors);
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

        const body = (await request.json().catch(() => ({}))) as {
          targetUid?: unknown;
          action?: unknown;
        };
        const targetUid = typeof body.targetUid === 'string' ? sanitizeSafeId(body.targetUid) : null;
        if (
          !targetUid ||
          (body.action !== 'set_regular' &&
            body.action !== 'activate_business' &&
            body.action !== 'revoke_trial')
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
        let nextTier = 'trial';
        let nextLicensed = false;
        let nextExpiryIso: string | null = null;
        let nextPlanCode: string | null = null;

        if (body.action === 'set_regular') {
          nextTier = 'reguler';
          nextLicensed = true;
          nextExpiryIso = null;
          nextPlanCode = 'regular';
        } else if (body.action === 'activate_business') {
          nextTier = 'bisnis';
          nextLicensed = true;
          nextPlanCode = 'business';
          const prevExpiryIso =
            readFsString(targetDoc, 'account_tier') === 'bisnis'
              ? readFsTimestamp(targetDoc, 'business_expires_at')
              : null;
          nextExpiryIso = computeNextBusinessExpiryIso(prevExpiryIso, nowMs);
        }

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
                  business_expires_at: nextExpiryIso
                    ? {timestampValue: nextExpiryIso}
                    : {nullValue: null},
                  plan_code: nextPlanCode ? {stringValue: nextPlanCode} : {nullValue: null},
                  license_source: {stringValue: body.action === 'revoke_trial' ? 'revoked' : 'admin'},
                  updatedAt: {timestampValue: nowIso},
                },
              },
              updateMask: {
                fieldPaths: [
                  'account_tier',
                  'is_lifetime_licensed',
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
          return jsonResponse({error: 'Gagal memperbarui entitlement.'}, 500, cors);
        }

        return jsonResponse(
          {
            ok: true,
            account_tier: nextTier,
            is_lifetime_licensed: nextLicensed,
            business_expires_at: nextExpiryIso,
          },
          200,
          cors,
        );
      }

      return jsonResponse({error: 'Endpoint tidak ditemukan.'}, 404, cors);
    } catch (error) {
      if (error instanceof AuthVerificationError) {
        return jsonResponse({error: error.message}, 401, cors);
      }
      console.error('Worker API error:', error instanceof Error ? error.message : 'unknown');
      return jsonResponse({error: 'Terjadi kendala saat memproses permintaan.'}, 500, cors);
    }
  },
};
