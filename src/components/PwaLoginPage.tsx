import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  PlayCircle,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import {saveLegalConsent} from '../config/hukum';
import {verifyStaffPin} from '../utils/pinCrypto';
import {
  formatLockoutRemaining,
  getOwnerPinLockoutStatus,
  hasOwnerPin,
  isValidOwnerPinFormat,
  saveOwnerPin,
  verifyOwnerPinWithLockout,
} from '../utils/ownerSecurity';
import {
  type ActiveCashierSession,
  type CachedLoginBranding,
  type StaffMemberRecord,
} from '../utils/staffAndBranding';
import {BrandLogo} from './BrandLogo';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';

interface PwaLoginPageProps {
  branding: CachedLoginBranding;
  staffList: StaffMemberRecord[];
  isSignedInOwner: boolean;
  ownerUid?: string | null;
  ownerEmail?: string | null;
  isCashierDeviceMode?: boolean;
  onToggleCashierDeviceMode?: (enabled: boolean) => void;
  onVerifyOwnerGoogleForPinReset?: () => Promise<{ok: boolean; error?: string}>;
  isSigningIn?: boolean;
  statusMessage?: string | null;
  onOwnerGoogleSignIn: () => void;
  onOwnerSignOut?: () => void;
  onContinueAsOwner: () => void;
  onStaffAuthenticated: (session: ActiveCashierSession) => void;
  onEnterDemoMode: () => void;
}

type LoginTab = 'owner' | 'staff';
type OwnerPendingAction = 'enter' | 'signout';

