import React from 'react';
import {
  isChunkLoadError,
  performCleanAssetReload,
} from '../utils/appRecovery';

interface ErrorBoundaryState {
  hasError: boolean;
  isAssetMismatch: boolean;
  isReloading: boolean;
  offlineWarning: boolean;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {
      hasError: false,
      isAssetMismatch: false,
      isReloading: false,
      offlineWarning: false,
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      isAssetMismatch: isChunkLoadError(error),
      isReloading: false,
      offlineWarning: false,
    };
  }

  override componentDidCatch(error: unknown): void {
    if (isChunkLoadError(error) && (typeof navigator === 'undefined' || navigator.onLine)) {
      void performCleanAssetReload({force: false});
    }
  }

  private handleCleanReload = async () => {
    this.setState({isReloading: true, offlineWarning: false});
    const didReload = await performCleanAssetReload({force: true});
    if (!didReload) {
      this.setState({isReloading: false, offlineWarning: true});
    }
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="font-kasir min-h-dvh bg-canvas text-ink flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-danger-line p-5 space-y-3 shadow-sm">
            <h1 className="text-base font-bold text-danger-fg">
              {this.state.isAssetMismatch
                ? 'Versi Baru Aplikasi Tersedia'
                : 'Terjadi Kesalahan Aplikasi'}
            </h1>
            <p className="text-sm text-ink leading-relaxed">
              {this.state.isAssetMismatch
                ? 'Sebagian file tampilan lama masih tersimpan di perangkat setelah pembaruan. Muat ulang untuk membuka versi terbaru — data usaha Anda tetap aman.'
                : 'Aplikasi mengalami kendala saat memproses tampilan. Data lokal di perangkat Anda tetap aman.'}
            </p>
            {this.state.offlineWarning && (
              <p className="rounded-xl border border-warn-line bg-warn-bg px-3 py-2 text-xs font-semibold text-warn-fg">
                Koneksi ke server belum tersedia. Cache lokal tetap dijaga agar aman — coba tekan
                tombol lagi saat sinyal stabil.
              </p>
            )}
            <button
              type="button"
              onClick={() => void this.handleCleanReload()}
              disabled={this.state.isReloading}
              className="w-full min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              {this.state.isReloading ? 'Memeriksa Koneksi...' : 'Muat Ulang Bersih'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
