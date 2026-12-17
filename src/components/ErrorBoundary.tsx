import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    return {
      hasError: true,
      message: raw,
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="font-kasir min-h-dvh bg-canvas text-ink flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-danger-line p-5 space-y-3">
            <h1 className="text-base font-bold text-danger-fg">Terjadi Kesalahan Aplikasi</h1>
            <p className="text-sm text-ink leading-relaxed">
              Aplikasi mengalami kendala saat memproses data. Data lokal di perangkat Anda tetap aman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
