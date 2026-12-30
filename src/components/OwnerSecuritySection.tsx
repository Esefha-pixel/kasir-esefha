import {CheckCircle2, Copy, KeyRound, Lock, RefreshCw, ShieldCheck, Smartphone} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  formatLockoutRemaining,
  formatOwnerRecoveryKeyInput,
  getOwnerPinLockoutStatus,
  getOwnerRecoveryLockoutStatus,
  hasOwnerPin,
  hasOwnerRecoveryKey,
  isOwnerSecurityDirty,
  issueNewOwnerRecoveryKey,
  isValidNewOwnerPinFormat,
  saveOwnerPin,
  shouldUpgradeOwnerPin,
  verifyOwnerPinWithLockout,
  verifyOwnerRecoveryKeyWithLockout,
} from '../utils/ownerSecurity';

interface OwnerSecuritySectionProps {
  ownerUid: string;
  isCashierDeviceMode: boolean;
  isCloudSyncEnabled?: boolean;
  securityRevision?: number;
  onSyncOwnerSecurity?: () => Promise<{synced: boolean; error?: string}>;
  onToggleCashierDeviceMode: (enabled: boolean) => void;
}

export const OwnerSecuritySection: React.FC<OwnerSecuritySectionProps> = ({
  ownerUid,
  isCashierDeviceMode,
  isCloudSyncEnabled = false,
  securityRevision = 0,
  onSyncOwnerSecurity,
  onToggleCashierDeviceMode,
}) => {
  const [pinConfigured, setPinConfigured] = useState(() => hasOwnerPin(ownerUid));
  const [needsPinUpgrade, setNeedsPinUpgrade] = useState(() => shouldUpgradeOwnerPin(ownerUid));
  const [recoveryConfigured, setRecoveryConfigured] = useState(() => hasOwnerRecoveryKey(ownerUid));
  const [securityDirty, setSecurityDirty] = useState(() => isOwnerSecurityDirty(ownerUid));
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [skipCurrentAfterRecovery, setSkipCurrentAfterRecovery] = useState(false);
  const [showRecoveryResetForm, setShowRecoveryResetForm] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [isVerifyingRecovery, setIsVerifyingRecovery] = useState(false);
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [hasCopiedKey, setHasCopiedKey] = useState(false);
  const [isRotatingKey, setIsRotatingKey] = useState(false);
  const [rotatePinInput, setRotatePinInput] = useState('');
  const [showRotatePrompt, setShowRotatePrompt] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<{type: 'ok' | 'error'; text: string} | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(
    () => getOwnerPinLockoutStatus(ownerUid).remainingSeconds,
  );
  const [recoveryLockoutSeconds, setRecoveryLockoutSeconds] = useState(
    () => getOwnerRecoveryLockoutStatus(ownerUid).remainingSeconds,
  );

  useEffect(() => {
    setPinConfigured(hasOwnerPin(ownerUid));
    setNeedsPinUpgrade(shouldUpgradeOwnerPin(ownerUid));
    setRecoveryConfigured(hasOwnerRecoveryKey(ownerUid));
    setSecurityDirty(isOwnerSecurityDirty(ownerUid));
    setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
    setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(ownerUid).remainingSeconds);
  }, [ownerUid, securityRevision]);

  useEffect(() => {
    if (!isCloudSyncEnabled || !onSyncOwnerSecurity) return;
    let active = true;
    void onSyncOwnerSecurity().then(() => {
      if (!active) return;
      setPinConfigured(hasOwnerPin(ownerUid));
      setNeedsPinUpgrade(shouldUpgradeOwnerPin(ownerUid));
      setRecoveryConfigured(hasOwnerRecoveryKey(ownerUid));
      setSecurityDirty(isOwnerSecurityDirty(ownerUid));
    });
    return () => {
      active = false;
    };
  }, [ownerUid, isCloudSyncEnabled, onSyncOwnerSecurity]);

  useEffect(() => {
    if (lockoutSeconds <= 0 && recoveryLockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
      setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(ownerUid).remainingSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds, recoveryLockoutSeconds, ownerUid]);

  const handleCopyRecoveryKey = async () => {
    if (!generatedRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(generatedRecoveryKey);
      setHasCopiedKey(true);
      window.setTimeout(() => setHasCopiedKey(false), 2500);
    } catch {
      setStatus({
        type: 'error',
        text: 'Tidak dapat menyalin otomatis. Silakan catat kode secara manual.',
      });
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (pinConfigured && !skipCurrentAfterRecovery) {
      const check = await verifyOwnerPinWithLockout(ownerUid, currentPin);
      if (!check.ok) {
        setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
        setStatus({type: 'error', text: check.error || 'PIN lama salah.'});
        return;
      }
      setNeedsPinUpgrade(shouldUpgradeOwnerPin(ownerUid));
    }

    if (!isValidNewOwnerPinFormat(newPin)) {
      setStatus({type: 'error', text: 'PIN Owner baru harus 6 digit angka.'});
      return;
    }

    if (newPin !== confirmPin) {
      setStatus({type: 'error', text: 'Konfirmasi PIN Owner tidak cocok.'});
      return;
    }

    const shouldIssueRecoveryKey = !recoveryConfigured || skipCurrentAfterRecovery;

    setIsSaving(true);
    try {
      await saveOwnerPin(ownerUid, newPin);
      let newKey: string | null = null;
      if (shouldIssueRecoveryKey) {
        newKey = await issueNewOwnerRecoveryKey(ownerUid);
        setRecoveryConfigured(true);
        setGeneratedRecoveryKey(newKey);
        setHasCopiedKey(false);
      }
      setPinConfigured(true);
      setNeedsPinUpgrade(false);
      setSkipCurrentAfterRecovery(false);
      setShowRecoveryResetForm(false);
      setRecoveryInput('');
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setLockoutSeconds(0);
      setRecoveryLockoutSeconds(0);
      let cloudNote = 'di perangkat ini (belum tersinkron).';
      if (isCloudSyncEnabled && onSyncOwnerSecurity) {
        const syncRes = await onSyncOwnerSecurity();
        cloudNote = syncRes.synced
          ? 'dan disinkronkan ke cloud.'
          : 'di perangkat ini (belum tersinkron, menunggu akses cloud aktif).';
      }
      setSecurityDirty(isOwnerSecurityDirty(ownerUid));
      setStatus({
        type: 'ok',
        text: newKey
          ? `PIN Owner tersimpan ${cloudNote} Segera simpan Kode Pemulihan baru di luar perangkat kasir.`
          : `PIN Owner berhasil diperbarui ${cloudNote}`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan PIN Owner.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerifyRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setIsVerifyingRecovery(true);
    try {
      const res = await verifyOwnerRecoveryKeyWithLockout(ownerUid, recoveryInput);
      if (res.ok) {
        setSkipCurrentAfterRecovery(true);
        setShowRecoveryResetForm(false);
        setCurrentPin('');
        setRecoveryInput('');
        setRecoveryLockoutSeconds(0);
        setStatus({
          type: 'ok',
          text: 'Kode Pemulihan cocok. Buat PIN Owner baru; Kode Pemulihan juga akan diperbarui otomatis.',
        });
      } else {
        setRecoveryLockoutSeconds(getOwnerRecoveryLockoutStatus(ownerUid).remainingSeconds);
        setStatus({type: 'error', text: res.error || 'Kode Pemulihan salah.'});
      }
    } finally {
      setIsVerifyingRecovery(false);
    }
  };

  const handleRotateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setIsRotatingKey(true);
    try {
      const check = await verifyOwnerPinWithLockout(ownerUid, rotatePinInput);
      if (!check.ok) {
        setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
        setStatus({type: 'error', text: check.error || 'PIN Owner salah.'});
        return;
      }
      setNeedsPinUpgrade(shouldUpgradeOwnerPin(ownerUid));
      const newKey = await issueNewOwnerRecoveryKey(ownerUid);
      setRecoveryConfigured(true);
      setGeneratedRecoveryKey(newKey);
      setHasCopiedKey(false);
      setRotatePinInput('');
      setShowRotatePrompt(false);
      setLockoutSeconds(0);
      let cloudNote = 'Kode lama sudah tidak berlaku (belum tersinkron ke cloud).';
      if (isCloudSyncEnabled && onSyncOwnerSecurity) {
        const syncRes = await onSyncOwnerSecurity();
        cloudNote = syncRes.synced
          ? 'Kode lama sudah tidak berlaku dan sudah disinkronkan ke cloud.'
          : 'Kode lama sudah tidak berlaku (belum tersinkron, menunggu akses cloud aktif).';
      }
      setSecurityDirty(isOwnerSecurityDirty(ownerUid));
      setStatus({
        type: 'ok',
        text: `Kode Pemulihan baru berhasil dibuat. ${cloudNote}`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat Kode Pemulihan baru.',
      });
    } finally {
      setIsRotatingKey(false);
    }
  };

  const handleToggleDeviceMode = (next: boolean) => {
    if (next && !pinConfigured) {
      setStatus({
        type: 'error',
        text: 'Atur PIN Owner terlebih dahulu sebelum mengaktifkan Mode Perangkat Kasir.',
      });
      return;
    }
    setStatus(null);
    onToggleCashierDeviceMode(next);
  };

  const isLocked = lockoutSeconds > 0 && pinConfigured && !skipCurrentAfterRecovery;
  const isRecoveryLocked = recoveryLockoutSeconds > 0;

  return (
    <section className="bg-surface rounded-2xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-line/60">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold text-ink">
            Keamanan Owner &amp; Perangkat Kasir
          </h2>
        </div>
        <p className="mt-1 text-xs text-muted leading-relaxed">
          Cegah staff masuk ke halaman Owner atau mereset PIN lewat email Google yang sudah login di perangkat kasir.
        </p>
      </div>

      <div className="p-4 space-y-4">
        {/* Tampilan satu kali Kode Pemulihan yang baru dibuat */}
        {generatedRecoveryKey && (
          <div className="rounded-xl bg-accent-soft/55 p-3.5 space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-accent">
                Simpan Kode Pemulihan Owner (Ditampilkan Sekali)
              </p>
              <p className="text-xs text-ink leading-relaxed">
                Catat atau simpan kode ini di <strong>HP pribadi</strong> (jangan disimpan di perangkat kasir). Kode ini wajib dipakai jika kamu lupa PIN Owner dan tidak akan ditampilkan lagi setelah ditutup.
              </p>
            </div>
            <div className="rounded-lg bg-surface px-3.5 py-3 text-center">
              <p className="font-mono text-base sm:text-lg font-extrabold tracking-widest text-ink select-all">
                {generatedRecoveryKey}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void handleCopyRecoveryKey()}
                className="flex-1 min-h-[42px] rounded-xl bg-surface text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:text-accent transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{hasCopiedKey ? 'Tersalin' : 'Salin Kode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGeneratedRecoveryKey(null);
                  setHasCopiedKey(false);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center hover:bg-accent-hover transition-colors cursor-pointer"
              >
                Saya Sudah Simpan
              </button>
            </div>
          </div>
        )}

        {/* Toggle Mode Perangkat Kasir */}
        <div className="rounded-xl bg-surface-subtle p-3.5 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">Mode Perangkat Kasir</p>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Sembunyikan tab Owner dan email Google di layar login. Staff langsung masuk ke form kasir, sementara akses Owner dibuka lewat tombol gembok + PIN.
            </p>
            <p className="text-xs font-semibold text-accent">
              Khusus perangkat ini — mengaktifkan mode ini di tablet/PC toko tidak mengunci HP pribadi Owner.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isCashierDeviceMode}
            aria-label="Aktifkan Mode Perangkat Kasir"
            onClick={() => handleToggleDeviceMode(!isCashierDeviceMode)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              isCashierDeviceMode ? 'bg-accent' : 'bg-line'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                isCashierDeviceMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Form PIN Owner */}
        {showRecoveryResetForm ? (
          <form onSubmit={(e) => void handleVerifyRecoveryKey(e)} className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">Reset PIN dengan Kode Pemulihan</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowRecoveryResetForm(false);
                  setRecoveryInput('');
                  setStatus(null);
                }}
                className="text-xs font-semibold text-muted hover:text-ink cursor-pointer bg-transparent border-0 p-0"
              >
                Batal
              </button>
            </div>
            <div className="space-y-1">
              <label htmlFor="settings-recovery-key" className="text-xs font-bold text-ink">
                Kode Pemulihan Owner
              </label>
              <input
                id="settings-recovery-key"
                type="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={19}
                disabled={isRecoveryLocked}
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(formatOwnerRecoveryKeyInput(e.target.value))}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm font-mono uppercase tracking-wider text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
              />
            </div>

            {isRecoveryLocked && (
              <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
                Terlalu banyak percobaan salah. Coba lagi dalam {formatLockoutRemaining(recoveryLockoutSeconds)}.
              </p>
            )}

            {status && (
              <p
                role={status.type === 'error' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  status.type === 'error' ? 'text-danger-fg' : 'text-ok-fg'
                }`}
              >
                {status.text}
              </p>
            )}

            <button
              type="submit"
              disabled={isVerifyingRecovery || isRecoveryLocked || !recoveryInput}
              className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isVerifyingRecovery ? 'Memeriksa Kode...' : 'Verifikasi Kode Pemulihan'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">
                  {pinConfigured ? 'Ubah PIN Owner' : 'Buat PIN Owner'}
                </h3>
              </div>
              <span
                className={`text-xs font-semibold inline-flex items-center gap-1 ${
                  pinConfigured ? (securityDirty ? 'text-warn-fg' : 'text-ok-fg') : 'text-muted'
                }`}
              >
                {pinConfigured && !securityDirty && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                {pinConfigured
                  ? securityDirty
                    ? 'Aktif lokal (belum tersinkron)'
                    : 'Aktif'
                  : 'Belum diatur'}
              </span>
            </div>

            {pinConfigured && needsPinUpgrade && !skipCurrentAfterRecovery && (
              <div
                role="status"
                className="rounded-xl bg-warn-bg border border-warn-line px-3.5 py-2.5 text-xs text-warn-fg leading-relaxed"
              >
                <p className="font-bold">Ganti ke PIN 6 digit</p>
                <p className="mt-0.5">
                  PIN Owner lama Anda masih bisa dipakai, tetapi untuk keamanan lebih kuat silakan perbarui ke PIN 6 digit angka melalui form di bawah.
                </p>
              </div>
            )}

            {pinConfigured && !skipCurrentAfterRecovery && (
              <div className="space-y-1">
                <label htmlFor="settings-current-owner-pin" className="text-xs font-bold text-ink">
                  PIN Owner Lama
                </label>
                <input
                  id="settings-current-owner-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={isLocked}
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Masukkan PIN lama"
                  autoComplete="current-password"
                  className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="settings-new-owner-pin" className="text-xs font-bold text-ink">
                  PIN Owner Baru (6 digit)
                </label>
                <input
                  id="settings-new-owner-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={isLocked}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 482910"
                  autoComplete="new-password"
                  className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="settings-confirm-owner-pin" className="text-xs font-bold text-ink">
                  Ulangi PIN Baru
                </label>
                <input
                  id="settings-confirm-owner-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={isLocked}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ulangi PIN"
                  autoComplete="new-password"
                  className="w-full min-h-[46px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
                />
              </div>
            </div>

            {isLocked && (
              <p role="alert" className="text-xs font-semibold text-danger-fg font-kasir-num">
                Terlalu banyak percobaan salah. Coba lagi dalam {formatLockoutRemaining(lockoutSeconds)}.
              </p>
            )}

            {status && (
              <p
                role={status.type === 'error' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  status.type === 'error' ? 'text-danger-fg' : 'text-ok-fg'
                }`}
              >
                {status.text}
              </p>
            )}

            <button
              type="submit"
              disabled={isSaving || isLocked}
              className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isSaving
                  ? 'Menyimpan...'
                  : pinConfigured
                    ? 'Simpan PIN Owner Baru'
                    : 'Simpan PIN & Buat Kode Pemulihan'}
              </span>
            </button>

            {pinConfigured && !skipCurrentAfterRecovery && recoveryConfigured && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowRecoveryResetForm(true);
                    setStatus(null);
                  }}
                  className="text-xs font-semibold text-accent hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0"
                >
                  Lupa PIN Owner? Gunakan Kode Pemulihan
                </button>
              </div>
            )}
          </form>
        )}

        {/* Manajemen Kode Pemulihan */}
        {pinConfigured && (
          <div className="rounded-xl bg-surface-subtle p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <KeyRound className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <p className="text-sm font-bold text-ink truncate">Kode Pemulihan Owner</p>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 inline-flex items-center gap-1 ${
                  recoveryConfigured ? 'text-ok-fg' : 'text-warn-fg'
                }`}
              >
                {recoveryConfigured && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                {recoveryConfigured ? 'Aktif' : 'Belum dibuat'}
              </span>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              {recoveryConfigured
                ? 'Dipakai untuk mereset PIN Owner jika lupa, tanpa mengandalkan login Google di perangkat kasir. Membuat ulang kode akan menonaktifkan kode lama.'
                : 'Wajib dibuat agar kamu tetap bisa mereset PIN jika lupa, karena verifikasi klik-Google sudah dinonaktifkan demi keamanan.'}
            </p>

            {showRotatePrompt ? (
              <form onSubmit={(e) => void handleRotateRecoveryKey(e)} className="space-y-2.5 pt-1">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  disabled={isLocked}
                  value={rotatePinInput}
                  onChange={(e) => setRotatePinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Masukkan PIN Owner saat ini"
                  autoComplete="current-password"
                  className="w-full min-h-[44px] rounded-xl bg-surface border border-line px-3.5 text-sm tracking-widest font-kasir-num text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent disabled:opacity-60"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRotatePrompt(false);
                      setRotatePinInput('');
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-surface text-xs font-bold text-muted hover:text-ink cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isRotatingKey || isLocked || !rotatePinInput}
                    className="flex-1 min-h-[42px] rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{isRotatingKey ? 'Membuat...' : 'Buat Kode'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowRotatePrompt(true);
                  setStatus(null);
                }}
                className="w-full min-h-[42px] rounded-xl bg-surface text-ink text-xs font-bold flex items-center justify-center gap-1.5 hover:text-accent transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{recoveryConfigured ? 'Buat Ulang Kode Pemulihan' : 'Buat Kode Pemulihan Sekarang'}</span>
              </button>
            )}
          </div>
        )}

        <p className="text-xs text-muted leading-relaxed bg-surface-subtle rounded-xl p-3">
          {isCloudSyncEnabled
            ? 'PIN Owner dan Kode Pemulihan disimpan sebagai hash terenkripsi dan disinkronkan otomatis ke cloud sehingga berlaku di semua perangkat yang login dengan akun ini (tetap bekerja saat offline). Demi keamanan perangkat kasir bersama, verifikasi reset PIN tidak lagi memakai klik akun Google yang sudah login.'
            : 'PIN Owner dan Kode Pemulihan disimpan sebagai hash terenkripsi khusus di perangkat ini (tidak disinkronkan ke cloud untuk akun ini). Demi keamanan perangkat kasir bersama, verifikasi reset PIN tidak lagi memakai klik akun Google yang sudah login.'}
        </p>
      </div>
    </section>
  );
};

