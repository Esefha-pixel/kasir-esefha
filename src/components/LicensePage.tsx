import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import React from 'react';
import {
  buildWhatsAppOrderUrl,
  getKodeAkun,
  PAKET_DASAR,
  PAKET_TAHUNAN,
} from '../config/lisensi';
import {getTrialDaysRemaining, getTrialStatus} from '../db/firebaseSync';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {formatDateTimeId} from '../utils/format';

interface LicensePageProps {
  namaUsaha: string;
  userUid: string | null | undefined;
  isLoggedIn: boolean;
  isDeveloper?: boolean;
  onBack: () => void;
}

export const LicensePage: React.FC<LicensePageProps> = ({
  namaUsaha,
  userUid,
  isLoggedIn,
  isDeveloper: isDeveloperProp = false,
  onBack,
}) => {
  const isOnline = useOnlineStatus();
  const trialStatus = getTrialStatus();
  const trialDays = getTrialDaysRemaining();

  const isDeveloper = isDeveloperProp || trialStatus.isDeveloper;
  const isBusinessActive = !isDeveloper && trialStatus.isBusinessActive;
  const isRegularActive = !isDeveloper && trialStatus.isRegularActive && !isBusinessActive;
  const isBusinessExpired =
    !isDeveloper &&
    trialStatus.accountTier === 'bisnis' &&
    !isBusinessActive &&
    !trialStatus.isRegularActive;
  const isTrialEnded =
    !isDeveloper && !isBusinessActive && !isRegularActive && trialStatus.isExpired;
  const kodeAkun = getKodeAkun(userUid);

  const waUrlDasar = buildWhatsAppOrderUrl('dasar', namaUsaha, userUid);
  const waUrlTahunan = buildWhatsAppOrderUrl('tahunan', namaUsaha, userUid);

  const statusLabel = isDeveloper
    ? 'Developer (Akses penuh semua fitur)'
    : isBusinessActive
      ? `Akun Bisnis aktif (sisa ${Math.max(0, trialDays)} hari)`
      : isRegularActive
        ? 'Akun Reguler aktif'
        : isBusinessExpired
          ? 'Masa aktif Akun Bisnis berakhir'
          : isTrialEnded
            ? 'Trial berakhir'
            : isLoggedIn
              ? `Trial, sisa ${Math.max(0, trialDays)} hari`
              : 'Mode Demo (Trial 14 hari dimulai saat masuk Google)';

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
          <h2 className="text-lg font-bold tracking-tight text-ink">Lisensi</h2>
          <p className="text-xs text-muted">Status akses dan pilihan paket Kasir Esefha.</p>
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
              : isTrialEnded || isBusinessExpired
                ? 'bg-danger-bg border-danger-line text-danger-fg'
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
          </div>
        </div>

        {isLoggedIn && kodeAkun !== '-' && (
          <div className="text-xs font-kasir-num opacity-85 sm:text-right">
            <span>Kode akun: </span>
            <strong className="font-mono">{kodeAkun}</strong>
          </div>
        )}
      </section>

      {!isOnline && (
        <div
          role="status"
          className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3.5 py-2.5 text-xs font-medium flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kamu sedang offline. Tombol pesan WhatsApp butuh internet untuk dibuka.</span>
        </div>
      )}

      {/* Dua Kartu Paket */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* Kartu 1: Akun Reguler (Paket Dasar) */}
        <section className="rounded-2xl bg-surface border border-line flex flex-col justify-between overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div>
            <div className="px-4 py-3.5 border-b border-line bg-surface-subtle space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_DASAR.labelAkun}</h3>
                <span className="text-xs font-semibold text-muted">{PAKET_DASAR.skemaBayar}</span>
              </div>

              <div className="pt-1 flex items-baseline gap-2.5 flex-wrap font-kasir-num">
                <span className="text-sm text-muted line-through">
                  {PAKET_DASAR.hargaNormal}
                </span>
                <span className="text-2xl font-bold text-accent tracking-tight">
                  {PAKET_DASAR.hargaPromo}
                </span>
              </div>
              <p className="text-xs font-semibold text-accent">{PAKET_DASAR.labelPromo}</p>
            </div>

            <div className="p-4">
              <ul className="space-y-2.5 text-sm text-ink">
                {PAKET_DASAR.fitur.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-ok-fg shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 pt-0">
            {isRegularActive ? (
              <div className="w-full min-h-[48px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold text-center">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{PAKET_DASAR.teksSudahAktif}</span>
              </div>
            ) : isBusinessActive ? (
              <div className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-center">
                <span>Termasuk dalam Akun Bisnis aktif</span>
              </div>
            ) : isOnline ? (
              <a
                href={waUrlDasar}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-ink px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:border-ink/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{PAKET_DASAR.teksTombol}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
              </a>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold opacity-60 cursor-not-allowed"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{PAKET_DASAR.teksTombol}</span>
                </button>
                <p className="text-[11px] text-center text-muted">Butuh internet</p>
              </div>
            )}
          </div>
        </section>

        {/* Kartu 2: Akun Bisnis (Paket Tahunan) */}
        <section className="rounded-2xl bg-surface border border-accent/60 flex flex-col justify-between overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.06)]">
          <div>
            <div className="px-4 py-3.5 border-b border-line bg-accent-soft/35 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_TAHUNAN.labelAkun}</h3>
                <span className="text-xs font-semibold text-accent">{PAKET_TAHUNAN.label}</span>
              </div>

              <div className="pt-1 font-kasir-num">
                <span className="text-2xl font-bold text-accent tracking-tight">
                  {PAKET_TAHUNAN.harga}
                </span>
              </div>
              <p className="text-xs text-muted">
                Web browser, sinkronisasi cloud, 9 akun staff, dan monitoring owner.
              </p>
            </div>

            <div className="p-4">
              <ul className="space-y-2.5 text-sm text-ink">
                {PAKET_TAHUNAN.fitur.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 pt-0 space-y-2">
            {isBusinessActive ? (
              <>
                <div className="w-full min-h-[44px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-center">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{PAKET_TAHUNAN.teksSudahAktif}</span>
                </div>
                {isOnline && (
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
                )}
              </>
            ) : isOnline ? (
              <a
                href={waUrlTahunan}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold hover:bg-accent-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isBusinessExpired ? 'Perpanjang Akun Bisnis' : PAKET_TAHUNAN.teksTombol}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
              </a>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-xl bg-surface-subtle border border-line text-muted px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold opacity-60 cursor-not-allowed"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{PAKET_TAHUNAN.teksTombol}</span>
                </button>
                <p className="text-[11px] text-center text-muted">Butuh internet</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
