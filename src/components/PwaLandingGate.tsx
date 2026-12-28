import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LogIn,
  MonitorSmartphone,
  Printer,
  QrCode,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {
  BillingCycle,
  LANDING_FAQ,
  PAKET_DASAR,
  PAKET_GRATIS,
  PAKET_TAHUNAN,
  buildWhatsAppOrderUrl,
} from '../config/lisensi';
import {saveLegalConsent} from '../config/hukum';
import {isDesktopPlatform} from '../utils/deviceIdentity';
import {BrandLogo} from './BrandLogo';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';
import {useBackHandler} from '../utils/mobileBackStack';
import {OverlayPortal, useBodyScrollLock, useVisualViewport} from './SurfaceLayer';

interface PwaLandingGateProps {
  onOwnerGoogleSignIn: () => void;
  isSigningIn?: boolean;
  accessNotice?: string | null;
  onDismissNotice?: () => void;
}

const HERO_PHOTO_SRC = '/assets/brand/Modern_Warung_Checkout_Moment_9259a27e.webp';

const GoogleMark: React.FC<{className?: string}> = ({className = 'w-5 h-5 shrink-0'}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

const HIGHLIGHTS = [
  {
    icon: WifiOff,
    title: 'Aman Saat Gangguan Koneksi',
    desc: 'Kasir tetap dapat mencatat penjualan dan mencetak struk meski koneksi internet terputus atau tidak stabil.',
  },
  {
    icon: Printer,
    title: 'Struk 58/80 mm & WA',
    desc: 'Cetak ke printer thermal Bluetooth atau kirim nota langsung ke WhatsApp pelanggan.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Stok & HPP Otomatis',
    desc: 'Pantau modal, stok menipis, laba bersih, dan riwayat penjualan harian.',
  },
  {
    icon: ShieldCheck,
    title: 'Data Aman Tanpa Jebakan',
    desc: 'Akun berbayar habis? Otomatis turun ke Akun Gratis tanpa menghapus data cloud & staff.',
  },
];

export const PwaLandingGate: React.FC<PwaLandingGateProps> = ({
  onOwnerGoogleSignIn,
  isSigningIn = false,
  accessNotice = null,
  onDismissNotice,
}) => {
  const {isInstallable, isIOS, install} = usePWAInstall();
  const isDesktop = isDesktopPlatform();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showOwnerLogin, setShowOwnerLogin] = useState(Boolean(accessNotice));
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);
  const [detailPaket, setDetailPaket] = useState<'gratis' | 'dasar' | 'tahunan' | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('tahunan');

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://mejanota.web.id';
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') return window.location.origin;
    return 'https://mejanota.web.id';
  }, []);

  useBodyScrollLock(showQrModal);
  useVisualViewport(showQrModal);
  useBackHandler(showQrModal, () => setShowQrModal(false));

  useEffect(() => {
    if (!showQrModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowQrModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQrModal]);

  useEffect(() => {
    if (!showQrModal) return;
    let active = true;
    QRCode.toDataURL(shareUrl, {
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
  }, [shareUrl, showQrModal]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleDesktopInstallDirect = () => {
    setShowQrModal(false);
    if (isInstallable) {
      void install();
    } else {
      setShowInstallGuide(true);
    }
  };

  const handleInstallClick = () => {
    if (isDesktop) {
      setShowQrModal(true);
      return;
    }
    if (isInstallable && !isIOS) {
      void install();
    } else {
      setShowInstallGuide(true);
    }
  };

  const handleScrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    e.preventDefault();
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({behavior: 'smooth', block: 'start'});
      try {
        window.history.pushState(null, '', `#${sectionId}`);
      } catch {
        // ignore
      }
    }
  };

  if (showInstallGuide) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] px-4 py-5 pb-20">
        <div className="w-full max-w-lg mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              aria-label="Kembali"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-white border border-slate-200 text-[#0B1D39] hover:border-slate-400 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span
              className="w-10 h-10 rounded-xl bg-[#EEF4FC] text-[#1652E5] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Download className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-[#0B1D39] truncate">
                {isIOS
                  ? 'Pasang di iPhone / iPad'
                  : isDesktop
                    ? 'Pasang Aplikasi Desktop'
                    : 'Pasang di HP / Tablet Android'}
              </h2>
              <p className="text-xs text-slate-500 truncate">Panduan pemasangan aplikasi MejaNota</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                <li>
                  Buka tautan ini di <strong className="text-[#0B1D39]">Safari</strong>.
                </li>
                <li>
                  Ketuk ikon <strong className="text-[#0B1D39]">Bagikan</strong> di bilah bawah atau atas.
                </li>
                <li>
                  Pilih <strong className="text-[#0B1D39]">Tambah ke Layar Utama</strong>, lalu ketuk{' '}
                  <strong className="text-[#0B1D39]">Tambah</strong>.
                </li>
              </ol>
            ) : isDesktop ? (
              <ol className="space-y-2.5 text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                <li>
                  Buka halaman ini menggunakan browser{' '}
                  <strong className="text-[#0B1D39]">Chrome</strong> atau{' '}
                  <strong className="text-[#0B1D39]">Microsoft Edge</strong> di komputer.
                </li>
                <li>
                  Klik ikon <strong className="text-[#0B1D39]">Instal aplikasi</strong> di sisi kanan
                  kolom alamat URL, atau buka menu titik tiga <strong className="text-[#0B1D39]">(&#8942;)</strong>.
                </li>
                <li>
                  Pilih <strong className="text-[#0B1D39]">Instal MejaNota</strong> agar terbuka sebagai
                  aplikasi desktop (akses kasir komputer untuk Akun Bisnis).
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                <li>
                  Buka tautan ini di browser <strong className="text-[#0B1D39]">Chrome</strong> HP atau
                  Tablet Androidmu.
                </li>
                <li>
                  Ketuk ikon titik tiga <strong className="text-[#0B1D39]">(&#8942;)</strong> di pojok kanan atas.
                </li>
                <li>
                  Pilih <strong className="text-[#0B1D39]">Instal aplikasi</strong> atau{' '}
                  <strong className="text-[#0B1D39]">Tambahkan ke layar utama</strong>.
                </li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#1652E5] text-white text-sm font-bold hover:bg-[#1042BF] cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showOwnerLogin) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] px-4 py-5 pb-20">
        <div className="w-full max-w-lg mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowOwnerLogin(false)}
              aria-label="Kembali"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-white border border-slate-200 text-[#0B1D39] hover:border-slate-400 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span
              className="w-10 h-10 rounded-xl bg-[#EEF4FC] text-[#1652E5] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <LogIn className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-[#0B1D39] truncate">
                Masuk ke MejaNota
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Gunakan akun Google untuk masuk atau daftar Akun Gratis
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            {accessNotice && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2 text-xs font-medium">
                {accessNotice}
              </div>
            )}

            <LegalConsentCheckbox
              checked={isLegalAgreed}
              onChange={(checked) => {
                setIsLegalAgreed(checked);
                if (checked) saveLegalConsent();
              }}
              idPrefix="landing-owner-login"
            />

            <button
              type="button"
              disabled={isSigningIn || !isLegalAgreed}
              onClick={() => {
                if (!isLegalAgreed) return;
                saveLegalConsent();
                onOwnerGoogleSignIn();
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#1652E5] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#1042BF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isSigningIn ? 'Memeriksa akun...' : 'Masuk dengan Google'}</span>
            </button>

            <p className="text-[11px] text-slate-600 text-center leading-relaxed">
              Semua akun dapat masuk di sini untuk mengecek status paket dan Kode Akun. Akses kasir di browser web &amp; desktop tersedia untuk{' '}
              <strong className="text-[#0B1D39]">Akun Bisnis</strong>, sedangkan{' '}
              <strong className="text-[#0B1D39]">Akun Gratis &amp; Reguler</strong> berjalan penuh di aplikasi PWA HP/Tablet.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (detailPaket) {
    const isGratis = detailPaket === 'gratis';
    const isDasar = detailPaket === 'dasar';
    const title = isGratis
      ? PAKET_GRATIS.labelAkun
      : isDasar
        ? PAKET_DASAR.labelAkun
        : PAKET_TAHUNAN.labelAkun;
    const subtitle = isGratis
      ? `${PAKET_GRATIS.nama} · 1 HP/Tablet (Anti-Macet)`
      : isDasar
        ? `${PAKET_DASAR.nama} · Cloud + 1 Staff`
        : `${PAKET_TAHUNAN.nama} · Web/Desktop + Cloud + 9 Staff`;
    const fiturList = isGratis
      ? PAKET_GRATIS.fitur
      : isDasar
        ? PAKET_DASAR.fitur
        : PAKET_TAHUNAN.fitur;
    const catatan = isGratis
      ? PAKET_GRATIS.ringkasanMasaAktif
      : isDasar
        ? PAKET_DASAR.catatanDetail
        : PAKET_TAHUNAN.catatanDetail;

    return (
      <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] px-4 py-5 pb-20">
        <div className="w-full max-w-lg mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDetailPaket(null)}
              aria-label="Kembali"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-white border border-slate-200 text-[#0B1D39] hover:border-slate-400 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-tight text-[#0B1D39] truncate">
                {title}
              </h2>
              <p className="text-xs font-medium text-slate-500 truncate">{subtitle}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            <div className="space-y-1">
              {isGratis ? (
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-2xl font-extrabold text-[#0B1D39]">Rp0</span>
                  <span className="text-sm font-medium text-slate-600">selamanya*</span>
                </div>
              ) : isDasar ? (
                <div className="space-y-1">
                  <div className="flex items-baseline gap-2 tabular-nums flex-wrap">
                    <span className="text-2xl font-extrabold text-[#1652E5]">
                      {billingCycle === 'bulanan'
                        ? PAKET_DASAR.hargaBulanan
                        : PAKET_DASAR.hargaPromo}
                    </span>
                    <span className="text-sm font-medium text-slate-600">
                      {billingCycle === 'bulanan'
                        ? '/ bulan'
                        : `/ tahun (${PAKET_DASAR.setaraBulanan})`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {billingCycle === 'bulanan'
                      ? 'Tersedia juga opsi tahunan Rp99.500/tahun (setara ~Rp8.300/bln).'
                      : 'Tersedia juga opsi bulanan Rp15.000/bulan.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-baseline gap-2 tabular-nums flex-wrap">
                    <span className="text-2xl font-extrabold text-[#1652E5]">
                      {billingCycle === 'bulanan'
                        ? PAKET_TAHUNAN.hargaBulanan
                        : PAKET_TAHUNAN.harga}
                    </span>
                    <span className="text-sm font-medium text-slate-600">
                      {billingCycle === 'bulanan'
                        ? '/ bulan'
                        : `/ tahun (${PAKET_TAHUNAN.setaraBulanan})`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {billingCycle === 'bulanan'
                      ? 'Tersedia juga opsi tahunan Rp349.000/tahun (setara ~Rp29.000/bln).'
                      : 'Tersedia juga opsi bulanan Rp45.000/bulan.'}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0B1D39]">Fitur yang kamu dapat</p>
              <ul className="space-y-2 text-[13px] text-slate-700 leading-snug">
                {fiturList.map((fitur) => (
                  <li key={fitur} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{fitur}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-3">
              {billingCycle === 'bulanan'
                ? isDasar
                  ? PAKET_DASAR.ringkasanMasaAktifBulanan
                  : isGratis
                    ? catatan
                    : PAKET_TAHUNAN.ringkasanMasaAktifBulanan
                : catatan}
            </p>

            {isGratis ? (
              <button
                type="button"
                onClick={() => {
                  setDetailPaket(null);
                  handleInstallClick();
                }}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Pasang Aplikasi Gratis</span>
              </button>
            ) : (
              <a
                href={buildWhatsAppOrderUrl(
                  isDasar ? 'dasar' : 'tahunan',
                  'MejaNota',
                  null,
                  billingCycle,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {isDasar
                    ? billingCycle === 'bulanan'
                      ? PAKET_DASAR.teksTombolBulanan
                      : PAKET_DASAR.teksTombol
                    : billingCycle === 'bulanan'
                      ? PAKET_TAHUNAN.teksTombolBulanan
                      : PAKET_TAHUNAN.teksTombol}
                </span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] selection:bg-[#1652E5] selection:text-white flex flex-col">
      {/* Header navigasi ringan */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="w-full max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <BrandLogo forceLightSurface className="h-9 sm:h-10 w-auto object-contain shrink-0" />
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            <a
              href="#fitur"
              onClick={(e) => handleScrollToSection(e, 'fitur')}
              className="hover:text-[#0B1D39] transition-colors"
            >
              Fitur
            </a>
            <a
              href="#paket"
              onClick={(e) => handleScrollToSection(e, 'paket')}
              className="hover:text-[#0B1D39] transition-colors"
            >
              Paket &amp; Harga
            </a>
            <a
              href="#faq"
              onClick={(e) => handleScrollToSection(e, 'faq')}
              className="hover:text-[#0B1D39] transition-colors"
            >
              FAQ
            </a>
          </nav>
          <button
            type="button"
            onClick={() => setShowOwnerLogin(true)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-[#0B1D39] text-xs font-bold flex items-center gap-1.5 hover:border-[#1652E5]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
            <span>Masuk</span>
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200/80">
          <div className="hidden lg:block absolute inset-0 bg-gradient-to-br from-[#FAFAF7] via-[#EEF4FC] to-[#DBEAFE]" />
          <img
            src={HERO_PHOTO_SRC}
            alt="Kasir warung modern mencetak struk rapi dengan MejaNota"
            referrerPolicy="no-referrer"
            className="hidden lg:block absolute inset-0 w-full h-full object-cover object-[76%_center] pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-0 bg-[linear-gradient(90deg,rgba(250,250,247,0.98)_0%,rgba(250,250,247,0.95)_40%,rgba(250,250,247,0.72)_58%,rgba(250,250,247,0.12)_78%,rgba(250,250,247,0.02)_100%)]"
          />

          <div className="lg:hidden relative w-full aspect-[16/9] overflow-hidden bg-gradient-to-br from-[#EEF4FC] to-[#DBEAFE]">
            <img
              src={HERO_PHOTO_SRC}
              alt="Kasir warung modern mencetak struk rapi dengan MejaNota"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>

          <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 lg:py-20">
            <div className="max-w-[580px] space-y-5">
              {accessNotice && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 text-xs font-semibold flex items-start justify-between gap-3"
                >
                  <span>{accessNotice}</span>
                  {onDismissNotice && (
                    <button
                      type="button"
                      onClick={onDismissNotice}
                      aria-label="Tutup pemberitahuan"
                      className="shrink-0 p-0.5 hover:opacity-70 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1652E5]">
                Aplikasi Kasir Gratis untuk UMKM, Warung &amp; Toko
              </p>

              <h1 className="text-[clamp(2rem,4vw,3.4rem)] font-extrabold text-[#0B1D39] tracking-tight leading-[1.08] [text-wrap:balance]">
                Satu Meja untuk Semua Nota
              </h1>

              <p className="text-[15px] sm:text-base text-[#243B5A] leading-relaxed max-w-[54ch]">
                Catat penjualan, atur stok, dan cetak struk rapi langsung dari HP atau Tablet —{' '}
                <strong className="font-semibold text-[#0B1D39]">gratis selamanya tanpa batas produk &amp; tetap lancar saat internet terputus</strong>. Saat usaha butuh cloud, tambah staff, atau akses komputer, upgrade kapan saja tanpa kehilangan data.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-stretch gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[54px] px-6 py-2.5 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white transition-colors flex items-center justify-center sm:justify-start gap-3 cursor-pointer shadow-[0_8px_20px_rgba(22,82,229,0.28)] whitespace-nowrap"
                >
                  {isDesktop ? (
                    <QrCode className="w-5 h-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="flex flex-col items-start leading-tight text-left">
                    <span className="text-sm font-bold">
                      {isDesktop ? 'Pasang di HP (Scan QR)' : 'Pasang Gratis Sekarang'}
                    </span>
                    <span className="text-[11px] font-medium text-blue-100">
                      {isDesktop ? 'Aman saat gangguan koneksi' : 'HP & Tablet · Aman saat gangguan koneksi'}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOwnerLogin(true)}
                  className="min-h-[54px] px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B1D39] transition-colors flex items-center justify-center sm:justify-start gap-3 cursor-pointer shadow-sm whitespace-nowrap"
                >
                  <GoogleMark className="w-5 h-5 shrink-0" />
                  <span className="flex flex-col items-start leading-tight text-left">
                    <span className="text-sm font-bold">Masuk dengan Google</span>
                    <span className="text-[11px] font-medium text-slate-600">
                      Daftar atau cek status akun
                    </span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Fitur Utama */}
        <section
          id="fitur"
          className="scroll-mt-20 w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16"
        >
          <div className="max-w-xl space-y-1.5 mb-8">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1D39]">
              Ringan dipakai, lengkap untuk operasional harian
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Dirancang khusus untuk pedagang, warung, kafe kecil, dan toko retail di Indonesia.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#EEF4FC] text-[#1652E5] flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-bold text-[#0B1D39]">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3 Paket Transparan */}
        <section
          id="paket"
          className="scroll-mt-20 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14 border-t border-slate-200/80"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1D39]">
                Tiga pilihan paket yang transparan
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Mulai gratis tanpa biaya. Upgrade hanya saat butuh sinkronisasi cloud, tambahan staff, atau akses komputer.
              </p>
            </div>

            {/* Toggle Siklus Pembayaran: Bulanan vs Tahunan */}
            <div className="inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200/80 shrink-0 self-start sm:self-auto shadow-inner">
              <button
                type="button"
                onClick={() => setBillingCycle('bulanan')}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  billingCycle === 'bulanan'
                    ? 'bg-white text-[#0B1D39] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('tahunan')}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  billingCycle === 'tahunan'
                    ? 'bg-[#1652E5] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Tahunan</span>
                <span
                  className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full leading-none ${
                    billingCycle === 'tahunan'
                      ? 'bg-white/25 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  Hemat s.d 45%
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* Akun Gratis */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0B1D39]">
                    {PAKET_GRATIS.labelAkun}
                  </h3>
                  <span className="text-xs font-semibold text-slate-500">1 HP · Anti-Macet</span>
                </div>
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-3xl font-extrabold text-[#0B1D39] leading-none">
                    {PAKET_GRATIS.harga}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">selamanya*</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {PAKET_GRATIS.ringkasanMasaAktif}
                </p>
                <ul className="space-y-2 text-[13px] text-slate-700 leading-snug pt-1">
                  {PAKET_GRATIS.fitur.map((fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isDesktop ? (
                    <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isDesktop ? 'Pasang di HP (Scan QR)' : 'Pasang Gratis'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPaket('gratis')}
                  className="w-full inline-flex items-center justify-center gap-0.5 text-xs font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-1"
                >
                  <span>Lihat detail</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Akun Reguler */}
            <div className="rounded-2xl bg-white border border-slate-300 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[0_4px_16px_rgba(15,23,42,0.05)]">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0B1D39]">
                    {PAKET_DASAR.labelAkun}
                  </h3>
                  <span className="text-xs font-semibold text-slate-500">Cloud + 1 Staff</span>
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
                  <span className="text-3xl font-extrabold text-[#1652E5] leading-none">
                    {billingCycle === 'bulanan'
                      ? PAKET_DASAR.hargaBulanan
                      : PAKET_DASAR.hargaPromo}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    {billingCycle === 'bulanan'
                      ? '/ bulan'
                      : `/ tahun (${PAKET_DASAR.setaraBulanan})`}
                  </span>
                  {billingCycle === 'tahunan' && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {PAKET_DASAR.hematTahunan}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {billingCycle === 'bulanan'
                    ? PAKET_DASAR.ringkasanMasaAktifBulanan
                    : PAKET_DASAR.ringkasanMasaAktif}
                </p>
                <ul className="space-y-2 text-[13px] text-slate-700 leading-snug pt-1">
                  {PAKET_DASAR.fitur.slice(0, 6).map((fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <a
                  href={buildWhatsAppOrderUrl('dasar', 'MejaNota', null, billingCycle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-[#0B1D39] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {billingCycle === 'bulanan'
                      ? PAKET_DASAR.teksTombolBulanan
                      : PAKET_DASAR.teksTombol}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setDetailPaket('dasar')}
                  className="w-full inline-flex items-center justify-center gap-0.5 text-xs font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-1"
                >
                  <span>Lihat detail</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Akun Bisnis */}
            <div className="rounded-2xl bg-white border border-[#1652E5]/45 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[0_8px_24px_rgba(22,82,229,0.10)]">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0B1D39]">
                    {PAKET_TAHUNAN.labelAkun}
                  </h3>
                  <span className="text-xs font-bold text-[#1652E5]">Web + Cloud + 9 Staff</span>
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
                  <span className="text-3xl font-extrabold text-[#1652E5] leading-none">
                    {billingCycle === 'bulanan'
                      ? PAKET_TAHUNAN.hargaBulanan
                      : PAKET_TAHUNAN.harga}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    {billingCycle === 'bulanan'
                      ? '/ bulan'
                      : `/ tahun (${PAKET_TAHUNAN.setaraBulanan})`}
                  </span>
                  {billingCycle === 'tahunan' && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {PAKET_TAHUNAN.hematTahunan}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {billingCycle === 'bulanan'
                    ? PAKET_TAHUNAN.ringkasanMasaAktifBulanan
                    : PAKET_TAHUNAN.ringkasanMasaAktif}
                </p>
                <ul className="space-y-2 text-[13px] text-slate-700 leading-snug pt-1">
                  {PAKET_TAHUNAN.fitur.slice(0, 6).map((fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <a
                  href={buildWhatsAppOrderUrl('tahunan', 'MejaNota', null, billingCycle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {billingCycle === 'bulanan'
                      ? PAKET_TAHUNAN.teksTombolBulanan
                      : PAKET_TAHUNAN.teksTombol}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setDetailPaket('tahunan')}
                  className="w-full inline-flex items-center justify-center gap-0.5 text-xs font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-1"
                >
                  <span>Lihat detail</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p className="mt-5 text-xs text-slate-500 leading-relaxed">
            *Akun Gratis berlaku selamanya selama aplikasi MejaNota tersedia. Untuk langganan bulanan disarankan menggunakan <strong className="font-semibold text-slate-700">QRIS</strong> agar lebih hemat; biaya admin pembayaran (jika ada) mengikuti metode yang dipilih saat checkout.
          </p>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="scroll-mt-20 w-full max-w-4xl mx-auto px-4 sm:px-6 py-12 lg:py-16 border-t border-slate-200/80"
        >
          <div className="space-y-1.5 mb-6">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1D39]">
              Pertanyaan yang sering ditanyakan
            </h2>
            <p className="text-sm text-slate-600">
              Semua yang perlu kamu tahu tentang Akun Gratis, sinkronisasi cloud, dan keamanan data.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
            {LANDING_FAQ.map((item) => (
              <details key={item.q} className="group">
                <summary className="list-none px-5 py-4 flex items-center justify-between gap-4 cursor-pointer select-none text-sm font-bold text-[#0B1D39] hover:bg-slate-50 transition-colors">
                  <span>{item.q}</span>
                  <ChevronDown
                    className="w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="py-6 border-t border-slate-200 bg-white">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} MejaNota &middot; Esefha Labs</p>
          <p>Aplikasi Kasir Gratis untuk UMKM Indonesia</p>
        </div>
      </footer>

      {showQrModal && (
        <OverlayPortal>
          <div
            className="fixed left-0 right-0 top-[var(--app-vv-offset-top,0px)] h-[var(--app-vv-height,100dvh)] sm:top-0 sm:h-dvh z-[80] bg-[#0B1D39]/55 p-0 sm:p-4 flex items-end sm:items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="landing-qr-title"
            onClick={() => setShowQrModal(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl rounded-b-none sm:rounded-2xl bg-white border-t sm:border border-slate-200 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 shadow-xl text-center animate-bottom-sheet sm:animate-pop-in max-h-[calc(var(--app-vv-height,100dvh)-1rem)] sm:max-h-[90dvh] overflow-y-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="sm:hidden flex justify-center -mt-1.5 mb-1" aria-hidden="true">
              <span className="w-10 h-1.5 rounded-full bg-slate-200" />
            </div>
            <div className="flex items-start justify-between gap-3 text-left">
              <div>
                <h2 id="landing-qr-title" className="text-lg font-extrabold text-[#0B1D39]">
                  Pasang MejaNota di HP
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Scan QR dengan kamera HP atau Tablet untuk membuka dan memasang aplikasi kasir gratis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-[#0B1D39] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mx-auto w-[212px] h-[212px] rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Kode QR untuk membuka ${shareUrl}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <p className="text-xs text-slate-500">Menyiapkan QR...</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="font-mono text-xs text-slate-600 truncate">{shareUrl}</p>
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="w-full min-h-[44px] rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Tautan Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Salin Tautan Aplikasi</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleDesktopInstallDirect}
                className="text-xs font-semibold text-slate-600 hover:text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0"
              >
                {isInstallable
                  ? 'Instal aplikasi di komputer ini (khusus Akun Bisnis)'
                  : 'Cara instal di komputer ini (khusus Akun Bisnis)'}
              </button>
            </div>
          </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};
