import React from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  KeyRound,
  LogIn,
  Smartphone,
  Sparkles,
  Store,
} from 'lucide-react';
import {EsefhaIcon} from './icons/EsefhaIcon';

interface PwaLandingGateProps {
  onGoogleSignIn: () => void;
  onOpenLicense: () => void;
  onInstallPwa?: () => void;
}

export const PwaLandingGate: React.FC<PwaLandingGateProps> = ({
  onGoogleSignIn,
  onOpenLicense,
  onInstallPwa,
}) => {
  return (
    <div className="min-h-[100dvh] bg-background text-ink flex flex-col justify-between p-6 sm:p-10">
      {/* Header */}
      <header className="max-w-4xl mx-auto w-full flex items-center justify-between pb-6 border-b border-line">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-accent text-white flex items-center justify-center shadow-md">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-ink tracking-tight">Kasir Esefha</h1>
            <p className="text-xs text-muted">Aplikasi Kasir Modern &amp; Fleksibel</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenLicense}
            className="px-4 py-2 rounded-xl bg-surface border border-line text-ink font-semibold text-xs hover:bg-surface-subtle transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-accent" />
            <span>Lisensi Permanen</span>
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="max-w-3xl mx-auto w-full my-auto py-12 text-center space-y-6">
        <div className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 bg-accent-soft text-accent-soft-fg text-xs font-bold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Aplikasi Berbasis PWA Seluler</span>
        </div>

        <div className="space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">
            Mode Demo &amp; Trial Khusus Perangkat Seluler
          </h2>
          <p className="text-sm sm:text-base text-muted max-w-2xl mx-auto leading-relaxed">
            Untuk pengalaman kasir offline/online yang optimal dan responsif, fasilitas uji coba (Trial) dan mode Demo Kasir Esefha dirancang khusus untuk dijalankan sebagai aplikasi seluler (PWA) di smartphone atau tablet.
          </p>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-left">
          <div className="bg-surface border border-line p-4 rounded-2xl space-y-2 shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-ink">Aplikasi Seluler (PWA)</h3>
            <p className="text-xs text-muted leading-relaxed">
              Pasang langsung di HP Anda untuk akses instan tanpa browser dan hemat kuota internet.
            </p>
          </div>
          <div className="bg-surface border border-line p-4 rounded-2xl space-y-2 shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-ink">Sinkronisasi Cloud</h3>
            <p className="text-xs text-muted leading-relaxed">
              Simpan produk dan transaksi otomatis dengan akun Google Anda di wilayah aman.
            </p>
          </div>
          <div className="bg-surface border border-line p-4 rounded-2xl space-y-2 shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-ink">Lisensi Permanen</h3>
            <p className="text-xs text-muted leading-relaxed">
              Pengguna dengan Lisensi Permanen tetap dapat mengakses aplikasi penuh melalui PC maupun web.
            </p>
          </div>
        </div>

        {/* Call To Action */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          {onInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full sm:w-auto min-h-[52px] px-6 py-3 rounded-xl bg-accent text-white font-bold text-sm shadow-md hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-5 h-5" />
              <span>Install Aplikasi PWA Sekarang</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGoogleSignIn}
            className="w-full sm:w-auto min-h-[52px] px-6 py-3 rounded-xl bg-surface border border-line text-ink font-bold text-sm hover:bg-surface-subtle active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-5 h-5 text-accent" />
            <span>Masuk dengan Google (Trial)</span>
          </button>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl mx-auto w-full pt-6 border-t border-line text-center text-xs text-muted">
        <p>&copy; {new Date().getFullYear()} Kasir Esefha &bull; Didukung oleh Esefha Labs</p>
      </footer>
    </div>
  );
};
