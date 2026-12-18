import React, {useState} from 'react';
import {
  Check,
  Download,
  ExternalLink,
  KeyRound,
  LogIn,
  Smartphone,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {PAKET_DASAR, PAKET_TAHUNAN, buildWhatsAppOrderUrl} from '../config/lisensi';
import {saveLegalConsent} from '../config/hukum';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';

interface PwaLandingGateProps {
  onOwnerGoogleSignIn: () => void;
  isSigningIn?: boolean;
  accessNotice?: string | null;
  onDismissNotice?: () => void;
}

export const PwaLandingGate: React.FC<PwaLandingGateProps> = ({
  onOwnerGoogleSignIn,
  isSigningIn = false,
  accessNotice = null,
  onDismissNotice,
}) => {
  const {isInstallable, isIOS, install} = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showOwnerLogin, setShowOwnerLogin] = useState(Boolean(accessNotice));
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  const handleInstallClick = () => {
    if (isInstallable && !isIOS) {
      void install();
    } else {
      setShowInstallGuide(true);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col justify-between selection:bg-accent selection:text-white">
      <header className="w-full border-b border-line bg-surface sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-5 h-16 sm:h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/Kasir_Esefha__Fast_POS_Branding_Logo_9e371ca4.png"
              alt="Kasir Esefha"
              className="h-9 sm:h-10 w-auto object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowOwnerLogin(true)}
            className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-surface border border-line text-ink font-bold text-xs hover:border-accent/50 hover:bg-surface-subtle transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <span>Login Owner Bisnis</span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full px-5 py-10 sm:py-16 my-auto text-center space-y-8">
        {accessNotice && (
          <div
            role="alert"
            className="max-w-xl mx-auto rounded-2xl bg-warn-bg border border-warn-line text-warn-fg px-4 py-3 text-xs sm:text-sm font-semibold flex items-start justify-between gap-3 text-left"
          >
            <span>{accessNotice}</span>
            {onDismissNotice && (
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Tutup pemberitahuan"
                className="shrink-0 p-1 hover:opacity-70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="space-y-4 max-w-2xl mx-auto">
          <div className="flex justify-center mb-4">
            <img
              src="/assets/aistudio/Kasir_Esefha__Fast_POS_Branding_Logo_9e371ca4.png"
              alt="Kasir Esefha"
              className="h-20 sm:h-24 w-auto object-contain"
            />
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-ink tracking-tight leading-tight">
            Solusi Kasir Modern untuk Usahamu
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Catat transaksi penjualan dengan cepat, kelola produk dan stok, cetak struk rapi, serta pantau performa usahamu langsung dari genggaman.
          </p>
        </div>

        <div className="max-w-md mx-auto bg-surface border border-line rounded-2xl p-6 text-center space-y-4 shadow-[0_4px_20px_rgba(23,43,77,0.04)]">
          <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent flex items-center justify-center mx-auto">
            <Smartphone className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-ink">Pasang Aplikasi di Perangkatmu</h2>
            <p className="text-xs text-muted leading-relaxed">
              Mode Demo, Trial, dan Akun Reguler dijalankan melalui aplikasi PWA yang sudah terpasang di HP Android atau perangkatmu.
            </p>
          </div>

          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-accent text-accent-fg font-bold text-sm hover:bg-accent-hover transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Pasang Aplikasi (Android / PWA)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOwnerLogin(true)}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-surface-subtle border border-line text-ink font-bold text-xs sm:text-sm hover:border-accent/50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <span>Masuk Google (Khusus Owner Akun Bisnis)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left max-w-3xl mx-auto pt-2">
          <div className="rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_DASAR.labelAkun}</h3>
                <span className="text-xs font-semibold text-muted">{PAKET_DASAR.skemaBayar}</span>
              </div>
              <div className="flex items-baseline gap-2 font-kasir-num">
                <span className="text-xs text-muted line-through">{PAKET_DASAR.hargaNormal}</span>
                <span className="text-xl font-bold text-accent">{PAKET_DASAR.hargaPromo}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-muted pt-1">
                {PAKET_DASAR.fitur.slice(0, 4).map((fitur) => (
                  <li key={fitur} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-ok-fg shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{fitur}</span>
                  </li>
                ))}
              </ul>
            </div>
            <a
              href={buildWhatsAppOrderUrl('dasar', 'Kasir Esefha', null)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:border-ink/40 transition-colors"
            >
              <span>{PAKET_DASAR.teksTombol}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="rounded-2xl bg-surface border border-accent/40 p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(8,125,235,0.06)]">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{PAKET_TAHUNAN.labelAkun}</h3>
                <span className="text-xs font-bold text-accent">Web + Cloud</span>
              </div>
              <div className="font-kasir-num">
                <span className="text-xl font-bold text-ink">{PAKET_TAHUNAN.harga}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-muted pt-1">
                {PAKET_TAHUNAN.fitur.slice(0, 4).map((fitur) => (
                  <li key={fitur} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{fitur}</span>
                  </li>
                ))}
              </ul>
            </div>
            <a
              href={buildWhatsAppOrderUrl('tahunan', 'Kasir Esefha', null)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors"
            >
              <span>{PAKET_TAHUNAN.teksTombol}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <p className="text-xs text-muted max-w-lg mx-auto leading-relaxed">
          Akses lewat browser web (Windows, Android, iOS) dan sinkronisasi cloud tersedia khusus untuk Owner <strong className="text-ink">Akun Bisnis</strong>.
        </p>
      </main>

      <footer className="w-full py-6 border-t border-line bg-surface text-center text-xs text-muted">
        <p>&copy; {new Date().getFullYear()} Kasir Esefha &bull; Esefha Labs</p>
      </footer>

      {showInstallGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-sm bg-surface border border-line rounded-2xl p-5 space-y-4 shadow-xl text-left">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <h3 id="pwa-guide-title" className="text-base font-bold text-ink">
                {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang di HP Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Tutup panduan"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2 text-xs sm:text-sm text-muted list-decimal list-inside leading-relaxed">
                <li>Buka tautan ini di <strong className="text-ink">Safari</strong>.</li>
                <li>Ketuk ikon <strong className="text-ink">Bagikan</strong> di bilah bawah.</li>
                <li>Pilih <strong className="text-ink">Tambah ke Layar Utama</strong>, lalu ketuk <strong className="text-ink">Tambah</strong>.</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs sm:text-sm text-muted list-decimal list-inside leading-relaxed">
                <li>Buka tautan ini di browser <strong className="text-ink">Chrome</strong> HP Androidmu.</li>
                <li>Ketuk ikon titik tiga <strong className="text-ink">(⋮)</strong> di pojok kanan atas.</li>
                <li>Pilih <strong className="text-ink">Instal aplikasi</strong> atau <strong className="text-ink">Tambahkan ke layar utama</strong>.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}

      {showOwnerLogin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-login-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl text-left">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 id="owner-login-title" className="text-base font-bold text-ink">
                  Login Owner Akun Bisnis
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Khusus pemilik toko yang terdaftar pada Paket Tahunan (Akun Bisnis).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOwnerLogin(false)}
                aria-label="Tutup dialog login"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {accessNotice && (
              <div className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3 py-2 text-xs font-medium">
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
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isSigningIn ? 'Memeriksa akun...' : 'Masuk dengan Google (Owner)'}</span>
            </button>

            <p className="text-[11px] text-muted text-center leading-relaxed">
              Bukan Akun Bisnis? Tutup jendela ini dan pasang Kasir Esefha di perangkatmu sebagai aplikasi PWA.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
