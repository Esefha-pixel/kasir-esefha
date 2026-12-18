import React from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  QrCode,
  Smartphone,
  Sparkles,
} from 'lucide-react';

interface PwaLandingGateProps {
  onOpenLicense: () => void;
}

export const PwaLandingGate: React.FC<PwaLandingGateProps> = ({onOpenLicense}) => {
  return (
    <div className="min-h-[100dvh] bg-background text-ink flex flex-col justify-between selection:bg-accent selection:text-white">
      {/* Top Header */}
      <header className="w-full border-b border-line bg-surface/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Kasir_Esefha__Fast_POS_Branding_Logo_9e371ca4.png"
              alt="Kasir Esefha Logo"
              className="h-10 w-auto object-contain"
            />
          </div>
          <button
            type="button"
            onClick={onOpenLicense}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-surface border border-line text-ink font-bold text-xs hover:bg-surface-subtle transition-all flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <KeyRound className="w-4 h-4 text-accent" />
            <span>Aktivasi Lisensi Permanen</span>
          </button>
        </div>
      </header>

      {/* Main Hero Section */}
      <main className="max-w-4xl mx-auto w-full px-6 py-12 sm:py-16 my-auto text-center space-y-8">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 bg-accent-soft text-accent-soft-fg text-xs font-bold uppercase tracking-wider shadow-xs">
          <Sparkles className="w-4 h-4" />
          <span>Aplikasi Kasir Seluler (PWA)</span>
        </div>

        {/* Hero Branding & Title */}
        <div className="space-y-4 max-w-2xl mx-auto">
          <div className="flex justify-center mb-6">
            <img
              src="/assets/aistudio/Kasir_Esefha__Fast_POS_Branding_Logo_9e371ca4.png"
              alt="Kasir Esefha"
              className="h-20 sm:h-24 w-auto object-contain drop-shadow-sm"
            />
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-ink tracking-tight leading-tight">
            Khusus Perangkat Seluler &amp; Tablet
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Mode Uji Coba (Trial) dan Demo <strong className="text-ink">Kasir Esefha</strong> dirancang khusus untuk operasional kasir harian yang cepat dan fleksibel di smartphone atau tablet Anda.
          </p>
        </div>

        {/* Instructions Card */}
        <div className="max-w-xl mx-auto bg-surface border border-line rounded-3xl p-6 sm:p-8 text-left space-y-6 shadow-[0_4px_20px_rgba(23,43,77,0.04)]">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted text-center">
            Cara Menggunakan Aplikasi:
          </h2>

          <div className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-sm shrink-0">
                1
              </div>
              <div>
                <p className="text-sm font-bold text-ink">Buka di Smartphone atau Tablet</p>
                <p className="text-xs text-muted mt-0.5">
                  Akses tautan aplikasi ini menggunakan peramban di HP Android atau iPhone/iPad Anda.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-sm shrink-0">
                2
              </div>
              <div>
                <p className="text-sm font-bold text-ink">Instal Aplikasi (PWA)</p>
                <p className="text-xs text-muted mt-0.5">
                  Pilih menu &quot;Tambahkan ke Layar Utama&quot; / &quot;Install App&quot; pada menu browser Anda.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-sm shrink-0">
                3
              </div>
              <div>
                <p className="text-sm font-bold text-ink">Masuk &amp; Mulai Berjualan</p>
                <p className="text-xs text-muted mt-0.5">
                  Masuk menggunakan akun Google Anda setelah aplikasi terpasang di perangkat seluler.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Notice for PC users */}
        <div className="text-xs text-muted max-w-md mx-auto leading-relaxed">
          * Komputer Windows / PC desktop hanya didukung penuh bagi pengguna dengan <strong className="text-ink">Lisensi Permanen</strong>.
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-8 border-t border-line bg-surface/50 text-center text-xs text-muted">
        <p>&copy; {new Date().getFullYear()} Kasir Esefha &bull; Cepat &bull; Teliti &bull; Praktis</p>
      </footer>
    </div>
  );
};
