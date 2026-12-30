import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Store,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {saveLegalConsent} from '../config/hukum';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {isDesktopPlatform} from '../utils/deviceIdentity';
import {verifyStaffPin} from '../utils/pinCrypto';
import {
  formatLockoutRemaining,
  formatOwnerRecoveryKeyInput,
  getOwnerPinLockoutStatus,
  getOwnerRecoveryLockoutStatus,
  getStaffPinLockoutStatus,
  hasOwnerPin,
  hasOwnerRecoveryKey,
  isOwnerPinSetupAllowed,
  isOwnerSecurityDirty,
  issueNewOwnerRecoveryKey,
  isValidNewOwnerPinFormat,
  recordStaffPinFailure,
  resetStaffPinLockout,
  saveOwnerPin,
  verifyOwnerPinWithLockout,
  verifyOwnerRecoveryKeyWithLockout,
} from '../utils/ownerSecurity';
import {
  isStaffCacheStale,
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
  isCloudSyncEnabled?: boolean;
  isSubscriptionInactive?: boolean;
  securityRevision?: number;
  onSyncOwnerSecurity?: () => Promise<{
    synced: boolean;
    cloudHasPin?: boolean;
    cloudHasRecovery?: boolean;
    reason?: string;
    subscriptionInactive?: boolean;
    error?: string;
  }>;
  onReauthenticateOwner?: (
    expectedUid: string,
  ) => Promise<{ok: boolean; verifiedAt?: number; error?: string}>;
  onRefreshStaffCache?: () => Promise<StaffMemberRecord[]>;
  isSigningIn?: boolean;
  statusMessage?: string | null;
  onOwnerGoogleSignIn: () => void;
  onOwnerSignOut?: () => void;
  onContinueAsOwner: () => void;
  onStaffAuthenticated: (session: ActiveCashierSession) => void;
  onEnterDemoMode?: () => void;
  onEnterFreeMode?: () => void;
  isFreeModeActive?: boolean;
}

type LoginTab = 'owner' | 'staff';
type OwnerPendingAction = 'enter' | 'signout';
type CloudSecurityCheckStatus =
  | 'idle'
  | 'loading'
  | 'empty'
  | 'subscription_inactive'
  | 'error';

