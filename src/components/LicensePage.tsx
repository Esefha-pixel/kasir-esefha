import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  BillingCycle,
  buildWhatsAppOrderUrl,
  getKodeAkun,
  MAYAR_CHECKOUT_ENABLED,
  PAKET_DASAR,
  PAKET_GRATIS,
  PAKET_TAHUNAN,
} from '../config/lisensi';
import {getTrialDaysRemaining, getTrialStatus} from '../db/firebaseSync';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {formatDateTimeId} from '../utils/format';
import {
  checkMayarPaymentStatus,
  clearPendingOrderId,
  createMayarCheckout,
  loadPendingOrderId,
  type CheckoutPlanCode,
} from '../utils/paymentApi';

interface LicensePageProps {
  namaUsaha: string;
  userUid: string | null | undefined;
  isLoggedIn: boolean;
  isDeveloper?: boolean;
  onRefreshEntitlement?: () => Promise<void>;
  onBack: () => void;
}

export const LicensePage: React.FC<LicensePageProps> = ({
  namaUsaha,
  userUid,
  isLoggedIn,
  isDeveloper: isDeveloperProp = false,
  onRefreshEntitlement,
  onBack,
}) => {
  const isOnline = useOnlineStatus();
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(() => loadPendingOrderId());
  const [checkoutLoadingPlan, setCheckoutLoadingPlan] = useState<CheckoutPlanCode | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [, setStatusRefreshTick] = useState(0);

  const trialStatus = getTrialStatus();
  const trialDays = getTrialDaysRemaining();

  const isDeveloper = isDeveloperProp || trialStatus.isDeveloper;
  const isBusinessActive = !isDeveloper && trialStatus.isBusinessActive;
  const isRegularActive = !isDeveloper && trialStatus.isRegularActive;
  const isBusinessExpired = !isDeveloper && trialStatus.expiredFromTier === 'bisnis';
  const isRegularExpired = !isDeveloper && trialStatus.expiredFromTier === 'reguler';
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('tahunan');
  const kodeAkun = getKodeAkun(userUid);

  const waUrlDasar = buildWhatsAppOrderUrl('dasar', namaUsaha, userUid, billingCycle);
  const waUrlTahunan = buildWhatsAppOrderUrl('tahunan', namaUsaha, userUid, billingCycle);

  const canUseMayarApi = MAYAR_CHECKOUT_ENABLED;
  const showPendingOrderPanel = Boolean(pendingOrderId) && isLoggedIn && canUseMayarApi;

  const handleStartCheckout = async (plan: CheckoutPlanCode) => {
    if (!canUseMayarApi) return;
    if (!isLoggedIn) {
      setPaymentNotice({
        type: 'warn',
        text: 'Masuk dengan akun Google Owner terlebih dahulu sebelum membayar.',
      });
      return;
    }
    if (!isOnline || checkoutLoadingPlan) return;
    setCheckoutLoadingPlan(plan);
    setPaymentNotice(null);
    try {
      const res = await createMayarCheckout(plan);
      setPendingOrderId(res.orderId);
      window.location.assign(res.paymentUrl);
    } catch (err) {
      setPaymentNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memulai pembayaran otomatis. Kamu bisa coba lagi atau pesan manual lewat WhatsApp.',
      });
      setCheckoutLoadingPlan(null);
    }
  };

  const handleRefreshLicenseStatus = async () => {
    if (!isLoggedIn || !isOnline || isCheckingStatus) return;
    setIsCheckingStatus(true);
    setPaymentNotice(null);
    try {
      if (!canUseMayarApi) {
        if (onRefreshEntitlement) {
          await onRefreshEntitlement();
        }
        setStatusRefreshTick((n) => n + 1);
        const updated = getTrialStatus();
        setPaymentNotice({
          type: 'ok',
          text: updated.isBusinessActive
            ? 'Status Akun Bisnis aktif berhasil diperbarui dari cloud.'
            : updated.isRegularActive
              ? 'Status Akun Reguler aktif berhasil diperbarui dari cloud.'
              : 'Status Akun Gratis berhasil diperbarui.',
        });
        return;
      }

      const res = await checkMayarPaymentStatus(pendingOrderId, true);
      if (onRefreshEntitlement) {
        await onRefreshEntitlement();
      }
      setStatusRefreshTick((n) => n + 1);

      const orderStatus = res.order?.status ?? null;
      const tier = res.entitlement.account_tier;

      if (orderStatus === 'paid' || tier === 'bisnis' || tier === 'reguler') {
        if (orderStatus === 'paid' || !pendingOrderId) {
          clearPendingOrderId();
          setPendingOrderId(null);
        }
        setPaymentNotice({
          type: 'ok',
          text:
            tier === 'bisnis'
              ? 'Pembayaran terverifikasi. Akun Bisnis aktif dan akses Web/Desktop serta cloud siap digunakan.'
              : tier === 'reguler'
                ? 'Pembayaran terverifikasi. Akun Reguler aktif dengan sinkronisasi cloud dan 1 akun staff.'
                : 'Pembayaran sudah diterima dan status akun telah diperbarui dari server.',
        });
      } else if (orderStatus === 'failed') {
        clearPendingOrderId();
        setPendingOrderId(null);
        setPaymentNotice({
          type: 'error',
          text: 'Tagihan sebelumnya gagal atau kedaluwarsa. Silakan buat pembayaran baru.',
        });
      } else {
        setPaymentNotice({
          type: 'warn',
          text: 'Pembayaran masih menunggu konfirmasi server. Tunggu beberapa saat lalu tekan Cek Status Pembayaran lagi.',
        });
      }
    } catch (err) {
      setPaymentNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memeriksa status akun ke server.',
      });
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleDismissPendingOrder = () => {
    clearPendingOrderId();
    setPendingOrderId(null);
    setPaymentNotice(null);
  };

  const statusLabel = isDeveloper
    ? 'Developer (Akses penuh semua fitur)'
    : isBusinessActive
      ? `Akun Bisnis aktif (sisa ${Math.max(0, trialDays)} hari)`
      : isRegularActive
        ? `Akun Reguler aktif (sisa ${Math.max(0, trialDays)} hari)`
        : isBusinessExpired
          ? 'Akun Bisnis habis — kini menggunakan Akun Gratis'
          : isRegularExpired
            ? 'Akun Reguler habis — kini menggunakan Akun Gratis'
            : 'Akun Gratis aktif (1 HP · Anti-Macet · Selamanya*)';

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali ke Pengaturan"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink">Paket &amp; Lisensi</h2>
          <p className="text-xs text-muted">Status akses dan pilihan paket MejaNota.</p>
        </div>
      </div>

      {/* Status Lisensi di Bagian Atas */}
      <section
        aria-label="Status lisensi saat ini"
        className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-[0_1px_3px_rgba(23,43,77,0.04)] ${
          isDeveloper
            ? 'bg-accent-soft border-accent/40 text-accent-soft-fg'
            : isBusinessActive || isRegularActive
              ? 'bg-ok-bg border-ok-line text-ok-fg'
              : isBusinessExpired || isRegularExpired
                ? 'bg-warn-bg border-warn-line text-warn-fg'
                : 'bg-surface border-line text-ink'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isDeveloper || isBusinessActive || isRegularActive ? (
            <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
          ) : (
            <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide font-semibold opacity-80">
              Status Saat Ini
            </p>
            <p className="text-base font-bold leading-snug">{statusLabel}</p>
            {isDeveloper && (
              <p className="text-xs opacity-85 mt-0.5">
                Akun pengembang khusus di luar kategori paket berbayar.
              </p>
            )}
            {isBusinessActive && trialStatus.businessExpiresAt && (
              <p className="text-xs opacity-85 font-kasir-num mt-0.5">
                Berlaku sampai {formatDateTimeId(trialStatus.businessExpiresAt)}
              </p>
            )}
            {isRegularActive && trialStatus.regularExpiresAt && (
              <p className="text-xs opacity-85 font-kasir-num mt-0.5">
                Berlaku sampai {formatDateTimeId(trialStatus.regularExpiresAt)}
              </p>
            )}
            {(isBusinessExpired || isRegularExpired) && (
              <p className="text-xs opacity-90 mt-1 leading-relaxed">
                Database cloud dan akun staff kamu <strong>tidak hilang</strong>, hanya tidak dapat diakses sementara. Perpanjang paket untuk membuka kembali seluruh data cloud dan staff.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          {isLoggedIn && kodeAkun !== '-' && (
            <div className="text-xs font-kasir-num opacity-85">
              <span>Kode akun: </span>
              <strong className="font-mono">{kodeAkun}</strong>
            </div>
          )}
          {isLoggedIn && isOnline && !isDeveloper && (
            <button
              type="button"
              onClick={() => void handleRefreshLicenseStatus()}
              disabled={isCheckingStatus}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-surface border border-line text-ink text-xs font-bold inline-flex items-center gap-1.5 hover:border-ink/50 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isCheckingStatus
                  ? 'Memeriksa...'
                  : canUseMayarApi
                    ? 'Cek Status Pembayaran'
                    : 'Segarkan Status'}
              </span>
            </button>
          )}
        </div>
      </section>

      {!canUseMayarApi && !isDeveloper && (
        <div
          role="status"
          className="rounded-xl bg-surface-subtle border border-line text-ink px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2"
        >
          <MessageCircle className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Pemesanan dan aktivasi paket saat ini dilayani langsung lewat <strong>WhatsApp</strong>{' '}
            (sertakan kode akun di atas agar proses lebih cepat). Pembayaran otomatis akan segera
            tersedia.
          </span>
        </div>
      )}

      {showPendingOrderPanel && (
        <section
          role="status"
          aria-label="Pembayaran menunggu konfirmasi"
          className="rounded-2xl bg-warn-bg border border-warn-line text-warn-fg px-4 py-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <Clock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold">Menunggu Konfirmasi Pembayaran</p>
              <p className="text-xs leading-relaxed opacity-90">
                Kode pesanan: <strong className="font-mono">{pendingOrderId}</strong>. Paket akan
                aktif otomatis setelah server memverifikasi pembayaran dari Mayar.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshLicenseStatus()}
              disabled={!isOnline || isCheckingStatus}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-accent text-accent-fg text-xs font-bold inline-flex items-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${isCheckingStatus ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isCheckingStatus ? 'Memeriksa status...' : 'Cek Status Pembayaran'}</span>
            </button>
            <button
              type="button"
              onClick={handleDismissPendingOrder}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-surface border border-warn-line text-ink text-xs font-semibold hover:border-ink/40 transition-colors cursor-pointer"
            >
              Tutup pengingat
            </button>
          </div>
        </section>
      )}

      {paymentNotice && (
        <div
          role={paymentNotice.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
            paymentNotice.type === 'ok'
              ? 'bg-ok-bg border-ok-line text-ok-fg'
              : paymentNotice.type === 'error'
                ? 'bg-danger-bg border-danger-line text-danger-fg'
                : 'bg-warn-bg border-warn-line text-warn-fg'
          }`}
        >
          {paymentNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{paymentNotice.text}</span>
        </div>
      )}

      {!isOnline && (
        <div
          role="status"
          className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Koneksi internet terputus. Pemesanan dan pengecekan status akun butuh koneksi internet.
          </span>
        </div>
      )}

      {/* Toggle Siklus Pembayaran: Bulanan vs Tahunan */}
      <div className="flex items-center justify-start sm:justify-center">
        <div className="inline-flex p-1 rounded-2xl bg-surface-subtle border border-line shrink-0">
          <button
            type="button"
            onClick={() => setBillingCycle('bulanan')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              billingCycle === 'bulanan'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            Bulanan
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('tahunan')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              billingCycle === 'tahunan'
                ? 'bg-accent text-accent-fg shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <span>Tahunan</span>
            <span
              className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full leading-none ${
                billingCycle === 'tahunan'
                  ? 'bg-white/25 text-accent-fg'
                  : 'bg-ok-bg text-ok-fg'
              }`}
            >
              Hemat s.d 45%
            </span>
          </button>
        </div>
      </div>

      {/* Tiga Kartu Paket */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Kartu 1: Akun Gratis */}
        <section className="rounded-2xl bg-surface border border-line flex flex-col justify-between overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div>
            <div className="px-4 py-3.5 border-b border-line bg-surface-subtle space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_GRATIS.labelAkun}</h3>
                <span className="text-xs font-semibold text-muted">{PAKET_GRATIS.label}</span>
              </div>

              <div className="pt-1 flex items-baseline gap-2 flex-wrap font-kasir-num">
                <span className="text-2xl font-bold text-ink tracking-tight">
                  {PAKET_GRATIS.harga}
                </span>
                <span className="text-xs font-semibold text-muted">selamanya*</span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {PAKET_GRATIS.ringkasanMasaAktif}
              </p>
            </div>

            <div className="p-4">
              <ul className="space-y-2.5 text-sm text-ink">
                {PAKET_GRATIS.fitur.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-ok-fg shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 pt-0">
            <div className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-center">
              {!isBusinessActive && !isRegularActive && !isDeveloper ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-ok-fg shrink-0" aria-hidden="true" />
                  <span className="text-ink">Aktif di akun ini</span>
                </>
              ) : (
                <span>Paket dasar (fallback jika masa aktif habis)</span>
              )}
            </div>
          </div>
        </section>

        {/* Kartu 2: Akun Reguler */}
        <section className="rounded-2xl bg-surface border border-line flex flex-col justify-between overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div>
            <div className="px-4 py-3.5 border-b border-line bg-surface-subtle space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_DASAR.labelAkun}</h3>
                <span className="text-xs font-semibold text-muted">{PAKET_DASAR.label}</span>
              </div>

              <div className="pt-1 flex items-baseline gap-2 flex-wrap font-kasir-num">
                <span className="text-2xl font-bold text-accent tracking-tight">
                  {billingCycle === 'bulanan'
                    ? PAKET_DASAR.hargaBulanan
                    : PAKET_DASAR.hargaPromo}
                </span>
                <span className="text-xs font-semibold text-muted">
                  {billingCycle === 'bulanan'
                    ? '/ bln'
                    : `/ thn (${PAKET_DASAR.setaraBulanan})`}
                </span>
                {billingCycle === 'tahunan' && (
                  <span className="text-[11px] font-bold text-ok-fg bg-ok-bg px-1.5 py-0.5 rounded">
                    {PAKET_DASAR.hematTahunan}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {billingCycle === 'bulanan'
                  ? PAKET_DASAR.ringkasanMasaAktifBulanan
                  : PAKET_DASAR.ringkasanMasaAktif}
              </p>
            </div>

            <div className="p-4 space-y-3">
              <ul className="space-y-2.5 text-sm text-ink">
                {PAKET_DASAR.fitur.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-ok-fg shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-muted leading-relaxed border-t border-line pt-2.5">
                {PAKET_DASAR.catatanExpired}
              </p>
            </div>
          </div>

          <div className="p-4 pt-0 space-y-2">
            {isRegularActive ? (
              <>
                <div className="w-full min-h-[44px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-center">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{PAKET_DASAR.teksSudahAktif}</span>
                </div>
                {isOnline &&
                  (canUseMayarApi ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleStartCheckout(
                          billingCycle === 'bulanan' ? 'regular_monthly' : 'regular_annual',
                        )
                      }
                      disabled={checkoutLoadingPlan !== null}
                      className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold hover:border-ink/50 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {checkoutLoadingPlan === 'regular_monthly' ||
                        checkoutLoadingPlan === 'regular_annual' ||
                        checkoutLoadingPlan === 'regular'
                          ? 'Menyiapkan tagihan...'
                          : billingCycle === 'bulanan'
                            ? 'Perpanjang via Mayar (+1 bulan)'
                            : 'Perpanjang via Mayar (+1 tahun)'}
                      </span>
                    </button>
                  ) : (
                    <a
                      href={waUrlDasar}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold hover:border-ink/50 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Perpanjang Akun Reguler</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    </a>
                  ))}
              </>
            ) : isBusinessActive ? (
              <div className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-center">
                <span>Termasuk dalam Akun Bisnis aktif</span>
              </div>
            ) : !isOnline ? (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold opacity-60 cursor-not-allowed"
                >
                  {canUseMayarApi ? (
                    <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {canUseMayarApi
                      ? 'Bayar Otomatis (Mayar)'
                      : isRegularExpired
                        ? 'Perpanjang Akun Reguler'
                        : PAKET_DASAR.teksTombol}
                  </span>
                </button>
                <p className="text-[11px] text-center text-muted">Butuh internet</p>
              </div>
            ) : canUseMayarApi ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void handleStartCheckout(
                      billingCycle === 'bulanan' ? 'regular_monthly' : 'regular_annual',
                    )
                  }
                  disabled={checkoutLoadingPlan !== null}
                  className="w-full min-h-[48px] rounded-xl bg-ink text-white px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {checkoutLoadingPlan === 'regular_monthly' ||
                    checkoutLoadingPlan === 'regular_annual' ||
                    checkoutLoadingPlan === 'regular'
                      ? 'Menyiapkan tagihan...'
                      : isRegularExpired
                        ? 'Perpanjang Otomatis (Mayar)'
                        : `Bayar ${billingCycle === 'bulanan' ? 'Bulanan' : 'Tahunan'} (Mayar)`}
                  </span>
                </button>
                <a
                  href={waUrlDasar}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] rounded-lg text-muted hover:text-ink px-2 py-1 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Pesan manual lewat WhatsApp</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                </a>
              </>
            ) : (
              <a
                href={waUrlDasar}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:border-ink/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isRegularExpired
                    ? 'Perpanjang Akun Reguler'
                    : billingCycle === 'bulanan'
                      ? PAKET_DASAR.teksTombolBulanan
                      : PAKET_DASAR.teksTombol}
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>

        {/* Kartu 3: Akun Bisnis */}
        <section className="rounded-2xl bg-surface border border-accent/60 flex flex-col justify-between overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.06)]">
          <div>
            <div className="px-4 py-3.5 border-b border-line bg-accent-soft/35 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_TAHUNAN.labelAkun}</h3>
                <span className="text-xs font-semibold text-accent">{PAKET_TAHUNAN.label}</span>
              </div>

              <div className="pt-1 flex items-baseline gap-2 flex-wrap font-kasir-num">
                <span className="text-2xl font-bold text-accent tracking-tight">
                  {billingCycle === 'bulanan'
                    ? PAKET_TAHUNAN.hargaBulanan
                    : PAKET_TAHUNAN.harga}
                </span>
                <span className="text-xs font-semibold text-muted">
                  {billingCycle === 'bulanan'
                    ? '/ bln'
                    : `/ thn (${PAKET_TAHUNAN.setaraBulanan})`}
                </span>
                {billingCycle === 'tahunan' && (
                  <span className="text-[11px] font-bold text-ok-fg bg-ok-bg px-1.5 py-0.5 rounded">
                    {PAKET_TAHUNAN.hematTahunan}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {billingCycle === 'bulanan'
                  ? PAKET_TAHUNAN.ringkasanMasaAktifBulanan
                  : PAKET_TAHUNAN.ringkasanMasaAktif}
              </p>
            </div>

            <div className="p-4 space-y-3">
              <ul className="space-y-2.5 text-sm text-ink">
                {PAKET_TAHUNAN.fitur.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-muted leading-relaxed border-t border-line pt-2.5">
                {PAKET_TAHUNAN.catatanExpired}
              </p>
            </div>
          </div>

          <div className="p-4 pt-0 space-y-2">
            {isBusinessActive ? (
              <>
                <div className="w-full min-h-[44px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-center">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{PAKET_TAHUNAN.teksSudahAktif}</span>
                </div>
                {isOnline &&
                  (canUseMayarApi ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleStartCheckout(
                          billingCycle === 'bulanan' ? 'business_monthly' : 'business_annual',
                        )
                      }
                      disabled={checkoutLoadingPlan !== null}
                      className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold hover:border-ink/50 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {checkoutLoadingPlan === 'business_monthly' ||
                        checkoutLoadingPlan === 'business_annual' ||
                        checkoutLoadingPlan === 'business'
                          ? 'Menyiapkan tagihan...'
                          : billingCycle === 'bulanan'
                            ? 'Perpanjang via Mayar (+1 bulan)'
                            : 'Perpanjang via Mayar (+1 tahun)'}
                      </span>
                    </button>
                  ) : (
                    <a
                      href={waUrlTahunan}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold hover:border-ink/50 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Perpanjang Akun Bisnis</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    </a>
                  ))}
              </>
            ) : !isOnline ? (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold opacity-60 cursor-not-allowed"
                >
                  {canUseMayarApi ? (
                    <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {canUseMayarApi ? 'Bayar Otomatis (Mayar)' : PAKET_TAHUNAN.teksTombol}
                  </span>
                </button>
                <p className="text-[11px] text-center text-muted">Butuh internet</p>
              </div>
            ) : canUseMayarApi ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void handleStartCheckout(
                      billingCycle === 'bulanan' ? 'business_monthly' : 'business_annual',
                    )
                  }
                  disabled={checkoutLoadingPlan !== null}
                  className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {checkoutLoadingPlan === 'business_monthly' ||
                    checkoutLoadingPlan === 'business_annual' ||
                    checkoutLoadingPlan === 'business'
                      ? 'Menyiapkan tagihan...'
                      : isBusinessExpired
                        ? 'Perpanjang Otomatis (Mayar)'
                        : `Bayar ${billingCycle === 'bulanan' ? 'Bulanan' : 'Tahunan'} (Mayar)`}
                  </span>
                </button>
                <a
                  href={waUrlTahunan}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] rounded-lg text-muted hover:text-ink px-2 py-1 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Pesan manual lewat WhatsApp</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                </a>
              </>
            ) : (
              <a
                href={waUrlTahunan}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:bg-accent-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isBusinessExpired
                    ? 'Perpanjang Akun Bisnis'
                    : billingCycle === 'bulanan'
                      ? PAKET_TAHUNAN.teksTombolBulanan
                      : PAKET_TAHUNAN.teksTombol}
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>
      </div>
      <p className="text-[11px] text-muted leading-relaxed text-center">
        *Akun Gratis aktif selamanya selama aplikasi MejaNota tersedia. Untuk langganan bulanan disarankan menggunakan <strong>QRIS</strong>; biaya admin metode pembayaran (jika ada) mengikuti ketentuan metode yang dipilih saat checkout.
      </p>
    </div>
  );
};
