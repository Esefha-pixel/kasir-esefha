import React, {useEffect, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  LogIn,
  Package,
  ReceiptText,
  Sparkles,
} from 'lucide-react';
import {saveLegalConsent} from '../config/hukum';
import {DEMO_LIMITS} from '../db/indexedDb';
import {isDesktopPlatform} from '../utils/deviceIdentity';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';

interface DemoLimitModalProps {
  isOpen: boolean;
  reason: 'transaction' | 'product';
  onClose: () => void;
  onGoogleSignIn: () => void;
  isSigningIn?: boolean;
}

export const DemoLimitModal: React.FC<DemoLimitModalProps> = ({
  isOpen,
  reason,
  onClose,
  onGoogleSignIn,
  isSigningIn = false,
}) => {
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsLegalAgreed(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isDesktop = isDesktopPlatform();
  const isTransaction = reason === 'transaction';
  const limitNumber = isTransaction
    ? DEMO_LIMITS.MAX_TRANSACTIONS
    : DEMO_LIMITS.MAX_PRODUCTS;

  return (
    <div
      className="font-kasir fixed inset-0 z-50 bg-canvas overflow-y-auto px-4 py-4 pb-20 text-ink"
      role="region"
      aria-labelledby="demo-limit-title"
    >
      <div className="w-full max-w-lg mx-auto ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {isTransaction ? (
              <ReceiptText className="w-5 h-5" />
            ) : (
              <Package className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0">
            <h2 id="demo-limit-title" className="text-lg font-bold tracking-tight text-ink truncate">
              Batas {isTransaction ? 'Transaksi' : 'Produk'} Demo Tercapai
            </h2>
            <p className="text-xs text-muted truncate flex items-center gap-1">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Mode Demo · Maksimal {limitNumber} {isTransaction ? 'transaksi' : 'produk/jasa'}</span>
            </p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-2">
            <p className="text-sm font-semibold text-ink leading-relaxed">
              {isDesktop
                ? 'Batas Mode Demo tercapai. Masuk dengan Google khusus Owner Akun Bisnis aktif, atau lanjutkan pakai Akun Reguler / Trial melalui HP dan Tablet.'
                : 'Ini Mode Demo. Silakan masuk dengan Google di HP atau Tablet untuk memulai trial 14 hari dan menyimpan data secara permanen.'}
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Pada Mode Demo, Anda dibatasi maksimal {limitNumber}{' '}
              {isTransaction ? 'transaksi' : 'produk/jasa'}. Data demo hanya berada sementara di memori sesi aktif (tidak disimpan di perangkat maupun cloud) dan akan hilang saat halaman dimuat ulang.
            </p>
          </div>

          <div className="space-y-2 pt-1 text-xs sm:text-sm">
            <p className="font-bold text-xs uppercase tracking-wider text-muted">
              {isDesktop ? 'Akses Akun Resmi:' : 'Keuntungan Masuk dengan Google:'}
            </p>
            <ul className="space-y-2 text-ink">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-ok-fg shrink-0 mt-0.5" />
                <span>
                  <strong>Batas demo hilang</strong> — akses penuh untuk transaksi &amp; produk tanpa batas.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-ok-fg shrink-0 mt-0.5" />
                <span>
                  {isDesktop ? (
                    <>
                      <strong>Akun Reguler &amp; Trial 14 hari</strong> tersedia di aplikasi PWA HP dan Tablet.
                    </>
                  ) : (
                    <>
                      <strong>Masa trial 14 hari gratis</strong> otomatis aktif sejak pertama kali login di HP atau Tablet.
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Cloud className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <span>
                  <strong>Akun Bisnis</strong> mendukung akses penuh di komputer/browser web serta sinkronisasi cloud multi-perangkat &amp; staff kasir.
                </span>
              </li>
            </ul>
          </div>

          <div className="pt-2 space-y-2.5">
            <LegalConsentCheckbox
              checked={isLegalAgreed}
              onChange={(checked) => {
                setIsLegalAgreed(checked);
                if (checked) saveLegalConsent();
              }}
              idPrefix="demo-modal-login"
            />

            <button
              type="button"
              onClick={() => {
                if (!isLegalAgreed) return;
                saveLegalConsent();
                onGoogleSignIn();
              }}
              disabled={isSigningIn || !isLegalAgreed}
              className="w-full min-h-[48px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {isSigningIn
                  ? 'Menghubungkan...'
                  : isDesktop
                    ? 'Masuk dengan Google (Owner Bisnis)'
                    : 'Masuk dengan Google & Mulai Trial'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-xs font-semibold text-ink hover:border-ink/40 transition-colors cursor-pointer"
            >
              Lanjut Coba Nanti (Kembali)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
