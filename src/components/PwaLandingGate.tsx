import React, {useState} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  KeyRound,
  LogIn,
  MonitorSmartphone,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {PAKET_DASAR, PAKET_TAHUNAN, buildWhatsAppOrderUrl} from '../config/lisensi';
import {saveLegalConsent} from '../config/hukum';
import {isDesktopPlatform} from '../utils/deviceIdentity';
import {BrandLogo} from './BrandLogo';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';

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

export const PwaLandingGate: React.FC<PwaLandingGateProps> = ({
  onOwnerGoogleSignIn,
  isSigningIn = false,
  accessNotice = null,
  onDismissNotice,
}) => {
  const {isInstallable, isIOS, install} = usePWAInstall();
  const isDesktop = isDesktopPlatform();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showOwnerLogin, setShowOwnerLogin] = useState(Boolean(accessNotice));
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);
  const [detailPaket, setDetailPaket] = useState<'dasar' | 'tahunan' | null>(null);

  const handleInstallClick = () => {
    if (isInstallable && !isIOS) {
      void install();
    } else {
      setShowInstallGuide(true);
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
                    ? 'Pasang PWA Desktop'
                    : 'Pasang di HP / Tablet Android'}
              </h2>
              <p className="text-xs text-slate-500 truncate">Panduan pemasangan aplikasi MejaNota</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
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
              <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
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
                  aplikasi desktop (termasuk untuk mencoba Mode Demo sementara).
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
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
                Login Owner Akun Bisnis
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Khusus pemilik toko Paket Tahunan (Akun Bisnis)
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
              <span>{isSigningIn ? 'Memeriksa akun...' : 'Masuk dengan Google (Owner)'}</span>
            </button>

            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              {isDesktop
                ? 'Akun Trial dan Akun Reguler hanya tersedia melalui aplikasi PWA di HP atau Tablet. Untuk mencoba Mode Demo sementara di komputer, pasang PWA Desktop terlebih dahulu.'
                : 'Bukan Akun Bisnis? Kembali ke halaman sebelumnya dan pasang MejaNota di HP atau Tablet sebagai aplikasi PWA untuk memakai Trial 14 hari atau Akun Reguler.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (detailPaket) {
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
                {detailPaket === 'dasar' ? PAKET_DASAR.labelAkun : PAKET_TAHUNAN.labelAkun}
              </h2>
              <p className="text-xs font-medium text-slate-500 truncate">
                {detailPaket === 'dasar'
                  ? `${PAKET_DASAR.nama} · ${PAKET_DASAR.skemaBayar}`
                  : `${PAKET_TAHUNAN.nama} · Web + Cloud`}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            <div className="space-y-1">
              {detailPaket === 'dasar' ? (
                <>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-2xl font-extrabold text-[#1652E5]">
                      {PAKET_DASAR.hargaPromo}
                    </span>
                    <span className="text-sm text-slate-400 line-through">
                      {PAKET_DASAR.hargaNormal}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#1652E5]">{PAKET_DASAR.labelPromo}</p>
                </>
              ) : (
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-2xl font-extrabold text-[#1652E5]">Rp349.000</span>
                  <span className="text-sm font-medium text-slate-600">per tahun</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0B1D39]">Fitur yang kamu dapat</p>
              <ul className="space-y-2 text-[13px] text-slate-700 leading-snug">
                {(detailPaket === 'dasar' ? PAKET_DASAR.fitur : PAKET_TAHUNAN.fitur).map(
                  (fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ),
                )}
              </ul>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-3">
              {detailPaket === 'dasar' ? PAKET_DASAR.catatanDetail : PAKET_TAHUNAN.catatanDetail}
            </p>

            <a
              href={buildWhatsAppOrderUrl(detailPaket, 'MejaNota', null)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <span>
                {detailPaket === 'dasar' ? PAKET_DASAR.teksTombol : PAKET_TAHUNAN.teksTombol}
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-[100dvh] bg-[#FAFAF7] text-[#0B1D39] selection:bg-[#1652E5] selection:text-white">
      {/* ==================== DESKTOP (>= 1024px) — Foto penuh 1 layar ==================== */}
      <div className="hidden min-[1024px]:flex relative min-h-[100dvh] w-full overflow-x-hidden flex-col">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#FAFAF7] via-[#EEF4FC] to-[#DBEAFE]"
        />
        <img
          src={HERO_PHOTO_SRC}
          alt="Kasir warung modern mencetak struk rapi dengan MejaNota"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[72%_center] pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(250,250,247,0.98)_0%,rgba(250,250,247,0.95)_37%,rgba(250,250,247,0.74)_52%,rgba(250,250,247,0.14)_70%,rgba(250,250,247,0.02)_100%)]"
        />

        <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-10 xl:px-14 py-8 xl:py-10 flex flex-col justify-between gap-6">
          <div className="max-w-[610px] space-y-4 my-auto">
            {accessNotice && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50/95 border border-amber-300 text-amber-900 px-4 py-3 text-xs font-semibold flex items-start justify-between gap-3"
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

            <BrandLogo forceLightSurface className="h-20 xl:h-24 w-auto object-contain object-left" />

            <div className="space-y-2.5 pt-0.5">
              <p className="inline-flex items-center gap-2 text-xs font-medium text-[#334155]">
                <MonitorSmartphone className="w-4 h-4 text-[#1652E5] shrink-0" aria-hidden="true" />
                <span>Aplikasi Kasir PWA untuk UMKM, Freelance, Warung &amp; Minimarket</span>
              </p>

              <h1 className="text-[clamp(2.4rem,3.6vw,3.5rem)] font-extrabold text-[#0B1D39] tracking-tight leading-[1.08] [text-wrap:balance]">
                Satu Meja untuk Semua Nota
              </h1>

              <p className="text-[15px] text-[#334155] leading-relaxed max-w-[54ch]">
                Aplikasi kasir PWA yang cepat, teliti, dan praktis. Catat penjualan, kelola produk, dan cetak struk rapi dari HP &amp; tablet (Akun Reguler/Trial), atau kelola penuh lewat komputer &amp; browser web dengan Akun Bisnis. Pasang PWA Desktop untuk mencoba Mode Demo sementara.
              </p>
            </div>

            <div
              role="note"
              className="rounded-xl bg-[#EEF4FC]/95 border border-[#1652E5]/20 px-4 py-3 shadow-[0_4px_14px_rgba(22,82,229,0.06)]"
            >
              <p className="text-[13px] font-bold text-[#1042BF] leading-snug">
                Pakai gratis dulu, bayar nanti saat usaha berkembang.
              </p>
              <p className="text-xs text-[#243B5A] leading-relaxed mt-0.5">
                Pasang aplikasi di <strong className="font-semibold text-[#0B1D39]">PWA HP &amp; Tablet</strong> untuk memakai{' '}
                <strong className="font-semibold text-[#0B1D39]">Paket Gratis</strong> (offline, tanpa batas produk &amp; transaksi, watermark MejaNota di struk). Di desktop, coba{' '}
                <strong className="font-semibold text-[#0B1D39]">Mode Demo</strong> atau masuk dengan <strong className="font-semibold text-[#0B1D39]">Akun Bisnis</strong>.
              </p>
            </div>

            <div className="flex flex-nowrap items-stretch gap-3 pt-1">
              <button
                type="button"
                onClick={handleInstallClick}
                className="min-h-[54px] px-5 py-2.5 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white transition-colors flex items-center gap-3 cursor-pointer shadow-[0_6px_18px_rgba(22,82,229,0.28)] whitespace-nowrap shrink-0"
              >
                <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="flex flex-col items-start leading-tight text-left">
                  <span className="text-sm font-bold">Pasang Aplikasi</span>
                  <span className="text-[11px] font-medium text-blue-100">
                    {isDesktop ? '(PWA Desktop)' : '(HP & Tablet / PWA)'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowOwnerLogin(true)}
                className="min-h-[54px] px-5 py-2.5 rounded-xl bg-white/95 hover:bg-white border border-slate-300/90 text-[#0B1D39] transition-colors flex items-center gap-3 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                <GoogleMark className="w-5 h-5 shrink-0" />
                <span className="flex flex-col items-start leading-tight text-left">
                  <span className="text-sm font-bold">Masuk Google</span>
                  <span className="text-[11px] font-medium text-slate-600">(Khusus Owner Akun Bisnis)</span>
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 pt-2 items-stretch">
              <div className="rounded-2xl bg-white/94 backdrop-blur-sm border border-slate-200/90 p-4 flex flex-col justify-between gap-3 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#0B1D39]">{PAKET_DASAR.labelAkun}</h2>
                    <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                      {PAKET_DASAR.skemaBayar}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-[22px] font-extrabold text-[#1652E5] leading-none">
                      {PAKET_DASAR.hargaPromo}
                    </span>
                    <span className="text-xs text-slate-400 line-through">
                      {PAKET_DASAR.hargaNormal}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 leading-snug">
                    {PAKET_DASAR.ringkasanMasaAktif}
                  </p>
                  <ul className="space-y-1.5 text-[11.5px] leading-snug text-slate-700 pt-1">
                    {PAKET_DASAR.fitur.slice(0, 4).map((fitur) => (
                      <li key={fitur} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{fitur}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setDetailPaket('dasar')}
                    className="inline-flex items-center gap-0.5 pt-0.5 text-[11.5px] font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1652E5]"
                  >
                    <span>Lihat detail</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <a
                  href={buildWhatsAppOrderUrl('dasar', 'MejaNota', null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-[#0B1D39] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>{PAKET_DASAR.teksTombol}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <div className="rounded-2xl bg-white/95 backdrop-blur-sm border border-[#1652E5]/30 p-4 flex flex-col justify-between gap-3 shadow-[0_8px_24px_rgba(22,82,229,0.09)]">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#0B1D39]">{PAKET_TAHUNAN.labelAkun}</h2>
                    <span className="text-[11px] font-bold text-[#1652E5] whitespace-nowrap">
                      Web + Cloud
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
                    <span className="text-[22px] font-extrabold text-[#1652E5] leading-none">
                      Rp349.000
                    </span>
                    <span className="text-xs font-medium text-slate-600">/ tahun</span>
                    <span className="text-[11px] font-semibold text-slate-500">(~Rp29.000/bln)</span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 leading-snug">
                    {PAKET_TAHUNAN.ringkasanMasaAktif}
                  </p>
                  <ul className="space-y-1.5 text-[11.5px] leading-snug text-slate-700 pt-1">
                    {PAKET_TAHUNAN.fitur.slice(0, 4).map((fitur) => (
                      <li key={fitur} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{fitur}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setDetailPaket('tahunan')}
                    className="inline-flex items-center gap-0.5 pt-0.5 text-[11.5px] font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1652E5]"
                  >
                    <span>Lihat detail</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <a
                  href={buildWhatsAppOrderUrl('tahunan', 'MejaNota', null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#1652E5] hover:bg-[#1042BF] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>{PAKET_TAHUNAN.teksTombol}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <footer className="text-xs font-medium text-slate-600">
            &copy; {new Date().getFullYear()} MejaNota &middot; Esefha Labs
          </footer>
        </main>
      </div>

      {/* ==================== SMARTPHONE & TABLET (< 1024px) ==================== */}
      <div className="min-[1024px]:hidden min-h-[100dvh] flex flex-col bg-[#FAFAF7]">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-2">
          <BrandLogo forceLightSurface className="h-9 sm:h-10 w-auto object-contain shrink-0" />
          <button
            type="button"
            onClick={() => setShowOwnerLogin(true)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-[#0B1D39] text-xs font-bold flex items-center gap-1.5 hover:border-[#1652E5]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
            <span>Login Owner Bisnis</span>
          </button>
        </header>

        <main className="flex-1 flex flex-col">
          <div className="relative w-full aspect-[16/10] sm:aspect-[16/8] overflow-hidden bg-gradient-to-br from-[#EEF4FC] to-[#DBEAFE]">
            <img
              src={HERO_PHOTO_SRC}
              alt="Kasir warung modern mencetak struk rapi dengan MejaNota"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>

          <div className="relative z-10 -mt-12 mx-4 rounded-2xl bg-white/68 backdrop-blur-xl backdrop-saturate-150 border border-white/80 ring-1 ring-slate-900/5 p-5 sm:p-6 shadow-[0_18px_40px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.92)] text-[#0B1D39] space-y-3.5">
            {accessNotice && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50/95 border border-amber-300/80 text-amber-950 px-3 py-2 text-xs font-semibold flex items-start justify-between gap-2"
              >
                <span>{accessNotice}</span>
                {onDismissNotice && (
                  <button
                    type="button"
                    onClick={onDismissNotice}
                    aria-label="Tutup pemberitahuan"
                    className="shrink-0 p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <h1 className="text-[26px] sm:text-3xl font-extrabold tracking-tight leading-[1.12] text-[#0B1D39] [text-wrap:balance]">
              Satu Meja untuk Semua Nota
            </h1>

            <p className="text-[13.5px] sm:text-sm text-[#243B5A] font-medium leading-relaxed">
              Aplikasi kasir PWA yang cepat, teliti, dan praktis. Catat penjualan, kelola produk, dan cetak struk rapi dari HP atau tablet, serta akses komputer/web penuh dengan Akun Bisnis.
            </p>

            <div
              role="note"
              className="rounded-xl bg-[#EEF4FC]/95 border border-[#1652E5]/20 px-3.5 py-2.5"
            >
              <p className="text-[12.5px] font-bold text-[#1042BF] leading-snug">
                Gratis dipakai di HP, bayar nanti saat butuh lebih.
              </p>
              <p className="text-[11.5px] text-[#243B5A] leading-relaxed mt-0.5">
                Pasang sekarang untuk aktifkan{' '}
                <strong className="font-semibold text-[#0B1D39]">Paket Gratis 1 HP</strong> (offline tanpa batas produk, watermark MejaNota di struk) atau{' '}
                <strong className="font-semibold text-[#0B1D39]">Trial 14 hari</strong> lewat Google.
              </p>
            </div>

            <button
              type="button"
              onClick={handleInstallClick}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_8px_20px_rgba(22,82,229,0.28)] whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isDesktop
                  ? 'Pasang Aplikasi (PWA Desktop)'
                  : 'Pasang Aplikasi (HP & Tablet PWA)'}
              </span>
            </button>
          </div>

          <section className="px-4 pt-7 pb-8 space-y-4 max-w-2xl w-full mx-auto">
            <h2 className="text-lg font-extrabold text-[#0B1D39] tracking-tight">
              Pilihan Akun Transparan
            </h2>

            <div className="space-y-3.5">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0B1D39]">{PAKET_DASAR.labelAkun}</h3>
                  <span className="text-xs font-semibold text-slate-500">{PAKET_DASAR.skemaBayar}</span>
                </div>
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-2xl font-extrabold text-[#0B1D39] leading-none">
                    {PAKET_DASAR.hargaPromo}
                  </span>
                  <span className="text-sm text-slate-400 line-through">{PAKET_DASAR.hargaNormal}</span>
                </div>
                <p className="text-xs font-medium text-slate-600">{PAKET_DASAR.ringkasanMasaAktif}</p>
                <ul className="space-y-2 text-[13px] text-slate-700 leading-snug pt-0.5">
                  {PAKET_DASAR.fitur.slice(0, 4).map((fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ))}
                </ul>
                <div>
                  <button
                    type="button"
                    onClick={() => setDetailPaket('dasar')}
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1652E5]"
                  >
                    <span>Lihat detail</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <a
                  href={buildWhatsAppOrderUrl('dasar', 'MejaNota', null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-[#0B1D39] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{PAKET_DASAR.teksTombol}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <div className="rounded-2xl bg-white border border-[#1652E5]/35 p-5 space-y-3 shadow-[0_4px_16px_rgba(22,82,229,0.08)]">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0B1D39]">{PAKET_TAHUNAN.labelAkun}</h3>
                  <span className="text-xs font-bold text-[#1652E5]">Web + Cloud</span>
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
                  <span className="text-2xl font-extrabold text-[#0B1D39] leading-none">
                    Rp349.000
                  </span>
                  <span className="text-sm font-medium text-slate-600">per tahun</span>
                  <span className="text-xs font-semibold text-slate-500">(~Rp29.000/bln)</span>
                </div>
                <p className="text-xs font-medium text-slate-600">{PAKET_TAHUNAN.ringkasanMasaAktif}</p>
                <ul className="space-y-2 text-[13px] text-slate-700 leading-snug pt-0.5">
                  {PAKET_TAHUNAN.fitur.slice(0, 4).map((fitur) => (
                    <li key={fitur} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1652E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{fitur}</span>
                    </li>
                  ))}
                </ul>
                <div>
                  <button
                    type="button"
                    onClick={() => setDetailPaket('tahunan')}
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1652E5] hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1652E5]"
                  >
                    <span>Lihat detail</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <a
                  href={buildWhatsAppOrderUrl('tahunan', 'MejaNota', null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#1652E5] hover:bg-[#1042BF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{PAKET_TAHUNAN.teksTombol}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </section>
        </main>

        <footer className="py-5 border-t border-slate-200 bg-white text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} MejaNota &middot; Esefha Labs
        </footer>
      </div>

      {/* ==================== MODALS ==================== */}
    </div>
  );
};
