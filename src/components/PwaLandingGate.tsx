import React from 'react';
import {
  Download,
  KeyRound,
  Smartphone,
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
            Solusi Kasir Modern untuk Usahamu
          </h1>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Catat transaksi penjualan dengan cepat, kelola produk dan stok, cetak struk profesional, serta amankan data usahamu langsung dari genggaman.
          </p>
        </div>

        {/* Download Action Card */}
        <div className="max-w-md mx-auto bg-surface border border-line rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-[0_4px_20px_rgba(23,43,77,0.04)]">
          <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent-soft-fg flex items-center justify-center mx-auto">
            <Smartphone className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-ink">Buka dan Instal di HP Androidmu</h2>
            <p className="text-xs text-muted leading-relaxed">
              Silakan buka tautan aplikasi ini langsung dari peramban HP Androidmu untuk menginstal aplikasi.
            </p>
          </div>

          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              if (typeof window !== 'undefined') {
                window.alert('Silakan buka halaman ini di browser HP Androidmu, lalu ketuk menu "Tambahkan ke Layar Utama" atau "Install App".');
              }
            }}
            className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-accent text-white font-bold text-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-5 h-5" />
            <span>Download &amp; Install untuk Android</span>
          </a>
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
