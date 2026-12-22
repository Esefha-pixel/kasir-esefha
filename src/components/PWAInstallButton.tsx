import {Download, Smartphone, X} from 'lucide-react';
import React, {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {isDesktopPlatform} from '../utils/deviceIdentity';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const isDesktop = isDesktopPlatform();
  const [showManualGuide, setShowManualGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowManualGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="font-kasir w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-surface border border-line text-ink px-4 py-2.5 text-sm font-bold hover:border-ink/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink shadow-[0_1px_2px_rgba(23,43,77,0.03)]"
      >
        {isIOS ? (
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>Pasang Aplikasi</span>
      </button>

      {showManualGuide && (
        <div
          className="font-kasir fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full max-w-sm bg-surface border border-line rounded-2xl text-ink p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <h3 id="install-guide-title" className="text-base font-bold text-ink">
                {isIOS
                  ? 'Cara Pasang di iPhone / iPad'
                  : isDesktop
                    ? 'Cara Pasang PWA Desktop'
                    : 'Cara Pasang Aplikasi'}
              </h3>
              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm leading-relaxed text-muted list-decimal list-inside">
                <li>
                  Buka halaman ini menggunakan browser <strong className="text-ink">Safari</strong>.
                </li>
                <li>
                  Ketuk tombol <strong className="text-ink">Bagikan (ikon kotak panah atas)</strong>{' '}
                  di bilah Safari.
                </li>
                <li>
                  Geser ke bawah lalu pilih{' '}
                  <strong className="text-ink">Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-ink">Tambah</strong> di pojok kanan atas.
                </li>
              </ol>
            ) : isDesktop ? (
              <ol className="space-y-2.5 text-sm leading-relaxed text-muted list-decimal list-inside">
                <li>
                  Gunakan browser <strong className="text-ink">Chrome</strong> atau{' '}
                  <strong className="text-ink">Edge</strong> di komputer.
                </li>
                <li>
                  Klik ikon <strong className="text-ink">Instal aplikasi</strong> di sisi kanan bilah
                  alamat URL, atau buka menu titik tiga <strong className="text-ink">(⋮)</strong>.
                </li>
                <li>
                  Pilih <strong className="text-ink">Instal MejaNota</strong> agar aplikasi berjalan
                  dalam jendela desktop.
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm leading-relaxed text-muted">
                <div>
                  <p className="font-bold text-ink">Android / Chrome / Edge:</p>
                  <p className="mt-0.5">
                    Ketuk ikon titik tiga <strong className="text-ink">(⋮)</strong> di pojok kanan
                    atas browser, lalu pilih{' '}
                    <strong className="text-ink">Instal aplikasi</strong> atau{' '}
                    <strong className="text-ink">Tambahkan ke layar utama</strong>.
                  </p>
                </div>
                <div className="pt-2 border-t border-dashed border-line">
                  <p className="font-bold text-ink">iPhone / iPad (Safari):</p>
                  <p className="mt-0.5">
                    Ketuk tombol <strong className="text-ink">Bagikan (Share)</strong>, geser ke
                    bawah, lalu pilih <strong className="text-ink">Tambah ke Layar Utama</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowManualGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
