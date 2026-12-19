import {auth} from '../firebase';

export type CheckoutPlanCode = 'regular' | 'business';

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
    account_tier: 'trial' | 'reguler' | 'bisnis' | string;
    is_lifetime_licensed: boolean;
    business_expires_at: string | null;
    plan_code: string | null;
    paid_at: string | null;
    last_order_id: string | null;
  };
}

export type AdminEntitlementAction = 'set_regular' | 'activate_business' | 'revoke_trial';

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

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as {error?: unknown};
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error.trim();
    }
  } catch {
    // ignore parse failure
  }
  return fallback;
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
  const data = (await res.json()) as Partial<CheckoutResponse>;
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
  return (await res.json()) as PaymentStatusResponse;
}

export async function updateEntitlementAsAdmin(
  targetUid: string,
  action: AdminEntitlementAction,
): Promise<{
  account_tier: string;
  is_lifetime_licensed: boolean;
  business_expires_at: string | null;
}> {
  const token = await getVerifiedIdToken(false);
  const res = await fetch('/api/admin/entitlement', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({targetUid, action}),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Gagal memperbarui status lisensi pelanggan.'));
  }
  return (await res.json()) as {
    account_tier: string;
    is_lifetime_licensed: boolean;
    business_expires_at: string | null;
  };
}
