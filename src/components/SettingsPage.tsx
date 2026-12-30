import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Monitor,
  Moon,
  Move,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Type,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  appendProductsSnapshot,
  exportAllDataSnapshot,
  getDataCounts,
  isDemoStorageMode,
  isFreeLocalMode,
  resetStoreData,
  restoreAllDataSnapshot,
  type CashierLayout,
  type DataCounts,
  type ResetMode,
  type StoreSettings,
} from '../db/indexedDb';
import {getThemeById, THEMES, type ThemeId} from '../themes';
import {
  buildSignedBackupPayload,
  checkBackupRestoreAuthorization,
  createBackupFilename,
  downloadBackupFile,
  parseAndValidateBackup,
  verifyBackupIntegrity,
  type ValidatedBackupPreview,
} from '../utils/backup';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {
  getEsefhaIconChipStyle,
  getIconChipStyle,
  getIconFgStyle,
  type IconColorRole,
} from '../utils/iconColors';
import {loadOpex, saveOpex, totalOpexBulanan} from '../utils/opexAndExport';
import {
  readLogoFileAsDataUrl,
  resizeHeaderBannerFile,
  resizeLoginBgFile,
} from '../utils/image';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {recordBackupCompleted} from '../utils/storagePersistence';
import {
  checkIsAdmin,
  dismissSyncIssueAlert,
  dismissTransactionReviewAlert,
  getTrialDaysRemaining,
  getTrialStatus,
  isAutoRetryableSyncIssue,
  loadSyncIssueAlerts,
  loadTransactionReviewAlerts,
  registerSyncIssueListener,
  requeueAllSyncIssueAlerts,
  SYNC_ISSUE_MAX_AUTO_RETRIES,
  type SyncIssueAlert,
  type TransactionReviewAlert,
} from '../db/firebaseSync';
import {saveLegalConsent, type LegalDocType} from '../config/hukum';
import {buildWhatsAppDeleteRequestUrl, getKodeAkun} from '../config/lisensi';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  getPresetBaseFontSizeLabel,
  type ColorModePreference,
  type DisplayStylePreference,
  type FontSizePreference,
} from '../utils/displayPreferences';
import {CustomersPage} from './CustomersPage';
import {KasbonPage} from './KasbonPage';
import {LegalConsentCheckbox} from './LegalConsentCheckbox';
import {LegalPage} from './LegalPage';
import {LicensePage} from './LicensePage';
import {LogoCropModal} from './LogoCropModal';
import {useBackHandler} from '../utils/mobileBackStack';
import {AdaptivePanel, CompactDialog, OverlayPortal} from './SurfaceLayer';
import {PWAInstallButton} from './PWAInstallButton';
import {ReceiptSettingsPage} from './ReceiptSettingsPage';
import {ShiftPage} from './ShiftPage';
import {StockSupplierPage, type StockSupplierView} from './StockSupplierPage';
import {EsefhaIcon} from './icons/EsefhaIcon';
import type {EsefhaIconName} from './icons/EsefhaIconRegistry';
import {OwnerSecuritySection} from './OwnerSecuritySection';
import {
  isDesktopPlatform,
  type LayoutModePreference,
} from '../utils/deviceIdentity';
import {
  BUSINESS_TYPE_OPTIONS,
  type BusinessType,
  normalizeBusinessType,
} from '../config/jenisUsaha';
import {saveReceiptSettings} from '../utils/receiptSettings';

