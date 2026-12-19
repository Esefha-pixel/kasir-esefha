import {CheckCircle2, Lock, ShieldCheck, Smartphone} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  formatLockoutRemaining,
  getOwnerPinLockoutStatus,
  hasOwnerPin,
  isValidOwnerPinFormat,
  saveOwnerPin,
  verifyOwnerPinWithLockout,
} from '../utils/ownerSecurity';

interface OwnerSecuritySectionProps {
  ownerUid: string;
  isCashierDeviceMode: boolean;
  onToggleCashierDeviceMode: (enabled: boolean) => void;
  onVerifyOwnerGoogleForPinReset: () => Promise<{ok: boolean; error?: string}>;
}

export const OwnerSecuritySection: React.FC<OwnerSecuritySectionProps> = ({
  ownerUid,
  isCashierDeviceMode,
  onToggleCashierDeviceMode,
  onVerifyOwnerGoogleForPinReset,
}) => {
  const [pinConfigured, setPinConfigured] = useState(() => hasOwnerPin(ownerUid));
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [skipCurrentAfterGoogle, setSkipCurrentAfterGoogle] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReauthing, setIsReauthing] = useState(false);
  const [status, setStatus] = useState<{type: 'ok' | 'error'; text: string} | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(
    () => getOwnerPinLockoutStatus(ownerUid).remainingSeconds,
  );

  useEffect(() => {
    setPinConfigured(hasOwnerPin(ownerUid));
    setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
  }, [ownerUid]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds, ownerUid]);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (pinConfigured && !skipCurrentAfterGoogle) {
      const check = await verifyOwnerPinWithLockout(ownerUid, currentPin);
      if (!check.ok) {
        setLockoutSeconds(getOwnerPinLockoutStatus(ownerUid).remainingSeconds);
        setStatus({type: 'error', text: check.error || 'PIN lama salah.'});
        return;
      }
    }

    if (!isValidOwnerPinFormat(newPin)) {
      setStatus({type: 'error', text: 'PIN Owner harus 4 sampai 6 digit angka.'});
      return;
    }

    if (newPin !== confirmPin) {
      setStatus({type: 'error', text: 'Konfirmasi PIN Owner tidak cocok.'});
      return;
    }

    setIsSaving(true);
    try {
      await saveOwnerPin(ownerUid, newPin);
      setPinConfigured(true);
      setSkipCurrentAfterGoogle(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setLockoutSeconds(0);
      setStatus({type: 'ok', text: 'PIN Owner berhasil disimpan di perangkat ini.'});
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan PIN Owner.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleForgotPin = async () => {
    setStatus(null);
    setIsReauthing(true);
    try {
      const res = await onVerifyOwnerGoogleForPinReset();
      if (res.ok) {
        setSkipCurrentAfterGoogle(true);
        setCurrentPin('');
        setStatus({
          type: 'ok',
          text: 'Akun Google terverifikasi. Sekarang kamu bisa langsung membuat PIN Owner baru.',
        });
      } else if (res.error) {
        setStatus({type: 'error', text: res.error});
      }
    } finally {
      setIsReauthing(false);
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

  const isLocked = lockoutSeconds > 0 && pinConfigured && !skipCurrentAfterGoogle;

  return (
    <section className="bg-surface border border-line rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
      <div className="px-5 py-4 border-b border-line">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
            Keamanan Owner &amp; Perangkat Kasir
          </h2>
        </div>
        <p className="mt-1 text-xs text-muted leading-relaxed">
          Cegah staff masuk ke halaman Owner atau keluar dari akun Google toko tanpa izin.
        </p>
      </div>

      <div className="p-5 space-y-5">
        {/* Toggle Mode Perangkat Kasir */}
        <div className="rounded-xl border border-line bg-surface-subtle p-4 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">Mode Perangkat Kasir</p>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Sembunyikan tab Owner, email Google, dan tombol mode demo di layar login. Staff langsung masuk ke form kasir, sementara akses Owner dibuka lewat tombol gembok + PIN.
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
                pinConfigured ? 'text-ok-fg' : 'text-muted'
              }`}
            >
              {pinConfigured && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              {pinConfigured ? 'Aktif' : 'Belum diatur'}
            </span>
          </div>

          {pinConfigured && !skipCurrentAfterGoogle && (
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
                PIN Owner Baru (4–6 digit)
              </label>
              <input
                id="settings-new-owner-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                disabled={isLocked}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Contoh: 123456"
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
                  : 'Simpan PIN Owner'}
            </span>
          </button>

          {pinConfigured && !skipCurrentAfterGoogle && (
            <div className="text-center">
              <button
                type="button"
                disabled={isReauthing}
                onClick={() => void handleForgotPin()}
                className="text-xs font-semibold text-accent hover:underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 disabled:opacity-50"
              >
                {isReauthing
                  ? 'Memverifikasi dengan Google...'
                  : 'Lupa PIN Owner? Verifikasi dengan Google'}
              </button>
            </div>
          )}
        </form>

        <p className="text-[11px] text-muted leading-relaxed bg-surface-subtle border border-line rounded-xl p-3">
          PIN Owner disimpan terenkripsi (hash) di perangkat ini sehingga tetap bekerja saat offline. Untuk keamanan maksimal pada perangkat bersama, hindari memakai akun Google pribadi utama sebagai akun toko.
        </p>
      </div>
    </section>
  );
};
