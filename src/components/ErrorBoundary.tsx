import React from 'react';
import {
  isChunkLoadError,
  performCleanAssetReload,
} from '../utils/appRecovery';

interface ErrorBoundaryState {
  hasError: boolean;
  isAssetMismatch: boolean;
  isReloading: boolean;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, isAssetMismatch: false, isReloading: false};
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      isAssetMismatch: isChunkLoadError(error),
      isReloading: false,
    };
  }

  override componentDidCatch(error: unknown): void {
    if (isChunkLoadError(error) && (typeof navigator === 'undefined' || navigator.onLine)) {
      void performCleanAssetReload({force: false, bustUrlCache: true});
    }
  }

  private handleCleanReload = () => {
    this.setState({isReloading: true});
    void performCleanAssetReload({force: true, bustUrlCache: true});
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
            <button
              type="button"
              onClick={this.handleCleanReload}
              disabled={this.state.isReloading}
              className="w-full min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              {this.state.isReloading ? 'Memuat Ulang...' : 'Muat Ulang Bersih'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
