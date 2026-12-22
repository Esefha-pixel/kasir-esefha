import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
  Cloud,
  LogIn,
  Package,
  ReceiptText,
  Sparkles,
  X,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-limit-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-line text-ink p-5 sm:p-6 space-y-4 shadow-xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center shrink-0">
              {isTransaction ? (
                <ReceiptText className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Package className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-lg text-[11px] font-bold px-2 py-0.5 bg-accent-soft text-accent-soft-fg uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>Mode Demo</span>
              </span>
              <h2 id="demo-limit-title" className="text-base sm:text-lg font-bold text-ink mt-0.5">
                Batas {isTransaction ? 'Transaksi' : 'Produk'} Demo Tercapai
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-muted hover:text-ink rounded-xl min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
          <p className="font-bold text-ink text-xs uppercase tracking-wider text-muted">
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
            className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
          >
            Lanjut Coba Nanti (Tutup)
          </button>
        </div>
      </div>
    </div>
  );
};
