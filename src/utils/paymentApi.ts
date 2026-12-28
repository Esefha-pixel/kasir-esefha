import {auth} from '../firebase';

export type CheckoutPlanCode =
  | 'regular'
  | 'business'
  | 'regular_monthly'
  | 'regular_annual'
  | 'business_monthly'
  | 'business_annual';

export interface CheckoutResponse {
  orderId: string;
  paymentUrl: string;
  status: 'pending';
}

export interface PaymentStatusResponse {
  order: {
    orderId: string;
    plan: CheckoutPlanCode | null;
    status: 'pending' | 'paid' | 'failed' | string | null;
    paidAt: string | null;
    expiresAt: string | null;
  } | null;
  entitlement: {
    account_tier: 'gratis' | 'reguler' | 'bisnis' | string;
    is_lifetime_licensed: boolean;
    regular_expires_at: string | null;
    business_expires_at: string | null;
    plan_code: string | null;
    paid_at: string | null;
    last_order_id: string | null;
  };
}

export type AdminEntitlementAction =
  | 'set_regular'
  | 'activate_regular'
  | 'activate_business'
  | 'revoke_trial'
  | 'revoke_free';

const PENDING_ORDER_KEY = 'kasir_esefha_pending_order_v1';
const ORDER_ID_REGEX = /^MN-[A-F0-9]{16}$/;

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadPendingOrderId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_ORDER_KEY);
    return raw && ORDER_ID_REGEX.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function savePendingOrderId(orderId: string): void {
  if (typeof window === 'undefined' || !ORDER_ID_REGEX.test(orderId)) return;
  try {
    window.localStorage.setItem(PENDING_ORDER_KEY, orderId);
  } catch {
    // ignore storage errors
  }
}

export function clearPendingOrderId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_ORDER_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Membaca parameter ?checkout_order=... dari URL kembalian Mayar
 * hanya sebagai petunjuk untuk mengecek status ke server (TIDAK pernah mengaktifkan paket).
 */
export function consumeCheckoutOrderFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get('checkout_order')?.trim() ?? '';
    if (!raw || !ORDER_ID_REGEX.test(raw)) return null;
    savePendingOrderId(raw);
    url.searchParams.delete('checkout_order');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    return raw;
  } catch {
    return null;
  }
}

async function getVerifiedIdToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan masuk dengan akun Google Owner terlebih dahulu.');
  }
  if (!user.emailVerified) {
    throw new Error('Email akun Google belum terverifikasi.');
  }
  return user.getIdToken(forceRefresh);
}

const SAFE_ERROR_CODE_REGEX = /^[A-Z0-9_]{2,40}$/;

function isHtmlResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  return ct.includes('text/html');
}

async function readApiError(res: Response, fallback: string): Promise<string> {
  if (isHtmlResponse(res)) {
    return `${fallback} Pastikan Anda mengakses https://mejanota.web.id (bukan halaman preview). [API_ENDPOINT_MISSING]`;
  }
  try {
    const data = (await res.json()) as {error?: unknown; code?: unknown};
    const msg = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : fallback;
    const code =
      typeof data.code === 'string' && SAFE_ERROR_CODE_REGEX.test(data.code.trim())
        ? data.code.trim()
        : '';
    return code ? `${msg} [${code}]` : msg;
  } catch {
    return res.status ? `${fallback} [HTTP_${res.status}]` : fallback;
  }
}

async function parseJsonResponse<T>(res: Response, fallback: string): Promise<T> {
  if (isHtmlResponse(res)) {
    throw new Error(
      `${fallback} Endpoint API tidak aktif di alamat ini. Pastikan Anda membuka https://mejanota.web.id (bukan halaman preview). [API_ENDPOINT_MISSING]`,
    );
  }
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  if (!ct.includes('application/json')) {
    throw new Error(`${fallback} Respons server bukan JSON. [INVALID_CONTENT_TYPE]`);
  }
  return (await res.json()) as T;
}

export async function createMayarCheckout(plan: CheckoutPlanCode): Promise<CheckoutResponse> {
  const token = await getVerifiedIdToken(false);
  const res = await fetch('/api/checkout', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({plan}),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Gagal memulai pembayaran otomatis.'));
  }
  const data = await parseJsonResponse<Partial<CheckoutResponse>>(
    res,
    'Respons pembayaran dari server tidak valid.',
  );
  if (
    typeof data.orderId !== 'string' ||
    !ORDER_ID_REGEX.test(data.orderId) ||
    typeof data.paymentUrl !== 'string' ||
    !isSafeHttpUrl(data.paymentUrl)
  ) {
    throw new Error('Respons pembayaran dari server tidak lengkap.');
  }
  savePendingOrderId(data.orderId);
  return {orderId: data.orderId, paymentUrl: data.paymentUrl, status: 'pending'};
}

export async function checkMayarPaymentStatus(
  orderId?: string | null,
  forceRefreshToken = true,
): Promise<PaymentStatusResponse> {
  const token = await getVerifiedIdToken(forceRefreshToken);
  const qs =
    orderId && ORDER_ID_REGEX.test(orderId)
      ? `?orderId=${encodeURIComponent(orderId)}`
      : '';
  const res = await fetch(`/api/status${qs}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Gagal memeriksa status pembayaran.'));
  }
  return parseJsonResponse<PaymentStatusResponse>(
    res,
    'Respons status pembayaran tidak valid.',
  );
}

export async function updateEntitlementAsAdmin(
  targetUid: string,
  action: AdminEntitlementAction,
): Promise<{
  account_tier: string;
  is_lifetime_licensed: boolean;
  regular_expires_at: string | null;
  business_expires_at: string | null;
}> {
  const sendRequest = async (forceRefresh: boolean): Promise<Response> => {
    const token = await getVerifiedIdToken(forceRefresh);
    return fetch('/api/admin/entitlement', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({targetUid, action}),
    });
  };

  let res = await sendRequest(false);
  if (res.status === 401) {
    res = await sendRequest(true);
  }
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Gagal memperbarui status lisensi pelanggan.'));
  }
  return parseJsonResponse<{
    account_tier: string;
    is_lifetime_licensed: boolean;
    regular_expires_at: string | null;
    business_expires_at: string | null;
  }>(res, 'Gagal membaca respons pembaruan lisensi.');
}