interface SettingsPageProps {
  settings: StoreSettings;
  onSaveProfile: (
    profile: Partial<
      Pick<
        StoreSettings,
        | 'namaUsaha'
        | 'logoDataUrl'
        | 'loginBgDataUrl'
        | 'headerBannerDataUrl'
        | 'alamat'
        | 'whatsapp'
        | 'jenisUsaha'
      >
    >,
  ) => Promise<{cloudSynced: boolean; pending: boolean; error?: string} | void>;
  onSelectTheme: (themeId: ThemeId) => Promise<void>;
  onSelectCashierLayout: (layout: CashierLayout) => Promise<void>;
  colorMode?: ColorModePreference;
  onSelectColorMode?: (mode: ColorModePreference) => void;
  fontSize?: FontSizePreference;
  isFontSizeManual?: boolean;
  onSelectFontSize?: (size: FontSizePreference) => void;
  onResetFontSizeOverride?: () => void;
  displayStyle?: DisplayStylePreference;
  onSelectDisplayStyle?: (style: DisplayStylePreference) => void;
  onResetDisplayStyle?: () => void;
  layoutMode?: LayoutModePreference;
  onSelectLayoutMode?: (mode: LayoutModePreference) => void;
  onRestoreComplete: (restoredSettings: StoreSettings) => void;
  onBackupCompleted?: () => void;
  onOpenHelp?: () => void;
  firebaseUser?: User | null;
  authReady?: boolean;
  isSyncingCloud?: boolean;
  isSyncingDelta?: boolean;
  lastCloudSyncAt?: number | null;
  lastDeltaSyncAt?: number | null;
  todayFirestoreReads?: number;
  hasPendingCloud?: boolean;
  cloudSyncStatus?: {type: 'ok' | 'warn' | 'error'; text: string} | null;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onSyncCloudNow?: () => Promise<void> | void;
  onDeltaSyncNow?: () => void;
  onRefreshCatalog?: () => void;
  isRefreshingCatalog?: boolean;
  pendingCatalogRefresh?: boolean;
  catalogRefreshStatus?: {type: 'ok' | 'error' | 'info'; text: string} | null;
  legacyProductsCount?: number;
  hasActiveTransaction?: boolean;
  onOpenAdmin?: () => void;
  openLicenseNonce?: number;
  onConsumeLicenseNonce?: () => void;
  focusLoginNonce?: number;
  onConsumeFocusLoginNonce?: () => void;
  activeCashier?: ActiveCashierSession;
  onSwitchCashier?: () => void;
  onOpenMonitoring?: (initialSection?: 'monitoring' | 'staff') => void;
  isCashierDeviceMode?: boolean;
  onToggleCashierDeviceMode?: (enabled: boolean) => void;
  isOwnerSecurityCloudEnabled?: boolean;
  ownerSecurityRevision?: number;
  onSyncOwnerSecurity?: () => Promise<{synced: boolean; error?: string}>;
  onRefreshEntitlement?: () => Promise<void>;
  stockViewRequest?: {
    view: StockSupplierView;
    nonce: number;
    returnToBeranda?: boolean;
    prefillProductId?: string | null;
  } | null;
  onConsumeStockViewRequest?: () => void;
  onReturnToBeranda?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSaveProfile,
  onSelectTheme,
  onSelectCashierLayout,
  colorMode = 'terang',
  onSelectColorMode,
  fontSize = 'normal',
  isFontSizeManual = false,
  onSelectFontSize,
  onResetFontSizeOverride,
  displayStyle = 'nyaman',
  onSelectDisplayStyle,
  onResetDisplayStyle,
  layoutMode = 'otomatis',
  onSelectLayoutMode,
  onRestoreComplete,
  onBackupCompleted,
  onOpenHelp,
  firebaseUser = null,
  authReady = true,
  isSyncingCloud = false,
  isSyncingDelta = false,
  lastCloudSyncAt = null,
  lastDeltaSyncAt = null,
  todayFirestoreReads = 0,
  hasPendingCloud = false,
  cloudSyncStatus = null,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncCloudNow,
  onDeltaSyncNow,
  onRefreshCatalog,
  isRefreshingCatalog = false,
  pendingCatalogRefresh = false,
  catalogRefreshStatus = null,
  legacyProductsCount = 0,
  hasActiveTransaction = false,
  onOpenAdmin,
  openLicenseNonce = 0,
  onConsumeLicenseNonce,
  focusLoginNonce = 0,
  onConsumeFocusLoginNonce,
  activeCashier,
  onSwitchCashier,
  onOpenMonitoring,
  isCashierDeviceMode = false,
  onToggleCashierDeviceMode,
  isOwnerSecurityCloudEnabled = false,
  ownerSecurityRevision = 0,
  onSyncOwnerSecurity,
  onRefreshEntitlement,
  stockViewRequest = null,
  onConsumeStockViewRequest,
  onReturnToBeranda,
}) => {
  const [namaUsaha, setNamaUsaha] = useState(settings.namaUsaha);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(settings.logoDataUrl);
  const [loginBgDataUrl, setLoginBgDataUrl] = useState<string | null>(settings.loginBgDataUrl ?? null);
  const [headerBannerDataUrl, setHeaderBannerDataUrl] = useState<string | null>(
    settings.headerBannerDataUrl ?? null,
  );
  const [alamat, setAlamat] = useState(settings.alamat);
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp);
  const [jenisUsaha, setJenisUsaha] = useState<BusinessType>(
    normalizeBusinessType(settings.jenisUsaha),
  );
  const [fieldErrors, setFieldErrors] = useState<{
    namaUsaha?: string;
    alamat?: string;
    whatsapp?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [showSaveToast, setShowSaveToast] = useState(false);
  const [saveToastText, setSaveToastText] = useState('Pengaturan tersimpan');
  const saveToastTimerRef = useRef<number | null>(null);
  const isProfileDirtyRef = useRef(false);
  const [hasUnsavedProfileText, setHasUnsavedProfileText] = useState(false);

  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<ValidatedBackupPreview | null>(null);
  const pendingRestoreRawRef = useRef<string | null>(null);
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
  const [txReviewAlerts, setTxReviewAlerts] = useState<TransactionReviewAlert[]>(() =>
    loadTransactionReviewAlerts(firebaseUser?.uid ?? null),
  );
  const [syncIssueAlerts, setSyncIssueAlerts] = useState<SyncIssueAlert[]>(() =>
    loadSyncIssueAlerts(firebaseUser?.uid ?? null),
  );
  const [copiedIssueKey, setCopiedIssueKey] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<
    | 'profil'
    | 'operasional'
    | 'branding'
    | 'gaya'
    | 'tema'
    | 'kasir'
    | 'cadangan'
    | 'akun'
    | 'kebijakan'
    | 'owner_security'
    | 'reset'
    | 'hapus_akun'
    | null
  >(null);
  const [opexValues, setOpexValues] = useState(() => loadOpex(firebaseUser?.uid ?? null));
  const [opexFeedback, setOpexFeedback] = useState<string | null>(null);
  const [showLicensePage, setShowLicensePage] = useState(false);
  const [showReceiptSettingsPage, setShowReceiptSettingsPage] = useState(false);
  const [activeStockView, setActiveStockView] = useState<StockSupplierView | null>(null);
  const [returnToBerandaOnStockBack, setReturnToBerandaOnStockBack] = useState(false);
  const [stockInPrefillProductId, setStockInPrefillProductId] = useState<string | null>(null);
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [showKasbonModal, setShowKasbonModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocType | null>(null);
  const [isLegalAgreed, setIsLegalAgreed] = useState(false);

  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isDeleteUnderstood, setIsDeleteUnderstood] = useState(false);
  const [deleteModalBackupDone, setDeleteModalBackupDone] = useState(false);
  const [deleteRequestSent, setDeleteRequestSent] = useState(false);
  const [displayStyleResetDone, setDisplayStyleResetDone] = useState(false);
  const [pendingLogoSrc, setPendingLogoSrc] = useState<string | null>(null);
  const [isSavingLogo, setIsSavingLogo] = useState(false);

  const isOnline = useOnlineStatus();

  useBackHandler(activeSection !== null, () => setActiveSection(null));
  useBackHandler(Boolean(activeStockView && activeCashier?.role !== 'staff'), () => {
    const shouldReturnBeranda = returnToBerandaOnStockBack;
    setActiveStockView(null);
    setReturnToBerandaOnStockBack(false);
    setStockInPrefillProductId(null);
    if (shouldReturnBeranda) {
      onReturnToBeranda?.();
    }
  });
  useBackHandler(showReceiptSettingsPage, () => setShowReceiptSettingsPage(false));
  useBackHandler(showLicensePage, () => setShowLicensePage(false));
  useBackHandler(Boolean(activeLegalDoc), () => setActiveLegalDoc(null));

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loginBgInputRef = useRef<HTMLInputElement | null>(null);
  const headerBannerInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const loginSectionRef = useRef<HTMLElement | null>(null);

  const openSection = (
    section:
      | 'profil'
      | 'operasional'
      | 'branding'
      | 'gaya'
      | 'tema'
      | 'kasir'
      | 'cadangan'
      | 'akun'
      | 'kebijakan'
      | 'owner_security'
      | 'reset'
      | 'hapus_akun',
  ) => {
    setActiveSection(section);
    setStatusMessage(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0});
    }
  };

  useEffect(() => {
    if (openLicenseNonce > 0) {
      setActiveLegalDoc(null);
      setShowReceiptSettingsPage(false);
      setActiveStockView(null);
      setActiveSection(null);
      setShowLicensePage(true);
      onConsumeLicenseNonce?.();
    }
  }, [openLicenseNonce, onConsumeLicenseNonce]);

  useEffect(() => {
    if (focusLoginNonce > 0) {
      setShowLicensePage(false);
      setShowReceiptSettingsPage(false);
      setActiveStockView(null);
      setActiveLegalDoc(null);
      setActiveSection('akun');
      onConsumeFocusLoginNonce?.();
      window.setTimeout(() => {
        loginSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      }, 60);
    }
  }, [focusLoginNonce, onConsumeFocusLoginNonce]);

  useEffect(() => {
    if (stockViewRequest && stockViewRequest.nonce > 0) {
      setShowLicensePage(false);
      setShowReceiptSettingsPage(false);
      setActiveLegalDoc(null);
      setActiveSection(null);
      setActiveStockView(stockViewRequest.view);
      setReturnToBerandaOnStockBack(Boolean(stockViewRequest.returnToBeranda));
      setStockInPrefillProductId(stockViewRequest.prefillProductId ?? null);
      onConsumeStockViewRequest?.();
    }
  }, [stockViewRequest, onConsumeStockViewRequest]);

  useEffect(() => {
    if (!firebaseUser) {
      setIsLegalAgreed(false);
    }
    setOpexValues(loadOpex(firebaseUser?.uid ?? null));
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
    const uid = firebaseUser?.uid ?? null;
    const syncAlertsFromStorage = () => {
      setTxReviewAlerts(loadTransactionReviewAlerts(uid));
      setSyncIssueAlerts(loadSyncIssueAlerts(uid));
    };
    syncAlertsFromStorage();
    const unsubscribe = registerSyncIssueListener(syncAlertsFromStorage);
    return unsubscribe;
  }, [firebaseUser?.uid, lastCloudSyncAt, lastDeltaSyncAt, isSyncingCloud, isSyncingDelta]);

  useEffect(() => {
    if (!isProfileDirtyRef.current) {
      setNamaUsaha(settings.namaUsaha);
      setAlamat(settings.alamat);
      setWhatsapp(settings.whatsapp);
      setJenisUsaha(normalizeBusinessType(settings.jenisUsaha));
      setHasUnsavedProfileText(false);
    }
    setLogoDataUrl(settings.logoDataUrl);
    setLoginBgDataUrl(settings.loginBgDataUrl ?? null);
    setHeaderBannerDataUrl(settings.headerBannerDataUrl ?? null);
  }, [
    settings.namaUsaha,
    settings.logoDataUrl,
    settings.loginBgDataUrl,
    settings.headerBannerDataUrl,
    settings.alamat,
    settings.whatsapp,
    settings.jenisUsaha,
  ]);

  useEffect(() => {
    return () => {
      if (saveToastTimerRef.current !== null) {
        window.clearTimeout(saveToastTimerRef.current);
      }
    };
  }, []);

  const triggerSavedToast = (text = 'Pengaturan tersimpan') => {
    if (saveToastTimerRef.current !== null) {
      window.clearTimeout(saveToastTimerRef.current);
    }
    setSaveToastText(text);
    setShowSaveToast(true);
    saveToastTimerRef.current = window.setTimeout(() => {
      setShowSaveToast(false);
      saveToastTimerRef.current = null;
    }, 2400);
  };

  const handleSaveCloudFeedback = (
    res: {cloudSynced: boolean; pending: boolean; error?: string} | void,
  ) => {
    if (res && res.error) {
      setStatusMessage({
        type: 'error',
        text: `Tersimpan di perangkat, tetapi belum tersinkron ke cloud: ${res.error}`,
      });
      return;
    }
    if (res && res.cloudSynced) {
      triggerSavedToast('Tersimpan di perangkat & cloud');
      return;
    }
    if (res && res.pending) {
      triggerSavedToast('Tersimpan di perangkat (menunggu sinkron cloud)');
      return;
    }
    const status = getTrialStatus();
    const canSyncCloud = Boolean(
      firebaseUser && (status.isBusinessActive || status.isDeveloper || isAdminUser),
    );
    if (!firebaseUser) {
      triggerSavedToast('Tersimpan sementara (hilang saat refresh)');
      return;
    }
    if (!canSyncCloud) {
      triggerSavedToast('Tersimpan di perangkat ini (lokal)');
      return;
    }
    triggerSavedToast('Pengaturan tersimpan');
  };

  const validateProfileFields = (
    nextNama: string,
    nextAlamat: string,
    nextWa: string,
  ): {namaUsaha?: string; alamat?: string; whatsapp?: string} => {
    const errors: {namaUsaha?: string; alamat?: string; whatsapp?: string} = {};
    if (!nextNama.trim()) {
      errors.namaUsaha = 'Nama usaha wajib diisi.';
    }
    if (nextAlamat.trim().length > 240) {
      errors.alamat = 'Alamat maksimal 240 karakter.';
    }
    const waTrim = nextWa.trim();
    if (waTrim) {
      const digitsOnly = waTrim.replace(/\D/g, '');
      if (!/^[+\d\s\-()]+$/.test(waTrim) || digitsOnly.length < 8 || digitsOnly.length > 15) {
        errors.whatsapp = 'Nomor WhatsApp harus berisi 8–15 angka (contoh: 081234567890).';
      }
    }
    return errors;
  };

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setStatusMessage(null);
      const dataUrl = await readLogoFileAsDataUrl(file);
      setPendingLogoSrc(dataUrl);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat logo.',
      });
    }
  };

  const handleConfirmCroppedLogo = async (croppedDataUrl: string) => {
    setIsSavingLogo(true);
    setStatusMessage(null);
    try {
      const res = await onSaveProfile({logoDataUrl: croppedDataUrl});
      setLogoDataUrl(croppedDataUrl);
      handleSaveCloudFeedback(res);
      setPendingLogoSrc(null);
    } catch (err) {
      throw err instanceof Error ? err : new Error('Gagal menyimpan logo.');
    } finally {
      setIsSavingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setStatusMessage(null);
    try {
      setLogoDataUrl(null);
      const res = await onSaveProfile({logoDataUrl: null});
      handleSaveCloudFeedback(res);
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menghapus logo.'});
    }
  };

  const handleLoginBgChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setStatusMessage(null);
      const resized = await resizeLoginBgFile(file);
      setLoginBgDataUrl(resized);
      const res = await onSaveProfile({loginBgDataUrl: resized});
      handleSaveCloudFeedback(res);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses background logo.',
      });
    }
  };

  const handleRemoveLoginBg = async () => {
    setStatusMessage(null);
    try {
      setLoginBgDataUrl(null);
      const res = await onSaveProfile({loginBgDataUrl: null});
      handleSaveCloudFeedback(res);
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menghapus background logo.'});
    }
  };

  const handleHeaderBannerChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setStatusMessage(null);
      const resized = await resizeHeaderBannerFile(file);
      setHeaderBannerDataUrl(resized);
      const res = await onSaveProfile({headerBannerDataUrl: resized});
      handleSaveCloudFeedback(res);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses header banner.',
      });
    }
  };

  const handleRemoveHeaderBanner = async () => {
    setStatusMessage(null);
    try {
      setHeaderBannerDataUrl(null);
      const res = await onSaveProfile({headerBannerDataUrl: null});
      handleSaveCloudFeedback(res);
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menghapus header banner.'});
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusMessage(null);

    const errors = validateProfileFields(namaUsaha, alamat, whatsapp);
    setFieldErrors(errors);
    if (errors.namaUsaha || errors.alamat || errors.whatsapp) {
      return;
    }

    setIsSaving(true);
    try {
      const res = await onSaveProfile({
        namaUsaha: namaUsaha.trim(),
        alamat: alamat.trim(),
        whatsapp: whatsapp.trim(),
        jenisUsaha,
      });
      isProfileDirtyRef.current = false;
      setHasUnsavedProfileText(false);
      handleSaveCloudFeedback(res);
    } catch {
      setStatusMessage({type: 'error', text: 'Gagal menyimpan pengaturan ke perangkat.'});
    } finally {
      setIsSaving(false);
    }
  };

  const getBackupAccountOwner = () =>
    firebaseUser
      ? {uid: firebaseUser.uid, email: firebaseUser.email}
      : null;

  const handleBackupDownload = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    setBackupStatus(null);
    try {
      const snapshot = await exportAllDataSnapshot();
      const payload = await buildSignedBackupPayload(
        snapshot,
        undefined,
        undefined,
        getBackupAccountOwner(),
      );
      const filename = createBackupFilename(snapshot.settings.namaUsaha, 'backup');
      downloadBackupFile(payload, filename);
      recordBackupCompleted();
      onBackupCompleted?.();
      setBackupStatus({
        type: 'ok',
        text: `File backup "${filename}" berhasil diunduh dan dikunci ke akun ini.`,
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
    pendingRestoreRawRef.current = null;
    try {
      const rawText = await file.text();
      const preview = parseAndValidateBackup(rawText);
      const authCheck = checkBackupRestoreAuthorization(preview, firebaseUser);
      if (!authCheck.allowed) {
        setBackupStatus({
          type: 'error',
          text: authCheck.reason,
        });
        return;
      }
      if (preview.importMode === 'replace') {
        const isIntegrityValid = await verifyBackupIntegrity(rawText);
        if (!isIntegrityValid) {
          setBackupStatus({
            type: 'error',
            text: 'Isi file backup tidak cocok dengan tanda tangan keaslian (kemungkinan file sudah diubah). Pemulihan ditolak.',
          });
          return;
        }
      }
      pendingRestoreRawRef.current = rawText;
      setPendingRestore(preview);
    } catch (err) {
      setBackupStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'File backup tidak valid. Datamu tidak diubah.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || isRestoring) return;
    const authCheck = checkBackupRestoreAuthorization(pendingRestore, firebaseUser);
    if (!authCheck.allowed) {
      pendingRestoreRawRef.current = null;
      setPendingRestore(null);
      setBackupStatus({
        type: 'error',
        text: authCheck.reason,
      });
      return;
    }

    if (pendingRestore.importMode === 'replace') {
      const rawText = pendingRestoreRawRef.current;
      const isIntegrityValid = rawText ? await verifyBackupIntegrity(rawText) : false;
      if (!isIntegrityValid) {
        pendingRestoreRawRef.current = null;
        setPendingRestore(null);
        setBackupStatus({
          type: 'error',
          text: 'Verifikasi keaslian file backup gagal. Data lamamu tetap utuh.',
        });
        return;
      }
    }

    setIsRestoring(true);
    setBackupStatus(null);

    try {
      if (pendingRestore.importMode === 'append_products') {
        const res = await appendProductsSnapshot(pendingRestore.snapshot.products);
        pendingRestoreRawRef.current = null;
        setPendingRestore(null);
        setBackupStatus({
          type: 'ok',
          text: `${res.added.toLocaleString('id-ID')} produk baru ditambahkan dan ${res.updated.toLocaleString('id-ID')} produk diperbarui tanpa menghapus data lain.`,
        });
        return;
      }

      // Buat backup otomatis dari data saat ini sebelum mengganti
      const currentSnapshot = await exportAllDataSnapshot();
      const autoBackupPayload = await buildSignedBackupPayload(
        currentSnapshot,
        undefined,
        undefined,
        getBackupAccountOwner(),
      );
      const autoFilename = createBackupFilename(
        currentSnapshot.settings.namaUsaha,
        'backup-otomatis',
      );
      downloadBackupFile(autoBackupPayload, autoFilename);

      // Ganti seluruh data secara atomik di IndexedDB
      const restoredSettings = await restoreAllDataSnapshot(pendingRestore.snapshot);
      if (pendingRestore.receiptSettings) {
        saveReceiptSettings(pendingRestore.receiptSettings);
      }
      onSelectDisplayStyle?.(pendingRestore.displayStyle ?? 'nyaman');
      onRestoreComplete(restoredSettings);
      pendingRestoreRawRef.current = null;
      setPendingRestore(null);
      setBackupStatus({
        type: 'ok',
        text: `Data berhasil dipulihkan. Backup otomatis data lama (${autoFilename}) ikut diunduh.`,
      });
    } catch (err) {
      pendingRestoreRawRef.current = null;
      setPendingRestore(null);
      setBackupStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Pemulihan gagal. Data lamamu tetap utuh.',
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
      const payload = await buildSignedBackupPayload(
        snapshot,
        undefined,
        undefined,
        getBackupAccountOwner(),
      );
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



  const shiftActorLabel =
    activeCashier?.role === 'staff'
      ? activeCashier.staffName || 'Kasir'
      : activeCashier?.role === 'demo'
        ? 'Demo'
        : 'Owner';

  if (activeLegalDoc) {
    return (
      <div className="font-kasir animate-module-transition">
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
      <div className="font-kasir animate-module-transition">
        <LicensePage
          namaUsaha={settings.namaUsaha}
          userUid={firebaseUser?.uid}
          isLoggedIn={Boolean(firebaseUser)}
          isDeveloper={getTrialStatus().isDeveloper || isAdminUser}
          onRefreshEntitlement={onRefreshEntitlement}
          onBack={() => setShowLicensePage(false)}
        />
      </div>
    );
  }

  const pendingRestoreNode = pendingRestore ? (() => {
    const isAppendProducts = pendingRestore.importMode === 'append_products';
    return (
      <div className="space-y-4">
          <div className="rounded-xl bg-surface-subtle p-3.5 space-y-2 text-sm">
            {!isAppendProducts && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Nama Usaha</span>
                <span className="font-bold text-ink truncate">{pendingRestore.namaUsaha}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Jumlah Produk / Jasa</span>
              <span className="font-kasir-num text-right font-bold text-ink">
                {pendingRestore.productCount.toLocaleString('id-ID')} item
              </span>
            </div>
            {!isAppendProducts && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Jumlah Transaksi</span>
                <span className="font-kasir-num text-right font-bold text-ink">
                  {pendingRestore.transactionCount.toLocaleString('id-ID')} transaksi
                </span>
              </div>
            )}
            {pendingRestore.restrictedEmail && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Khusus Akun</span>
                <span className="font-mono text-xs font-bold text-accent truncate">
                  {pendingRestore.restrictedEmail}
                </span>
              </div>
            )}
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {isAppendProducts ? (
              <>
                Daftar produk dari file ini akan{' '}
                <strong className="text-ink">ditambahkan ke daftar produk</strong> tanpa menghapus
                profil usaha, logo, tema, maupun riwayat transaksi yang sudah ada.
              </>
            ) : (
              <>
                Semua data saat ini (pengaturan, logo, tema, produk, dan transaksi) akan{' '}
                <strong className="text-ink">diganti seluruhnya</strong> dengan isi file backup
                ini. Sebelum mengganti, aplikasi akan mengunduh backup otomatis dari datamu
                sekarang.
              </>
            )}
          </p>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setPendingRestore(null)}
              disabled={isRestoring}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle hover:bg-accent-soft/45 text-ink text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={isRestoring}
              className="flex-1 min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isRestoring
                ? isAppendProducts
                  ? 'Menambahkan...'
                  : 'Memulihkan...'
                : isAppendProducts
                  ? 'Ya, Tambahkan'
                  : 'Ya, Pulihkan'}
            </button>
          </div>
      </div>
    );
  })() : null;

  const pendingResetNode = pendingResetMode && resetCounts ? (
    <form onSubmit={handleConfirmReset} className="space-y-4">
          <div className="rounded-xl bg-surface-subtle p-3.5 space-y-2 text-sm">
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
            <p className="pt-1.5 border-t border-line/60 text-xs text-muted">
              Pengaturan usaha, logo, dan warna tema tidak akan dihapus.
            </p>
          </div>

          <div className="rounded-xl bg-surface-subtle p-3 space-y-2">
            <p className="text-xs leading-relaxed text-ink">
              Sebaiknya simpan cadangan data terlebih dahulu sebelum menghapus.
            </p>
            <button
              type="button"
              onClick={handleDownloadBackupBeforeReset}
              disabled={isBackingUp || isResetting}
              className="w-full ui-btn rounded-xl inline-flex items-center justify-center gap-2 bg-surface text-ink px-3.5 py-2 text-xs sm:text-sm font-bold hover:bg-accent-soft/45 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isBackingUp ? 'Menyiapkan Backup...' : 'Unduh Backup Sekarang'}</span>
            </button>
            {resetModalBackupDone && (
              <p className="text-xs font-semibold text-ok-fg">File backup berhasil diunduh.</p>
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
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={closeResetModal}
              disabled={isResetting}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle hover:bg-accent-soft/45 text-ink text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={resetConfirmInput.trim() !== 'HAPUS' || isResetting}
              className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white text-sm font-bold hover:bg-red-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isResetting ? 'Menghapus...' : 'Hapus Permanen'}
            </button>
          </div>
        </form>
  ) : null;

  const deleteAccountKode = getKodeAkun(firebaseUser?.uid);
  const deleteAccountNode = showDeleteAccountModal ? (() => {
    return (
      <div className="space-y-3.5">
          {!isOnline && (
            <div
              role="status"
              className="rounded-xl bg-warn-bg text-warn-fg px-3 py-2 text-xs font-medium flex items-center gap-2"
            >
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Koneksi internet terputus. Pengiriman permintaan butuh koneksi internet.</span>
            </div>
          )}

          <div className="rounded-xl bg-surface-subtle p-3.5 space-y-2 text-xs sm:text-sm text-ink leading-relaxed">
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

          <div className="rounded-xl bg-surface-subtle p-3 space-y-2">
            <button
              type="button"
              onClick={handleDownloadBackupBeforeReset}
              disabled={isBackingUp}
              className="w-full ui-btn rounded-xl inline-flex items-center justify-center gap-2 bg-surface text-ink px-3.5 py-2 text-xs sm:text-sm font-bold hover:bg-accent-soft/45 transition-colors cursor-pointer disabled:opacity-60"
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
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
            />
          </div>

          <label
            htmlFor="delete-account-understood"
            className="rounded-xl flex items-start gap-2.5 bg-surface-subtle px-3 py-2.5 cursor-pointer select-none"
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
              className="rounded-xl px-3.5 py-2.5 text-sm font-medium bg-ok-bg text-ok-fg"
            >
              Permintaan dibuat. Mohon tunggu konfirmasi dari kami.
            </p>
          )}
        </div>
    );
  })() : null;

  const deleteAccountFooter = showDeleteAccountModal ? (() => {
    const isReadyToSend =
      deleteConfirmInput.trim() === 'HAPUS' && isDeleteUnderstood && isOnline;
    const waDeleteUrl = buildWhatsAppDeleteRequestUrl(
      settings.namaUsaha,
      firebaseUser?.uid,
    );

    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={closeDeleteAccountModal}
            className="flex-1 min-h-[46px] rounded-xl bg-surface-subtle hover:bg-accent-soft/45 text-ink text-sm font-semibold transition-colors cursor-pointer"
          >
            Batal
          </button>

          {isReadyToSend ? (
            <a
              href={waDeleteUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setDeleteRequestSent(true)}
              className="flex-1 min-h-[46px] rounded-xl inline-flex items-center justify-center gap-1.5 bg-red-700 text-white px-3 text-sm font-bold hover:bg-red-800 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kirim Permintaan</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex-1 min-h-[46px] rounded-xl inline-flex items-center justify-center gap-1.5 bg-red-700 text-white px-3 text-sm font-bold opacity-40 cursor-not-allowed"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kirim Permintaan</span>
            </button>
          )}
        </div>

        {!isOnline && (
          <p className="text-xs text-right text-muted font-medium">
            Butuh internet untuk mengirim permintaan
          </p>
        )}
      </div>
    );
  })() : null;

  if (showReceiptSettingsPage) {
    return (
      <div className="font-kasir animate-module-transition">
        <ReceiptSettingsPage
          settings={settings}
          isDemoMode={false}
          onBack={() => setShowReceiptSettingsPage(false)}
        />
      </div>
    );
  }

  if (activeStockView && activeCashier?.role !== 'staff') {
    return (
      <div className="font-kasir animate-module-transition">
        <StockSupplierPage
          initialView={activeStockView}
          storeName={settings.namaUsaha}
          initialStockInProductId={stockInPrefillProductId}
          onInitialStockInConsumed={() => setStockInPrefillProductId(null)}
          onBack={() => {
            const shouldReturnBeranda = returnToBerandaOnStockBack;
            setActiveStockView(null);
            setReturnToBerandaOnStockBack(false);
            setStockInPrefillProductId(null);
            if (shouldReturnBeranda) {
              onReturnToBeranda?.();
            }
          }}
        />
      </div>
    );
  }

  const currentTrialStatus = getTrialStatus();
  const currentTrialDays = getTrialDaysRemaining();
  const isDeveloper = currentTrialStatus.isDeveloper || isAdminUser;
  const isBusinessActive = currentTrialStatus.isBusinessActive;
  const hasFullAccess = isBusinessActive || isDeveloper;
  const isRegularActive = currentTrialStatus.isRegularActive && !hasFullAccess;
  const hasCloudAccess = hasFullAccess || isRegularActive;
  const canCustomLogo = isRegularActive || hasFullAccess;
  const canCustomBusinessBranding = hasFullAccess;
  const isStaffSession = activeCashier?.role === 'staff';
  const canUseBisnisOpex =
    Boolean(firebaseUser) && currentTrialStatus.accountTier === 'bisnis' && !isStaffSession;
  const currentOpexTotal = totalOpexBulanan(opexValues);
  const isBusinessExpired = !isDeveloper && currentTrialStatus.expiredFromTier === 'bisnis';
  const isRegularExpired = !isDeveloper && currentTrialStatus.expiredFromTier === 'reguler';

  const activeSectionTitleMap: Record<NonNullable<typeof activeSection>, string> = {
    profil: 'Profil Usaha',
    operasional: 'Biaya Operasional Bulanan',
    branding: 'Branding Header & Login',
    gaya: 'Gaya Tampilan',
    tema: 'Tema & Warna',
    kasir: 'Tampilan Kasir',
    cadangan: 'Cadangan Data',
    akun: 'Akun & Cloud',
    kebijakan: 'Kebijakan & Ketentuan',
    owner_security: 'Keamanan Owner',
    reset: 'Reset Data',
    hapus_akun: 'Hapus Akun & Cloud',
  };

  const activeThemeShortLabel = getThemeById(settings.themeId).shortName;
  const activeStyleLabel =
    displayStyle === 'ringkas' ? 'Ringkas' : displayStyle === 'besar' ? 'Besar' : 'Nyaman';
  const activeLayoutModeLabel =
    layoutMode === 'desktop' ? 'Desktop' : layoutMode === 'seluler' ? 'Seluler' : 'Otomatis';
  const activeLayoutLabel = settings.cashierLayout === 'kotak' ? 'Kotak' : 'Daftar';
  const shortLicenseBadge = isDeveloper
    ? 'Developer'
    : isBusinessActive
      ? 'Akun Bisnis'
      : isRegularActive
        ? 'Akun Reguler'
        : isBusinessExpired
          ? 'Bisnis Habis'
          : isRegularExpired
            ? 'Reguler Habis'
            : 'Akun Gratis';



  const renderMenuRow = (item: {
    key: string;
    label: string;
    value?: string;
    iconName?: EsefhaIconName;
    iconTone?: IconColorRole;
    icon?: React.ComponentType<{className?: string}>;
    danger?: boolean;
    onClick: () => void;
  }) => {
    const FallbackIcon = item.icon;
    const chipStyle = item.danger
      ? undefined
      : item.iconName
        ? getEsefhaIconChipStyle(item.iconName)
        : item.iconTone
          ? getIconChipStyle(item.iconTone)
          : getIconChipStyle('indigo');

    return (
      <button
        key={item.key}
        type="button"
        onClick={item.onClick}
        className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-surface-subtle/70 active:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={chipStyle}
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              item.danger ? 'bg-danger-bg text-danger-fg' : ''
            }`}
            aria-hidden="true"
          >
            {item.iconName ? (
              <EsefhaIcon
                name={item.iconName}
                variant="active"
                size={18}
                className="w-[18px] h-[18px]"
                aria-hidden={true}
              />
            ) : FallbackIcon ? (
              <FallbackIcon className="w-4 h-4" />
            ) : null}
          </span>
          <span
            className={`text-sm font-semibold truncate ${
              item.danger ? 'text-danger-fg' : 'text-ink'
            }`}
          >
            {item.label}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {item.value && (
            <span
              className={`text-xs font-medium truncate max-w-[130px] ${
                item.key === 'lisensi' && isDeveloper
                  ? 'text-accent font-semibold'
                  : 'text-muted'
              }`}
            >
              {item.value}
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        </div>
      </button>
    );
  };

  return (
    <div key={activeSection ?? 'menu'} className="font-kasir ui-stack animate-module-transition">
      {activeSection === null ? (
        <>
          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-muted">
              Operasional Harian
            </p>
            <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
              {renderMenuRow({
                key: 'shift_laci',
                label: 'Shift & Laci Kasir',
                value: 'Buka / Tutup',
                iconName: 'shift',
                onClick: () => setShowShiftModal(true),
              })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'stock_in',
                  label: 'Barang Masuk',
                  value: 'Restok & modal',
                  iconName: 'barang_masuk',
                  onClick: () => setActiveStockView('stock_in'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'stock_out',
                  label: 'Barang Keluar',
                  value: 'Non-penjualan',
                  iconName: 'barang_keluar',
                  onClick: () => setActiveStockView('stock_out'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'stock_opname',
                  label: 'Opname',
                  value: 'Cek fisik stok',
                  iconName: 'opname',
                  onClick: () => setActiveStockView('opname'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'stock_mutasi',
                  label: 'Riwayat Mutasi',
                  value: 'Catatan stok',
                  iconName: 'mutasi',
                  onClick: () => setActiveStockView('laporan'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'stock_supplier',
                  label: 'Supplier',
                  value: 'Daftar pemasok',
                  iconName: 'supplier',
                  onClick: () => setActiveStockView('supplier'),
                })}
              {renderMenuRow({
                key: 'pelanggan',
                label: 'Pelanggan & Member',
                value: 'Kelola & Diskon',
                iconName: 'pelanggan',
                onClick: () => setShowCustomersModal(true),
              })}
              {renderMenuRow({
                key: 'kasbon',
                label: 'Buku Kasbon',
                value: !hasCloudAccess
                  ? 'Khusus Cloud'
                  : isStaffSession
                    ? 'Khusus Owner'
                    : 'Piutang & Tagih WA',
                iconTone: 'rose',
                icon: BookOpen,
                onClick: () => setShowKasbonModal(true),
              })}
              {canUseBisnisOpex &&
                renderMenuRow({
                  key: 'operasional',
                  label: 'Biaya Operasional Bulanan',
                  value: currentOpexTotal > 0 ? formatRupiah(currentOpexTotal) : 'Belum diisi',
                  iconTone: 'emerald',
                  icon: Calculator,
                  onClick: () => {
                    setOpexFeedback(null);
                    setOpexValues(loadOpex(firebaseUser?.uid ?? null));
                    openSection('operasional');
                  },
                })}
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-muted">
              Profil &amp; Struk Toko
            </p>
            <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
              {renderMenuRow({
                key: 'profil',
                label: 'Profil Usaha',
                iconName: 'profil',
                onClick: () => openSection('profil'),
              })}
              {renderMenuRow({
                key: 'struk',
                label: 'Pengaturan Struk',
                iconName: 'struk',
                onClick: () => setShowReceiptSettingsPage(true),
              })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'branding',
                  label: 'Branding Header & Login',
                  iconName: 'branding',
                  onClick: () => openSection('branding'),
                })}
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-muted">
              Tampilan Aplikasi
            </p>
            <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
              {renderMenuRow({
                key: 'gaya',
                label: 'Gaya Tampilan',
                value: `${activeStyleLabel} · ${activeLayoutModeLabel}`,
                iconName: 'gaya',
                onClick: () => openSection('gaya'),
              })}
              {renderMenuRow({
                key: 'tema',
                label: 'Tema & Warna',
                value: activeThemeShortLabel,
                iconName: 'tema',
                onClick: () => openSection('tema'),
              })}
              {renderMenuRow({
                key: 'kasir',
                label: 'Tampilan Kasir',
                value: activeLayoutLabel,
                iconName: 'tampilan_kasir',
                onClick: () => openSection('kasir'),
              })}
            </div>
          </div>

          {(!isStaffSession || (isAdminUser && onOpenAdmin) || onSwitchCashier || (isStaffSession && hasCloudAccess && onDeltaSyncNow) || (hasCloudAccess && onRefreshCatalog)) && (
            <div className="space-y-1">
              <p className="px-1 text-xs font-semibold text-muted">
                Akun &amp; Tim
              </p>
              {(!isStaffSession || (isAdminUser && onOpenAdmin) || onSwitchCashier) && (
                <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
                  {!isStaffSession &&
                    renderMenuRow({
                      key: 'lisensi',
                      label: 'Paket & Lisensi',
                      value: shortLicenseBadge,
                      iconName: 'lisensi',
                      onClick: () => setShowLicensePage(true),
                    })}
                  {hasFullAccess &&
                    !isStaffSession &&
                    onOpenMonitoring &&
                    renderMenuRow({
                      key: 'monitoring',
                      label: 'Monitoring & Staff',
                      iconName: 'monitoring',
                      onClick: () => onOpenMonitoring('monitoring'),
                    })}
                  {isRegularActive &&
                    !isStaffSession &&
                    onOpenMonitoring &&
                    renderMenuRow({
                      key: 'staff_reguler',
                      label: 'Kelola Staff Kasir',
                      value: 'Maks. 1 staff',
                      iconName: 'monitoring',
                      onClick: () => onOpenMonitoring('staff'),
                    })}
                  {!isStaffSession &&
                    renderMenuRow({
                      key: 'akun',
                      label: 'Akun & Cloud',
                      value: firebaseUser ? 'Terhubung' : undefined,
                      iconName: 'akun',
                      onClick: () => openSection('akun'),
                    })}
                  {isAdminUser &&
                    onOpenAdmin &&
                    renderMenuRow({
                      key: 'admin',
                      label: 'Dashboard Admin',
                      iconTone: 'indigo',
                      icon: ShieldCheck,
                      onClick: onOpenAdmin,
                    })}
                  {onSwitchCashier &&
                    renderMenuRow({
                      key: 'switch_cashier',
                      label: 'Ganti Sesi Kasir',
                      value: activeCashier?.staffName || undefined,
                      iconTone: 'amber',
                      icon: LogOut,
                      onClick: onSwitchCashier,
                    })}
                </div>
              )}
              {isStaffSession && hasCloudAccess && onDeltaSyncNow && (
                <div className="bg-surface rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">Terakhir diperbarui</p>
                    <p className="text-xs text-muted truncate font-kasir-num mt-0.5">
                      {lastDeltaSyncAt || lastCloudSyncAt
                        ? formatDateTimeId(lastDeltaSyncAt ?? lastCloudSyncAt ?? 0)
                        : 'Belum pernah'}
                    </p>
                    <p
                      className={`text-xs font-medium mt-0.5 ${
                        !isOnline
                          ? 'text-danger-fg'
                          : hasPendingCloud
                            ? 'text-warn-fg'
                            : 'text-ok-fg'
                      }`}
                    >
                      Status koneksi:{' '}
                      {!isOnline
                        ? 'Offline'
                        : hasPendingCloud
                          ? 'Menunggu sinkronisasi'
                          : 'Terhubung'}
                    </p>
                    {cloudSyncStatus && (
                      <p
                        className={`text-xs font-medium mt-1 ${
                          cloudSyncStatus.type === 'error'
                            ? 'text-danger-fg'
                            : cloudSyncStatus.type === 'warn'
                              ? 'text-warn-fg'
                              : 'text-ok-fg'
                        }`}
                      >
                        {cloudSyncStatus.text}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onDeltaSyncNow}
                    disabled={isSyncingDelta || isSyncingCloud}
                    className="min-h-[44px] px-4 rounded-xl bg-accent text-accent-fg text-xs font-bold inline-flex items-center gap-1.5 hover:bg-accent-hover disabled:opacity-55 transition-colors shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${isSyncingDelta ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isSyncingDelta ? 'Menyegarkan...' : 'Segarkan'}</span>
                  </button>
                </div>
              )}
              {hasCloudAccess && onRefreshCatalog && (
                <div className="bg-surface rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Segarkan Katalog Produk</p>
                      <p className="text-xs text-muted mt-0.5 leading-snug">
                        Ambil ulang semua produk dari cloud. Transaksi, kasbon, supplier, riwayat stok, dan pengaturan tidak berubah.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onRefreshCatalog}
                      disabled={isRefreshingCatalog || isSyncingCloud || isSyncingDelta}
                      className="min-h-[44px] px-3.5 rounded-xl bg-surface-subtle hover:bg-accent-soft/45 text-ink text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-55 transition-colors shrink-0 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isRefreshingCatalog ? 'animate-spin' : ''}`}
                        style={getIconFgStyle('teal')}
                        aria-hidden="true"
                      />
                      <span>
                        {isRefreshingCatalog
                          ? 'Menyegarkan...'
                          : pendingCatalogRefresh
                            ? 'Menunggu...'
                            : 'Segarkan Katalog'}
                      </span>
                    </button>
                  </div>
                  {legacyProductsCount > 0 && (
                    <p className="rounded-xl bg-warn-bg px-3 py-2 text-xs font-medium text-warn-fg leading-snug">
                      Ada {legacyProductsCount} produk lama tanpa penanda cloud yang tidak dihapus otomatis. Tekan &ldquo;Segarkan Katalog&rdquo; untuk menyamakan daftar produk.
                    </p>
                  )}
                  {pendingCatalogRefresh && hasActiveTransaction && (
                    <p className="rounded-xl bg-accent-soft/45 px-3 py-2 text-xs font-medium text-ink leading-snug">
                      Keranjang masih berisi. Penyegaran katalog akan berjalan otomatis setelah transaksi selesai.
                    </p>
                  )}
                  {catalogRefreshStatus && (
                    <p
                      role="status"
                      aria-live="polite"
                      className={`rounded-xl px-3 py-2 text-xs font-medium leading-snug ${
                        catalogRefreshStatus.type === 'ok'
                          ? 'bg-ok-bg text-ok-fg'
                          : catalogRefreshStatus.type === 'error'
                            ? 'bg-danger-bg text-danger-fg'
                            : 'bg-warn-bg text-warn-fg'
                      }`}
                    >
                      {catalogRefreshStatus.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-muted">
              Data &amp; Keamanan
            </p>
            <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
              {renderMenuRow({
                key: 'cadangan',
                label: 'Cadangan Data',
                iconName: 'cadangan',
                onClick: () => openSection('cadangan'),
              })}
              {!isStaffSession &&
                firebaseUser &&
                onToggleCashierDeviceMode &&
                renderMenuRow({
                  key: 'owner_security',
                  label: 'Keamanan Owner & Kasir',
                  value: isCashierDeviceMode ? 'Mode Kasir' : undefined,
                  iconName: 'keamanan',
                  onClick: () => openSection('owner_security'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'reset',
                  label: 'Reset Data',
                  icon: RotateCcw,
                  danger: true,
                  onClick: () => openSection('reset'),
                })}
              {!isStaffSession &&
                renderMenuRow({
                  key: 'hapus_akun',
                  label: 'Hapus Akun & Cloud',
                  icon: Trash2,
                  danger: true,
                  onClick: () => openSection('hapus_akun'),
                })}
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-muted">
              Informasi
            </p>
            <div className="bg-surface rounded-2xl overflow-hidden divide-y divide-line/60">
              {renderMenuRow({
                key: 'kebijakan',
                label: 'Kebijakan & Ketentuan',
                iconName: 'kebijakan',
                onClick: () => openSection('kebijakan'),
              })}
              {onOpenHelp &&
                renderMenuRow({
                  key: 'bantuan',
                  label: 'Bantuan',
                  iconName: 'bantuan',
                  onClick: onOpenHelp,
                })}
            </div>
          </div>

          <PWAInstallButton />
        </>
      ) : (
        <div className="flex items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setActiveSection(null)}
            aria-label="Kembali ke daftar Pengaturan"
            className="min-h-[44px] min-w-[44px] -ml-1.5 rounded-xl flex items-center justify-center text-ink hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink truncate">
            {activeSectionTitleMap[activeSection]}
          </h2>
        </div>
      )}

      {activeSection === 'profil' && (
      <section className="bg-profile rounded-2xl overflow-hidden">
        <div className="px-3.5 sm:px-4 pt-3 sm:pt-3.5 pb-1">
          <h2 className="text-base font-bold tracking-tight text-ink">Profil Usaha</h2>
          <p className="mt-0.5 text-xs sm:text-sm text-muted leading-relaxed">
            {hasCloudAccess
              ? 'Data usaha disimpan di perangkat ini dan disinkronkan otomatis ke cloud.'
              : 'Data usaha disimpan mandiri di perangkat ini (Akun Gratis). Buat cadangan JSON berkala agar aman.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-3.5 sm:p-4 pt-2.5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => canCustomLogo && !isStaffSession && fileInputRef.current?.click()}
                disabled={!canCustomLogo || isStaffSession}
                aria-label={logoDataUrl ? 'Pratinjau logo usaha' : 'Logo usaha'}
                className="w-[72px] h-[72px] rounded-2xl bg-surface ring-1 ring-line/60 flex items-center justify-center overflow-hidden cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Pratinjau logo usaha"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-0.5 rounded-2xl"
                  />
                ) : (
                  <img
                    src="/icons/icon-192x192.png"
                    alt="Logo MejaNota Default"
                    className="w-full h-full object-contain p-1"
                  />
                )}
              </button>

              {canCustomLogo && !isStaffSession && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={logoDataUrl ? 'Ganti logo usaha' : 'Unggah logo usaha'}
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-accent text-accent-fg ring-2 ring-surface flex items-center justify-center hover:bg-accent-hover active:scale-95 transition-transform duration-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoChange}
              className="sr-only"
              aria-label="Unggah logo usaha"
            />

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-ink">Logo Usaha</p>
                {!canCustomLogo && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Akun Reguler / Bisnis</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {canCustomLogo
                  ? 'Ketuk ikon kamera untuk memilih logo toko. Logo juga tampil di Login Page PWA.'
                  : 'Penggantian logo toko (termasuk di Login Page PWA) tersedia mulai Akun Reguler.'}
              </p>
              {canCustomLogo && !isStaffSession && logoDataUrl && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPendingLogoSrc(logoDataUrl)}
                    className="ui-btn rounded-xl inline-flex items-center gap-1.5 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-3 py-1 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Move className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Atur Posisi</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="ui-btn rounded-xl inline-flex items-center gap-1.5 bg-danger-bg text-danger-fg px-3 py-1 text-xs font-bold hover:opacity-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Hapus Logo</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-1">
              <div className="relative">
                <Store
                  className="w-4 h-4 text-muted absolute left-3.5 top-5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="nama-usaha"
                  type="text"
                  value={namaUsaha}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    isProfileDirtyRef.current = true;
                    setHasUnsavedProfileText(true);
                    setNamaUsaha(nextVal);
                    setStatusMessage(null);
                    if (fieldErrors.namaUsaha && nextVal.trim()) {
                      setFieldErrors((prev) => ({...prev, namaUsaha: undefined}));
                    }
                  }}
                  placeholder=" "
                  maxLength={80}
                  aria-invalid={Boolean(fieldErrors.namaUsaha)}
                  aria-describedby={fieldErrors.namaUsaha ? 'nama-usaha-error' : undefined}
                  className={`peer w-full min-h-[58px] rounded-xl bg-field border pl-10 pr-3.5 pt-6 pb-2 text-sm font-medium text-ink focus:outline-2 focus:outline-accent transition-colors ${
                    fieldErrors.namaUsaha ? 'border-danger-line' : 'border-line'
                  }`}
                />
                <label
                  htmlFor="nama-usaha"
                  className={`pointer-events-none absolute left-10 right-3.5 truncate transition-all duration-100 ${
                    namaUsaha.length > 0
                      ? 'top-1.5 text-xs font-semibold text-muted'
                      : 'top-4.5 text-sm font-medium text-muted peer-focus:top-1.5 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-accent'
                  }`}
                >
                  Nama Usaha
                </label>
              </div>
              {fieldErrors.namaUsaha && (
                <p id="nama-usaha-error" role="alert" className="text-xs font-semibold text-danger-fg px-1">
                  {fieldErrors.namaUsaha}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <div className="relative">
                <MapPin
                  className="w-4 h-4 text-muted absolute left-3.5 top-5 pointer-events-none"
                  aria-hidden="true"
                />
                <textarea
                  id="alamat-usaha"
                  rows={3}
                  value={alamat}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    isProfileDirtyRef.current = true;
                    setHasUnsavedProfileText(true);
                    setAlamat(nextVal);
                    setStatusMessage(null);
                    if (fieldErrors.alamat && nextVal.trim().length <= 240) {
                      setFieldErrors((prev) => ({...prev, alamat: undefined}));
                    }
                  }}
                  placeholder=" "
                  maxLength={240}
                  aria-invalid={Boolean(fieldErrors.alamat)}
                  aria-describedby={fieldErrors.alamat ? 'alamat-usaha-error' : undefined}
                  className={`peer w-full rounded-xl bg-field border pl-10 pr-3.5 pt-6 pb-2.5 text-sm font-medium text-ink focus:outline-2 focus:outline-accent resize-y transition-colors ${
                    fieldErrors.alamat ? 'border-danger-line' : 'border-line'
                  }`}
                />
                <label
                  htmlFor="alamat-usaha"
                  className={`pointer-events-none absolute left-10 right-3.5 truncate transition-all duration-100 ${
                    alamat.length > 0
                      ? 'top-1.5 text-xs font-semibold text-muted'
                      : 'top-4.5 text-sm font-medium text-muted peer-focus:top-1.5 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-accent'
                  }`}
                >
                  Alamat
                </label>
              </div>
              {fieldErrors.alamat && (
                <p id="alamat-usaha-error" role="alert" className="text-xs font-semibold text-danger-fg px-1">
                  {fieldErrors.alamat}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <div className="relative">
                <Phone
                  className="w-4 h-4 text-muted absolute left-3.5 top-5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="whatsapp-usaha"
                  type="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    isProfileDirtyRef.current = true;
                    setHasUnsavedProfileText(true);
                    setWhatsapp(nextVal);
                    setStatusMessage(null);
                    if (fieldErrors.whatsapp) {
                      const check = validateProfileFields(namaUsaha || 'x', alamat, nextVal);
                      if (!check.whatsapp) {
                        setFieldErrors((prev) => ({...prev, whatsapp: undefined}));
                      }
                    }
                  }}
                  placeholder=" "
                  maxLength={30}
                  aria-invalid={Boolean(fieldErrors.whatsapp)}
                  aria-describedby={fieldErrors.whatsapp ? 'whatsapp-usaha-error' : undefined}
                  className={`peer w-full min-h-[58px] rounded-xl bg-field border pl-10 pr-3.5 pt-6 pb-2 font-kasir-num text-sm font-medium text-ink focus:outline-2 focus:outline-accent transition-colors ${
                    fieldErrors.whatsapp ? 'border-danger-line' : 'border-line'
                  }`}
                />
                <label
                  htmlFor="whatsapp-usaha"
                  className={`pointer-events-none absolute left-10 right-3.5 truncate transition-all duration-100 ${
                    whatsapp.length > 0
                      ? 'top-1.5 text-xs font-semibold text-muted'
                      : 'top-4.5 text-sm font-medium text-muted peer-focus:top-1.5 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-accent'
                  }`}
                >
                  Nomor WhatsApp
                </label>
              </div>
              {fieldErrors.whatsapp && (
                <p id="whatsapp-usaha-error" role="alert" className="text-xs font-semibold text-danger-fg px-1">
                  {fieldErrors.whatsapp}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jenis-usaha"
                className="block text-xs font-semibold text-muted px-1"
              >
                Jenis Usaha
              </label>
              <select
                id="jenis-usaha"
                value={jenisUsaha}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setHasUnsavedProfileText(true);
                  setJenisUsaha(normalizeBusinessType(e.target.value));
                  setStatusMessage(null);
                }}
                className="w-full min-h-[46px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm font-medium text-ink focus:outline-2 focus:outline-accent transition-colors cursor-pointer"
              >
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {statusMessage && statusMessage.type === 'error' && (
            <p
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-sm font-medium bg-danger-bg text-danger-fg"
            >
              {statusMessage.text}
            </p>
          )}

          {hasUnsavedProfileText && (
            <p
              role="status"
              className="rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium bg-warn-bg text-warn-fg"
            >
              Perubahan Nama Usaha, Alamat, atau WhatsApp belum disimpan. Ketuk tombol Simpan Pengaturan di bawah agar tidak hilang.
            </p>
          )}

          <button
            type="submit"
            disabled={isSaving || isStaffSession}
            className="w-full min-h-[50px] ui-btn-lg rounded-xl bg-accent text-accent-fg px-5 text-sm font-bold hover:bg-accent-hover active:scale-[0.98] transition-transform duration-100 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </form>
      </section>
      )}

      {activeSection === 'branding' && !isStaffSession && (
        <section className="bg-surface rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-line/60 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">
                Branding Header &amp; Login Page
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Khusus Akun Bisnis. Sinkron otomatis ke perangkat PWA dan web browser.
              </p>
            </div>
            <ImageIcon className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          </div>

          <div className="p-4 space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">Header Full Branding (Rasio 4:1)</p>
                  <p className="text-xs text-muted">
                    Resolusi disarankan 1200 x 300 px. Otomatis dipotong rapi di tengah dan dikompres.
                  </p>
                </div>
                {!canCustomBusinessBranding && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Khusus Akun Bisnis</span>
                  </span>
                )}
              </div>

              <div className="w-full h-24 rounded-xl bg-surface-subtle overflow-hidden flex items-center justify-center relative">
                {headerBannerDataUrl ? (
                  <>
                    <img
                      src={headerBannerDataUrl}
                      alt="Pratinjau custom header"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-between px-4 text-white">
                      <span className="text-xs font-bold truncate">{namaUsaha || 'Nama Toko'}</span>
                      <span className="text-xs opacity-90">Pratinjau Header</span>
                    </div>
                  </>
                ) : (
                  <span className="text-xs text-muted">Belum ada gambar header full branding</span>
                )}
              </div>

              <input
                ref={headerBannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleHeaderBannerChange}
                className="sr-only"
                aria-label="Unggah banner header full branding"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canCustomBusinessBranding}
                  onClick={() => headerBannerInputRef.current?.click()}
                  className="min-h-[42px] px-4 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {headerBannerDataUrl ? 'Ganti Header Banner' : 'Unggah Header Banner'}
                </button>
                {canCustomBusinessBranding && headerBannerDataUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveHeaderBanner()}
                    className="min-h-[42px] px-3.5 rounded-xl bg-danger-bg text-danger-fg text-xs font-bold hover:opacity-90 cursor-pointer"
                  >
                    Hapus Header
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-line/60 pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">Background Logo Login Page PWA</p>
                  <p className="text-xs text-muted">
                    Tampil di belakang logo usaha saat membuka Login Page di aplikasi PWA.
                  </p>
                </div>
                {!canCustomBusinessBranding && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Khusus Akun Bisnis</span>
                  </span>
                )}
              </div>

              <div className="w-full h-28 rounded-xl bg-surface-subtle overflow-hidden flex items-center justify-center relative">
                {loginBgDataUrl ? (
                  <>
                    <img
                      src={loginBgDataUrl}
                      alt="Pratinjau background logo login page"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-xl bg-surface/95 p-1.5 flex items-center justify-center">
                        {logoDataUrl ? (
                          <img
                            src={logoDataUrl}
                            alt="Logo"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <img
                            src="/icons/icon-192x192.png"
                            alt="Logo MejaNota"
                            className="w-full h-full object-contain p-0.5"
                          />
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <span className="text-xs text-muted">Belum ada background logo login page</span>
                )}
              </div>

              <input
                ref={loginBgInputRef}
                type="file"
                accept="image/*"
                onChange={handleLoginBgChange}
                className="sr-only"
                aria-label="Unggah background logo login page"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canCustomBusinessBranding}
                  onClick={() => loginBgInputRef.current?.click()}
                  className="min-h-[42px] px-4 rounded-xl bg-surface-subtle hover:bg-accent-soft/45 text-ink text-xs font-bold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loginBgDataUrl ? 'Ganti Background Logo' : 'Unggah Background Logo'}
                </button>
                {canCustomBusinessBranding && loginBgDataUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveLoginBg()}
                    className="min-h-[42px] px-3.5 rounded-xl bg-danger-bg text-danger-fg text-xs font-bold hover:opacity-90 cursor-pointer"
                  >
                    Hapus Background
                  </button>
                )}
              </div>
            </div>
            {statusMessage && statusMessage.type === 'error' && (
              <p
                role="alert"
                className="rounded-xl px-3.5 py-2.5 text-sm font-medium bg-danger-bg text-danger-fg"
              >
                {statusMessage.text}
              </p>
            )}
          </div>
        </section>
      )}

      {activeSection === 'gaya' && (
      <section className="bg-surface rounded-2xl overflow-hidden">
        <div className="ui-card-pad border-b border-line/60 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink">Gaya Tampilan</h2>
            <p className="mt-0.5 text-xs text-muted">
              Atur kepadatan daftar, ukuran tombol, dan jarak antar bagian di seluruh menu. Khusus
              perangkat ini.
            </p>
          </div>
        </div>

        <div className="ui-card-pad space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 ui-gap">
            {(
              [
                {
                  key: 'ringkas',
                  title: 'Ringkas',
                  isDefault: true,
                  desc: 'Daftar padat, lebih banyak barang terlihat, jarak rapat, cocok untuk transaksi cepat.',
                },
                {
                  key: 'nyaman',
                  title: 'Nyaman',
                  isDefault: false,
                  desc: 'Jarak lebih lega, huruf sedang, keseimbangan kecepatan dan keterbacaan.',
                },
                {
                  key: 'besar',
                  title: 'Besar',
                  isDefault: false,
                  desc: 'Tombol dan huruf lebih besar, jarak lebih lebar, cocok untuk layar kecil, tangan basah, atau pengguna yang lebih tua.',
                },
              ] as const
            ).map((preset) => {
              const isSelected = displayStyle === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    setDisplayStyleResetDone(false);
                    onSelectDisplayStyle?.(preset.key);
                  }}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] rounded-xl p-3 text-left flex flex-col justify-between gap-2.5 transition-colors duration-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    isSelected
                      ? 'bg-accent-soft/75 ring-1 ring-accent'
                      : 'bg-surface-subtle/80 hover:bg-accent-soft/35'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="w-full h-22 rounded-xl bg-canvas p-2 flex flex-col justify-between overflow-hidden"
                  >
                    {preset.key === 'ringkas' ? (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5 border-b border-line/60 pb-0.5">
                            <span className="h-1.5 w-14 rounded-xs bg-ink/80" />
                            <span className="h-1.5 w-7 rounded-xs bg-ink/60" />
                          </div>
                          <div className="flex items-center justify-between gap-1.5 border-b border-line/60 pb-0.5">
                            <span className="h-1.5 w-12 rounded-xs bg-ink/80" />
                            <span className="h-1.5 w-6 rounded-xs bg-ink/60" />
                          </div>
                          <div className="flex items-center justify-between gap-1.5 border-b border-line/60 pb-0.5">
                            <span className="h-1.5 w-16 rounded-xs bg-ink/80" />
                            <span className="h-1.5 w-7 rounded-xs bg-ink/60" />
                          </div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="h-1.5 w-11 rounded-xs bg-ink/80" />
                            <span className="h-1.5 w-6 rounded-xs bg-ink/60" />
                          </div>
                        </div>
                        <div className="h-2.5 w-full rounded-sm bg-accent" />
                      </>
                    ) : preset.key === 'nyaman' ? (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-1">
                            <span className="h-2 w-14 rounded-xs bg-ink/80" />
                            <span className="h-2 w-8 rounded-xs bg-ink/60" />
                          </div>
                          <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-1">
                            <span className="h-2 w-16 rounded-xs bg-ink/80" />
                            <span className="h-2 w-7 rounded-xs bg-ink/60" />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="h-2 w-12 rounded-xs bg-ink/80" />
                            <span className="h-2 w-8 rounded-xs bg-ink/60" />
                          </div>
                        </div>
                        <div className="h-3 w-full rounded-md bg-accent" />
                      </>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-1.5">
                            <span className="h-2.5 w-16 rounded-sm bg-ink/85" />
                            <span className="h-2.5 w-9 rounded-sm bg-ink/70" />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="h-2.5 w-14 rounded-sm bg-ink/85" />
                            <span className="h-2.5 w-8 rounded-sm bg-ink/70" />
                          </div>
                        </div>
                        <div className="h-4 w-full rounded-lg bg-accent" />
                      </>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-ink">
                        {preset.title}
                        {preset.isDefault && (
                          <span className="font-normal text-muted"> (bawaan)</span>
                        )}
                      </span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <p className="text-xs text-muted leading-snug">{preset.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onResetDisplayStyle?.();
                setDisplayStyleResetDone(true);
              }}
              disabled={displayStyle === 'ringkas'}
              className="ui-btn rounded-xl inline-flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-4 py-2 text-xs font-bold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Kembalikan ke bawaan</span>
            </button>

            {displayStyleResetDone && (
              <p role="status" aria-live="polite" className="text-xs font-semibold text-ok-fg">
                Gaya tampilan dikembalikan ke Ringkas (bawaan).
              </p>
            )}
          </div>

          <div className="border-t border-line/60 pt-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted">Tata letak</p>
              <span className="text-xs text-muted">
                {layoutMode === 'otomatis'
                  ? `Otomatis (${isDesktopPlatform() ? 'Desktop' : 'Seluler'})`
                  : layoutMode === 'desktop'
                    ? 'Dipilih manual: Desktop'
                    : 'Dipilih manual: Seluler'}
              </span>
            </div>
            <p className="text-xs text-muted leading-snug">
              Pilih tampilan daftar pada menu Produk dan Riwayat di perangkat ini.
            </p>
            <div className="grid grid-cols-3 p-1 rounded-xl bg-surface-subtle gap-1">
              {(
                [
                  {key: 'otomatis', label: 'Otomatis'},
                  {key: 'seluler', label: 'Seluler'},
                  {key: 'desktop', label: 'Desktop'},
                ] as const
              ).map((option) => {
                const isSelected = layoutMode === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => onSelectLayoutMode?.(option.key)}
                    aria-pressed={isSelected}
                    className={`min-h-[40px] rounded-lg px-2 py-1.5 flex items-center justify-center text-xs font-bold text-center leading-tight min-w-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      isSelected
                        ? 'bg-accent text-accent-fg'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      )}

      {activeSection === 'tema' && (
      <section className="bg-surface rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-line/60">
          <h2 className="text-sm font-bold text-ink">
            Tema &amp; Tampilan
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Pilih warna tema, mode terang/gelap, dan ukuran huruf yang paling nyaman dibaca.
          </p>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-3">
            {(() => {
              const activeTheme = getThemeById(settings.themeId);
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted">
                      Warna Tema
                    </p>
                    <span className="text-xs font-semibold text-ink">
                      {activeTheme.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {THEMES.map((theme) => {
                      const isSelected = settings.themeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => onSelectTheme(theme.id)}
                          aria-pressed={isSelected}
                          aria-label={`${theme.name} - ${theme.description}`}
                          className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2 w-full min-w-0 cursor-pointer transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                            isSelected
                              ? 'bg-accent-soft/70 ring-1 ring-accent/40'
                              : 'hover:bg-surface-subtle'
                          }`}
                        >
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-150 active:scale-95 ${theme.swatchClass} ${
                              isSelected
                                ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface scale-105'
                                : 'opacity-90 hover:opacity-100'
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected && (
                              <Check className="w-4 h-4 text-white" strokeWidth={3} />
                            )}
                          </span>
                          <span
                            className={`text-xs leading-tight text-center truncate w-full ${
                              isSelected ? 'font-bold text-ink' : 'font-medium text-muted'
                            }`}
                          >
                            {theme.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    aria-label="Pratinjau tema aktif"
                    className="rounded-2xl bg-canvas p-3 space-y-2.5 transition-colors duration-150"
                  >
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-header px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg shrink-0 ${activeTheme.swatchClass}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-header-fg truncate">
                            {settings.namaUsaha || 'MejaNota'}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {activeTheme.description}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-soft-fg">
                        {colorMode === 'gelap'
                          ? 'Gelap'
                          : colorMode === 'terang'
                            ? 'Terang'
                            : 'Otomatis'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-1">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted">Contoh Total Bayar</p>
                        <p className="font-kasir-num text-lg font-bold tracking-tight text-ink tabular-nums">
                          Rp 125.000
                        </p>
                      </div>
                      <span className="shrink-0 inline-flex items-center justify-center rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg">
                        Bayar
                      </span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="border-t border-line/60 pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted">Mode</p>
              <span className="text-xs text-muted">Khusus perangkat ini</span>
            </div>
            <div className="grid grid-cols-3 p-1 rounded-xl bg-surface-subtle gap-1">
              {(
                [
                  {key: 'terang', label: 'Terang', icon: Sun},
                  {key: 'gelap', label: 'Gelap', icon: Moon},
                  {key: 'ikut', label: 'Ikuti perangkat', icon: Monitor},
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const isSelected = colorMode === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => onSelectColorMode?.(option.key)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs font-bold text-center leading-tight min-w-0 break-words transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      isSelected
                        ? 'bg-accent text-accent-fg'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-line/60 pt-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5" style={getIconFgStyle('indigo')} aria-hidden="true" />
                <span>Ukuran huruf</span>
              </p>
              <div className="flex items-center gap-2 text-xs text-muted">
                <span>
                  {isFontSizeManual
                    ? 'Skala huruf manual (jarak tetap ringkas)'
                    : `Mengikuti gaya · ${getPresetBaseFontSizeLabel(displayStyle)}`}
                </span>
                {isFontSizeManual && onResetFontSizeOverride && (
                  <button
                    type="button"
                    onClick={onResetFontSizeOverride}
                    className="font-bold text-accent hover:underline cursor-pointer"
                  >
                    Ikuti gaya
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 p-1 rounded-xl bg-surface-subtle gap-1">
              {(
                [
                  {key: 'normal', label: 'Normal'},
                  {key: 'besar', label: 'Besar'},
                  {key: 'sangat_besar', label: 'Sangat besar'},
                ] as const
              ).map((option) => {
                const isSelected = isFontSizeManual
                  ? fontSize === option.key
                  : displayStyle === 'besar'
                    ? option.key === 'besar'
                    : option.key === 'normal';
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => onSelectFontSize?.(option.key)}
                    aria-pressed={isSelected}
                    className={`min-h-[42px] rounded-lg px-2 py-1.5 flex items-center justify-center text-xs font-bold text-center leading-tight min-w-0 break-words transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      isSelected
                        ? 'bg-accent text-accent-fg'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      )}

      {activeSection === 'kasir' && (
      <section className="bg-surface rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-line/60">
          <h2 className="text-sm font-bold text-ink">Tampilan Kasir</h2>
          <p className="mt-0.5 text-xs text-muted">
            Pilih bentuk daftar produk di menu Kasir. Daftar Padat memuat lebih banyak barang di layar HP.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line/60">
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
                className={`min-h-[58px] flex items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  isSelected
                    ? 'bg-accent-soft text-accent-soft-fg'
                    : 'bg-surface text-ink hover:bg-surface-subtle/60'
                }`}
              >
                <span className="w-9 h-9 rounded-xl bg-surface-subtle flex items-center justify-center shrink-0 text-ink">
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
      )}

      {activeSection === 'cadangan' && (
      <section className="bg-surface rounded-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-line/60">
          <h2 className="text-sm font-bold text-ink">Cadangan Data</h2>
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

        <div className="p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleBackupDownload}
              disabled={isBackingUp || isRestoring}
              className="min-h-[44px] rounded-xl flex items-center justify-center gap-2 bg-accent text-accent-fg px-3.5 py-2 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isBackingUp ? 'Menyiapkan...' : 'Backup Data'}</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              disabled={isBackingUp || isRestoring}
              className="min-h-[44px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-3.5 py-2 text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Upload className="w-4 h-4 shrink-0" style={getIconFgStyle('teal')} aria-hidden="true" />
              <span>Pulihkan Data</span>
            </button>
          </div>

          {backupStatus && (
            <p
              role="status"
              aria-live="polite"
              className={`rounded-xl px-3 py-2 text-sm font-medium ${
                backupStatus.type === 'ok'
                  ? 'bg-ok-bg text-ok-fg'
                  : 'bg-danger-bg text-danger-fg'
              }`}
            >
              {backupStatus.text}
            </p>
          )}
        </div>
      </section>
      )}

      {activeSection === 'akun' && !isStaffSession && (
        <section id="cloud-login-section" ref={loginSectionRef} className="bg-surface rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-line/60 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">
                Sinkronisasi Cloud &amp; Akun
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Hubungkan akun Google untuk verifikasi lisensi. Sinkronisasi cloud otomatis aktif
                untuk Akun Bisnis.
              </p>
            </div>
            <Cloud className="w-4 h-4 shrink-0" style={getIconFgStyle('azure')} aria-hidden="true" />
          </div>

          <div className="p-3.5 space-y-2.5">
            {!authReady ? (
              <p className="text-xs text-muted">Memeriksa status akun Google...</p>
            ) : !firebaseUser ? (
              <div className="space-y-3">
                {isDesktopPlatform() && (
                  <p className="rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs text-muted leading-relaxed">
                    Semua akun dapat masuk dengan Google. Akses kasir di komputer/laptop terbuka penuh untuk <strong className="text-ink">Akun Bisnis</strong>; akun Gratis dan Reguler dapat melanjutkan transaksi melalui aplikasi PWA di HP atau Tablet.
                  </p>
                )}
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
                  className="w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isSyncingCloud ? 'Menghubungkan...' : 'Masuk dengan Google'}
                  </span>
                </button>
              </div>
            ) : (
              <>
                {(() => {
                  const trialDays = getTrialDaysRemaining();
                  const trialStatus = getTrialStatus();
                  const tierDeveloper = trialStatus.isDeveloper || isAdminUser;
                  const tierActiveBusiness = trialStatus.isBusinessActive;
                  const tierFullAccess = tierActiveBusiness || tierDeveloper;
                  const tierActiveRegular = trialStatus.isRegularActive && !tierFullAccess;
                  const tierCloudAccess = tierFullAccess || tierActiveRegular;
                  const tierExpiredFrom = !tierDeveloper ? trialStatus.expiredFromTier : null;
                  return (
                    <div className="rounded-xl bg-surface-subtle px-3.5 py-2.5 space-y-1">
                      <p className="text-sm font-bold text-ink truncate">
                        {firebaseUser.displayName || firebaseUser.email || 'Akun Google'}
                      </p>
                      {firebaseUser.email && (
                        <p className="text-xs text-muted truncate">{firebaseUser.email}</p>
                      )}
                      <div className="pt-1 space-y-0.5 text-xs">
                        {!tierCloudAccess ? (
                          <p className="text-muted">
                            {tierExpiredFrom
                              ? `Masa aktif Akun ${tierExpiredFrom === 'bisnis' ? 'Bisnis' : 'Reguler'} berakhir. Kini kamu memakai Akun Gratis (1 HP · Anti-Macet). Data cloud & staff tidak hilang, hanya tidak dapat diakses sementara hingga diperpanjang.`
                              : 'Data tersimpan mandiri di perangkat (Akun Gratis · Anti-Macet). Sinkronisasi cloud aktif di Akun Reguler & Akun Bisnis.'}
                          </p>
                        ) : (
                          <p className="font-kasir-num text-muted">
                            Terakhir diperbarui:{' '}
                            {lastDeltaSyncAt || lastCloudSyncAt
                              ? formatDateTimeId(lastDeltaSyncAt ?? lastCloudSyncAt ?? 0)
                              : 'Belum pernah'}
                          </p>
                        )}
                        <p
                          className={`font-medium ${
                            !isOnline
                              ? 'text-danger-fg'
                              : tierCloudAccess && hasPendingCloud
                                ? 'text-warn-fg'
                                : 'text-ok-fg'
                          }`}
                        >
                          Status koneksi:{' '}
                          {!isOnline
                            ? 'Offline'
                            : tierCloudAccess && hasPendingCloud
                              ? 'Menunggu sinkronisasi'
                              : 'Terhubung'}
                        </p>
                      </div>
                      <div className="pt-2 mt-1 border-t border-line/60 flex items-center justify-between text-xs">
                        <span className="text-muted font-medium">Status Paket</span>
                        <span
                          className={`font-bold ${
                            tierDeveloper
                              ? 'text-accent'
                              : tierActiveBusiness || tierActiveRegular
                                ? 'text-ok-fg'
                                : tierExpiredFrom
                                  ? 'text-warn-fg'
                                  : 'text-ink'
                          }`}
                        >
                          {tierDeveloper
                            ? 'Developer · Akses Penuh'
                            : tierActiveBusiness
                              ? `Akun Bisnis aktif (sisa ${Math.max(0, trialDays)} hari)`
                              : tierActiveRegular
                                ? `Akun Reguler aktif (sisa ${Math.max(0, trialDays)} hari)`
                                : tierExpiredFrom === 'bisnis'
                                  ? 'Bisnis habis · Akun Gratis'
                                  : tierExpiredFrom === 'reguler'
                                    ? 'Reguler habis · Akun Gratis'
                                    : 'Akun Gratis (Lokal)'}
                        </span>
                      </div>
                      {!isStaffSession && Boolean(firebaseUser?.emailVerified) && isAdminUser && (
                        <div className="pt-2 mt-1 border-t border-line/60 space-y-0.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="text-muted font-medium">Perkiraan read hari ini</span>
                            <span className="font-kasir-num font-bold text-ink">
                              {Math.max(0, Math.floor(todayFirestoreReads)).toLocaleString('id-ID')} read
                            </span>
                          </div>
                          <p className="text-xs text-muted leading-snug">
                            Dihitung lokal di perangkat ini, reset tiap pergantian hari.
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {!isStaffSession && hasCloudAccess && txReviewAlerts.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl bg-warn-bg p-3.5 space-y-2.5"
                  >
                    <p className="text-xs font-bold text-warn-fg">
                      Ada {txReviewAlerts.length} nota yang perlu dicek
                    </p>
                    <ul className="space-y-2">
                      {txReviewAlerts.map((alert) => (
                        <li
                          key={alert.txId}
                          className="rounded-lg bg-surface px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-kasir-num text-xs font-bold text-ink break-all">
                              {alert.txId}
                            </p>
                            <p className="text-xs text-muted leading-snug">
                              {alert.reason}
                            </p>
                            <p className="font-kasir-num text-xs text-muted">
                              Perangkat ini: {formatRupiah(alert.localTotal)} · Tersimpan: {formatRupiah(alert.cloudTotal)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              dismissTransactionReviewAlert(alert.txId, firebaseUser?.uid ?? null);
                              setTxReviewAlerts(loadTransactionReviewAlerts(firebaseUser?.uid ?? null));
                            }}
                            className="min-h-[44px] px-3 rounded-lg bg-surface-subtle hover:bg-accent-soft/45 text-xs font-bold text-ink transition-colors shrink-0 cursor-pointer"
                          >
                            Tandai selesai
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!isStaffSession && hasCloudAccess && syncIssueAlerts.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl bg-warn-bg p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-xs font-bold text-warn-fg">
                        Ada {syncIssueAlerts.length} data yang belum terkirim
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          requeueAllSyncIssueAlerts(firebaseUser?.uid ?? null);
                          void Promise.resolve(onSyncCloudNow?.()).finally(() => {
                            const uid = firebaseUser?.uid ?? null;
                            setSyncIssueAlerts(loadSyncIssueAlerts(uid));
                            setTxReviewAlerts(loadTransactionReviewAlerts(uid));
                          });
                        }}
                        disabled={isSyncingCloud || isSyncingDelta}
                        className="min-h-[40px] px-3 rounded-lg bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
                      >
                        {isSyncingCloud || isSyncingDelta ? 'Mengirim Ulang...' : 'Coba Kirim Ulang'}
                      </button>
                    </div>
                    <ul className="space-y-2">
                      {syncIssueAlerts.map((alert) => {
                        const isCopied = copiedIssueKey === alert.key;
                        const maxAttempts = alert.maxAttempts ?? SYNC_ISSUE_MAX_AUTO_RETRIES;
                        const attemptCount = alert.attemptCount ?? 0;
                        let retryNote = '';
                        if (!isAutoRetryableSyncIssue(alert)) {
                          retryNote = 'Perlu diperiksa sebelum dikirim ulang (tidak dicoba otomatis).';
                        } else if (alert.retryExhausted) {
                          retryNote = `Pengiriman otomatis selesai (${attemptCount}/${maxAttempts} percobaan). Tekan Coba Kirim Ulang bila kendala sudah teratasi.`;
                        } else if (typeof alert.nextRetryAt === 'number') {
                          if (alert.nextRetryAt <= Date.now()) {
                            retryNote = `Dijadwalkan kirim ulang otomatis segera saat online (${attemptCount}/${maxAttempts} percobaan).`;
                          } else {
                            const retryTimeLabel = new Date(alert.nextRetryAt).toLocaleTimeString(
                              'id-ID',
                              {hour: '2-digit', minute: '2-digit'},
                            );
                            retryNote = `Dijadwalkan kirim ulang otomatis sekitar pukul ${retryTimeLabel} (${attemptCount}/${maxAttempts} percobaan).`;
                          }
                        } else {
                          retryNote = 'Sedang dijadwalkan untuk dikirim ulang otomatis.';
                        }
                        return (
                          <li
                            key={alert.key}
                            className="rounded-lg bg-surface px-3 py-2.5 flex flex-col gap-2"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <p className="text-xs font-bold text-ink break-words">
                                  {alert.label}
                                </p>
                              </div>
                              {alert.txMeta && (
                                <p className="font-kasir-num text-xs text-ink/80">
                                  {alert.txMeta.createdAt > 0
                                    ? formatDateTimeId(alert.txMeta.createdAt)
                                    : 'Waktu tidak diketahui'}{' '}
                                  · {formatRupiah(alert.txMeta.total)} · {alert.txMeta.itemCount} item ·{' '}
                                  {alert.txMeta.status === 'dibatalkan' ? 'Dibatalkan' : 'Selesai'}
                                </p>
                              )}
                              <p className="text-xs text-muted leading-snug">
                                {alert.reason}
                              </p>
                              <p className="font-kasir-num text-xs font-medium text-warn-fg/90 leading-snug">
                                {retryNote}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const parts = [
                                    alert.label,
                                    alert.detailCode ? `Kode: ${alert.detailCode}` : '',
                                    alert.txMeta
                                      ? `Total: ${formatRupiah(alert.txMeta.total)} (${alert.txMeta.itemCount} item, ${alert.txMeta.status})`
                                      : '',
                                    alert.txMeta && alert.txMeta.createdAt > 0
                                      ? `Waktu: ${formatDateTimeId(alert.txMeta.createdAt)}`
                                      : '',
                                    `Info: ${alert.reason}`,
                                  ].filter(Boolean);
                                  const text = parts.join(' | ');
                                  if (navigator.clipboard?.writeText) {
                                    void navigator.clipboard.writeText(text).catch(() => undefined);
                                  }
                                  setCopiedIssueKey(alert.key);
                                  window.setTimeout(() => {
                                    setCopiedIssueKey((prev) => (prev === alert.key ? null : prev));
                                  }, 2000);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-surface-subtle hover:bg-accent-soft/45 text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-ok-fg" aria-hidden="true" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Salin Info Bantuan</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  dismissSyncIssueAlert(alert.key, firebaseUser?.uid ?? null);
                                  setSyncIssueAlerts(loadSyncIssueAlerts(firebaseUser?.uid ?? null));
                                }}
                                className="flex-1 min-h-[40px] px-3 rounded-lg bg-surface-subtle hover:bg-accent-soft/45 text-xs font-bold text-ink transition-colors cursor-pointer"
                              >
                                Tutup
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-xs text-warn-fg/90 leading-snug">
                      Menutup pemberitahuan tidak menghapus data dari perangkat ini. Data yang belum terkirim ke cloud belum tampil di perangkat lain sampai berhasil dikirim.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {hasCloudAccess && (
                    <button
                      type="button"
                      onClick={onSyncCloudNow}
                      disabled={isSyncingCloud || isRefreshingCatalog}
                      className="min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isSyncingCloud ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
                    </button>
                  )}

                  {hasCloudAccess && onRefreshCatalog && (
                    <button
                      type="button"
                      onClick={onRefreshCatalog}
                      disabled={isRefreshingCatalog || isSyncingCloud || isSyncingDelta}
                      className="min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${isRefreshingCatalog ? 'animate-spin' : ''}`}
                        style={getIconFgStyle('teal')}
                        aria-hidden="true"
                      />
                      <span>
                        {isRefreshingCatalog
                          ? 'Menyegarkan...'
                          : pendingCatalogRefresh
                            ? 'Menunggu...'
                            : 'Segarkan Katalog'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    disabled={isSyncingCloud || isRefreshingCatalog}
                    className={`${hasCloudAccess ? 'sm:col-span-2' : 'sm:col-span-2'} min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
                  >
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Keluar Akun</span>
                  </button>
                </div>

                {isAdminUser && onOpenAdmin && (
                  <div className="pt-2 border-t border-line/60">
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="w-full ui-btn rounded-xl inline-flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                      <span>Buka Dashboard Admin</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {legacyProductsCount > 0 && hasCloudAccess && (
              <p className="rounded-xl bg-warn-bg px-3.5 py-2.5 text-sm font-medium text-warn-fg">
                Ada {legacyProductsCount} produk lama tanpa penanda cloud (tidak dihapus otomatis). Tekan &ldquo;Segarkan Katalog&rdquo; untuk menyamakan daftar produk.
              </p>
            )}

            {catalogRefreshStatus && (
              <p
                role="status"
                aria-live="polite"
                className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                  catalogRefreshStatus.type === 'ok'
                    ? 'bg-ok-bg text-ok-fg'
                    : catalogRefreshStatus.type === 'error'
                      ? 'bg-danger-bg text-danger-fg'
                      : 'bg-warn-bg text-warn-fg'
                }`}
              >
                {catalogRefreshStatus.text}
              </p>
            )}

            {cloudSyncStatus && (
              <p
                role="status"
                aria-live="polite"
                className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                  cloudSyncStatus.type === 'ok'
                    ? 'bg-ok-bg text-ok-fg'
                    : cloudSyncStatus.type === 'warn'
                      ? 'bg-warn-bg text-warn-fg'
                      : 'bg-danger-bg text-danger-fg'
                }`}
              >
                {cloudSyncStatus.text}
              </p>
            )}
          </div>
        </section>
      )}

      {activeSection === 'operasional' && canUseBisnisOpex && (
        <section className="bg-surface rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-line/60">
            <h2 className="text-sm font-bold text-ink">
              Biaya Operasional Bulanan
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Dipakai untuk menghitung perkiraan laba bersih di halaman Laporan. Data disimpan lokal di perangkat ini.
            </p>
          </div>
          <form
            className="p-4 space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              const saved = saveOpex(firebaseUser?.uid ?? null, {
                sewa: opexValues.sewa,
                listrik: opexValues.listrik,
                gaji: opexValues.gaji,
                transport: opexValues.transport,
                lain: opexValues.lain,
              });
              setOpexValues(saved);
              setOpexFeedback('Biaya operasional berhasil disimpan di perangkat ini.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {key: 'sewa', label: 'Sewa'},
                  {key: 'listrik', label: 'Listrik'},
                  {key: 'gaji', label: 'Gaji'},
                  {key: 'transport', label: 'Transport'},
                  {key: 'lain', label: 'Lain-lain'},
                ] as const
              ).map((field) => (
                <div key={field.key} className="space-y-1">
                  <label
                    htmlFor={`opex-${field.key}`}
                    className="block text-xs font-semibold text-muted"
                  >
                    {field.label} (Rp)
                  </label>
                  <input
                    id={`opex-${field.key}`}
                    type="number"
                    min={0}
                    step={1000}
                    inputMode="numeric"
                    value={opexValues[field.key]}
                    onChange={(e) => {
                      const num = Math.max(0, Math.round(Number(e.target.value) || 0));
                      setOpexValues((prev) => ({...prev, [field.key]: num}));
                      setOpexFeedback(null);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 font-kasir-num text-sm text-ink focus:outline-2 focus:outline-accent"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-surface-subtle px-4 py-3 flex items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-muted">Total per bulan</span>
              <span className="font-kasir-num font-bold text-ink">
                {formatRupiah(currentOpexTotal)}
              </span>
            </div>

            {opexFeedback && (
              <div className="rounded-xl bg-ok-bg px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-ok-fg">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{opexFeedback}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] rounded-xl bg-accent text-accent-fg px-5 text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Simpan Biaya Operasional
            </button>
          </form>
        </section>
      )}

      {activeSection === 'kebijakan' && (
      <section className="bg-surface rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-line/60">
          <h2 className="text-sm font-bold text-ink">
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
            className="min-h-[46px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-4 py-2 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kebijakan Privasi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveLegalDoc('ketentuan')}
            className="min-h-[46px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-accent-soft/45 text-ink px-4 py-2 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ketentuan Layanan</span>
          </button>
        </div>
      </section>
      )}

      {!isStaffSession && (
        <>
          {activeSection === 'owner_security' &&
            firebaseUser &&
            onToggleCashierDeviceMode && (
              <OwnerSecuritySection
                ownerUid={firebaseUser.uid}
                isCashierDeviceMode={isCashierDeviceMode}
                isCloudSyncEnabled={isOwnerSecurityCloudEnabled}
                securityRevision={ownerSecurityRevision}
                onSyncOwnerSecurity={onSyncOwnerSecurity}
                onToggleCashierDeviceMode={onToggleCashierDeviceMode}
              />
            )}
          {activeSection === 'reset' && (
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-line/60">
              <h2 className="text-sm font-bold text-danger-fg">Reset Data</h2>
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
                  className="min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-surface-subtle hover:bg-danger-bg text-ink hover:text-danger-fg px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Hapus Transaksi Saja</span>
                </button>

                <button
                  type="button"
                  onClick={() => openResetModal('transactions_and_products')}
                  disabled={isPreparingReset || isResetting}
                  className="min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-danger-bg text-danger-fg px-4 py-2.5 text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Hapus Transaksi &amp; Produk</span>
                </button>
              </div>

              {resetStatus && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    resetStatus.type === 'ok'
                      ? 'bg-ok-bg text-ok-fg'
                      : 'bg-danger-bg text-danger-fg'
                  }`}
                >
                  {resetStatus.text}
                </p>
              )}
            </div>
          </section>
          )}

          {activeSection === 'hapus_akun' && (
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-line/60">
              <h2 className="text-sm font-bold text-ink">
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
                className="w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 bg-danger-bg text-danger-fg px-4 py-2.5 text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Minta Hapus Akun dan Data Cloud</span>
              </button>

              {deleteRequestSent && (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl px-3.5 py-2.5 text-sm font-medium bg-ok-bg text-ok-fg"
                >
                  Permintaan dibuat. Mohon tunggu konfirmasi dari kami.
                </p>
              )}
            </div>
          </section>
          )}
        </>
      )}

      {showSaveToast && (
        <OverlayPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed top-[calc(var(--app-vv-offset-top,0px)+env(safe-area-inset-top,0px)+16px)] left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-ok-bg border border-ok-line text-ok-fg shadow-[0_12px_28px_-8px_rgba(15,23,42,0.18)] flex items-center gap-2 text-sm font-bold whitespace-nowrap pointer-events-none animate-pop-in"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{saveToastText}</span>
          </div>
        </OverlayPortal>
      )}

      <AdaptivePanel
        isOpen={showShiftModal}
        onClose={() => setShowShiftModal(false)}
        hideHeader
        ariaLabel="Manajemen Shift Kasir"
      >
        <ShiftPage
          openedByLabel={shiftActorLabel}
          staffId={activeCashier?.staffId ?? null}
          onShiftUpdated={() => {}}
          onBack={() => setShowShiftModal(false)}
        />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={showCustomersModal}
        onClose={() => setShowCustomersModal(false)}
        hideHeader
        ariaLabel="Daftar Pelanggan"
      >
        <CustomersPage mode="manage" onBack={() => setShowCustomersModal(false)} />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={showKasbonModal}
        onClose={() => setShowKasbonModal(false)}
        hideHeader
        ariaLabel="Buku Kasbon"
      >
        <KasbonPage
          storeName={settings.namaUsaha}
          hasCloudAccess={hasCloudAccess}
          isStaffSession={isStaffSession}
          onOpenLicense={() => {
            setShowKasbonModal(false);
            setShowLicensePage(true);
          }}
          onBack={() => setShowKasbonModal(false)}
        />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={showDeleteAccountModal}
        onClose={closeDeleteAccountModal}
        iconTone="danger"
        icon={<AlertTriangle className="w-5 h-5" />}
        title="Minta Hapus Akun dan Data Cloud"
        subtitle={`Kode akun: ${deleteAccountKode}`}
        footer={deleteAccountFooter}
      >
        {deleteAccountNode}
      </AdaptivePanel>

      <CompactDialog
        isOpen={Boolean(pendingRestore)}
        onClose={() => {
          pendingRestoreRawRef.current = null;
          setPendingRestore(null);
        }}
        busy={isRestoring}
        iconTone={pendingRestore?.importMode === 'append_products' ? 'default' : 'danger'}
        icon={
          pendingRestore?.importMode === 'append_products' ? (
            <Package className="w-5 h-5" />
          ) : (
            <AlertTriangle className="w-5 h-5" />
          )
        }
        title={
          pendingRestore?.importMode === 'append_products'
            ? 'Konfirmasi Tambah Produk'
            : 'Konfirmasi Pulihkan Data'
        }
        subtitle={
          pendingRestore
            ? `Versi backup ${pendingRestore.version}${
                pendingRestore.exportedAt
                  ? ` · ${formatDateTimeId(pendingRestore.exportedAt)}`
                  : ''
              }`
            : undefined
        }
      >
        {pendingRestoreNode}
      </CompactDialog>

      <CompactDialog
        isOpen={Boolean(pendingResetMode && resetCounts)}
        onClose={closeResetModal}
        busy={isResetting}
        iconTone="danger"
        icon={<AlertTriangle className="w-5 h-5" />}
        title={
          pendingResetMode === 'transactions_only'
            ? 'Hapus Transaksi Saja?'
            : 'Hapus Transaksi & Produk?'
        }
        subtitle="Tindakan ini permanen dan tidak bisa dibatalkan."
      >
        {pendingResetNode}
      </CompactDialog>

      <LogoCropModal
        isOpen={Boolean(pendingLogoSrc)}
        imageSrc={pendingLogoSrc}
        busy={isSavingLogo}
        onCancel={() => {
          if (!isSavingLogo) setPendingLogoSrc(null);
        }}
        onConfirm={handleConfirmCroppedLogo}
      />

      <footer className="pt-2 pb-4 text-center">
        <p className="text-sm font-medium text-muted">by Esefha Labs</p>
      </footer>
    </div>
  );
};