export const PwaLoginPage: React.FC<PwaLoginPageProps> = ({
  branding,
  staffList,
  isSignedInOwner,
  ownerUid = null,
  ownerEmail,
  isCashierDeviceMode = false,
  isCloudSyncEnabled = false,
  isSubscriptionInactive = false,
  securityRevision = 0,
  onSyncOwnerSecurity,
  onReauthenticateOwner,
  onRefreshStaffCache,
  isSigningIn = false,
  statusMessage = null,
  onOwnerGoogleSignIn,
  onOwnerSignOut,
  onContinueAsOwner,
  onStaffAuthenticated,
}) => {
  const effectiveOwnerUid = ownerUid || branding.ownerUid;
  const activeStaff = useMemo(
    () => staffList.filter((s) => s.isActive),
    [staffList],
  );
  const isBusinessOrDev =
    branding.accountTier === 'bisnis' ||
    branding.accountTier === 'reguler' ||
    branding.accountTier === 'developer' ||
    activeStaff.length > 0;

  const [ownerHasPin, setOwnerHasPin] = useState<boolean>(() =>
    hasOwnerPin(effectiveOwnerUid),
  );
  const [ownerHasRecovery, setOwnerHasRecovery] = useState<boolean>(() =>
    hasOwnerRecoveryKey(effectiveOwnerUid),
  );
  const [ownerPinSetupAllowed, setOwnerPinSetupAllowed] = useState<boolean>(() =>
    isOwnerPinSetupAllowed(effectiveOwnerUid),
  );
  const [ownerSecurityDirty, setOwnerSecurityDirty] = useState<boolean>(() =>
    isOwnerSecurityDirty(effectiveOwnerUid),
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
  const [ownerRecoveryMode, setOwnerRecoveryMode] = useState(false);
  const [ownerRecoveryInput, setOwnerRecoveryInput] = useState('');
  const [isVerifyingRecovery, setIsVerifyingRecovery] = useState(false);
  const [ownerResetMode, setOwnerResetMode] = useState(false);
  const [resetAuthorizedByRecovery, setResetAuthorizedByRecovery] = useState(false);
  const [setupFlowKind, setSetupFlowKind] = useState<'initial' | 'reset'>('initial');
  const [newRecoveryKeyOnce, setNewRecoveryKeyOnce] = useState<string | null>(null);
  const [hasSavedNewKeyAck, setHasSavedNewKeyAck] = useState(false);
  const [hasCopiedNewKey, setHasCopiedNewKey] = useState(false);
  const [ownerPendingAction, setOwnerPendingAction] = useState<OwnerPendingAction>('enter');
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(() =>
    getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds,
  );
  const [recoveryLockoutSeconds, setRecoveryLockoutSeconds] = useState<number>(() =>
    getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds,
  );

  // State buat PIN Owner baru (hanya setelah Kode Pemulihan, reset Admin, atau verifikasi ulang Google)
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [confirmOwnerPin, setConfirmOwnerPin] = useState('');
  const [ownerReauthVerifiedAt, setOwnerReauthVerifiedAt] = useState<number | null>(null);
  const [isReauthenticatingOwner, setIsReauthenticatingOwner] = useState(false);
  const [cloudCheckStatus, setCloudCheckStatus] = useState<CloudSecurityCheckStatus>('idle');
  const [cloudHasRemoteData, setCloudHasRemoteData] = useState(false);
  const [cloudCheckError, setCloudCheckError] = useState<string | null>(null);
  const isOnline = useOnlineStatus();
  const REAUTH_MAX_AGE_MS = 5 * 60 * 1000;

  const shouldCheckSecurityWithCloud =
    isBusinessOrDev || isCashierDeviceMode || isSubscriptionInactive || ownerHasPin;
  const isSubscriptionBlocked =
    isSubscriptionInactive ||
    cloudCheckStatus === 'subscription_inactive' ||
    (shouldCheckSecurityWithCloud && !isCloudSyncEnabled);
  const requiresOwnerPinProtection =
    shouldCheckSecurityWithCloud || cloudCheckStatus === 'subscription_inactive';

  // State login staff
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [isVerifyingStaff, setIsVerifyingStaff] = useState(false);
  const [staffLockoutSeconds, setStaffLockoutSeconds] = useState<number>(() =>
    getStaffPinLockoutStatus(effectiveOwnerUid, '').remainingSeconds,
  );

  const refreshLocalSecurityFlags = useCallback(() => {
    setOwnerHasPin(hasOwnerPin(effectiveOwnerUid));
    setOwnerHasRecovery(hasOwnerRecoveryKey(effectiveOwnerUid));
    setOwnerPinSetupAllowed(isOwnerPinSetupAllowed(effectiveOwnerUid));
    setOwnerSecurityDirty(isOwnerSecurityDirty(effectiveOwnerUid));
  }, [effectiveOwnerUid]);

  const runCloudSecurityCheck = useCallback(async () => {
    if (!isSignedInOwner || !effectiveOwnerUid) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudCheckStatus('idle');
      setCloudCheckError(null);
      return;
    }
    if (!isCloudSyncEnabled && !shouldCheckSecurityWithCloud) {
      setCloudCheckStatus('idle');
      setCloudCheckError(null);
      return;
    }
    if (!onSyncOwnerSecurity) {
      setCloudCheckStatus(isCloudSyncEnabled ? 'idle' : 'subscription_inactive');
      return;
    }
    setCloudCheckStatus('loading');
    setCloudCheckError(null);
    try {
      const res = await onSyncOwnerSecurity();
      const localPinNow = hasOwnerPin(effectiveOwnerUid);
      const localRecNow = hasOwnerRecoveryKey(effectiveOwnerUid);
      const setupAllowedNow = isOwnerPinSetupAllowed(effectiveOwnerUid);
      setOwnerHasPin(localPinNow);
      setOwnerHasRecovery(localRecNow);
      setOwnerPinSetupAllowed(setupAllowedNow);
      setOwnerSecurityDirty(isOwnerSecurityDirty(effectiveOwnerUid));
      setCloudHasRemoteData(Boolean(res.cloudHasPin || res.cloudHasRecovery));

      if (res.subscriptionInactive || res.reason === 'subscription_inactive') {
        setCloudCheckStatus('subscription_inactive');
        setCloudCheckError(res.error || 'Langganan tidak aktif. Perpanjang atau hubungi admin.');
        return;
      }
      if (!res.synced) {
        setCloudCheckStatus('error');
        setCloudCheckError(res.error || 'Gagal mengambil PIN dari cloud.');
        return;
      }
      if (localPinNow || localRecNow || setupAllowedNow) {
        setCloudCheckStatus('idle');
        return;
      }
      if (res.cloudHasPin === true || res.cloudHasRecovery === true) {
        setCloudCheckStatus('error');
        setCloudCheckError('PIN ada di cloud, tetapi belum berhasil disimpan di perangkat ini.');
        return;
      }
      setCloudCheckStatus('empty');
    } catch (err) {
      setCloudCheckStatus('error');
      setCloudCheckError(err instanceof Error ? err.message : 'Gagal mengambil PIN dari cloud.');
    }
  }, [
    isSignedInOwner,
    effectiveOwnerUid,
    isCloudSyncEnabled,
    shouldCheckSecurityWithCloud,
    onSyncOwnerSecurity,
  ]);

  useEffect(() => {
    refreshLocalSecurityFlags();
    setOwnerReauthVerifiedAt(null);
    setLockoutSeconds(getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds);
    setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds);
  }, [effectiveOwnerUid, securityRevision, refreshLocalSecurityFlags]);

  useEffect(() => {
    if (!isSignedInOwner || !onSyncOwnerSecurity || !isOnline) return;
    if (!isCloudSyncEnabled && !shouldCheckSecurityWithCloud) return;
    void runCloudSecurityCheck();
  }, [
    isSignedInOwner,
    isCloudSyncEnabled,
    shouldCheckSecurityWithCloud,
    onSyncOwnerSecurity,
    isOnline,
    runCloudSecurityCheck,
  ]);

  useEffect(() => {
    setStaffLockoutSeconds(getStaffPinLockoutStatus(effectiveOwnerUid, username).remainingSeconds);
  }, [effectiveOwnerUid, username]);

  useEffect(() => {
    if (isSignedInOwner && isCashierDeviceMode) {
      setActiveTab('staff');
    }
  }, [isSignedInOwner, isCashierDeviceMode]);

  useEffect(() => {
    if (lockoutSeconds <= 0 && recoveryLockoutSeconds <= 0 && staffLockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const nextPin = getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds;
      const nextRec = getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds;
      const nextStaff = getStaffPinLockoutStatus(effectiveOwnerUid, username).remainingSeconds;
      setLockoutSeconds(nextPin);
      setRecoveryLockoutSeconds(nextRec);
      setStaffLockoutSeconds(nextStaff);
      if (nextPin <= 0 && nextRec <= 0) {
        setOwnerPinError(null);
      }
      if (nextStaff <= 0) {
        setStaffError((prev) =>
          prev && prev.includes('dikunci sementara') ? null : prev,
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds, recoveryLockoutSeconds, staffLockoutSeconds, effectiveOwnerUid, username]);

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

    const cleanUsername = username.trim().toLowerCase();
    const cleanPin = pin.trim();

    if (!isSignedInOwner || !effectiveOwnerUid) {
      setStaffError(
        'Perangkat ini belum terhubung ke akun Owner Reguler atau Bisnis. Minta Owner masuk sekali terlebih dahulu.',
      );
      return;
    }

    if (!cleanUsername || !cleanPin) {
      setStaffError('Masukkan username dan PIN kasir.');
      return;
    }

    const lockStatus = getStaffPinLockoutStatus(effectiveOwnerUid, cleanUsername);
    if (lockStatus.isLocked) {
      setStaffLockoutSeconds(lockStatus.remainingSeconds);
      setStaffError(
        `Akun staff dikunci sementara. Coba lagi dalam ${formatLockoutRemaining(lockStatus.remainingSeconds)}.`,
      );
      return;
    }

    setIsVerifyingStaff(true);
    try {
      let candidateList = activeStaff;
      if (
        onRefreshStaffCache &&
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        isStaffCacheStale(effectiveOwnerUid, 5 * 60 * 1000)
      ) {
        try {
          const freshStaff = await onRefreshStaffCache();
          candidateList = freshStaff.filter((s) => s.isActive);
        } catch {
          // Gunakan cache lokal jika gagal terhubung ke cloud
        }
      }

      const found = candidateList.find((s) => s.username.toLowerCase() === cleanUsername);
      if (!found) {
        setStaffError('Username staff tidak ditemukan atau sedang nonaktif.');
        return;
      }

      const ok = await verifyStaffPin(cleanPin, found.pinSalt, found.pinHash);
      if (!ok) {
        const failure = recordStaffPinFailure(effectiveOwnerUid, cleanUsername);
        setStaffLockoutSeconds(
          getStaffPinLockoutStatus(effectiveOwnerUid, cleanUsername).remainingSeconds,
        );
        setStaffError(failure.error);
        return;
      }
      resetStaffPinLockout(effectiveOwnerUid, cleanUsername);
      setStaffLockoutSeconds(0);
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

  const handleStartInitialOwnerPinSetup = async () => {
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    if (!isOnline) {
      setOwnerPinError(
        'Koneksi internet terputus. Internet dibutuhkan untuk verifikasi ulang akun Google dan penyiapan PIN Owner.',
      );
      return;
    }
    if (!effectiveOwnerUid || !onReauthenticateOwner) {
      setOwnerPinError('Verifikasi ulang akun Google belum siap. Coba muat ulang halaman.');
      return;
    }

    setIsReauthenticatingOwner(true);
    try {
      const reauth = await onReauthenticateOwner(effectiveOwnerUid);
      if (!reauth.ok) {
        setOwnerPinError(reauth.error || 'Gagal memverifikasi ulang akun Google.');
        return;
      }

      // Periksa ulang cloud sebelum membuka form penyiapan awal agar PIN perangkat lain tidak tertimpa.
      if (onSyncOwnerSecurity) {
        setCloudCheckStatus('loading');
        setCloudCheckError(null);
        const syncRes = await onSyncOwnerSecurity();
        const pinNow = hasOwnerPin(effectiveOwnerUid);
        const recNow = hasOwnerRecoveryKey(effectiveOwnerUid);
        const allowedNow = isOwnerPinSetupAllowed(effectiveOwnerUid);
        setOwnerHasPin(pinNow);
        setOwnerHasRecovery(recNow);
        setOwnerPinSetupAllowed(allowedNow);
        setOwnerSecurityDirty(isOwnerSecurityDirty(effectiveOwnerUid));
        setCloudHasRemoteData(Boolean(syncRes.cloudHasPin || syncRes.cloudHasRecovery));

        if (syncRes.subscriptionInactive || syncRes.reason === 'subscription_inactive') {
          setCloudCheckStatus('subscription_inactive');
          setSetupFlowKind('initial');
          setResetAuthorizedByRecovery(false);
          setOwnerReauthVerifiedAt(reauth.verifiedAt ?? Date.now());
          setNewOwnerPin('');
          setConfirmOwnerPin('');
          setOwnerPinNotice(
            'Verifikasi Google berhasil. Langganan tidak aktif — buat PIN 6 digit LOKAL (ditandai belum tersinkron, berlaku 5 menit).',
          );
          return;
        }
        if (!syncRes.synced) {
          setCloudCheckStatus('error');
          setCloudCheckError(syncRes.error || 'Gagal mengambil PIN dari cloud.');
          setOwnerPinError('Gagal mengambil PIN dari cloud. Periksa koneksi lalu tekan Coba Lagi.');
          return;
        }
        if (pinNow) {
          setCloudCheckStatus('idle');
          setOwnerPinNotice('PIN Owner ditemukan di cloud. Masukkan PIN Owner Anda untuk masuk.');
          return;
        }
        if (recNow) {
          setCloudCheckStatus('idle');
          setOwnerPinNotice(
            'Kode Pemulihan ditemukan di cloud. Gunakan Kode Pemulihan untuk masuk dan mengatur ulang PIN.',
          );
          return;
        }
        if (syncRes.cloudHasPin === true || syncRes.cloudHasRecovery === true) {
          setCloudCheckStatus('error');
          setOwnerPinError('Gagal mengambil data keamanan dari cloud. Silakan tekan Coba Lagi.');
          return;
        }
        setCloudCheckStatus('empty');
      }

      setSetupFlowKind('initial');
      setResetAuthorizedByRecovery(false);
      setOwnerReauthVerifiedAt(reauth.verifiedAt ?? Date.now());
      setNewOwnerPin('');
      setConfirmOwnerPin('');
      setOwnerPinNotice(
        'Verifikasi kata sandi Google berhasil. Buat PIN Owner 6 digit baru (berlaku 5 menit).',
      );
    } finally {
      setIsReauthenticatingOwner(false);
    }
  };

  const handleStartLegacyPinResetWithGoogle = async () => {
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    if (!isOnline) {
      setOwnerPinError(
        'Koneksi internet dibutuhkan untuk memverifikasi kata sandi Google pemilik.',
      );
      return;
    }
    if (!effectiveOwnerUid || !onReauthenticateOwner) {
      setOwnerPinError('Verifikasi ulang akun Google belum siap. Coba muat ulang halaman.');
      return;
    }

    setIsReauthenticatingOwner(true);
    try {
      const reauth = await onReauthenticateOwner(effectiveOwnerUid);
      if (!reauth.ok) {
        setOwnerPinError(reauth.error || 'Gagal memverifikasi ulang akun Google.');
        return;
      }
      setSetupFlowKind('reset');
      setResetAuthorizedByRecovery(false);
      setOwnerResetMode(true);
      setOwnerReauthVerifiedAt(reauth.verifiedAt ?? Date.now());
      setNewOwnerPin('');
      setConfirmOwnerPin('');
      setOwnerPinNotice(
        'Verifikasi kata sandi Google berhasil. Buat PIN Owner 6 digit baru dan simpan Kode Pemulihan yang akan ditampilkan.',
      );
    } finally {
      setIsReauthenticatingOwner(false);
    }
  };

  const handleSetupOwnerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerPinError(null);
    setOwnerPinNotice(null);

    // Penyiapan awal & reset berbasis Google wajib masih dalam jendela 5 menit sejak verifikasi kata sandi Google.
    if (!resetAuthorizedByRecovery && !ownerPinSetupAllowed) {
      if (
        ownerReauthVerifiedAt === null ||
        Date.now() - ownerReauthVerifiedAt > REAUTH_MAX_AGE_MS
      ) {
        setOwnerReauthVerifiedAt(null);
        setOwnerResetMode(false);
        setOwnerPinError(
          'Batas waktu 5 menit verifikasi ulang Google sudah habis. Ulangi verifikasi kata sandi Google.',
        );
        return;
      }
    }

    if (!isValidNewOwnerPinFormat(newOwnerPin)) {
      setOwnerPinError('PIN Owner baru harus berupa 6 digit angka.');
      return;
    }
    if (newOwnerPin !== confirmOwnerPin) {
      setOwnerPinError('Konfirmasi PIN Owner tidak cocok.');
      return;
    }

    const wasInitial = !ownerHasPin && !ownerResetMode;
    setIsVerifyingOwnerPin(true);
    try {
      await saveOwnerPin(effectiveOwnerUid, newOwnerPin);
      const rotatedKey = await issueNewOwnerRecoveryKey(effectiveOwnerUid);
      let nextCloudStatus: CloudSecurityCheckStatus =
        isSubscriptionBlocked ? 'subscription_inactive' : 'idle';
      if (onSyncOwnerSecurity && isOnline) {
        const syncRes = await onSyncOwnerSecurity();
        if (syncRes.subscriptionInactive || syncRes.reason === 'subscription_inactive') {
          nextCloudStatus = 'subscription_inactive';
        }
      }
      setOwnerHasPin(true);
      setOwnerHasRecovery(true);
      setOwnerPinSetupAllowed(false);
      setOwnerSecurityDirty(isOwnerSecurityDirty(effectiveOwnerUid));
      setOwnerReauthVerifiedAt(null);
      setOwnerResetMode(false);
      setResetAuthorizedByRecovery(false);
      setOwnerRecoveryMode(false);
      setCloudCheckStatus(nextCloudStatus);
      setSetupFlowKind(wasInitial ? 'initial' : 'reset');
      setNewOwnerPin('');
      setConfirmOwnerPin('');
      setOwnerPinInput('');
      setOwnerRecoveryInput('');
      setLockoutSeconds(0);
      setRecoveryLockoutSeconds(0);
      setNewRecoveryKeyOnce(rotatedKey);
      setHasSavedNewKeyAck(false);
      setHasCopiedNewKey(false);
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

  const handleVerifyOwnerRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    setIsVerifyingRecovery(true);
    try {
      const res = await verifyOwnerRecoveryKeyWithLockout(effectiveOwnerUid, ownerRecoveryInput);
      if (res.ok) {
        setOwnerRecoveryMode(false);
        setOwnerResetMode(true);
        setResetAuthorizedByRecovery(true);
        setSetupFlowKind('reset');
        setOwnerPinInput('');
        setOwnerRecoveryInput('');
        setNewOwnerPin('');
        setConfirmOwnerPin('');
        setRecoveryLockoutSeconds(0);
        setOwnerPinNotice(
          'Kode Pemulihan cocok. Buat PIN Owner 6 digit baru; Kode Pemulihan baru akan dibuat otomatis.',
        );
      } else {
        setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds);
        setOwnerPinError(res.error || 'Kode Pemulihan salah.');
      }
    } finally {
      setIsVerifyingRecovery(false);
    }
  };

  const handleCopyNewRecoveryKey = async () => {
    if (!newRecoveryKeyOnce) return;
    try {
      await navigator.clipboard.writeText(newRecoveryKeyOnce);
      setHasCopiedNewKey(true);
      window.setTimeout(() => setHasCopiedNewKey(false), 2500);
    } catch {
      setOwnerPinError('Tidak dapat menyalin otomatis. Silakan catat kode secara manual.');
    }
  };

  const openOwnerModal = () => {
    setOwnerPinError(null);
    setOwnerPinNotice(null);
    setOwnerPinInput('');
    setOwnerRecoveryInput('');
    setOwnerPendingAction('enter');
    setOwnerResetMode(false);
    setResetAuthorizedByRecovery(false);
    setOwnerRecoveryMode(false);
    setOwnerReauthVerifiedAt(null);
    setNewRecoveryKeyOnce(null);
    setHasSavedNewKeyAck(false);
    setLockoutSeconds(getOwnerPinLockoutStatus(effectiveOwnerUid).remainingSeconds);
    setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds);
    refreshLocalSecurityFlags();
    setIsOwnerModalOpen(true);
    if (isSignedInOwner && onSyncOwnerSecurity && isOnline && (isCloudSyncEnabled || shouldCheckSecurityWithCloud)) {
      void runCloudSecurityCheck();
    }
  };

  const renderOwnerProtectedContent = (inModal = false) => {
    if (!isSignedInOwner) {
      const isDesktop = isDesktopPlatform();
      return (
        <div className="space-y-3">
          {isDesktop ? (
            <p className="text-[11px] text-muted leading-relaxed">
              Masuk dengan Google untuk mulai atau melanjutkan. Akses kasir di desktop terbuka penuh untuk <strong className="text-ink">Akun Bisnis</strong>; akun Gratis dan Reguler tetap bisa cek status akun dan upgrade di sini.
            </p>
          ) : (
            <p className="text-[11px] text-muted leading-relaxed">
              Masuk dengan Google untuk langsung memakai <strong className="text-ink">Akun Gratis selamanya</strong> di HP/Tablet Anda — transaksi tetap lancar saat koneksi internet terputus, tanpa kartu kredit.
            </p>
          )}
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
            <span>
              {isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </span>
          </button>
        </div>
      );
    }

    if (newRecoveryKeyOnce) {
      const isInitialCreation = setupFlowKind === 'initial';
      return (
        <div className="space-y-3.5 text-left">
          <div className="rounded-xl bg-accent-soft/50 border border-accent/35 px-3.5 py-3 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wide text-accent">
              {isInitialCreation
                ? 'Simpan Kode Pemulihan Owner'
                : 'Simpan Kode Pemulihan Baru'}
            </p>
            <p className="text-xs text-ink leading-relaxed">
              {isInitialCreation
                ? 'PIN Owner 6 digit berhasil dibuat. Simpan kode ini di luar perangkat kasir (misalnya di HP pribadi Owner). Kode hanya tampil satu kali dan dipakai jika lupa PIN Owner.'
                : 'PIN Owner sudah diperbarui dan Kode Pemulihan lama sudah nonaktif. Simpan kode baru ini di luar perangkat kasir (misalnya di HP pribadi Owner). Kode hanya tampil satu kali.'}
            </p>
          </div>
          {ownerSecurityDirty && (
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-2.5 text-xs text-warn-fg leading-relaxed">
              <p className="font-bold">Status: Belum tersinkron ke cloud</p>
              <p className="mt-0.5">
                {isSubscriptionBlocked
                  ? 'Langganan tidak aktif. PIN dan Kode Pemulihan tersimpan lokal dan akan disinkronkan otomatis saat akses cloud aktif lagi.'
                  : 'PIN tersimpan lokal dan akan disinkronkan otomatis saat terhubung ke cloud.'}
              </p>
            </div>
          )}
          <div className="rounded-xl bg-surface border border-line px-3.5 py-3 text-center">
            <p className="font-mono text-base sm:text-lg font-extrabold tracking-widest text-ink select-all">
              {newRecoveryKeyOnce}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyNewRecoveryKey()}
            className="w-full min-h-[42px] rounded-xl bg-surface border border-line text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{hasCopiedNewKey ? 'Tersalin' : 'Salin Kode Pemulihan'}</span>
          </button>
          <label className="flex items-start gap-2 text-xs text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hasSavedNewKeyAck}
              onChange={(e) => setHasSavedNewKeyAck(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-accent rounded"
            />
            <span>Saya sudah menyimpan Kode Pemulihan di luar perangkat kasir.</span>
          </label>
          {ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}
          <button
            type="button"
            disabled={!hasSavedNewKeyAck}
            onClick={() => {
              setNewRecoveryKeyOnce(null);
              setHasSavedNewKeyAck(false);
              setIsOwnerModalOpen(false);
              onContinueAsOwner();
            }}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Masuk ke Sesi Owner</span>
          </button>
        </div>
      );
    }

    if (ownerRecoveryMode) {
      const isRecoveryLocked = recoveryLockoutSeconds > 0;
      return (
        <form
          onSubmit={(e) => void handleVerifyOwnerRecoverySubmit(e)}
          className="space-y-3.5 text-left"
        >
          <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-2.5 flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-ink">
              <p className="font-bold">Pemulihan PIN Owner</p>
              <p className="text-muted mt-0.5">
                Masukkan Kode Pemulihan 16 karakter yang disimpan di HP pribadi Owner.
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={inModal ? 'modal-owner-recovery' : 'owner-recovery-input'}
              className="text-xs font-bold text-ink"
            >
              Kode Pemulihan Owner
            </label>
            <input
              id={inModal ? 'modal-owner-recovery' : 'owner-recovery-input'}
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={19}
              disabled={isRecoveryLocked}
              value={ownerRecoveryInput}
              onChange={(e) => {
                setOwnerRecoveryInput(formatOwnerRecoveryKeyInput(e.target.value));
                setOwnerPinError(null);
              }}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm font-mono uppercase tracking-wider text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
            />
          </div>

          {isRecoveryLocked && (
            <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
              Pemulihan dikunci sementara. Coba lagi dalam {formatLockoutRemaining(recoveryLockoutSeconds)}.
            </p>
          )}

          {!isRecoveryLocked && ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}

          <button
            type="submit"
            disabled={isVerifyingRecovery || isRecoveryLocked || !ownerRecoveryInput}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isVerifyingRecovery ? 'Memeriksa Kode...' : 'Verifikasi Kode Pemulihan'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOwnerRecoveryMode(false);
              setOwnerRecoveryInput('');
              setOwnerPinError(null);
            }}
            className="w-full text-center text-xs font-semibold text-muted hover:text-ink cursor-pointer bg-transparent border-0 p-0"
          >
            Kembali ke PIN Owner
          </button>
        </form>
      );
    }

    const isInitialReauthFresh =
      ownerReauthVerifiedAt !== null &&
      Date.now() - ownerReauthVerifiedAt <= REAUTH_MAX_AGE_MS;
    const showSetupForm =
      ownerResetMode ||
      (requiresOwnerPinProtection && !ownerHasPin && (ownerPinSetupAllowed || isInitialReauthFresh));

    if (showSetupForm) {
      return (
        <form onSubmit={(e) => void handleSetupOwnerPin(e)} className="space-y-3.5 text-left">
          <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-ink">
              <p className="font-bold">
                {ownerHasPin || ownerResetMode ? 'Atur PIN Owner Baru' : 'Buat PIN Owner 6 Digit'}
              </p>
              <p className="text-muted mt-0.5">
                Buat PIN 6 digit angka agar akses Owner dan keluar akun tetap terlindungi. Setelah disimpan, Kode Pemulihan akan ditampilkan satu kali.
              </p>
            </div>
          </div>

          {isSubscriptionBlocked && (
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-2.5 text-xs text-warn-fg leading-relaxed">
              <p className="font-bold">Langganan tidak aktif. Perpanjang atau hubungi admin.</p>
              <p className="mt-0.5">
                PIN akan disimpan secara LOKAL dan ditandai belum tersinkron, lalu disinkronkan otomatis saat akses cloud aktif lagi.
              </p>
            </div>
          )}

          {ownerPinNotice && (
            <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
          )}

          <div className="space-y-1">
            <label
              htmlFor={inModal ? 'modal-new-owner-pin' : 'new-owner-pin'}
              className="text-xs font-bold text-ink"
            >
              PIN Owner Baru (6 digit)
            </label>
            <input
              id={inModal ? 'modal-new-owner-pin' : 'new-owner-pin'}
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newOwnerPin}
              onChange={(e) => setNewOwnerPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Contoh: 482910"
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
              {isVerifyingOwnerPin ? 'Menyimpan...' : 'Simpan PIN & Buat Kode Pemulihan'}
            </span>
          </button>

          {(ownerResetMode || (isInitialReauthFresh && !ownerPinSetupAllowed)) && (
            <button
              type="button"
              onClick={() => {
                setOwnerResetMode(false);
                setResetAuthorizedByRecovery(false);
                setOwnerReauthVerifiedAt(null);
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

          {ownerSecurityDirty && (
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-2.5 text-xs text-warn-fg leading-relaxed">
              <p className="font-bold">PIN Owner lokal: Belum tersinkron</p>
              <p className="mt-0.5">
                {isSubscriptionBlocked
                  ? 'Langganan tidak aktif. Perpanjang atau hubungi admin. PIN lokal akan disinkronkan otomatis saat akses cloud aktif lagi.'
                  : 'PIN akan disinkronkan otomatis ke cloud saat koneksi internet terhubung.'}
              </p>
            </div>
          )}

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
              placeholder="PIN 4-6 digit"
              autoComplete="current-password"
              className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
            />
          </div>

          {isLocked && (
            <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
              Akses dikunci sementara. Coba lagi dalam {formatLockoutRemaining(lockoutSeconds)}.
            </p>
          )}

          {!isLocked && ownerPinNotice && (
            <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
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

          <div className="text-center pt-1 space-y-1.5">
            {ownerHasRecovery ? (
              <button
                type="button"
                onClick={() => {
                  setOwnerRecoveryMode(true);
                  setOwnerPinError(null);
                  setOwnerPinNotice(null);
                  setOwnerRecoveryInput('');
                  setRecoveryLockoutSeconds(
                    getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds,
                  );
                }}
                className="text-xs font-semibold text-accent hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0"
              >
                Lupa PIN Owner? Gunakan Kode Pemulihan
              </button>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted leading-relaxed">
                  Kode Pemulihan belum tersedia. Jika lupa PIN, verifikasi ulang kata sandi Google pemilik untuk membuat PIN 6 digit dan Kode Pemulihan baru.
                </p>
                <button
                  type="button"
                  disabled={isReauthenticatingOwner}
                  onClick={() => void handleStartLegacyPinResetWithGoogle()}
                  className="text-xs font-semibold text-accent hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 disabled:opacity-50"
                >
                  {isReauthenticatingOwner
                    ? 'Memverifikasi Google...'
                    : 'Lupa PIN? Verifikasi Kata Sandi Google Owner'}
                </button>
              </div>
            )}
          </div>
        </form>
      );
    }

    if (requiresOwnerPinProtection) {
      if (ownerHasRecovery) {
        return (
          <div className="space-y-3.5 text-left">
            <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-ink">
                <p className="font-bold">Verifikasi dengan Kode Pemulihan</p>
                <p className="text-muted mt-0.5">
                  PIN Owner belum aktif di perangkat ini. Masukkan Kode Pemulihan untuk masuk dan mengatur ulang PIN Owner.
                </p>
              </div>
            </div>
            {ownerPinNotice && (
              <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setOwnerRecoveryMode(true);
                setOwnerPinError(null);
                setOwnerRecoveryInput('');
                setRecoveryLockoutSeconds(
                  getOwnerRecoveryLockoutStatus(effectiveOwnerUid).remainingSeconds,
                );
              }}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Masukkan Kode Pemulihan</span>
            </button>
          </div>
        );
      }

      if (!isOnline) {
        return (
          <div className="space-y-3.5 text-left">
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-3 flex items-start gap-2.5">
              <WifiOff className="w-4 h-4 text-warn-fg shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-warn-fg">
                <p className="font-bold">Koneksi Internet Dibutuhkan</p>
                <p className="mt-1">
                  Perangkat ini belum memiliki PIN Owner lokal. Internet dibutuhkan untuk memeriksa atau mengambil PIN dari cloud serta memverifikasi akun Google sebelum penyiapan awal Owner.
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
              onClick={() => void runCloudSecurityCheck()}
              className="w-full min-h-[48px] rounded-xl bg-surface border border-line text-ink text-sm font-bold flex items-center justify-center gap-2 hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          </div>
        );
      }

      if (cloudCheckStatus === 'loading') {
        return (
          <div className="space-y-3.5 text-left">
            <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3.5 flex items-start gap-2.5">
              <Loader2 className="w-4 h-4 text-accent shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-ink">
                <p className="font-bold">Mengambil PIN dari cloud</p>
                <p className="text-muted mt-1">
                  Mohon tunggu sebentar, sistem sedang memeriksa apakah PIN Owner sudah tersimpan di cloud untuk akun ini.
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
          </div>
        );
      }

      if (isSubscriptionBlocked) {
        return (
          <div className="space-y-3.5 text-left">
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-warn-fg shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-warn-fg">
                <p className="font-bold">Langganan tidak aktif. Perpanjang atau hubungi admin.</p>
                <p className="mt-1">
                  Akses cloud sedang tidak aktif atau kedaluwarsa. Anda tetap bisa membuat PIN Owner LOKAL di perangkat ini setelah verifikasi ulang kata sandi Google. PIN akan ditandai belum tersinkron dan disinkronkan otomatis saat akses cloud aktif lagi.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Toko Terhubung
                </p>
                <span className="text-[11px] font-semibold text-warn-fg">
                  Status: Belum tersinkron
                </span>
              </div>
              <p className="text-sm font-bold text-ink truncate">{branding.namaUsaha}</p>
              {branding.kodeAkun && (
                <p className="text-xs text-muted font-mono">Kode akun: {branding.kodeAkun}</p>
              )}
            </div>

            {ownerPinNotice && (
              <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
            )}
            {ownerPinError && (
              <p role="alert" className="text-xs font-semibold text-danger-fg">
                {ownerPinError}
              </p>
            )}

            <button
              type="button"
              disabled={isReauthenticatingOwner}
              onClick={() => void handleStartInitialOwnerPinSetup()}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isReauthenticatingOwner ? 'Memverifikasi Google...' : 'Buat PIN Owner'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void runCloudSecurityCheck()}
              className="w-full min-h-[42px] rounded-xl bg-surface border border-line text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>

            <p className="text-[11px] text-muted text-center leading-relaxed">
              Wajib verifikasi kata sandi Google (bukan ketuk akun tersimpan) lalu buat PIN 6 digit lokal dan simpan Kode Pemulihan di luar perangkat kasir.
            </p>
          </div>
        );
      }

      if (cloudCheckStatus === 'error' || cloudCheckStatus === 'idle' || cloudHasRemoteData) {
        return (
          <div className="space-y-3.5 text-left">
            <div className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-3 flex items-start gap-2.5">
              <RefreshCw className="w-4 h-4 text-warn-fg shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-warn-fg">
                <p className="font-bold">
                  {cloudHasRemoteData
                    ? 'PIN ada di cloud, tetapi belum tersimpan di perangkat'
                    : cloudCheckStatus === 'error'
                      ? 'Gagal mengambil PIN dari cloud'
                      : 'Mengambil PIN dari cloud'}
                </p>
                <p className="mt-1">
                  {cloudCheckError ||
                    (cloudHasRemoteData
                      ? 'PIN Owner sudah terdaftar di cloud untuk akun ini. Pastikan koneksi stabil lalu tekan Coba Lagi untuk mengambilnya ke perangkat.'
                      : 'Sistem belum berhasil memastikan data PIN Owner di cloud. Pastikan internet stabil lalu tekan Coba Lagi.')}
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
              onClick={() => void runCloudSecurityCheck()}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          </div>
        );
      }

      return (
        <div className="space-y-3.5 text-left">
          <div className="rounded-xl bg-accent-soft/50 border border-accent/25 px-3.5 py-3 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-ink">
              <p className="font-bold">PIN Owner Belum Dibuat</p>
              <p className="text-muted mt-1">
                Akun ini belum memiliki PIN Owner di perangkat maupun di cloud. Untuk memulai penyiapan awal, verifikasi ulang akun Google dengan memasukkan kata sandi (ketuk akun tersimpan saja tidak cukup).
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

          {ownerPinNotice && (
            <p className="text-xs font-semibold text-ok-fg">{ownerPinNotice}</p>
          )}
          {ownerPinError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {ownerPinError}
            </p>
          )}

          <button
            type="button"
            disabled={isReauthenticatingOwner}
            onClick={() => void handleStartInitialOwnerPinSetup()}
            className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isReauthenticatingOwner ? 'Memverifikasi Google...' : 'Buat PIN Owner'}
            </span>
          </button>

          <p className="text-[11px] text-muted text-center leading-relaxed">
            Verifikasi berlaku maksimal 5 menit untuk akun Google aktif yang sama, lalu Anda akan membuat PIN 6 digit dan menerima Kode Pemulihan satu kali untuk disimpan di luar perangkat kasir.
          </p>
        </div>
      );
    }

    // Fallback untuk Akun Gratis tanpa PIN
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

  if (isOwnerModalOpen && isLockedToStaffView) {
    return (
      <div className="font-kasir min-h-[100dvh] bg-canvas text-ink px-4 py-6 pb-20">
        <div className="w-full max-w-md mx-auto ui-stack">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsOwnerModalOpen(false)}
              aria-label="Kembali"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span
              className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Lock className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-ink truncate">Akses Owner</h2>
              <p className="text-xs text-muted truncate">Masuk sebagai pemilik toko</p>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] text-left">
            {renderOwnerProtectedContent(true)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-kasir min-h-[100dvh] bg-canvas text-ink flex flex-col items-center justify-center px-4 py-8 min-[1024px]:px-8 min-[1024px]:py-10">
      <div className="w-full max-w-md min-[1024px]:max-w-[920px] space-y-5">
        <div className="rounded-2xl border border-line bg-surface overflow-hidden shadow-[0_6px_24px_rgba(23,43,77,0.06)] min-[1024px]:grid min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] min-[1024px]:min-h-[500px]">
          {/* Area Branding Logo (Owner Reguler bisa ubah logo, Owner Bisnis bisa ubah logo + background) */}
          <div className="relative px-6 pt-8 pb-6 min-[1024px]:p-10 flex flex-col items-center justify-center text-center border-b min-[1024px]:border-b-0 min-[1024px]:border-r border-line bg-surface-subtle overflow-hidden">
            {displayBg && (
              <>
                <img
                  src={displayBg}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/40" aria-hidden="true" />
              </>
            )}
            <div className="relative z-10 flex flex-col items-center gap-3 min-[1024px]:gap-4 max-w-xs">
              {displayLogo ? (
                <div className="w-[72px] h-[72px] min-[1024px]:w-20 min-[1024px]:h-20 rounded-2xl bg-surface border border-line p-0.5 flex items-center justify-center shadow-sm">
                  <img
                    src={displayLogo}
                    alt={branding.namaUsaha}
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
              ) : (
                <BrandLogo
                  forceDarkSurface={Boolean(displayBg)}
                  className="h-12 sm:h-14 min-[1024px]:h-16 w-auto object-contain drop-shadow-xs"
                />
              )}

              <div className="space-y-1">
                <h1
                  className={`text-lg min-[1024px]:text-2xl font-extrabold tracking-tight ${
                    displayBg ? 'text-white drop-shadow-sm' : 'text-ink'
                  }`}
                >
                  {canCustomLogo ? branding.namaUsaha : 'MejaNota'}
                </h1>
                <p
                  className={`text-xs min-[1024px]:text-sm mt-0.5 ${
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
                          : 'Aplikasi Kasir Gratis'}
                </p>
                <p
                  className={`hidden min-[1024px]:block text-xs leading-relaxed pt-2 ${
                    displayBg ? 'text-white/85' : 'text-muted'
                  }`}
                >
                  {isLockedToStaffView
                    ? 'Perangkat ini terkunci pada Mode Perangkat Kasir. Gunakan username dan PIN staff untuk mulai melayani transaksi.'
                    : 'Akses kasir cepat, kelola produk, dan pantau penjualan dari satu tempat.'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 min-[1024px]:p-8 space-y-5 min-[1024px]:flex min-[1024px]:flex-col min-[1024px]:justify-center">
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
              </div>
            ) : (
              <form onSubmit={(e) => void handleStaffSubmit(e)} className="space-y-3.5">
                {!isSignedInOwner ? (
                  <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-xs text-muted leading-relaxed">
                    Login staff tersedia untuk <strong className="text-ink">Akun Reguler (1 staff)</strong> dan <strong className="text-ink">Akun Bisnis (hingga 9 staff)</strong>. Hubungkan perangkat ini ke akun Google Owner sekali agar staff bisa masuk memakai username dan PIN.
                  </div>
                ) : activeStaff.length === 0 ? (
                  <div className="rounded-xl bg-surface-subtle border border-line px-3.5 py-3 text-xs text-muted leading-relaxed">
                    {isLockedToStaffView
                      ? 'Belum ada akun staff aktif di perangkat ini. Minta pemilik usaha membuka Akses Owner di bawah untuk menyiapkan akun staff.'
                      : 'Belum ada akun staff aktif. Buka tab Owner terlebih dahulu untuk masuk sebagai pemilik usaha dan menambahkan akun staff.'}
                  </div>
                ) : (
                  <>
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
                                setStaffLockoutSeconds(
                                  getStaffPinLockoutStatus(effectiveOwnerUid, s.username).remainingSeconds,
                                );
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
                        onChange={(e) => {
                          setUsername(e.target.value);
                          setStaffError(null);
                        }}
                        placeholder="Contoh: kasir12"
                        autoComplete="username"
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="staff-pin" className="text-xs font-bold text-ink">
                        PIN (6 digit / PIN lama 4–6 digit)
                      </label>
                      <input
                        id="staff-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        disabled={staffLockoutSeconds > 0}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Masukkan PIN"
                        autoComplete="current-password"
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
                      />
                    </div>

                    {staffLockoutSeconds > 0 && (
                      <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
                        Akun staff dikunci sementara. Coba lagi dalam {formatLockoutRemaining(staffLockoutSeconds)}.
                      </p>
                    )}

                    {staffLockoutSeconds <= 0 && staffError && (
                      <p role="alert" className="text-xs font-semibold text-danger-fg">
                        {staffError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isVerifyingStaff || staffLockoutSeconds > 0}
                      className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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

    </div>
  );
};
