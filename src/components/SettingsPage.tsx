import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  ImagePlus,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  MessageCircle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  exportAllDataSnapshot,
  getDataCounts,
  resetStoreData,
  restoreAllDataSnapshot,
  type CashierLayout,
  type DataCounts,
  type ResetMode,
  type StoreSettings,
} from '../db/indexedDb';
import {THEMES, type ThemeId} from '../themes';
import {
  buildBackupPayload,
  createBackupFilename,
  downloadBackupFile,
  parseAndValidateBackup,
  type ValidatedBackupPreview,
} from '../utils/backup';
import {formatDateTimeId} from '../utils/format';
import {resizeLogoFile} from '../utils/image';
import {recordBackupCompleted} from '../utils/storagePersistence';
import {checkIsAdmin, getTrialDaysRemaining, getTrialStatus} from '../db/firebaseSync';
import {saveLegalConsent, type LegalDocType} from '../config/hukum';
import {buildWhatsAppDeleteRequestUrl, getKodeAkun} from '../config/lisensi';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';
import {LegalPage} from './LegalPage';
import {LicensePage} from './LicensePage';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsPageProps {
  settings: StoreSettings;
  onSaveProfile: (profile: {
    namaUsaha: string;
    logoDataUrl: string | null;
    alamat: string;
    whatsapp: string;
  }) => Promise<void>;
  onSelectTheme: (themeId: ThemeId) => Promise<void>;
  onSelectCashierLayout: (layout: CashierLayout) => Promise<void>;
  onRestoreComplete: (restoredSettings: StoreSettings) => void;
  onBackupCompleted?: () => void;
  onOpenHelp?: () => void;
  firebaseUser?: User | null;
  authReady?: boolean;
  isSyncingCloud?: boolean;
  lastCloudSyncAt?: number | null;
  hasPendingCloud?: boolean;
  cloudSyncStatus?: {type: 'ok' | 'error'; text: string} | null;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onSyncCloudNow?: () => void;
  onOpenAdmin?: () => void;
  openLicenseNonce?: number;
  onConsumeLicenseNonce?: () => void;
  focusLoginNonce?: number;
  onConsumeFocusLoginNonce?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSaveProfile,
  onSelectTheme,
  onSelectCashierLayout,
  onRestoreComplete,
  onBackupCompleted,
  onOpenHelp,
  firebaseUser = null,
  authReady = true,
  isSyncingCloud = false,
  lastCloudSyncAt = null,
  hasPendingCloud = false,
  cloudSyncStatus = null,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncCloudNow,
  onOpenAdmin,
  openLicenseNonce = 0,
  onConsumeLicenseNonce,
  focusLoginNonce = 0,
  onConsumeFocusLoginNonce,
}) => {
  const [namaUsaha, setNamaUsaha] = useState(settings.namaUsaha);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(settings.logoDataUrl);
  const [alamat, setAlamat] = useState(settings.alamat);
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<ValidatedBackupPreview | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const [pendingResetMode, setPendingResetMode] = useState<ResetMode | null>(null);
  const [resetCounts, setResetCounts] = useState<DataCounts | null>(null);
  const [resetConfirmInput, setResetConfirmInput] = useState('');
  const [resetModalBackupDone, setResetModalBackupDone] = useState(false);
  const [isPreparingReset, setIsPreparingReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetStatus, setResetStatus] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);
  const resettingLockRef = useRef(false);

  const [isAdminUser, setIsAdminUser] = useState(false);
  const [showLicensePage, setShowLicensePage] = useState(false);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocType | null>(null);
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isDeleteUnderstood, setIsDeleteUnderstood] = useState(false);
  const [deleteModalBackupDone, setDeleteModalBackupDone] = useState(false);
  const [deleteRequestSent, setDeleteRequestSent] = useState(false);

  const isOnline = useOnlineStatus();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const loginSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (openLicenseNonce > 0) {
      setActiveLegalDoc(null);
      setShowLicensePage(true);
      onConsumeLicenseNonce?.();
    }
  }, [openLicenseNonce, onConsumeLicenseNonce]);

  useEffect(() => {
    if (focusLoginNonce > 0) {
      setShowLicensePage(false);
      setActiveLegalDoc(null);
      onConsumeFocusLoginNonce?.();
      window.setTimeout(() => {
        loginSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      }, 60);
    }
  }, [focusLoginNonce, onConsumeFocusLoginNonce]);

  useEffect(() => {
    if (!firebaseUser) {
      setIsLegalAgreed(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    let active = true;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setIsAdminUser(false);
      return;
    }
    void checkIsAdmin(firebaseUser.uid).then((allowed) => {
      if (active) setIsAdminUser(allowed);
    });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  useEffect(() => {
    setNamaUsaha(settings.namaUsaha);
    setLogoDataUrl(settings.logoDataUrl);
    setAlamat(settings.alamat);
    setWhatsapp(settings.whatsapp);
  }, [settings.namaUsaha, settings.logoDataUrl, settings.alamat, settings.whatsapp]);

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setStatusMessage(null);
      const resized = await resizeLogoFile(file);
      setLogoDataUrl(resized);
      await onSaveProfile({
        namaUsaha: namaUsaha.trim() || 'Kasir Esefha',
        logoDataUrl: resized,
        alamat: alamat.trim(),
        whatsapp: whatsapp.trim(),
      });
      setStatusMessage({type: 'ok', text: 'Logo usaha tersimpan.'});
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat logo.',
      });
    }
  };

  const handleRemoveLogo = async () => {
    setLogoDataUrl(null);
    setStatusMessage(null);
    try {
      await onSaveProfile({
        namaUsaha: namaUsaha.trim() || 'Kasir Esefha',
        logoDataUrl: null,
        alamat: alamat.trim(),
        whatsapp: whatsapp.trim(),
      });
      setStatusMessage({type: 'ok', text: 'Logo usaha dihapus.'});
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menghapus logo.'});
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setStatusMessage(null);
    try {
      await onSaveProfile({
        namaUsaha: namaUsaha.trim() || 'Kasir Esefha',
        logoDataUrl,
        alamat: alamat.trim(),
        whatsapp: whatsapp.trim(),
      });
      setStatusMessage({type: 'ok', text: 'Pengaturan usaha berhasil disimpan.'});
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menyimpan pengaturan ke perangkat.'});
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackupDownload = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    setBackupStatus(null);
    try {
      const snapshot = await exportAllDataSnapshot();
      const payload = buildBackupPayload(snapshot);
      const filename = createBackupFilename(snapshot.settings.namaUsaha, 'backup');
      downloadBackupFile(payload, filename);
      recordBackupCompleted();
      onBackupCompleted?.();
      setBackupStatus({
        type: 'ok',
        text: `File backup "${filename}" berhasil diunduh.`,
      });
    } catch {
      setBackupStatus({
        type: 'error',
        text: 'Gagal membuat file backup. Silakan coba lagi.',
      });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleRestoreFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupStatus(null);
    try {
      const rawText = await file.text();
      const preview = parseAndValidateBackup(rawText);
      setPendingRestore(preview);
    } catch (err) {
      setBackupStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'File backup tidak valid. Data Anda tidak diubah.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || isRestoring) return;
    setIsRestoring(true);
    setBackupStatus(null);

    try {
      // Buat backup otomatis dari data saat ini sebelum mengganti
      const currentSnapshot = await exportAllDataSnapshot();
      const autoBackupPayload = buildBackupPayload(currentSnapshot);
      const autoFilename = createBackupFilename(
        currentSnapshot.settings.namaUsaha,
        'backup-otomatis',
      );
      downloadBackupFile(autoBackupPayload, autoFilename);

      // Ganti seluruh data secara atomik di IndexedDB
      const restoredSettings = await restoreAllDataSnapshot(pendingRestore.snapshot);
      onRestoreComplete(restoredSettings);
      setPendingRestore(null);
      setBackupStatus({
        type: 'ok',
        text: `Data berhasil dipulihkan. Backup otomatis data lama (${autoFilename}) ikut diunduh.`,
      });
    } catch (err) {
      setPendingRestore(null);
      setBackupStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Pemulihan gagal. Data lama Anda tetap utuh.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const openResetModal = async (mode: ResetMode) => {
    if (isPreparingReset || isResetting) return;
    setIsPreparingReset(true);
    setResetStatus(null);
    try {
      const counts = await getDataCounts();
      setResetCounts(counts);
      setPendingResetMode(mode);
      setResetConfirmInput('');
      setResetModalBackupDone(false);
    } catch {
      setResetStatus({
        type: 'error',
        text: 'Gagal membaca jumlah data sebelum reset.',
      });
    } finally {
      setIsPreparingReset(false);
    }
  };

  const closeResetModal = () => {
    if (isResetting) return;
    setPendingResetMode(null);
    setResetCounts(null);
    setResetConfirmInput('');
    setResetModalBackupDone(false);
  };

  const handleDownloadBackupBeforeReset = async () => {
    if (isBackingUp || isResetting) return;
    setIsBackingUp(true);
    try {
      const snapshot = await exportAllDataSnapshot();
      const payload = buildBackupPayload(snapshot);
      const filename = createBackupFilename(snapshot.settings.namaUsaha, 'backup');
      downloadBackupFile(payload, filename);
      recordBackupCompleted();
      onBackupCompleted?.();
      setResetModalBackupDone(true);
      setDeleteModalBackupDone(true);
    } catch {
      setResetStatus({
        type: 'error',
        text: 'Gagal mengunduh file backup.',
      });
    } finally {
      setIsBackingUp(false);
    }
  };

  const openDeleteAccountModal = () => {
    setDeleteConfirmInput('');
    setIsDeleteUnderstood(false);
    setDeleteModalBackupDone(false);
    setShowDeleteAccountModal(true);
  };

  const closeDeleteAccountModal = () => {
    setShowDeleteAccountModal(false);
    setDeleteConfirmInput('');
    setIsDeleteUnderstood(false);
    setDeleteModalBackupDone(false);
  };

  const handleConfirmReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pendingResetMode || resettingLockRef.current || isResetting) return;
    if (resetConfirmInput.trim() !== 'HAPUS') return;

    resettingLockRef.current = true;
    setIsResetting(true);
    setResetStatus(null);

    try {
      const mode = pendingResetMode;
      await resetStoreData(mode);
      setPendingResetMode(null);
      setResetCounts(null);
      setResetConfirmInput('');
      setResetModalBackupDone(false);
      setResetStatus({
        type: 'ok',
        text:
          mode === 'transactions_only'
            ? 'Semua transaksi berhasil dihapus. Produk, pengaturan usaha, logo, dan tema tetap aman.'
            : 'Semua transaksi dan produk berhasil dihapus. Pengaturan usaha, logo, dan tema tetap aman.',
      });
    } catch {
      setPendingResetMode(null);
      setResetStatus({
        type: 'error',
        text: 'Gagal menghapus data. Silakan coba lagi.',
      });
    } finally {
      resettingLockRef.current = false;
      setIsResetting(false);
    }
  };

  if (activeLegalDoc) {
    return (
      <div className="font-kasir">
        <LegalPage
          docType={activeLegalDoc}
          onChangeDocType={setActiveLegalDoc}
          onBack={() => setActiveLegalDoc(null)}
        />
      </div>
    );
  }

  if (showLicensePage) {
    return (
      <div className="font-kasir">
        <LicensePage
          namaUsaha={settings.namaUsaha}
          userUid={firebaseUser?.uid}
          isLoggedIn={Boolean(firebaseUser)}
          onBack={() => setShowLicensePage(false)}
        />
      </div>
    );
  }

  const currentTrialStatus = getTrialStatus();
  const currentTrialDays = getTrialDaysRemaining();
  const licenseSummaryLabel = currentTrialStatus.isLifetimeLicensed
    ? 'Lisensi Permanen aktif'
    : currentTrialStatus.isExpired
      ? 'Trial berakhir'
      : firebaseUser
        ? `Trial, sisa ${Math.max(0, currentTrialDays)} hari`
        : 'Mode Demo';

  return (
    <div className="font-kasir space-y-4">
      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Lisensi</h2>
            <p className="mt-0.5 text-xs text-muted">
              Status akses aplikasi dan pilihan paket Kasir Esefha.
            </p>
          </div>
          <Award className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
        </div>
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted">Status saat ini</p>
            <p
              className={`text-sm font-bold ${
                currentTrialStatus.isLifetimeLicensed
                  ? 'text-ok-fg'
                  : currentTrialStatus.isExpired
                    ? 'text-danger-fg'
                    : 'text-ink'
              }`}
            >
              {licenseSummaryLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLicensePage(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2 text-sm font-bold hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Buka Halaman Lisensi</span>
          </button>
        </div>
      </section>

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Profil Usaha</h2>
          <p className="mt-0.5 text-xs text-muted">
            Data usaha disimpan langsung di HP atau browser Anda.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <span className="block text-sm font-semibold text-ink mb-2">Logo Usaha</span>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-surface-subtle border border-line flex items-center justify-center overflow-hidden shrink-0">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Logo usaha"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Store className="w-7 h-7 text-muted" aria-hidden="true" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="sr-only"
                  aria-label="Unggah logo usaha"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 bg-surface-subtle border border-line text-ink px-4 py-2 text-sm font-semibold hover:border-ink/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{logoDataUrl ? 'Ganti Logo' : 'Pilih Logo'}</span>
                </button>

                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="min-h-[44px] inline-flex items-center gap-1.5 bg-danger-bg text-danger-fg border border-danger-line px-3.5 py-2 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="nama-usaha" className="block text-sm font-semibold text-ink mb-1.5">
              Nama Usaha
            </label>
            <input
              id="nama-usaha"
              type="text"
              value={namaUsaha}
              onChange={(e) => {
                setNamaUsaha(e.target.value);
                setStatusMessage(null);
              }}
              placeholder="Contoh: Warung Mba Sari / Kopi Senja"
              maxLength={80}
              className="w-full min-h-[44px] bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-ink"
            />
          </div>

          <div>
            <label htmlFor="alamat-usaha" className="block text-sm font-semibold text-ink mb-1.5">
              Alamat
            </label>
            <textarea
              id="alamat-usaha"
              rows={3}
              value={alamat}
              onChange={(e) => {
                setAlamat(e.target.value);
                setStatusMessage(null);
              }}
              placeholder="Contoh: Jl. Merdeka No. 12, Kecamatan Coblong, Bandung"
              maxLength={240}
              className="w-full bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-ink resize-y"
            />
          </div>

          <div>
            <label htmlFor="whatsapp-usaha" className="block text-sm font-semibold text-ink mb-1.5">
              Nomor WhatsApp
            </label>
            <input
              id="whatsapp-usaha"
              type="tel"
              inputMode="tel"
              value={whatsapp}
              onChange={(e) => {
                setWhatsapp(e.target.value);
                setStatusMessage(null);
              }}
              placeholder="Contoh: 081234567890"
              maxLength={30}
              className="w-full min-h-[44px] bg-field border border-line px-3.5 py-2 font-kasir-num text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-ink"
            />
          </div>

          {statusMessage && (
            <p
              role="status"
              aria-live="polite"
              className={`px-3.5 py-2.5 text-sm font-medium border ${
                statusMessage.type === 'ok'
                  ? 'bg-ok-bg text-ok-fg border-ok-line'
                  : 'bg-danger-bg text-danger-fg border-danger-line'
              }`}
            >
              {statusMessage.text}
            </p>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="w-full min-h-[48px] bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </form>
      </section>

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Warna Tema</h2>
          <p className="mt-0.5 text-xs text-muted">
            Pilih salah satu dari 8 tema warna. Tampilan langsung berubah.
          </p>
        </div>

        <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {THEMES.map((theme) => {
            const isSelected = settings.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                aria-pressed={isSelected}
                className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-left border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  isSelected
                    ? 'bg-accent-soft border-accent text-accent-soft-fg font-bold'
                    : 'bg-surface-subtle border-line text-ink hover:border-ink/40 font-medium'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${theme.swatchClass}`}
                  aria-hidden="true"
                >
                  {isSelected && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                </span>
                <span className="text-xs sm:text-sm leading-tight truncate">{theme.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Tampilan Kasir</h2>
          <p className="mt-0.5 text-xs text-muted">
            Pilih bentuk daftar produk di menu Kasir. Daftar Padat memuat lebih banyak barang di layar HP.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line">
          {(
            [
              {
                key: 'daftar',
                label: 'Daftar Padat',
                desc: 'Baris ringkas, cepat untuk ribuan barang',
                icon: List,
              },
              {
                key: 'kotak',
                label: 'Kotak',
                desc: 'Susunan kotak 2–3 kolom',
                icon: LayoutGrid,
              },
            ] as const
          ).map((option) => {
            const Icon = option.icon;
            const currentLayout: CashierLayout =
              settings.cashierLayout === 'kotak' ? 'kotak' : 'daftar';
            const isSelected = currentLayout === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => onSelectCashierLayout(option.key)}
                aria-pressed={isSelected}
                className={`min-h-[60px] flex items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  isSelected
                    ? 'bg-accent-soft text-accent-soft-fg'
                    : 'bg-surface text-ink hover:bg-surface-subtle/60'
                }`}
              >
                <span className="w-9 h-9 bg-surface border border-line flex items-center justify-center shrink-0 text-ink">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">{option.label}</span>
                  <span className="block mt-0.5 text-xs opacity-80 leading-snug">{option.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Cadangan Data</h2>
          <p className="mt-0.5 text-xs text-muted">
            Simpan seluruh data usaha (pengaturan, logo, tema, produk, dan transaksi) ke satu file
            JSON atau pulihkan dari file sebelumnya.
          </p>
        </div>

        <input
          ref={restoreInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleRestoreFileSelected}
          className="sr-only"
          aria-label="Pilih file backup JSON untuk dipulihkan"
        />

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleBackupDownload}
              disabled={isBackingUp || isRestoring}
              className="min-h-[48px] flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isBackingUp ? 'Menyiapkan...' : 'Backup Data'}</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              disabled={isBackingUp || isRestoring}
              className="min-h-[48px] flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line px-4 py-2.5 text-sm font-bold hover:border-ink/50 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Pulihkan Data</span>
            </button>
          </div>

          {backupStatus && (
            <p
              role="status"
              aria-live="polite"
              className={`px-3.5 py-2.5 text-sm font-medium border ${
                backupStatus.type === 'ok'
                  ? 'bg-ok-bg text-ok-fg border-ok-line'
                  : 'bg-danger-bg text-danger-fg border-danger-line'
              }`}
            >
              {backupStatus.text}
            </p>
          )}
        </div>
      </section>

      <section id="cloud-login-section" ref={loginSectionRef} className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
              Sinkronisasi Cloud (Firebase)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Hubungkan akun Google untuk menyimpan profil, produk, dan riwayat transaksi ke cloud
              secara otomatis.
            </p>
          </div>
          <Cloud className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        </div>

        <div className="p-4 space-y-3">
          {!authReady ? (
            <p className="text-xs text-muted">Memeriksa status akun Google...</p>
          ) : !firebaseUser ? (
            <div className="space-y-3">
              <LegalConsentCheckbox
                checked={isLegalAgreed}
                onChange={(checked) => {
                  setIsLegalAgreed(checked);
                  if (checked) saveLegalConsent();
                }}
                idPrefix="settings-login"
              />
              <button
                type="button"
                onClick={() => {
                  if (!isLegalAgreed) return;
                  saveLegalConsent();
                  onGoogleSignIn?.();
                }}
                disabled={isSyncingCloud || !isLegalAgreed}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isSyncingCloud ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              </button>
            </div>
          ) : (
            <>
              {(() => {
                const trialDays = getTrialDaysRemaining();
                const trialStatus = getTrialStatus();
                return (
                  <div className="bg-surface-subtle border border-line px-3.5 py-2.5 space-y-1">
                    <p className="text-sm font-bold text-ink truncate">
                      {firebaseUser.displayName || firebaseUser.email || 'Akun Google'}
                    </p>
                    {firebaseUser.email && (
                      <p className="text-xs text-muted truncate">{firebaseUser.email}</p>
                    )}
                    <p className="font-kasir-num text-xs text-muted pt-0.5">
                      {hasPendingCloud
                        ? 'Ada perubahan lokal menunggu koneksi untuk disinkronkan.'
                        : lastCloudSyncAt
                          ? `Terakhir sinkron: ${formatDateTimeId(lastCloudSyncAt)}`
                          : 'Siap menyinkronkan data dengan cloud.'}
                    </p>
                    <div className="pt-2 mt-1 border-t border-line flex items-center justify-between text-xs">
                      <span className="text-muted font-medium">Status Lisensi</span>
                      <span
                        className={`font-bold ${
                          trialStatus.isLifetimeLicensed
                            ? 'text-ok-fg'
                            : trialStatus.isWriteLocked
                              ? 'text-danger-fg'
                              : trialDays >= 0 && trialDays <= 3
                                ? 'text-warn-fg'
                                : 'text-ok-fg'
                        }`}
                      >
                        {trialStatus.isLifetimeLicensed
                          ? 'Lisensi Permanen aktif'
                          : trialStatus.isClockTampered
                            ? 'Terkunci (Jam Mundur)'
                            : trialStatus.isOfflineExpired
                              ? 'Terkunci (>14 Hari Offline)'
                              : trialStatus.isExpired
                                ? 'Trial berakhir'
                                : `Trial, sisa ${Math.max(0, trialDays)} hari`}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onSyncCloudNow}
                  disabled={isSyncingCloud}
                  className="min-h-[48px] flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${isSyncingCloud ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
                </button>

                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  disabled={isSyncingCloud}
                  className="min-h-[48px] flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line px-4 py-2.5 text-sm font-bold hover:border-ink/50 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Keluar Akun</span>
                </button>
              </div>

              {isAdminUser && onOpenAdmin && (
                <div className="pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line text-xs font-bold hover:border-ink/50 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    <span>Buka Pengelola Lisensi</span>
                  </button>
                </div>
              )}
            </>
          )}

          {cloudSyncStatus && (
            <p
              role="status"
              aria-live="polite"
              className={`px-3.5 py-2.5 text-sm font-medium border ${
                cloudSyncStatus.type === 'ok'
                  ? 'bg-ok-bg text-ok-fg border-ok-line'
                  : 'bg-danger-bg text-danger-fg border-danger-line'
              }`}
            >
              {cloudSyncStatus.text}
            </p>
          )}
        </div>
      </section>

      <PWAInstallButton />

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
            Kebijakan &amp; Ketentuan
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Dapat dibaca kapan saja termasuk saat aplikasi offline.
          </p>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveLegalDoc('privasi')}
            className="min-h-[46px] flex items-center justify-center gap-2 bg-surface-subtle border border-line text-ink px-4 py-2 text-sm font-bold hover:border-ink/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kebijakan Privasi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveLegalDoc('ketentuan')}
            className="min-h-[46px] flex items-center justify-center gap-2 bg-surface-subtle border border-line text-ink px-4 py-2 text-sm font-bold hover:border-ink/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ketentuan Layanan</span>
          </button>
        </div>
      </section>

      {onOpenHelp && (
        <button
          type="button"
          onClick={onOpenHelp}
          className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-surface border border-line text-ink px-4 py-2.5 text-sm font-bold hover:border-ink/50 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Bantuan &amp; Panduan Penggunaan</span>
        </button>
      )}

      <section className="bg-surface border border-danger-line">
        <div className="px-4 py-3 border-b border-danger-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-danger-fg">Reset Data</h2>
          <p className="mt-0.5 text-xs text-muted">
            Kosongkan riwayat transaksi atau hapus bersama daftar produk. Pengaturan usaha, logo,
            dan warna tema tidak akan dihapus.
          </p>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => openResetModal('transactions_only')}
              disabled={isPreparingReset || isResetting}
              className="min-h-[48px] flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line px-4 py-2.5 text-sm font-bold hover:border-danger-line hover:text-danger-fg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hapus Transaksi Saja</span>
            </button>

            <button
              type="button"
              onClick={() => openResetModal('transactions_and_products')}
              disabled={isPreparingReset || isResetting}
              className="min-h-[48px] flex items-center justify-center gap-2 bg-danger-bg text-danger-fg border border-danger-line px-4 py-2.5 text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hapus Transaksi &amp; Produk</span>
            </button>
          </div>

          {resetStatus && (
            <p
              role="status"
              aria-live="polite"
              className={`px-3.5 py-2.5 text-sm font-medium border ${
                resetStatus.type === 'ok'
                  ? 'bg-ok-bg text-ok-fg border-ok-line'
                  : 'bg-danger-bg text-danger-fg border-danger-line'
              }`}
            >
              {resetStatus.text}
            </p>
          )}
        </div>
      </section>

      <section className="bg-surface border border-line">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
            Minta Hapus Akun dan Data Cloud
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Ajukan penghapusan akun Google beserta salinan data usaha, produk, dan transaksi yang
            tersimpan di cloud.
          </p>
        </div>

        <div className="p-4 space-y-3">
          <button
            type="button"
            onClick={openDeleteAccountModal}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-surface-subtle text-danger-fg border border-danger-line px-4 py-2.5 text-sm font-bold hover:bg-danger-bg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Minta Hapus Akun dan Data Cloud</span>
          </button>

          {deleteRequestSent && (
            <p
              role="status"
              aria-live="polite"
              className="px-3.5 py-2.5 text-sm font-medium border bg-ok-bg text-ok-fg border-ok-line"
            >
              Permintaan dibuat. Mohon tunggu konfirmasi dari kami.
            </p>
          )}
        </div>
      </section>

      <footer className="pt-2 pb-4 text-center">
        <p className="text-sm font-medium text-muted">by Esefha Labs</p>
      </footer>

      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div className="w-full max-w-md bg-surface border border-line text-ink p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-danger-bg text-danger-fg flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="restore-confirm-title" className="text-base font-bold text-ink">
                  Konfirmasi Pulihkan Data
                </h3>
                <p className="mt-1 font-kasir-num text-xs text-muted">
                  Versi backup {pendingRestore.version}
                  {pendingRestore.exportedAt
                    ? ` · ${formatDateTimeId(pendingRestore.exportedAt)}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="bg-surface-subtle border border-line p-3.5 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Nama Usaha</span>
                <span className="font-bold text-ink truncate">{pendingRestore.namaUsaha}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Jumlah Produk / Jasa</span>
                <span className="font-kasir-num text-right font-bold text-ink">
                  {pendingRestore.productCount.toLocaleString('id-ID')} item
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Jumlah Transaksi</span>
                <span className="font-kasir-num text-right font-bold text-ink">
                  {pendingRestore.transactionCount.toLocaleString('id-ID')} transaksi
                </span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-muted">
              Semua data saat ini (pengaturan, logo, tema, produk, dan transaksi) akan{' '}
              <strong className="text-ink">diganti seluruhnya</strong> dengan isi file backup ini.
              Sebelum mengganti, aplikasi akan mengunduh backup otomatis dari data Anda sekarang.
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                disabled={isRestoring}
                className="flex-1 min-h-[44px] bg-surface-subtle text-ink border border-line text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                className="flex-1 min-h-[44px] bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isRestoring ? 'Memulihkan...' : 'Ya, Pulihkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingResetMode && resetCounts && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
        >
          <form
            onSubmit={handleConfirmReset}
            className="w-full max-w-md bg-surface border border-line text-ink p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-danger-bg text-danger-fg flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="reset-confirm-title" className="text-base font-bold text-ink">
                  {pendingResetMode === 'transactions_only'
                    ? 'Hapus Transaksi Saja?'
                    : 'Hapus Transaksi & Produk?'}
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Tindakan ini permanen dan tidak bisa dibatalkan.
                </p>
              </div>
            </div>

            <div className="bg-surface-subtle border border-line p-3.5 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Transaksi akan dihapus</span>
                <span className="font-kasir-num text-right font-bold text-danger-fg">
                  {resetCounts.transactionCount.toLocaleString('id-ID')} transaksi
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">
                  {pendingResetMode === 'transactions_and_products'
                    ? 'Produk / jasa akan dihapus'
                    : 'Produk / jasa (tetap aman)'}
                </span>
                <span
                  className={`font-kasir-num text-right font-bold ${
                    pendingResetMode === 'transactions_and_products'
                      ? 'text-danger-fg'
                      : 'text-ok-fg'
                  }`}
                >
                  {resetCounts.productCount.toLocaleString('id-ID')} item
                </span>
              </div>
              <p className="pt-1.5 border-t border-dashed border-line text-xs text-muted">
                Pengaturan usaha, logo, dan warna tema tidak akan dihapus.
              </p>
            </div>

            <div className="bg-surface-subtle border border-line p-3 space-y-2">
              <p className="text-xs leading-relaxed text-ink">
                Sebaiknya simpan cadangan data terlebih dahulu sebelum menghapus.
              </p>
              <button
                type="button"
                onClick={handleDownloadBackupBeforeReset}
                disabled={isBackingUp || isResetting}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-surface text-ink border border-line px-3.5 py-2 text-xs sm:text-sm font-bold hover:border-ink/50 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isBackingUp ? 'Menyiapkan Backup...' : 'Unduh Backup Sekarang'}</span>
              </button>
              {resetModalBackupDone && (
                <p className="text-xs font-semibold text-ok-fg">
                  File backup berhasil diunduh.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reset-confirm-input" className="block text-sm font-semibold text-ink mb-1.5">
                Ketik <strong className="font-mono text-danger-fg">HAPUS</strong> untuk melanjutkan
              </label>
              <input
                id="reset-confirm-input"
                type="text"
                value={resetConfirmInput}
                onChange={(e) => setResetConfirmInput(e.target.value)}
                placeholder="HAPUS"
                autoComplete="off"
                spellCheck={false}
                className="w-full min-h-[44px] bg-field border border-line px-3.5 py-2 text-sm font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-ink"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={closeResetModal}
                disabled={isResetting}
                className="flex-1 min-h-[44px] bg-surface-subtle text-ink border border-line text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resetConfirmInput.trim() !== 'HAPUS' || isResetting}
                className="flex-1 min-h-[44px] bg-red-700 text-white text-sm font-bold hover:bg-red-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isResetting ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showDeleteAccountModal &&
        (() => {
          const isReadyToSend =
            deleteConfirmInput.trim() === 'HAPUS' && isDeleteUnderstood && isOnline;
          const waDeleteUrl = buildWhatsAppDeleteRequestUrl(
            settings.namaUsaha,
            firebaseUser?.uid,
          );
          const kodeAkun = getKodeAkun(firebaseUser?.uid);

          return (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
            >
              <div className="w-full max-w-md bg-surface border border-line text-ink p-5 space-y-4 max-h-[92dvh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-danger-bg text-danger-fg flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3 id="delete-account-title" className="text-base font-bold text-ink">
                        Minta Hapus Akun dan Data Cloud
                      </h3>
                      <p className="mt-0.5 text-xs text-muted">
                        Kode akun: <span className="font-mono font-semibold text-ink">{kodeAkun}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeDeleteAccountModal}
                    aria-label="Tutup dialog"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!isOnline && (
                  <div
                    role="status"
                    className="bg-warn-bg border border-warn-line text-warn-fg px-3 py-2 text-xs font-medium flex items-center gap-2"
                  >
                    <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Anda sedang offline. Pengiriman permintaan butuh internet.</span>
                  </div>
                )}

                <div className="bg-surface-subtle border border-line p-3.5 space-y-2 text-xs sm:text-sm text-ink leading-relaxed">
                  <ul className="list-disc pl-4 space-y-1.5">
                    <li>
                      Data cloud dan akun akan dihapus oleh pengelola maksimal{' '}
                      <strong>14 hari</strong> setelah permintaan diverifikasi.
                    </li>
                    <li>
                      Data di perangkat ini <strong>TIDAK ikut terhapus otomatis</strong> (gunakan{' '}
                      <strong>Reset Data</strong> jika ingin menghapus data lokal).
                    </li>
                    <li>
                      <strong>Lisensi pada akun ini ikut hilang</strong> dan tidak dapat dipulihkan.
                    </li>
                    <li>
                      Disarankan untuk mengunduh cadangan data terlebih dahulu sebelum mengirim
                      permintaan.
                    </li>
                  </ul>
                </div>

                <div className="bg-surface-subtle border border-line p-3 space-y-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackupBeforeReset}
                    disabled={isBackingUp}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-surface text-ink border border-line px-3.5 py-2 text-xs sm:text-sm font-bold hover:border-ink/50 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isBackingUp ? 'Menyiapkan Backup...' : 'Unduh Backup'}</span>
                  </button>
                  {deleteModalBackupDone && (
                    <p className="text-xs font-semibold text-ok-fg flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>File backup berhasil diunduh.</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="delete-account-confirm-input"
                    className="block text-sm font-semibold text-ink mb-1.5"
                  >
                    Ketik <strong className="font-mono text-danger-fg">HAPUS</strong> untuk melanjutkan
                  </label>
                  <input
                    id="delete-account-confirm-input"
                    type="text"
                    value={deleteConfirmInput}
                    onChange={(e) => setDeleteConfirmInput(e.target.value)}
                    placeholder="HAPUS"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full min-h-[44px] bg-field border border-line px-3.5 py-2 text-sm font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-ink"
                  />
                </div>

                <label
                  htmlFor="delete-account-understood"
                  className="flex items-start gap-2.5 bg-surface-subtle border border-line px-3 py-2.5 cursor-pointer select-none"
                >
                  <input
                    id="delete-account-understood"
                    type="checkbox"
                    checked={isDeleteUnderstood}
                    onChange={(e) => setIsDeleteUnderstood(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-accent cursor-pointer"
                  />
                  <span className="text-xs text-ink leading-relaxed">
                    Saya mengerti bahwa akun, data cloud, dan lisensi pada akun ini akan dihapus
                    permanen dan tidak dapat dipulihkan.
                  </span>
                </label>

                {deleteRequestSent && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="px-3.5 py-2.5 text-sm font-medium border bg-ok-bg text-ok-fg border-ok-line"
                  >
                    Permintaan dibuat. Mohon tunggu konfirmasi dari kami.
                  </p>
                )}

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={closeDeleteAccountModal}
                      className="flex-1 min-h-[44px] bg-surface-subtle text-ink border border-line text-sm font-semibold cursor-pointer"
                    >
                      Tutup
                    </button>

                    {isReadyToSend ? (
                      <a
                        href={waDeleteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setDeleteRequestSent(true)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-red-700 text-white px-3 text-sm font-bold hover:bg-red-800 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Kirim Permintaan</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-red-700 text-white px-3 text-sm font-bold opacity-40 cursor-not-allowed"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Kirim Permintaan</span>
                      </button>
                    )}
                  </div>

                  {!isOnline && (
                    <p className="text-[11px] text-right text-muted font-medium">
                      Butuh internet untuk mengirim permintaan
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
