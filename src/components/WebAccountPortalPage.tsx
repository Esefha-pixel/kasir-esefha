import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import {
  PAKET_DASAR,
  PAKET_TAHUNAN,
  buildWhatsAppOrderUrl,
  getKodeAkun,
} from '../config/lisensi';
import type {TrialStatusInfo} from '../db/firebaseSync';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {isDesktopPlatform} from '../utils/deviceIdentity';
import {useBackHandler} from '../utils/mobileBackStack';
import {BrandLogo} from './BrandLogo';
import {OverlayPortal, useBodyScrollLock, useVisualViewport} from './SurfaceLayer';

interface WebAccountPortalPageProps {
  userEmail: string | null;
  userUid: string;
  storeName: string;
  trialStatus: TrialStatusInfo;
  onSignOut: () => void;
  isSigningOut?: boolean;
}

function getAppShareUrl(): string {
  if (typeof window === 'undefined') return 'https://mejanota.web.id';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return window.location.origin;
  }
  return 'https://mejanota.web.id';
}

function formatExpiryDate(ms: number | null): string | null {
  if (!ms) return null;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return null;
  }
}

export const WebAccountPortalPage: React.FC<WebAccountPortalPageProps> = ({
  userEmail,
  userUid,
  storeName,
  trialStatus,
  onSignOut,
  isSigningOut = false,
}) => {
  const {isInstallable, isIOS, install} = usePWAInstall();
  const isDesktop = isDesktopPlatform();
  const appUrl = useMemo(() => getAppShareUrl(), []);
  const kodeAkun = getKodeAkun(userUid);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const isRegularActive = trialStatus.isRegularActive;
  const expiredFrom = trialStatus.expiredFromTier;
  const isExpired = expiredFrom === 'reguler' || expiredFrom === 'bisnis';
  const activeTierLabel = isRegularActive ? 'Akun Reguler' : 'Akun Gratis';
  const expiredLabel = expiredFrom === 'bisnis' ? 'Akun Bisnis' : 'Akun Reguler';
  const regularExpiryText = isRegularActive ? formatExpiryDate(trialStatus.regularExpiresAt) : null;

  useBodyScrollLock(showUpgradeModal);
  useVisualViewport(showUpgradeModal);
  useBackHandler(showUpgradeModal, () => setShowUpgradeModal(false));

  useEffect(() => {
    if (!showUpgradeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowUpgradeModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showUpgradeModal]);

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B1D39',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [appUrl, isDesktop]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(kodeAkun);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handlePrimaryAppAction = async () => {
    if (isDesktop) {
      const qrSection = document.getElementById('portal-qr-card');
      qrSection?.scrollIntoView({behavior: 'smooth', block: 'center'});
      setShowInstallGuide(true);
      return;
    }
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowInstallGuide(true);
      return;
    }
    setShowInstallGuide(true);
  };

  const businessOrderUrl = buildWhatsAppOrderUrl('tahunan', storeName, userUid);
  const regularOrderUrl = buildWhatsAppOrderUrl('dasar', storeName, userUid);

  return (
    <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#FAFAF7]/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo forceLightSurface className="h-9 sm:h-10 w-auto object-contain shrink-0" />
          <button
            type="button"
            disabled={isSigningOut}
            onClick={onSignOut}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-[#0B1D39] text-xs font-bold flex items-center gap-1.5 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
            <span>{isSigningOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <div className={isDesktop ? 'grid lg:grid-cols-[1.2fr_0.8fr] gap-8 lg:gap-12 items-start' : 'max-w-xl mx-auto'}>
          {/* Kolom Utama */}
          <div className="space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1652E5]">
                {isExpired ? 'Status Paket' : 'Portal Akun MejaNota'}
              </p>

              <h1 className="text-[clamp(1.8rem,3.6vw,2.65rem)] font-extrabold tracking-tight leading-[1.12] text-[#0B1D39] [text-wrap:balance]">
                {isExpired
                  ? 'Masa Aktif Paket Telah Berakhir'
                  : 'Akun MejaNota Anda Siap Digunakan'}
              </h1>

              <p className="text-[15px] sm:text-base text-[#243B5A] leading-relaxed max-w-[54ch]">
                {isExpired ? (
                  <>
                    Masa aktif <strong className="font-semibold text-[#0B1D39]">{expiredLabel}</strong> Anda sudah habis, sehingga akun kembali ke{' '}
                    <strong className="font-semibold text-[#0B1D39]">Akun Gratis</strong> (tetap bisa kasir lancar di HP &amp; Tablet). Database cloud dan akun staff Anda{' '}
                    <strong className="font-semibold text-[#0B1D39]">tidak hilang</strong>, hanya tidak bisa diakses sementara hingga diperpanjang.
                  </>
                ) : (
                  <>
                    Terima kasih telah masuk sebagai{' '}
                    <strong className="font-semibold text-[#0B1D39]">{activeTierLabel}</strong>. Aplikasi kasir untuk paket Anda berjalan penuh di{' '}
                    <strong className="font-semibold text-[#0B1D39]">HP &amp; Tablet</strong> (tetap lancar saat koneksi internet terputus).
                  </>
                )}
              </p>
            </div>

            {/* Metadata akun bersih tanpa pill */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-600">
              <span className="font-semibold text-[#0B1D39]">{activeTierLabel}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span>
                  Kode Akun: <strong className="font-mono font-bold text-[#0B1D39]">{kodeAkun}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  aria-label="Salin Kode Akun"
                  className="inline-flex items-center justify-center p-1 text-slate-500 hover:text-[#1652E5] transition-colors cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </span>
              {userEmail && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="truncate max-w-full">{userEmail}</span>
                </>
              )}
              {regularExpiryText && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>Aktif s/d {regularExpiryText}</span>
                </>
              )}
            </div>

            {/* CTA Utama */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
              {isExpired ? (
                <>
                  <a
                    href={expiredFrom === 'bisnis' ? businessOrderUrl : regularOrderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[50px] px-6 py-2.5 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_8px_20px_rgba(22,82,229,0.24)] whitespace-nowrap"
                  >
                    <span>Perpanjang {expiredLabel}</span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handlePrimaryAppAction()}
                    className="min-h-[50px] px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B1D39] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Buka Aplikasi di HP / Tablet</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handlePrimaryAppAction()}
                    className="min-h-[50px] px-6 py-2.5 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_8px_20px_rgba(22,82,229,0.24)] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Buka / Download Aplikasi Kasir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(true)}
                    className="min-h-[50px] px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B1D39] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Monitor className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                    <span>Lihat Akun Bisnis</span>
                  </button>
                </>
              )}
            </div>

            {/* Tautan lembut sekunder */}
            {!isExpired && (
              <p className="text-xs text-slate-600 leading-relaxed">
                Ingin membuka kasir dan monitoring langsung dari komputer/laptop?{' '}
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(true)}
                  className="font-semibold text-[#1652E5] hover:underline cursor-pointer"
                >
                  Upgrade ke Akun Bisnis
                </button>{' '}
                kapan saja tanpa kehilangan data.
              </p>
            )}

            {/* Panduan pasang aplikasi inline saat diminta */}
            {showInstallGuide && (
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#1652E5] shrink-0" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-[#0B1D39]">
                      Cara Pasang di HP atau Tablet
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInstallGuide(false)}
                    aria-label="Tutup panduan"
                    className="p-1 text-slate-500 hover:text-[#0B1D39] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {isDesktop ? (
                  <ol className="space-y-2 text-xs sm:text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                    <li>Arahkan kamera HP atau Tablet ke kode QR di samping, atau buka <strong className="text-[#0B1D39]">{appUrl.replace(/^https?:\/\//, '')}</strong>.</li>
                    <li>Di browser HP, ketuk menu (<strong className="text-[#0B1D39]">&#8942;</strong> atau ikon Bagikan di Safari).</li>
                    <li>Pilih <strong className="text-[#0B1D39]">Instal aplikasi</strong> / <strong className="text-[#0B1D39]">Tambahkan ke Layar Utama</strong>, lalu masuk dengan akun Google yang sama.</li>
                  </ol>
                ) : isIOS ? (
                  <ol className="space-y-2 text-xs sm:text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                    <li>Buka halaman ini di browser <strong className="text-[#0B1D39]">Safari</strong>.</li>
                    <li>Ketuk ikon <strong className="text-[#0B1D39]">Bagikan</strong> di bagian bawah layar.</li>
                    <li>Pilih <strong className="text-[#0B1D39]">Tambahkan ke Layar Utama</strong>, lalu buka ikon MejaNota dari layar utama.</li>
                  </ol>
                ) : (
                  <ol className="space-y-2 text-xs sm:text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                    <li>Buka halaman ini di browser <strong className="text-[#0B1D39]">Chrome</strong> HP atau Tablet Android.</li>
                    <li>Ketuk ikon titik tiga <strong className="text-[#0B1D39]">(&#8942;)</strong> di pojok kanan atas.</li>
                    <li>Pilih <strong className="text-[#0B1D39]">Instal aplikasi</strong> atau <strong className="text-[#0B1D39]">Tambahkan ke layar utama</strong>, lalu buka aplikasi MejaNota.</li>
                  </ol>
                )}
              </div>
            )}
          </div>

          {/* Kolom Kanan Desktop: QR Code */}
          {isDesktop && (
            <aside
              id="portal-qr-card"
              className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-center"
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#0B1D39]">
                  Scan dari HP atau Tablet
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Arahkan kamera ke kode QR untuk membuka dan memasang aplikasi kasir MejaNota.
                </p>
              </div>

              <div className="mx-auto w-[204px] h-[204px] rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Kode QR untuk membuka ${appUrl}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <p className="text-xs text-slate-500">Menyiapkan QR...</p>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <p className="font-mono text-xs text-slate-600 truncate">{appUrl}</p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="w-full min-h-[42px] rounded-xl bg-[#FAFAF7] hover:bg-slate-100 border border-slate-300 text-[#0B1D39] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Tautan Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                      <span>Salin Tautan Aplikasi</span>
                    </>
                  )}
                </button>
              </div>
            </aside>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200/80 py-5">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>MejaNota — Aplikasi Kasir Gratis untuk UMKM &amp; Warung</span>
          <span>Data kasir Akun Gratis tersimpan lokal di HP/Tablet Anda.</span>
        </div>
      </footer>

      {/* Modal Detail & Upgrade Akun Bisnis */}
      {showUpgradeModal && (
        <OverlayPortal>
          <div
            className="fixed left-0 right-0 top-[var(--app-vv-offset-top,0px)] h-[var(--app-vv-height,100dvh)] sm:top-0 sm:h-dvh z-[80] bg-[#0B1D39]/55 p-0 sm:p-4 flex items-end sm:items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-upgrade-title"
            onClick={() => setShowUpgradeModal(false)}
          >
            <div
              className="w-full sm:max-w-lg rounded-t-3xl rounded-b-none sm:rounded-2xl bg-white border-t sm:border border-slate-200 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5 shadow-xl max-h-[calc(var(--app-vv-height,100dvh)-1rem)] sm:max-h-[90dvh] overflow-y-auto overscroll-contain animate-bottom-sheet sm:animate-pop-in"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="sm:hidden flex justify-center -mt-1.5 mb-1" aria-hidden="true">
              <span className="w-10 h-1.5 rounded-full bg-slate-200" />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#1652E5]">
                  {PAKET_TAHUNAN.labelAkun}
                </p>
                <h2 id="portal-upgrade-title" className="text-xl font-extrabold text-[#0B1D39] mt-0.5">
                  Akses Kasir Penuh dari Komputer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-[#0B1D39] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-2xl font-extrabold text-[#0B1D39]">{PAKET_TAHUNAN.harga}</p>
              <p className="text-xs text-slate-600">
                Tahunan {PAKET_TAHUNAN.setaraBulanan} (atau Bulanan {PAKET_TAHUNAN.hargaBulanan}/bln) · Perpanjangan fleksibel
              </p>
            </div>

            <ul className="space-y-2 text-sm text-slate-700">
              {PAKET_TAHUNAN.fitur.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p className="text-xs text-slate-600 leading-relaxed pt-2 border-t border-slate-200">
              {PAKET_TAHUNAN.catatanExpired}
            </p>

            <div className="space-y-2.5 pt-1">
              <a
                href={businessOrderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>{PAKET_TAHUNAN.teksTombol}</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              {!isRegularActive && (
                <a
                  href={regularOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B1D39] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Atau pilih Akun Reguler ({PAKET_DASAR.hargaPromo}/thn · HP + Cloud + 1 Staff)</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};
