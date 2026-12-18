import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  KeyRound,
  LogIn,
  LogOut,
  PlayCircle,
  Store,
  UserCheck,
} from 'lucide-react';
import {saveLegalConsent} from '../config/hukum';
import {verifyStaffPin} from '../utils/pinCrypto';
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
  ownerEmail?: string | null;
  isSigningIn?: boolean;
  statusMessage?: string | null;
  onOwnerGoogleSignIn: () => void;
  onOwnerSignOut?: () => void;
  onContinueAsOwner: () => void;
  onStaffAuthenticated: (session: ActiveCashierSession) => void;
  onEnterDemoMode: () => void;
}

type LoginTab = 'owner' | 'staff';

export const PwaLoginPage: React.FC<PwaLoginPageProps> = ({
  branding,
  staffList,
  isSignedInOwner,
  ownerEmail,
  isSigningIn = false,
  statusMessage = null,
  onOwnerGoogleSignIn,
  onOwnerSignOut,
  onContinueAsOwner,
  onStaffAuthenticated,
  onEnterDemoMode,
}) => {
  const [activeTab, setActiveTab] = useState<LoginTab>(
    isSignedInOwner && staffList.some((s) => s.isActive) ? 'staff' : 'owner',
  );
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  const [storeCode, setStoreCode] = useState(branding.kodeAkun || '');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [isVerifyingStaff, setIsVerifyingStaff] = useState(false);

  const canCustomLogo =
    branding.accountTier === 'reguler' ||
    branding.accountTier === 'bisnis' ||
    branding.accountTier === 'developer';
  const canCustomLogoBg =
    branding.accountTier === 'bisnis' || branding.accountTier === 'developer';

  const displayLogo = canCustomLogo ? branding.logoDataUrl : null;
  const displayBg = canCustomLogoBg ? branding.loginBgDataUrl : null;

  const activeStaff = useMemo(
    () => staffList.filter((s) => s.isActive),
    [staffList],
  );

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);

    const cleanCode = storeCode.trim().toUpperCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanPin = pin.trim();

    if (!isSignedInOwner || !branding.ownerUid) {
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
        ownerUid: branding.ownerUid,
      });
    } finally {
      setIsVerifyingStaff(false);
    }
  };

  return (
    <div className="font-kasir min-h-[100dvh] bg-canvas text-ink flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        <div
          className={`rounded-2xl border border-line bg-surface overflow-hidden shadow-[0_6px_24px_rgba(23,43,77,0.06)]`}
        >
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
                <div
                  className="absolute inset-0 bg-black/35"
                  aria-hidden="true"
                />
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
                  {canCustomLogo ? branding.namaUsaha : 'Kasir Esefha'}
                </h1>
                <p
                  className={`text-xs mt-0.5 ${
                    displayBg ? 'text-white/90' : 'text-muted'
                  }`}
                >
                  {branding.accountTier === 'developer'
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
            {/* Switch Owner vs Staff */}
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

            {statusMessage && (
              <div
                role="status"
                className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3 py-2.5 text-xs font-medium"
              >
                {statusMessage}
              </div>
            )}

            {activeTab === 'owner' ? (
              <div className="space-y-4">
                {isSignedInOwner ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-left space-y-0.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Sesi Owner Terhubung
                      </p>
                      <p className="text-sm font-bold text-ink truncate">
                        {ownerEmail || branding.namaUsaha}
                      </p>
                      {branding.kodeAkun && (
                        <p className="text-xs text-muted font-mono">
                          Kode akun: {branding.kodeAkun}
                        </p>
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
                ) : (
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
                )}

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

        <p className="text-center text-[11px] text-muted">
          Kasir Esefha &bull; Esefha Labs
        </p>
      </div>
    </div>
  );
};