export const PwaLoginPage: React.FC<PwaLoginPageProps> = ({
  branding,
  staffList,
  isSignedInOwner,
  ownerUid = null,
  ownerEmail,
  isCashierDeviceMode = false,
  onVerifyOwnerGoogleForPinReset,
  isSigningIn = false,
  statusMessage = null,
  onOwnerGoogleSignIn,
  onOwnerSignOut,
  onContinueAsOwner,
  onStaffAuthenticated,
  onEnterDemoMode,
}) => {
  const effectiveOwnerUid = ownerUid || branding.ownerUid;
  const activeStaff = useMemo(
    () => staffList.filter((s) => s.isActive),
    [staffList],
  );
  const isBusinessOrDev =
    branding.accountTier === 'bisnis' ||
    branding.accountTier === 'developer' ||
    activeStaff.length > 0;

  const [ownerHasPin, setOwnerHasPin] = useState<boolean>(() =>
    hasOwnerPin(effectiveOwnerUid),
  );
  const [activeTab, setActiveTab] = useState<LoginTab>(
    isSignedInOwner && (isCashierDeviceMode || activeStaff.length > 0) ? 'staff' : 'owner',
  );
  const [isOwnerModalOpen, setIsOwnerModalOpen] = useState(false);
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  // State verifikasi PIN Owner
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [ownerPinError, setOwnerPinError] = useState<string | null>(null);
  const [ownerPinNotice, setOwnerPinNotice] = useState<string | null>(null);
  const [isVerifyingOwnerPin, setIsVerifyingOwnerPin] = useState(false);
  const [isResettingViaGoogle, setIsResettingViaGoogle] = useState(false);
  const [ownerResetMode, setOwnerResetMode] = useState(false);
  const [ownerPendingAction, setOwnerPendingAction] = useState<OwnerPendingAction>('enter');
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(() =>
    getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds,
  );

  // State buat PIN Owner baru (hanya setelah verifikasi ulang Google saat lupa PIN)
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [confirmOwnerPin, setConfirmOwnerPin] = useState('');

  // State login staff
  const [storeCode, setStoreCode] = useState(branding.kodeAkun || '');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [isVerifyingStaff, setIsVerifyingStaff] = useState(false);

  useEffect(() => {
    setOwnerHasPin(hasOwnerPin(effectiveOwnerUid));
    setLockoutSeconds(getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds);
  }, [effectiveOwnerUid]);

  useEffect(() => {
    if (isSignedInOwner && isCashierDeviceMode) {
      setActiveTab('staff');
    }
  }, [isSignedInOwner, isCashierDeviceMode]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const next = getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds;
      setLockoutSeconds(next);
      if (next <= 0) {
        setOwnerPinError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds, effectiveOwnerUid]);

  useEffect(() => {
    if (branding.kodeAkun && !storeCode) {
      setStoreCode(branding.kodeAkun);
    }
  }, [branding.kodeAkun, storeCode]);

  const canCustomLogo =
    branding.accountTier === 'reguler' ||
    branding.accountTier === 'bisnis' ||
    branding.accountTier === 'developer';
  const canCustomLogoBg =
    branding.accountTier === 'bisnis' || branding.accountTier === 'developer';

  const displayLogo = canCustomLogo ? branding.logoDataUrl : null;
  const displayBg = canCustomLogoBg ? branding.loginBgDataUrl : null;

  const isLockedToStaffView = isSignedInOwner && isCashierDeviceMode;

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);

    const cleanCode = storeCode.trim().toUpperCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanPin = pin.trim();

    if (!isSignedInOwner || !effectiveOwnerUid) {
      setStaffError(
        'Perangkat ini belum terhubung ke akun Owner Akun Bisnis. Minta Owner masuk sekali terlebih dahulu.',
      );
      return;
    }

    if (cleanCode && branding.kodeAkun && cleanCode !== branding.kodeAkun.toUpperCase()) {
      setStaffError('Kode akun pemilik usaha tidak cocok dengan perangkat ini.');
      return;
    }

    if (!cleanUsername || !cleanPin) {
      setStaffError('Masukkan username dan PIN kasir.');
      return;
    }

    const found = activeStaff.find((s) => s.username.toLowerCase() === cleanUsername);
    if (!found) {
      setStaffError('Username staff tidak ditemukan atau sedang nonaktif.');
      return;
    }

    setIsVerifyingStaff(true);
    try {
      const ok = await verifyStaffPin(cleanPin, found.pinSalt, found.pinHash);
      if (!ok) {
        setStaffError('PIN salah. Silakan periksa kembali.');
        return;
      }
      onStaffAuthenticated({
        role: 'staff',
        staffId: found.id,
        staffName: found.displayName,
        username: found.username,
        ownerUid: effectiveOwnerUid,
      });
    } finally {
      setIsVerifyingStaff(false);
    }
  };

  const handleSetupOwnerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerPinError(null);
    setOwnerPinNotice(null);

    if (!isValidOwnerPinFormat(newOwnerPin)) {
      setOwnerPinError('PIN Owner harus berupa 4 sampai 6 digit angka.');
      return;
    }
    if (newOwnerPin !== confirmOwnerPin) {
      setOwnerPinError('Konfirmasi PIN Owner tidak cocok.');
      return;
    }

    setIsVerifyingOwnerPin(true);
    try {
      await saveOwnerPin(effectiveOwnerUid, newOwnerPin);
      setOwnerHasPin(true);
      setOwnerResetMode(false);
      setNewOwnerPin('');
      setConfirmOwnerPin('');
      setOwnerPinInput('');
      setLockoutSeconds(0);
      setIsOwnerModalOpen(false);
      onContinueAsOwner();
    } catch (err) {
      setOwnerPinError(
        err instanceof Error ? err.message : 'Gagal menyimpan PIN Owner.',
      );
    } finally {
      setIsVerifyingOwnerPin(false);
    }
  };

  const handleVerifyOwnerPinSubmit = async (
    e: React.FormEvent,
    actionOverride?: OwnerPendingAction,
  ) => {
    e.preventDefault();
    setOwnerPinError(null);
    setOwnerPinNotice(null);

    const targetAction = actionOverride ?? ownerPendingAction;

    if (!effectiveOwnerUid) {
      setOwnerPinError('Akun Owner belum terhubung.');
      return;
    }

    setIsVerifyingOwnerPin(true);
    try {
      const result = await verifyOwnerPinWithLockout(effectiveOwnerUid, ownerPinInput);
      if (!result.ok) {
        setOwnerPinError(result.error || 'PIN Owner salah.');
        setLockoutSeconds(getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds);
        return;
      }
      setOwnerPinInput('');
      setLockoutSeconds(0);
      setIsOwnerModalOpen(false);
      if (targetAction === 'signout') {
        onOwnerSignOut?.();
      } else {
        onContinueAsOwner();
      }
    } finally {
      setIsVerifyingOwnerPin(false);
    }
  };

  const handleForgotOwnerPin = async () => {
    if (!onVerifyOwnerGoogleForPinReset) return;
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    setIsResettingViaGoogle(true);
    try {
      const res = await onVerifyOwnerGoogleForPinReset();
      if (res.ok) {
        setOwnerResetMode(true);
        setOwnerPinInput('');
        setNewOwnerPin('');
        setConfirmOwnerPin('');
        setOwnerPinNotice(
          'Akun Google Owner terverifikasi. Silakan buat PIN Owner baru.',
        );
      } else if (res.error) {
        setOwnerPinError(res.error);
      }
    } finally {
      setIsResettingViaGoogle(false);
    }
  };

  const handleVerifyOwnerGoogleToEnter = async () => {
    if (!onVerifyOwnerGoogleForPinReset) {
      setOwnerPinError('Verifikasi akun Google Owner belum tersedia di perangkat ini.');
      return;
    }
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    setIsResettingViaGoogle(true);
    try {
      const res = await onVerifyOwnerGoogleForPinReset();
      if (res.ok) {
        setIsOwnerModalOpen(false);
        onContinueAsOwner();
      } else if (res.error) {
        setOwnerPinError(res.error);
      }
    } finally {
      setIsResettingViaGoogle(false);
    }
  };

  const openOwnerModal = () => {
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    setOwnerPinInput('');
    setOwnerPendingAction('enter');
    setOwnerResetMode(false);
    setLockoutSeconds(getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds);
    setIsOwnerModalOpen(true);
  };

  const renderOwnerProtectedContent = (inModal = false) => {
    if (!isSignedInOwner) {
      return (
        <div className="space-y-3">
          <LegalConsentCheckbox
            checked={isLegalAgreed}
            onChange={(checked) => {
              setIsLegalAgreed(checked);
              if (checked) saveLegalConsent();
            }}
            idPrefix="pwa-owner-login"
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
            <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
          </button>
        </div>
      );
    }

    const showSetupForm = ownerResetMode;

    if (showSetupForm) {
      return (
        <form onSubmit={(e) => void handleSetupOwnerPin(e)} className="space-y-3.5 text-left">
          <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-ink">
              <p className="font-bold">Atur PIN Owner Baru</p>
              <p className="text-muted mt-0.5">
                Buat PIN baru agar akses Owner dan keluar akun tetap terlindungi.
              </p>
            </div>
          </div>

          {ownerPinNotice && (
            <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
          )}

          <div className="space-y-1">
            <label
              htmlFor={inModal ? 'modal-new-owner-pin' : 'new-owner-pin'}
              className="text-xs font-bold text-ink"
            >
              PIN Owner Baru (4–6 digit)
            </label>
            <input
              id={inModal ? 'modal-new-owner-pin' : 'new-owner-pin'}
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newOwnerPin}
              onChange={(e) => setNewOwnerPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Contoh: 123456"
              autoComplete="new-password"
              className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={inModal ? 'modal-confirm-owner-pin' : 'confirm-owner-pin'}
              className="text-xs font-bold text-ink"
            >
              Ulangi PIN Owner
            </label>
            <input
              id={inModal ? 'modal-confirm-owner-pin' : 'confirm-owner-pin'}
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmOwnerPin}
              onChange={(e) => setConfirmOwnerPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Ulangi PIN"
              autoComplete="new-password"
              className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
            />
          </div>

          {ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}

          <button
            type="submit"
            disabled={isVerifyingOwnerPin}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isVerifyingOwnerPin ? 'Menyimpan...' : 'Simpan PIN & Lanjut sebagai Owner'}
            </span>
          </button>

          {ownerResetMode && (
            <button
              type="button"
              onClick={() => {
                setOwnerResetMode(false);
                setOwnerPinError(null);
                setOwnerPinNotice(null);
              }}
              className="w-full text-center text-xs font-semibold text-muted hover:text-ink cursor-pointer"
            >
              Batal
            </button>
          )}
        </form>
      );
    }

    if (ownerHasPin) {
      const isLocked = lockoutSeconds > 0;
      return (
        <form
          onSubmit={(e) => void handleVerifyOwnerPinSubmit(e, 'enter')}
          className="space-y-3.5 text-left"
        >
          <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Akses Owner Dilindungi PIN
            </p>
            <p className="text-sm font-bold text-ink truncate">{branding.namaUsaha}</p>
            {branding.kodeAkun && (
              <p className="text-xs text-muted font-mono">Kode akun: {branding.kodeAkun}</p>
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor={inModal ? 'modal-owner-pin' : 'owner-pin-input'}
              className="text-xs font-bold text-ink"
            >
              Masukkan PIN Owner
            </label>
            <input
              id={inModal ? 'modal-owner-pin' : 'owner-pin-input'}
              type="password"
              inputMode="numeric"
              maxLength={6}
              disabled={isLocked}
              value={ownerPinInput}
              onChange={(e) => {
                setOwnerPinInput(e.target.value.replace(/\D/g, ''));
                setOwnerPinError(null);
              }}
              placeholder="PIN 4–6 digit"
              autoComplete="current-password"
              className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
            />
          </div>

          {isLocked && (
            <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
              Akses dikunci sementara. Coba lagi dalam {formatLockoutRemaining(lockoutSeconds)}.
            </p>
          )}

          {!isLocked && ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}

          <button
            type="submit"
            disabled={isVerifyingOwnerPin || isLocked || !ownerPinInput}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isVerifyingOwnerPin ? 'Memeriksa PIN...' : 'Lanjut sebagai Owner'}</span>
          </button>

          {onOwnerSignOut && (
            <button
              type="button"
              disabled={isSigningIn || isVerifyingOwnerPin || isLocked || !ownerPinInput}
              onClick={(e) => {
                setOwnerPendingAction('signout');
                void handleVerifyOwnerPinSubmit(e, 'signout');
              }}
              className="w-full min-h-[42px] rounded-xl bg-surface-subtle border border-line text-ink text-xs font-bold flex items-center justify-center gap-2 hover:border-danger-line hover:text-danger-fg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Keluar Akun Google (Perlu PIN)</span>
            </button>
          )}

          {onVerifyOwnerGoogleForPinReset && (
            <div className="text-center pt-1">
              <button
                type="button"
                disabled={isResettingViaGoogle}
                onClick={() => void handleForgotOwnerPin()}
                className="text-xs font-semibold text-accent hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 disabled:opacity-50"
              >
                {isResettingViaGoogle
                  ? 'Memverifikasi dengan Google...'
                  : 'Lupa PIN Owner? Verifikasi dengan Google'}
              </button>
            </div>
          )}
        </form>
      );
    }

    if (isBusinessOrDev) {
      return (
        <div className="space-y-3.5 text-left">
          <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-ink">
              <p className="font-bold">Verifikasi Akun Google Owner</p>
              <p className="text-muted mt-0.5">
                PIN Owner belum diatur di perangkat ini. Untuk masuk sebagai Owner, verifikasi akun Google Owner terlebih dahulu. Pengaturan PIN Owner hanya tersedia di menu{' '}
                <strong className="text-ink">Pengaturan &rarr; Keamanan Owner &amp; Kasir</strong> saat berada di sesi Owner.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Toko Terhubung
            </p>
            <p className="text-sm font-bold text-ink truncate">{branding.namaUsaha}</p>
            {branding.kodeAkun && (
              <p className="text-xs text-muted font-mono">Kode akun: {branding.kodeAkun}</p>
            )}
          </div>

          {ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}

          <button
            type="button"
            disabled={isResettingViaGoogle || isSigningIn}
            onClick={() => void handleVerifyOwnerGoogleToEnter()}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isResettingViaGoogle
                ? 'Memverifikasi dengan Google...'
                : 'Verifikasi Akun Google Owner'}
            </span>
          </button>

          <p className="text-[11px] text-muted text-center leading-relaxed">
            Demi keamanan, PIN Owner tidak dapat dibuat dari layar login.
          </p>
        </div>
      );
    }

    // Fallback untuk akun Trial / Reguler tunggal tanpa PIN
    return (
      <div className="space-y-3">
        <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-left space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Sesi Owner Terhubung
          </p>
          <p className="text-sm font-bold text-ink truncate">
            {ownerEmail || branding.namaUsaha}
          </p>
          {branding.kodeAkun && (
            <p className="text-xs text-muted font-mono">Kode akun: {branding.kodeAkun}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onContinueAsOwner}
          className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer"
        >
          <span>Lanjut sebagai Owner</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
        {onOwnerSignOut && (
          <button
            type="button"
            onClick={onOwnerSignOut}
            disabled={isSigningIn}
            className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink text-xs font-bold flex items-center justify-center gap-2 hover:border-danger-line hover:text-danger-fg transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Keluar Akun Google</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="font-kasir min-h-[100dvh] bg-canvas text-ink flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        <div className="rounded-2xl border border-line bg-surface overflow-hidden shadow-[0_6px_24px_rgba(23,43,77,0.06)]">
          {/* Area Branding Logo (Owner Reguler bisa ubah logo, Owner Bisnis bisa ubah logo + background) */}
          <div className="relative px-6 pt-8 pb-6 flex flex-col items-center justify-center text-center border-b border-line bg-surface-subtle overflow-hidden">
            {displayBg && (
              <>
                <img
                  src={displayBg}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/35" aria-hidden="true" />
              </>
            )}
            <div className="relative z-10 flex flex-col items-center gap-3">
              {displayLogo ? (
                <div className="w-20 h-20 rounded-2xl bg-surface border border-line p-2 flex items-center justify-center shadow-sm">
                  <img
                    src={displayLogo}
                    alt={branding.namaUsaha}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <BrandLogo
                  forceDarkSurface={Boolean(displayBg)}
                  className="h-12 sm:h-14 w-auto object-contain drop-shadow-xs"
                />
              )}

              <div>
                <h1
                  className={`text-lg font-extrabold tracking-tight ${
                    displayBg ? 'text-white drop-shadow-sm' : 'text-ink'
                  }`}
                >
                  {canCustomLogo ? branding.namaUsaha : 'MejaNota'}
                </h1>
                <p
                  className={`text-xs mt-0.5 ${
                    displayBg ? 'text-white/90' : 'text-muted'
                  }`}
                >
                  {isLockedToStaffView
                    ? 'Masuk Kasir Staff'
                    : branding.accountTier === 'developer'
                      ? 'Developer'
                      : branding.accountTier === 'bisnis'
                        ? 'Akun Bisnis'
                        : branding.accountTier === 'reguler'
                          ? 'Akun Reguler'
                          : 'Masuk untuk mulai bertransaksi'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Switch Owner vs Staff (disembunyikan pada Mode Perangkat Kasir) */}
            {!isLockedToStaffView && (
              <div
                role="tablist"
                aria-label="Pilih mode masuk"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'owner'}
                  onClick={() => setActiveTab('owner')}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'owner'
                      ? 'bg-surface text-accent shadow-xs border border-line'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Owner</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'staff'}
                  onClick={() => setActiveTab('staff')}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'staff'
                      ? 'bg-surface text-accent shadow-xs border border-line'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Staff Kasir</span>
                </button>
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3 py-2.5 text-xs font-medium"
              >
                {statusMessage}
              </div>
            )}

            {!isLockedToStaffView && activeTab === 'owner' ? (
              <div className="space-y-4">
                {renderOwnerProtectedContent(false)}

                {/* Sembunyikan Mode Demo saat perangkat sudah terhubung ke akun Owner */}
                {!isSignedInOwner && (
                  <div className="pt-3 border-t border-line space-y-2">
                    <button
                      type="button"
                      onClick={onEnterDemoMode}
                      className="w-full min-h-[44px] rounded-xl bg-surface-subtle border border-line text-ink text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:border-ink/40 transition-colors cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                      <span>Coba Mode Demo (Offline)</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void handleStaffSubmit(e)} className="space-y-3.5">
                {!isSignedInOwner ? (
                  <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-xs text-muted leading-relaxed">
                    Login staff khusus untuk toko dengan <strong className="text-ink">Akun Bisnis</strong>. Hubungkan perangkat ini ke akun Google Owner sekali agar staff bisa login memakai username dan PIN.
                  </div>
                ) : activeStaff.length === 0 ? (
                  <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-xs text-muted leading-relaxed">
                    Belum ada akun staff aktif. Masuk sebagai Owner lalu tambahkan akun staff (maks. 9) di menu Monitoring / Pengaturan.
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="staff-store-code" className="text-xs font-bold text-ink">
                        Kode Akun Pemilik Usaha
                      </label>
                      <input
                        id="staff-store-code"
                        type="text"
                        value={storeCode}
                        onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
                        placeholder="6 karakter kode toko"
                        maxLength={12}
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm font-mono uppercase text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
                      />
                    </div>

                    {activeStaff.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-muted">Pilih Cepat Staff:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {activeStaff.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setUsername(s.username);
                                setStaffError(null);
                              }}
                              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                username.toLowerCase() === s.username.toLowerCase()
                                  ? 'bg-accent-soft border-accent text-accent'
                                  : 'bg-surface-subtle border-line text-ink hover:border-ink/40'
                              }`}
                            >
                              {s.displayName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label htmlFor="staff-username" className="text-xs font-bold text-ink">
                        Username Staff
                      </label>
                      <input
                        id="staff-username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Contoh: kasir12"
                        autoComplete="username"
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="staff-pin" className="text-xs font-bold text-ink">
                        PIN (4–6 digit)
                      </label>
                      <input
                        id="staff-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Masukkan PIN"
                        autoComplete="current-password"
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
                      />
                    </div>

                    {staffError && (
                      <p role="alert" className="text-xs font-semibold text-danger-fg">
                        {staffError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isVerifyingStaff}
                      className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isVerifyingStaff ? 'Memeriksa PIN...' : 'Masuk sebagai Staff'}</span>
                    </button>
                  </>
                )}
              </form>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 text-center">
          {isLockedToStaffView && (
            <button
              type="button"
              onClick={openOwnerModal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer bg-transparent border-0 p-1"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Akses Owner</span>
            </button>
          )}
          <p className="text-[11px] text-muted">MejaNota &bull; Esefha Labs</p>
        </div>
      </div>

      {/* Modal Akses Owner saat Mode Perangkat Kasir aktif */}
      {isOwnerModalOpen && isLockedToStaffView && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-gate-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setIsOwnerModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-surface border border-line rounded-2xl p-5 space-y-4 shadow-xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <h2 id="owner-gate-modal-title" className="text-base font-bold text-ink truncate">
                  Akses Owner
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsOwnerModalOpen(false)}
                aria-label="Tutup dialog akses owner"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderOwnerProtectedContent(true)}
          </div>
        </div>
      )}
    </div>
  );
};
