import {
  AlertTriangle,
  ArrowLeft,
  Cloud,
  Download,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import {EsefhaIcon} from './components/icons/EsefhaIcon';
import type {EsefhaIconName} from './components/icons/EsefhaIconRegistry';
import {
  ESEFHA_ICON_ROLE_MAP,
  ICON_TONE_CSS_VARS,
  getEsefhaIconChipStyle,
  getIconFgStyle,
} from './utils/iconColors';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {AppRatingForm} from './components/AppRatingForm';
import {BerandaPage} from './components/BerandaPage';
import {BrandLogo} from './components/BrandLogo';
import {CashierPage} from './components/CashierPage';
import {CompactDialog, FocusedStageDialog, OverlayPortal} from './components/SurfaceLayer';
import {HelpPage} from './components/HelpPage';
import type {LaporanSubTab} from './components/LaporanPage';
import {MigrateDemoDataModal} from './components/MigrateDemoDataModal';
import {OnboardingModal} from './components/OnboardingModal';
import {ProductsPage} from './components/ProductsPage';
import {PwaLandingGate} from './components/PwaLandingGate';
import {PwaLoginPage} from './components/PwaLoginPage';
import {WebAccountPortalPage} from './components/WebAccountPortalPage';
import {
  DeviceBindingModal,
  type RegularDeviceConflictInfo,
} from './components/DeviceBindingModal';
import {PwaUpdateBanner} from './components/PwaUpdateBanner';
import type {StockSupplierView} from './components/StockSupplierPage';
import type {InsightSubTab} from './pages/InsightPage';

const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({default: m.AdminPage})),
);
const BusinessMonitoringPage = lazy(() =>
  import('./components/BusinessMonitoringPage').then((m) => ({
    default: m.BusinessMonitoringPage,
  })),
);
const LaporanPage = lazy(() =>
  import('./components/LaporanPage').then((m) => ({default: m.LaporanPage})),
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({default: m.SettingsPage})),
);

const LazyPageFallback = () => (
  <div className="py-16 flex items-center justify-center text-sm text-muted">
    Memuat halaman...
  </div>
);
import {type AccountTier, getKodeAkun} from './config/lisensi';
import {
  dismissRatingPromptPermanently,
  shouldShowBerandaRatingPrompt,
  snoozeRatingPrompt,
} from './utils/appRatings';
import {consumeCheckoutOrderFromUrl} from './utils/paymentApi';
import {useBackHandler, useMobileBackGuard} from './utils/mobileBackStack';
import {
  getSayangDataNudgeState,
  snoozeSayangDataNudge,
} from './utils/sayangDataNudge';
import {
  checkIsAdmin,
  checkRegularDeviceBinding,
  clearCloudLocalState,
  enqueueMigratedDemoDataForCloud,
  ensureUserRootDocument,
  flushPendingCloudChanges,
  getLastCloudSyncAt,
  getLastDeltaSyncAt,
  getNextSyncIssueRetryAt,
  getTodayEstimatedFirestoreReads,
  getTrialStatus,
  hasPendingCloudChanges,
  listCloudStaff,
  loadOlderTransactionsFromCloud,
  processLocalChangeForCloud,
  pushStoreSettingsToCloudNow,
  refreshCatalogFromCloud,
  registerProductTombstoneListener,
  registerSyncIssueListener,
  setProtectedProductIdsGetter,
  syncAllWithCloud,
  syncBusinessTypeToUserDoc,
  syncDeltaWithCloud,
  syncOwnerSecurityWithCloud,
  transferRegularDeviceBinding,
  type DeletedCloudProductInfo,
  type OwnerSecuritySyncResult,
  type RegularDeviceSlot,
  type TrialStatusInfo,
} from './db/firebaseSync';
import {
  clearRegularBindingCache,
  isDesktopPlatform,
  loadLayoutModePreference,
  resolveIsDesktopView,
  saveLayoutModePreference,
  type LayoutModePreference,
} from './utils/deviceIdentity';
import {
  clearDemoDatabase,
  DEFAULT_STORE_SETTINGS,
  DEMO_LIMITS,
  deleteLegacyDemoIndexedDb,
  deleteLocalProductsByIds,
  exportAllDataSnapshot,
  FREE_LOCAL_UID,
  getDataCounts,
  getDemoMigrationSummary,
  hasCustomStoreProfileData,
  isFreeLocalMode,
  loadStoreSettings,
  mergeDemoDataIntoCurrentDatabase,
  registerLocalChangeListener,
  resetDemoMemoryDb,
  saveStoreSettings,
  type AllDatabaseSnapshot,
  type CashierLayout,
  type DataCounts,
  type StoreSettings,
} from './db/indexedDb';
import {
  auth,
  getUserFriendlyErrorMessage,
  reauthenticateOwnerWithGooglePassword,
  signInWithGoogle,
  signOutFromFirebase,
} from './firebase';
import {
  isCashierDeviceModeEnabled,
  isOwnerSecurityDirty,
  setCashierDeviceMode,
} from './utils/ownerSecurity';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAUpdate} from './hooks/usePWAUpdate';
import {type ThemeId} from './themes';
import {formatRupiah} from './utils/format';
import {
  buildSignedBackupPayload,
  createBackupFilename,
  downloadBackupFile,
} from './utils/backup';
import {
  applyDisplayPreferencesToDocument,
  clearManualFontSizeOverride,
  DEFAULT_COLOR_MODE,
  DEFAULT_DISPLAY_STYLE,
  hasManualFontSizeOverride,
  loadColorModePreference,
  loadDisplayStylePreference,
  loadFontSizePreference,
  resetDisplayStylePreference,
  saveColorModePreference,
  saveDisplayStylePreference,
  saveFontSizePreference,
  subscribeSystemColorMode,
  type ColorModePreference,
  type DisplayStylePreference,
  type FontSizePreference,
} from './utils/displayPreferences';
import {
  resetDemoReceiptSettings,
  setReceiptWatermarkLocked,
} from './utils/receiptSettings';
import {
  clearActiveCashierSession,
  clearCachedLoginBranding,
  DEFAULT_CASHIER_SESSION,
  loadActiveCashierSession,
  loadCachedLoginBranding,
  loadCachedStaffList,
  saveActiveCashierSession,
  saveCachedLoginBranding,
  type ActiveCashierSession,
  type CachedLoginBranding,
  type StaffMemberRecord,
} from './utils/staffAndBranding';
import {
  evaluateBackupReminder,
  isOnboardingDone,
  markOnboardingDone,
  recordBackupCompleted,
  requestPersistentStorage,
  snoozeBackupReminder,
  type BackupReminderInfo,
} from './utils/storagePersistence';

type TabKey = 'beranda' | 'produk' | 'kasir' | 'laporan' | 'pengaturan' | 'monitoring';

type NavItemDef = {
  key: Exclude<TabKey, 'monitoring'>;
  label: string;
  iconName: EsefhaIconName;
};

const NAV_ITEMS: NavItemDef[] = [
  {key: 'beranda', label: 'Beranda', iconName: 'beranda'},
  {key: 'produk', label: 'Produk', iconName: 'produk'},
  {key: 'kasir', label: 'Kasir', iconName: 'kasir'},
  {key: 'laporan', label: 'Laporan', iconName: 'laporan'},
  {key: 'pengaturan', label: 'Pengaturan', iconName: 'pengaturan'},
];

const SESSION_ENTERED_KEY = 'kasir_esefha_session_entered_v1';
const SIDEBAR_COLLAPSED_KEY = 'kasir_esefha_sidebar_collapsed_v1';

function loadSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveSidebarCollapsed(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '1');
    } else {
      window.localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const NON_KEYBOARD_INPUT_TYPES = new Set([
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'file',
  'color',
  'range',
  'hidden',
  'image',
]);

function isEditableFocusTarget(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') {
    return !(el as HTMLTextAreaElement | HTMLSelectElement).disabled;
  }
  if (tag === 'INPUT') {
    const input = el as HTMLInputElement;
    if (input.disabled || input.readOnly) return false;
    return !NON_KEYBOARD_INPUT_TYPES.has((input.type || 'text').toLowerCase());
  }
  return false;
}

function isActiveFreeLocalSession(): boolean {
  return detectStandaloneMode() && !isDesktopPlatform() && isFreeLocalMode();
}

function loadSessionEntered(): boolean {
  if (typeof window === 'undefined') return false;
  if (!hasPreviousGoogleLogin() && !isActiveFreeLocalSession()) {
    try {
      window.localStorage.removeItem(SESSION_ENTERED_KEY);
    } catch {
      // ignore storage errors
    }
    return false;
  }
  try {
    return window.localStorage.getItem(SESSION_ENTERED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveSessionEntered(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.localStorage.setItem(SESSION_ENTERED_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_ENTERED_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function hasPreviousGoogleLogin(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
  } catch {
    return false;
  }
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & {standalone?: boolean};
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    nav.standalone === true
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    hasPreviousGoogleLogin() && loadActiveCashierSession().role === 'staff' ? 'kasir' : 'beranda',
  );
  const [monitoringSection, setMonitoringSection] = useState<'monitoring' | 'staff'>('monitoring');
  const [laporanSubTabRequest, setLaporanSubTabRequest] = useState<{
    tab: LaporanSubTab;
    nonce: number;
  } | null>(null);
  const [insightSubTabRequest, setInsightSubTabRequest] = useState<{
    tab: InsightSubTab;
    nonce: number;
  } | null>(null);
  const [stockViewRequest, setStockViewRequest] = useState<{
    view: StockSupplierView;
    nonce: number;
    returnToBeranda?: boolean;
    prefillProductId?: string | null;
  } | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasActiveTransaction, setHasActiveTransaction] = useState(false);
  const [kasirCartSummary, setKasirCartSummary] = useState<{
    itemCount: number;
    grandTotal: number;
  }>({itemCount: 0, grandTotal: 0});
  const [hasDomOverlayOpen, setHasDomOverlayOpen] = useState(false);
  const [isFormInputFocused, setIsFormInputFocused] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isRatingDialogOpen, setIsRatingDialogOpen] = useState(false);
  const [ratingPromptRevision, setRatingPromptRevision] = useState(0);
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const lastRootBackAtRef = useRef(0);
  const exitHintTimerRef = useRef<number | null>(null);
  const [openAddProductNonce, setOpenAddProductNonce] = useState(0);
  const [openInStockProductsNonce, setOpenInStockProductsNonce] = useState(0);
  const [editProductRequest, setEditProductRequest] = useState<{
    productId: string;
    nonce: number;
  } | null>(null);
  const [openLicenseNonce, setOpenLicenseNonce] = useState(0);
  const [focusLoginNonce, setFocusLoginNonce] = useState(0);
  const [backupReminder, setBackupReminder] = useState<BackupReminderInfo>({
    shouldRemind: false,
    daysSinceBackup: 0,
    hasNeverBackedUp: true,
  });
  const [isQuickBackingUp, setIsQuickBackingUp] = useState(false);
  const [sayangDataNonce, setSayangDataNonce] = useState(0);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [isSyncingDelta, setIsSyncingDelta] = useState(false);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);
  const [pendingCatalogRefresh, setPendingCatalogRefresh] = useState(false);
  const pendingCatalogRefreshRef = useRef(false);
  const [legacyProductsCount, setLegacyProductsCount] = useState(0);
  const [catalogRefreshStatus, setCatalogRefreshStatus] = useState<{
    type: 'ok' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [refreshCatalogConfirm, setRefreshCatalogConfirm] = useState<{
    localCount: number;
    cloudCount: number;
    step: 'summary' | 'confirm_empty_cloud';
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const refreshCatalogConfirmRef = useRef<{
    localCount: number;
    cloudCount: number;
    step: 'summary' | 'confirm_empty_cloud';
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [cloudProductLimitWarning, setCloudProductLimitWarning] = useState<string | null>(null);
  const [tombstoneNotice, setTombstoneNotice] = useState<string | null>(null);
  const [deletedInCartWarnings, setDeletedInCartWarnings] = useState<DeletedCloudProductInfo[]>(
    [],
  );
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(() => getLastCloudSyncAt());
  const [lastDeltaSyncAt, setLastDeltaSyncAt] = useState<number | null>(() => getLastDeltaSyncAt());
  const [todayFirestoreReads, setTodayFirestoreReads] = useState<number>(
    () => getTodayEstimatedFirestoreReads().reads,
  );
  const [hasPendingCloud, setHasPendingCloud] = useState<boolean>(() => hasPendingCloudChanges());
  const [trialStatus, setTrialStatus] = useState<TrialStatusInfo>(() => getTrialStatus());
  const [cloudSyncRevision, setCloudSyncRevision] = useState(0);
  const [dataRefreshNonce, setDataRefreshNonce] = useState(0);
  const [ownerSecurityRevision, setOwnerSecurityRevision] = useState(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [browserAccessNotice, setBrowserAccessNotice] = useState<string | null>(null);
  const [pwaLoginNotice, setPwaLoginNotice] = useState<string | null>(null);
  const [deviceConflict, setDeviceConflict] = useState<RegularDeviceConflictInfo | null>(null);
  const [isTransferringDevice, setIsTransferringDevice] = useState(false);
  const [deviceTransferError, setDeviceTransferError] = useState<string | null>(null);

  const [dataCounts, setDataCounts] = useState<DataCounts>({productCount: 0, transactionCount: 0});
  const [demoModal, setDemoModal] = useState<{
    isOpen: boolean;
    reason: 'transaction' | 'product';
  }>({isOpen: false, reason: 'transaction'});
  const [migrateModal, setMigrateModal] = useState<{
    isOpen: boolean;
    user: User | null;
    demoSnapshot: AllDatabaseSnapshot | null;
    fromBrowserGate: boolean;
  }>({isOpen: false, user: null, demoSnapshot: null, fromBrowserGate: false});
  const [showSignOutPendingModal, setShowSignOutPendingModal] = useState(false);
  const [isFlushingBeforeSignOut, setIsFlushingBeforeSignOut] = useState(false);

  const [isStandaloneMode, setIsStandaloneMode] = useState<boolean>(() => detectStandaloneMode());
  const [isSessionEntered, setIsSessionEntered] = useState<boolean>(() => loadSessionEntered());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() =>
    hasPreviousGoogleLogin() ? loadSidebarCollapsed() : false,
  );
  const setSessionEnteredPersisted = useCallback((value: boolean) => {
    saveSessionEntered(value);
    setIsSessionEntered(value);
  }, []);
  const isDemoModeRef = useRef(!hasPreviousGoogleLogin());
  const toggleSidebarCollapsed = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      if (!isDemoModeRef.current) {
        saveSidebarCollapsed(next);
      }
      return next;
    });
  }, []);
  const [activeCashier, setActiveCashier] = useState<ActiveCashierSession>(() =>
    hasPreviousGoogleLogin()
      ? loadActiveCashierSession()
      : {...DEFAULT_CASHIER_SESSION, role: 'demo', staffName: 'Demo'},
  );
  const [cachedBranding, setCachedBranding] = useState<CachedLoginBranding>(() =>
    loadCachedLoginBranding(),
  );
  const [staffList, setStaffList] = useState<StaffMemberRecord[]>(() => {
    const branding = loadCachedLoginBranding();
    return loadCachedStaffList(branding.ownerUid);
  });
  const [isCashierDeviceMode, setIsCashierDeviceMode] = useState<boolean>(() => {
    const branding = loadCachedLoginBranding();
    return isCashierDeviceModeEnabled(branding.ownerUid);
  });

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname;
    const hash = window.location.hash;
    return path === '/admin' || path.startsWith('/admin/') || hash === '#admin' || hash === '#/admin';
  });
  const [colorMode, setColorMode] = useState<ColorModePreference>(() =>
    hasPreviousGoogleLogin() ? loadColorModePreference() : DEFAULT_COLOR_MODE,
  );
  const [fontSize, setFontSize] = useState<FontSizePreference>(() =>
    hasPreviousGoogleLogin() ? loadFontSizePreference() : 'normal',
  );
  const [isFontSizeManual, setIsFontSizeManual] = useState<boolean>(() =>
    hasPreviousGoogleLogin() ? hasManualFontSizeOverride() : false,
  );
  const [displayStyle, setDisplayStyle] = useState<DisplayStylePreference>(() =>
    hasPreviousGoogleLogin() ? loadDisplayStylePreference() : DEFAULT_DISPLAY_STYLE,
  );
  const [layoutMode, setLayoutMode] = useState<LayoutModePreference>(() =>
    hasPreviousGoogleLogin() ? loadLayoutModePreference() : 'otomatis',
  );

  const [loadedProfileUid, setLoadedProfileUid] = useState<string | null>(null);
  const loadedProfileUidRef = useRef<string | null>(null);
  const explicitSignOutRef = useRef(false);
  const hasActiveTransactionRef = useRef(false);
  const activeCartProductIdsRef = useRef<Set<string>>(new Set());
  const pendingDeletedProductsRef = useRef<DeletedCloudProductInfo[]>([]);
  const isSwitchingAccountRef = useRef(false);
  const isFlushingLocalChangeRef = useRef(false);
  const isSavingProfileToCloudRef = useRef(false);
  const hasRunInitialSyncForUidRef = useRef<string | null>(null);
  const autoCatalogRefreshDeclinedKeyRef = useRef<string | null>(null);
  const autoCatalogRefreshReasonRef = useRef<'missing_cursor' | 'stale_cursor' | null>(null);
  const isRefreshingCatalogRef = useRef(false);
  const pendingStaffEvictionRef = useRef<string | null>(null);
  const activeCashierRef = useRef<ActiveCashierSession>(activeCashier);
  const isSyncingCloudRef = useRef(isSyncingCloud);
  const isSyncingDeltaRef = useRef(isSyncingDelta);
  const lastActivityAtRef = useRef<number>(Date.now());
  const isIdleStoppedRef = useRef<boolean>(false);
  const colorModeRef = useRef(colorMode);
  const fontSizeRef = useRef(fontSize);
  const displayStyleRef = useRef(displayStyle);
  const isFontSizeManualRef = useRef(isFontSizeManual);
  activeCashierRef.current = activeCashier;
  isSyncingCloudRef.current = isSyncingCloud;
  isSyncingDeltaRef.current = isSyncingDelta;
  colorModeRef.current = colorMode;
  fontSizeRef.current = fontSize;
  displayStyleRef.current = displayStyle;
  isFontSizeManualRef.current = isFontSizeManual;

  const isOnline = useOnlineStatus();
  const wasOnlineRef = useRef(isOnline);
  const {needRefresh, isUpdating, applyUpdate} = usePWAUpdate();
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);
  const [autoCatalogRefreshNonce, setAutoCatalogRefreshNonce] = useState(0);

  useEffect(() => {
    return registerSyncIssueListener(() => {
      setSyncRetryNonce((prev) => prev + 1);
    });
  }, []);

  useEffect(() => {
    setProtectedProductIdsGetter(() => Array.from(activeCartProductIdsRef.current));
    const unsubscribeTombstone = registerProductTombstoneListener((event) => {
      if (event.deferredDeletedProducts.length > 0) {
        const mergedMap = new Map<string, DeletedCloudProductInfo>();
        for (const item of pendingDeletedProductsRef.current) {
          mergedMap.set(item.id, item);
        }
        for (const item of event.deferredDeletedProducts) {
          mergedMap.set(item.id, item);
        }
        const merged = Array.from(mergedMap.values());
        pendingDeletedProductsRef.current = merged;
        setDeletedInCartWarnings(merged);
      }
      if (event.discardedLocalEdits.length > 0) {
        const uniqueNames = Array.from(
          new Set(event.discardedLocalEdits.map((item) => item.nama.trim()).filter(Boolean)),
        );
        const label =
          uniqueNames.length === 1
            ? `Perubahan lokal untuk produk ${uniqueNames[0]} dibuang karena produk sudah dihapus oleh Owner.`
            : `Perubahan lokal untuk ${uniqueNames.length} produk (${uniqueNames.slice(0, 3).join(', ')}) dibuang karena produk sudah dihapus oleh Owner.`;
        setTombstoneNotice(label);
      }
      if (event.deletedLocalProductIds.length > 0) {
        setDataRefreshNonce((prev) => prev + 1);
        if (!hasActiveTransactionRef.current) {
          setCloudSyncRevision((prev) => prev + 1);
        }
      }
    });
    return () => {
      setProtectedProductIdsGetter(null);
      unsubscribeTombstone();
    };
  }, []);

  useEffect(() => {
    const handleDisplayMode = () => {
      setIsStandaloneMode(detectStandaloneMode());
    };
    const mql = window.matchMedia('(display-mode: standalone)');
    mql.addEventListener?.('change', handleDisplayMode);
    window.addEventListener('resize', handleDisplayMode);
    return () => {
      mql.removeEventListener?.('change', handleDisplayMode);
      window.removeEventListener('resize', handleDisplayMode);
    };
  }, []);

  useEffect(() => {
    const syncOverlayState = () => {
      const hasVisibleOverlay = Array.from(
        document.querySelectorAll('[role="dialog"], [aria-modal="true"], [role="menu"]'),
      ).some((el) => !el.closest('.hidden'));
      setHasDomOverlayOpen(hasVisibleOverlay);
    };

    syncOverlayState();

    const observer = new MutationObserver(syncOverlayState);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'class', 'open'],
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let blurTimer: number | null = null;

    const syncFocusState = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      setIsFormInputFocused(isEditableFocusTarget(document.activeElement));
    };

    const handleFocusOut = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        setIsFormInputFocused(isEditableFocusTarget(document.activeElement));
      }, 40);
    };

    document.addEventListener('focusin', syncFocusState);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      document.removeEventListener('focusin', syncFocusState);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  useEffect(() => {
    const persistTheme = hasPreviousGoogleLogin() || Boolean(firebaseUser);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, displayStyle, {
      persistLastTheme: persistTheme,
      manualFontOverride: persistTheme ? isFontSizeManual : fontSize !== 'normal',
    });
  }, [settings.themeId, colorMode, fontSize, displayStyle, isFontSizeManual, firebaseUser]);

  useEffect(() => {
    if (colorMode !== 'ikut') return;
    return subscribeSystemColorMode(() => {
      const persistTheme = hasPreviousGoogleLogin() || Boolean(firebaseUser);
      applyDisplayPreferencesToDocument(settings.themeId, 'ikut', fontSize, displayStyle, {
        persistLastTheme: persistTheme,
        manualFontOverride: persistTheme ? isFontSizeManual : fontSize !== 'normal',
      });
    });
  }, [colorMode, settings.themeId, fontSize, displayStyle, isFontSizeManual, firebaseUser]);

  // Sinkronkan cache branding untuk halaman Login PWA (berfungsi offline)
  // Jangan pernah menimpa cache dengan kosong/demo sebelum authReady dan DB akun termuat.
  useEffect(() => {
    if (!isLoaded || !authReady) return;

    if (!firebaseUser) {
      if (hasPreviousGoogleLogin()) {
        // Sesi sebelumnya masih tercatat (offline / token sedang dipulihkan):
        // pertahankan cache branding lama agar logo & background login tidak hilang.
        return;
      }
      const guestBranding: CachedLoginBranding = {
        namaUsaha: (settings.namaUsaha || '').trim() || 'MejaNota',
        logoDataUrl: null,
        loginBgDataUrl: null,
        headerBannerDataUrl: null,
        accountTier: 'gratis',
        ownerUid: null,
        kodeAkun: '',
      };
      if (
        cachedBranding.namaUsaha === guestBranding.namaUsaha &&
        cachedBranding.logoDataUrl === guestBranding.logoDataUrl &&
        cachedBranding.loginBgDataUrl === guestBranding.loginBgDataUrl &&
        cachedBranding.headerBannerDataUrl === guestBranding.headerBannerDataUrl &&
        cachedBranding.accountTier === guestBranding.accountTier &&
        cachedBranding.ownerUid === guestBranding.ownerUid &&
        cachedBranding.kodeAkun === guestBranding.kodeAkun
      ) {
        return;
      }
      saveCachedLoginBranding(guestBranding);
      setCachedBranding(guestBranding);
      return;
    }

    if (loadedProfileUid !== firebaseUser.uid) return;
    if (isSyncingCloud) return;

    const computedTier: CachedLoginBranding['accountTier'] =
      trialStatus.isDeveloper || isAdminUser ? 'developer' : trialStatus.accountTier;
    const hasSameCachedOwner = cachedBranding.ownerUid === firebaseUser.uid;
    const isCachedPaidTier =
      cachedBranding.accountTier === 'reguler' ||
      cachedBranding.accountTier === 'bisnis' ||
      cachedBranding.accountTier === 'developer';

    // Jika status akun sementara masih terbaca 'gratis' (mis. offline atau checkIsAdmin/sync awal belum selesai)
    // padahal cache milik UID yang sama sudah tercatat berbayar/developer, jangan turunkan paksa.
    const initialCloudVerified = hasRunInitialSyncForUidRef.current === firebaseUser.uid;
    const effectiveTier: CachedLoginBranding['accountTier'] =
      computedTier === 'gratis' &&
      hasSameCachedOwner &&
      isCachedPaidTier &&
      (!isOnline || !initialCloudVerified)
        ? cachedBranding.accountTier
        : computedTier;

    const canCacheLogo =
      effectiveTier === 'reguler' ||
      effectiveTier === 'bisnis' ||
      effectiveTier === 'developer';
    const canCacheBg = effectiveTier === 'bisnis' || effectiveTier === 'developer';

    const nextLogo = canCacheLogo
      ? (settings.logoDataUrl ?? (hasSameCachedOwner && settings.updatedAt === 0 ? cachedBranding.logoDataUrl : null))
      : null;
    const nextBg = canCacheBg
      ? (settings.loginBgDataUrl ?? (hasSameCachedOwner && settings.updatedAt === 0 ? cachedBranding.loginBgDataUrl : null))
      : null;

    const nextBranding: CachedLoginBranding = {
      namaUsaha: (settings.namaUsaha || '').trim() || 'MejaNota',
      logoDataUrl: nextLogo,
      loginBgDataUrl: nextBg,
      headerBannerDataUrl: null,
      accountTier: effectiveTier,
      ownerUid: firebaseUser.uid,
      kodeAkun: getKodeAkun(firebaseUser.uid),
    };

    if (
      cachedBranding.namaUsaha === nextBranding.namaUsaha &&
      cachedBranding.logoDataUrl === nextBranding.logoDataUrl &&
      cachedBranding.loginBgDataUrl === nextBranding.loginBgDataUrl &&
      cachedBranding.headerBannerDataUrl === nextBranding.headerBannerDataUrl &&
      cachedBranding.accountTier === nextBranding.accountTier &&
      cachedBranding.ownerUid === nextBranding.ownerUid &&
      cachedBranding.kodeAkun === nextBranding.kodeAkun
    ) {
      return;
    }

    saveCachedLoginBranding(nextBranding);
    setCachedBranding(nextBranding);
  }, [
    isLoaded,
    authReady,
    loadedProfileUid,
    settings,
    firebaseUser,
    trialStatus.accountTier,
    trialStatus.isDeveloper,
    isAdminUser,
    isOnline,
    isSyncingCloud,
    cachedBranding,
  ]);

  useEffect(() => {
    const handleLocationCheck = () => {
      const path = window.location.pathname;
      const hash = window.location.hash;
      setIsAdminRoute(
        path === '/admin' || path.startsWith('/admin/') || hash === '#admin' || hash === '#/admin',
      );
    };

    window.addEventListener('popstate', handleLocationCheck);
    window.addEventListener('hashchange', handleLocationCheck);
    return () => {
      window.removeEventListener('popstate', handleLocationCheck);
      window.removeEventListener('hashchange', handleLocationCheck);
    };
  }, []);

  const navigateToAdmin = useCallback(() => {
    try {
      window.history.pushState(null, '', '/admin');
    } catch {
      window.location.hash = '#admin';
    }
    setIsAdminRoute(true);
  }, []);

  const navigateFromAdmin = useCallback(() => {
    try {
      window.history.pushState(null, '', '/');
    } catch {
      window.location.hash = '';
    }
    setIsAdminRoute(false);
  }, []);

  const handleOpenLicensePage = useCallback(() => {
    setActiveTab('pengaturan');
    setOpenLicenseNonce((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const returnedOrderId = consumeCheckoutOrderFromUrl();
    if (returnedOrderId) {
      setActiveTab('pengaturan');
      setOpenLicenseNonce((prev) => prev + 1);
    }
  }, []);

  const handleFocusLoginScreen = useCallback(() => {
    setActiveTab('pengaturan');
    setFocusLoginNonce((prev) => prev + 1);
  }, []);

  const handleOpenMonitoring = useCallback((initialSec: 'monitoring' | 'staff' = 'monitoring') => {
    setMonitoringSection(initialSec);
    setActiveTab('monitoring');
  }, []);

  const reloadLocalDataForActiveUid = useCallback(async (expectedUid: string | null) => {
    try {
      const isSignedAccount = Boolean(expectedUid && expectedUid !== 'demo');
      const isGoogleAccount = isSignedAccount && expectedUid !== FREE_LOCAL_UID;
      const [loaded, counts, reminder] = await Promise.all([
        loadStoreSettings(),
        getDataCounts(),
        isGoogleAccount
          ? evaluateBackupReminder()
          : Promise.resolve({shouldRemind: false, daysSinceBackup: 0, hasNeverBackedUp: true}),
      ]);
      setSettings(loaded);
      applyDisplayPreferencesToDocument(
        loaded.themeId,
        colorModeRef.current,
        fontSizeRef.current,
        displayStyleRef.current,
        {
          persistLastTheme: isSignedAccount,
          manualFontOverride: isSignedAccount
            ? isFontSizeManualRef.current
            : fontSizeRef.current !== 'normal',
        },
      );
      setBackupReminder(reminder);
      setDataCounts(counts);
      const resolvedUid = isSignedAccount && expectedUid ? expectedUid : 'demo';
      loadedProfileUidRef.current = resolvedUid;
      setLoadedProfileUid(resolvedUid);
      return {loaded, counts};
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const hasLoggedAccount = hasPreviousGoogleLogin();
    if (hasLoggedAccount || isActiveFreeLocalSession()) {
      void requestPersistentStorage();
    } else {
      deleteLegacyDemoIndexedDb();
    }

    (async () => {
      try {
        const hasFreeLocalSession = isActiveFreeLocalSession();
        const storedUid =
          (hasLoggedAccount || hasFreeLocalSession) && typeof window !== 'undefined'
            ? window.localStorage.getItem('kasir_esefha_active_uid')
            : null;
        const resolvedUid = storedUid && storedUid !== 'demo' ? storedUid : 'demo';
        const isSignedAccount = resolvedUid !== 'demo';
        const isGoogleAccount = hasLoggedAccount && resolvedUid !== 'demo' && resolvedUid !== FREE_LOCAL_UID;
        const [loaded, counts, reminder] = await Promise.all([
          loadStoreSettings(),
          getDataCounts(),
          isGoogleAccount
            ? evaluateBackupReminder()
            : Promise.resolve({shouldRemind: false, daysSinceBackup: 0, hasNeverBackedUp: true}),
        ]);
        if (!active) return;
        setSettings(loaded);
        applyDisplayPreferencesToDocument(
          loaded.themeId,
          colorModeRef.current,
          fontSizeRef.current,
          displayStyleRef.current,
          {
            persistLastTheme: isSignedAccount,
            manualFontOverride: isSignedAccount
              ? isFontSizeManualRef.current
              : fontSizeRef.current !== 'normal',
          },
        );
        setBackupReminder(reminder);
        setDataCounts(counts);
        loadedProfileUidRef.current = resolvedUid;
        setLoadedProfileUid(resolvedUid);

        if (
          !isOnboardingDone(resolvedUid) &&
          !hasCustomStoreProfileData(loaded) &&
          counts.productCount === 0 &&
          counts.transactionCount === 0
        ) {
          setShowOnboarding(true);
        }
      } catch {
        // ignore startup read error
      } finally {
        if (active) {
          setIsLoaded(true);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const refreshCounts = useCallback(async () => {
    try {
      const c = await getDataCounts();
      setDataCounts(c);
    } catch {
      // ignore
    }
  }, []);

  const rejectNonBusinessDesktopSession = useCallback(
    async (prevUid: string | null, messageContext: 'browser' | 'pwa') => {
      isSwitchingAccountRef.current = true;
      explicitSignOutRef.current = true;
      try {
        await signOutFromFirebase();
      } catch {
        // ignore signOut failure
      }
      hasRunInitialSyncForUidRef.current = null;
      if (prevUid) {
        setCashierDeviceMode(prevUid, false);
        clearRegularBindingCache(prevUid);
      }
      setIsCashierDeviceMode(false);
      setDeviceConflict(null);
      setDeviceTransferError(null);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('kasir_esefha_has_logged_in');
        window.localStorage.removeItem('kasir_esefha_active_uid');
        window.localStorage.removeItem(SESSION_ENTERED_KEY);
      }
      clearCloudLocalState();
      setHasPendingCloud(false);
      setLastCloudSyncAt(null);
      clearCachedLoginBranding();
      setCachedBranding(loadCachedLoginBranding());
      clearActiveCashierSession();
      resetDemoMemoryDb();
      resetDemoReceiptSettings();
      setActiveCashier({...DEFAULT_CASHIER_SESSION, role: 'demo', staffName: 'Demo'});
      setFirebaseUser(null);
      setIsAdminUser(false);
      setStaffList([]);
      setTrialStatus(getTrialStatus());
      setIsSessionEntered(false);
      await reloadLocalDataForActiveUid(null);
      const desktopMsg =
        messageContext === 'browser'
          ? 'Akses browser web khusus untuk Owner Akun Bisnis aktif. Akun Gratis dan Akun Reguler hanya tersedia di aplikasi PWA HP dan Tablet.'
          : 'Login di PWA Desktop khusus untuk Owner Akun Bisnis aktif. Akun Gratis dan Akun Reguler hanya tersedia di aplikasi PWA HP dan Tablet.';
      if (messageContext === 'browser') {
        setBrowserAccessNotice(desktopMsg);
        setPwaLoginNotice(null);
      } else {
        setPwaLoginNotice(desktopMsg);
        setBrowserAccessNotice(null);
      }
      explicitSignOutRef.current = false;
      isSwitchingAccountRef.current = false;
    },
    [reloadLocalDataForActiveUid],
  );

  const runCloudSync = useCallback(
    async (showFeedback: boolean) => {
      const user = auth.currentUser;
      if (!user || isSwitchingAccountRef.current) return;
      setIsSyncingCloud(true);
      if (showFeedback) setCloudSyncStatus(null);

      try {
        let adminAllowed = isAdminUser;
        if (user.emailVerified) {
          adminAllowed = await checkIsAdmin(user.uid);
          setIsAdminUser(adminAllowed);
        }
        const latestStatus = await ensureUserRootDocument(user);
        setTrialStatus(latestStatus);

        const isBisnisOrDeveloper =
          latestStatus.hasFullAccess ||
          adminAllowed ||
          latestStatus.isBusinessActive;

        if ((!detectStandaloneMode() || isDesktopPlatform()) && !isBisnisOrDeveloper) {
          setBrowserAccessNotice(null);
          setPwaLoginNotice(null);
          setSessionEnteredPersisted(false);
          return;
        }

        if (latestStatus.isRegularActive && !isBisnisOrDeveloper) {
          const deviceCheck = await checkRegularDeviceBinding(user.uid);
          if (deviceCheck.status === 'blocked_other_device') {
            setDeviceTransferError(null);
            setDeviceConflict({
              ownerUid: user.uid,
              boundDeviceLabel: deviceCheck.boundDeviceLabel,
              boundAtMs: deviceCheck.boundAtMs,
              secondaryDeviceLabel: deviceCheck.secondaryDeviceLabel,
              secondaryBoundAtMs: deviceCheck.secondaryBoundAtMs,
              lastTransferAtMs: deviceCheck.lastTransferAtMs,
              nextTransferAtMs: deviceCheck.nextTransferAtMs,
              canTransfer: deviceCheck.canTransfer,
              transferCount: deviceCheck.transferCount,
            });
            setSessionEnteredPersisted(false);
            return;
          }
          if (deviceCheck.status === 'offline_unverified') {
            setPwaLoginNotice(
              'Hubungkan internet sekali untuk memverifikasi perangkat aktif Akun Reguler ini (maks. 2 perangkat).',
            );
            setSessionEnteredPersisted(false);
            return;
          }
          if (deviceCheck.status === 'allowed') {
            setDeviceConflict(null);
            setDeviceTransferError(null);
          }
        } else {
          setDeviceConflict(null);
          setDeviceTransferError(null);
        }

        if (latestStatus.hasCloudAccess) {
          const summary = await syncAllWithCloud();
          hasRunInitialSyncForUidRef.current = user.uid;
          setLastCloudSyncAt(summary.syncedAt);
          setLastDeltaSyncAt(summary.syncedAt);
          setHasPendingCloud(hasPendingCloudChanges(user.uid));
          setTrialStatus(getTrialStatus());
          setOwnerSecurityRevision((prev) => prev + 1);
          if (summary.updatedSettings) {
            setSettings(summary.updatedSettings);
            applyDisplayPreferencesToDocument(
              summary.updatedSettings.themeId,
              colorModeRef.current,
              fontSizeRef.current,
              displayStyleRef.current,
            );
          }
          const deletedLocalProducts = summary.deletedLocalProducts ?? 0;
          const untrackedLegacyProducts = summary.untrackedLegacyProducts ?? 0;
          setLegacyProductsCount(untrackedLegacyProducts);
          if (
            summary.downloadedProducts > 0 ||
            deletedLocalProducts > 0 ||
            summary.downloadedTransactions > 0 ||
            summary.updatedSettings !== null
          ) {
            setDataRefreshNonce((prev) => prev + 1);
            if (!hasActiveTransactionRef.current) {
              setCloudSyncRevision((prev) => prev + 1);
            }
          }
          try {
            const remoteStaff = await listCloudStaff(user.uid);
            setStaffList(remoteStaff);
          } catch {
            setStaffList(loadCachedStaffList(user.uid));
          }
          const productsReadIncomplete = Boolean(summary.productsReadIncomplete);
          const incompleteWarningText =
            'Peringatan: pembacaan produk dari cloud mencapai batas halaman maksimum sehingga hasilnya mungkin tidak lengkap. Produk lokal tidak dihapus otomatis berdasarkan hasil ini.';
          if (productsReadIncomplete) {
            setCloudProductLimitWarning(incompleteWarningText);
          } else {
            setCloudProductLimitWarning(null);
          }
          if (showFeedback || productsReadIncomplete) {
            const partialCount = summary.partialIssuesCount ?? 0;
            const deletedSuffix =
              deletedLocalProducts > 0 ? `, ${deletedLocalProducts} produk lama dihapus` : '';
            const legacySuffix =
              untrackedLegacyProducts > 0
                ? ` Ada ${untrackedLegacyProducts} produk lama tanpa penanda cloud (tidak dihapus otomatis). Tekan "Segarkan Katalog" untuk menyamakan daftar produk.`
                : '';
            if (productsReadIncomplete) {
              setCloudSyncStatus({
                type: 'warn',
                text: incompleteWarningText,
              });
            } else if (partialCount > 0) {
              setCloudSyncStatus({
                type: 'error',
                text: `Sinkronisasi selesai sebagian (${summary.uploadedProducts + summary.downloadedProducts} produk${deletedSuffix}, ${summary.uploadedTransactions + summary.downloadedTransactions} transaksi). Ada ${partialCount} data belum terkirim, silakan periksa di atas.${legacySuffix}`,
              });
            } else {
              setCloudSyncStatus({
                type: 'ok',
                text: `Sinkronisasi selesai (${summary.uploadedProducts + summary.downloadedProducts} produk${deletedSuffix}, ${summary.uploadedTransactions + summary.downloadedTransactions} transaksi diperbarui).${legacySuffix}`,
              });
            }
          }
        } else {
          hasRunInitialSyncForUidRef.current = user.uid;
          setHasPendingCloud(hasPendingCloudChanges(user.uid));
          if (showFeedback) {
            setCloudSyncStatus({
              type: 'ok',
              text: 'Status akun berhasil diperiksa. Data usaha disimpan lokal di perangkat.',
            });
          }
        }
      } catch (error) {
        setHasPendingCloud(hasPendingCloudChanges(user.uid));
        setTrialStatus(getTrialStatus());
        if (showFeedback) {
          const msg = getUserFriendlyErrorMessage(error);
          if (msg) {
            setCloudSyncStatus({type: 'error', text: msg});
          }
        }
      } finally {
        setIsSyncingCloud(false);
        setTodayFirestoreReads(getTodayEstimatedFirestoreReads(user.uid).reads);
        void refreshCounts();
      }
    },
    [isAdminUser, refreshCounts, rejectNonBusinessDesktopSession, setSessionEnteredPersisted],
  );

  const evictStaffToLogin = useCallback(
    (message: string) => {
      pendingStaffEvictionRef.current = null;
      pendingCatalogRefreshRef.current = false;
      setPendingCatalogRefresh(false);
      clearActiveCashierSession();
      const nextOwnerSession: ActiveCashierSession = {
        ...DEFAULT_CASHIER_SESSION,
        ownerUid: auth.currentUser?.uid ?? null,
      };
      setActiveCashier(nextOwnerSession);
      setSessionEnteredPersisted(false);
      setActiveTab('beranda');
      setPwaLoginNotice(message);
    },
    [setSessionEnteredPersisted],
  );

  const runDeltaSync = useCallback(
    async (
      showFeedback = false,
      options?: {forceProfileAndStaffCheck?: boolean; isManual?: boolean},
    ) => {
      const user = auth.currentUser;
      if (
        !user ||
        !user.emailVerified ||
        isSwitchingAccountRef.current ||
        isSyncingCloudRef.current ||
        isSyncingDeltaRef.current ||
        isFlushingLocalChangeRef.current ||
        isSavingProfileToCloudRef.current ||
        !navigator.onLine
      ) {
        return;
      }
      if (!getTrialStatus().hasCloudAccess) return;

      isSyncingDeltaRef.current = true;
      setIsSyncingDelta(true);
      if (showFeedback) setCloudSyncStatus(null);
      const wasOwnerSecurityDirty = isOwnerSecurityDirty(user.uid);
      try {
        const summary = await syncDeltaWithCloud({
          forceProfileAndStaffCheck: Boolean(options?.forceProfileAndStaffCheck || showFeedback),
          isManual: Boolean(options?.isManual || showFeedback),
        });
        hasRunInitialSyncForUidRef.current = user.uid;
        if (!summary.skipped) {
          setLastDeltaSyncAt(summary.syncedAt);
        }
        setHasPendingCloud(hasPendingCloudChanges(user.uid));
        if (wasOwnerSecurityDirty && !isOwnerSecurityDirty(user.uid)) {
          setOwnerSecurityRevision((prev) => prev + 1);
        }

        if (summary.updatedSettings) {
          setSettings(summary.updatedSettings);
          applyDisplayPreferencesToDocument(
            summary.updatedSettings.themeId,
            colorModeRef.current,
            fontSizeRef.current,
            displayStyleRef.current,
          );
        }

        const deletedLocalProducts = summary.deletedLocalProducts ?? 0;
        if (
          summary.downloadedProducts > 0 ||
          deletedLocalProducts > 0 ||
          summary.downloadedTransactions > 0 ||
          summary.updatedSettings !== null
        ) {
          // Perbarui katalog kasir, beranda, dan laporan tanpa menghapus keranjang aktif
          setDataRefreshNonce((prev) => prev + 1);
          if (!hasActiveTransactionRef.current) {
            setCloudSyncRevision((prev) => prev + 1);
          }
        }

        if (summary.staffList !== null) {
          setStaffList(summary.staffList);
          const currentSession = activeCashierRef.current;
          if (currentSession.role === 'staff' && currentSession.staffId) {
            const matched = summary.staffList.find((s) => s.id === currentSession.staffId);
            let evictReason: string | null = null;
            if (!matched) {
              evictReason =
                'Akun staff Anda telah dihapus oleh Owner. Silakan hubungi Owner untuk informasi lebih lanjut.';
            } else if (!matched.isActive) {
              evictReason =
                'Akun staff Anda telah dinonaktifkan oleh Owner. Silakan hubungi Owner untuk informasi lebih lanjut.';
            }
            if (evictReason) {
              if (!hasActiveTransactionRef.current) {
                evictStaffToLogin(evictReason);
              } else {
                pendingStaffEvictionRef.current = evictReason;
              }
            }
          }
        }

        if (summary.needsCatalogRefreshReason) {
          const reason = summary.needsCatalogRefreshReason;
          const declineKey = `${user.uid}:${reason}`;
          if (
            autoCatalogRefreshDeclinedKeyRef.current !== declineKey &&
            !isRefreshingCatalogRef.current &&
            !refreshCatalogConfirmRef.current
          ) {
            autoCatalogRefreshReasonRef.current = reason;
            pendingCatalogRefreshRef.current = true;
            setPendingCatalogRefresh(true);
            setCatalogRefreshStatus({
              type: 'info',
              text:
                reason === 'missing_cursor'
                  ? 'Menyiapkan penanda sinkronisasi produk berbasis waktu server (migrasi sekali jalan).'
                  : 'Perangkat ini belum menarik perubahan produk lebih dari 60 hari. Menjalankan penyegaran katalog lengkap.',
            });
            setAutoCatalogRefreshNonce((prev) => prev + 1);
          }
        }

        if (showFeedback) {
          const partialCount = summary.partialIssuesCount ?? 0;
          if (partialCount > 0) {
            setCloudSyncStatus({
              type: 'error',
              text: `Data terbaru diterima, namun ada ${partialCount} data belum terkirim. Cek di menu Akun & Cloud.`,
            });
          } else {
            const deletedLocalProducts = summary.deletedLocalProducts ?? 0;
            const deletedSuffix =
              deletedLocalProducts > 0 ? `, ${deletedLocalProducts} produk dihapus` : '';
            const text =
              summary.downloadedProducts > 0 ||
              deletedLocalProducts > 0 ||
              summary.downloadedTransactions > 0 ||
              summary.updatedSettings !== null
                ? `Data diperbarui (${summary.downloadedProducts} perubahan produk${deletedSuffix}, ${summary.downloadedTransactions} transaksi diterima).`
                : 'Data sudah paling baru.';
            setCloudSyncStatus({type: 'ok', text});
          }
        }
      } catch (error) {
        if (showFeedback) {
          const msg = getUserFriendlyErrorMessage(error);
          if (msg) {
            setCloudSyncStatus({type: 'error', text: msg});
          }
        }
      } finally {
        isSyncingDeltaRef.current = false;
        setIsSyncingDelta(false);
        setTodayFirestoreReads(getTodayEstimatedFirestoreReads(user.uid).reads);
        void refreshCounts();
      }
    },
    [evictStaffToLogin, refreshCounts],
  );

  const handleRefreshStaffCache = useCallback(async (): Promise<StaffMemberRecord[]> => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || !navigator.onLine) {
      return loadCachedStaffList(user?.uid ?? null);
    }
    const remoteStaff = await listCloudStaff(user.uid);
    setStaffList(remoteStaff);
    return remoteStaff;
  }, []);

  const handleLoadOlderTransactions = useCallback(async (): Promise<number> => {
    const count = await loadOlderTransactionsFromCloud();
    if (count > 0) {
      void refreshCounts();
    }
    return count;
  }, [refreshCounts]);

  const handleRefreshEntitlement = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || !navigator.onLine) {
      setTrialStatus(getTrialStatus());
      return;
    }
    const latest = await ensureUserRootDocument(user);
    setTrialStatus(latest);
    if (latest.hasCloudAccess) {
      await runCloudSync(false);
    }
  }, [runCloudSync]);

  const handleSyncOwnerSecurity = useCallback(async (): Promise<OwnerSecuritySyncResult> => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) {
      return {
        synced: false,
        downloadedPin: false,
        downloadedRecovery: false,
        uploaded: false,
        reason: 'unauthenticated',
      };
    }
    const res = await syncOwnerSecurityWithCloud(user.uid);
    setTrialStatus(getTrialStatus());
    setHasPendingCloud(hasPendingCloudChanges(user.uid));
    if (res.downloadedPin || res.downloadedRecovery || res.uploaded) {
      setOwnerSecurityRevision((prev) => prev + 1);
    }
    return res;
  }, []);

  const handleTransferRegularDevice = useCallback(
    async (slot: RegularDeviceSlot) => {
      const user = auth.currentUser;
      if (!user || !deviceConflict) return;
      setIsTransferringDevice(true);
      setDeviceTransferError(null);
      try {
        const res = await transferRegularDeviceBinding(user.uid, slot);
        if (!res.ok) {
          setDeviceTransferError(res.error || 'Gagal memindahkan slot perangkat ke sini.');
          return;
        }
        setDeviceConflict(null);
        setDeviceTransferError(null);
        setPwaLoginNotice(null);
        setSessionEnteredPersisted(true);
        setCloudSyncStatus({
          type: 'ok',
          text: `Perangkat berhasil didaftarkan di slot ${slot === 'primary' ? '1' : '2'} Akun Reguler.`,
        });
        void runCloudSync(false);
      } finally {
        setIsTransferringDevice(false);
      }
    },
    [deviceConflict, runCloudSync, setSessionEnteredPersisted],
  );

  const handleOpenDemoLimit = useCallback((reason: 'transaction' | 'product') => {
    setDemoModal({isOpen: true, reason});
  }, []);

  const handleCloseDemoLimit = useCallback(() => {
    setDemoModal((prev) => ({...prev, isOpen: false}));
  }, []);

  const finalizeOwnerSession = useCallback(
    async (user: User, showFeedback: boolean, fromBrowserGate = false) => {
      const adminAllowed = user.emailVerified ? await checkIsAdmin(user.uid) : false;
      setIsAdminUser(adminAllowed);

      let latestStatus = getTrialStatus();
      if (user.emailVerified && navigator.onLine) {
        try {
          latestStatus = await ensureUserRootDocument(user);
        } catch {
          latestStatus = getTrialStatus();
        }
      }

      const isBisnisOrDeveloper =
        latestStatus.hasFullAccess ||
        adminAllowed ||
        latestStatus.isBusinessActive;

      if ((!detectStandaloneMode() || isDesktopPlatform()) && !isBisnisOrDeveloper) {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
          window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
        }
        setFirebaseUser(user);
        setTrialStatus(latestStatus);
        setBrowserAccessNotice(null);
        setPwaLoginNotice(null);
        setSessionEnteredPersisted(false);
        return;
      }

      if (typeof window !== 'undefined') {
        window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
        window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
      }
      void requestPersistentStorage();
      setFirebaseUser(user);
      setDemoModal((prev) => ({...prev, isOpen: false}));
      setLastCloudSyncAt(getLastCloudSyncAt(user.uid));
      setHasPendingCloud(hasPendingCloudChanges(user.uid));

      await reloadLocalDataForActiveUid(user.uid);

      const nextCashier: ActiveCashierSession = {
        role: 'owner',
        staffId: null,
        staffName: 'Owner',
        username: null,
        ownerUid: user.uid,
      };
      setActiveCashier(nextCashier);
      saveActiveCashierSession(nextCashier);

      setTrialStatus(latestStatus);

      if (fromBrowserGate && !detectStandaloneMode()) {
        if (latestStatus.hasFullAccess || adminAllowed || latestStatus.isBusinessActive) {
          setBrowserAccessNotice(null);
          setSessionEnteredPersisted(true);
        } else {
          setBrowserAccessNotice(null);
          setSessionEnteredPersisted(false);
        }
      } else {
        setSessionEnteredPersisted(true);
      }

      if (
        user.emailVerified &&
        navigator.onLine &&
        hasRunInitialSyncForUidRef.current !== user.uid
      ) {
        await runCloudSync(showFeedback);
      }
      void refreshCounts();

      try {
        const freshSettings = await loadStoreSettings();
        const freshCounts = await getDataCounts();
        if (
          !isOnboardingDone(user.uid) &&
          !hasCustomStoreProfileData(freshSettings) &&
          freshCounts.productCount === 0 &&
          freshCounts.transactionCount === 0
        ) {
          setShowOnboarding(true);
        }
      } catch {
        // ignore onboarding check error
      }
    },
    [
      refreshCounts,
      rejectNonBusinessDesktopSession,
      reloadLocalDataForActiveUid,
      runCloudSync,
      setSessionEnteredPersisted,
    ],
  );

  const handleConfirmMigrateDemo = async () => {
    const {user, demoSnapshot, fromBrowserGate} = migrateModal;
    setMigrateModal({isOpen: false, user: null, demoSnapshot: null, fromBrowserGate: false});
    if (!user) return;
    isSwitchingAccountRef.current = true;
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
        window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
      }
      const snapshotToMigrate = demoSnapshot ?? (await getDemoMigrationSummary()).snapshot;
      const migrated = await mergeDemoDataIntoCurrentDatabase(snapshotToMigrate);
      await enqueueMigratedDemoDataForCloud(migrated);
      hasRunInitialSyncForUidRef.current = null;
      await finalizeOwnerSession(user, true, fromBrowserGate);
    } finally {
      isSwitchingAccountRef.current = false;
    }
  };

  const handleDiscardLocalDemo = async () => {
    const {user, fromBrowserGate} = migrateModal;
    setMigrateModal({isOpen: false, user: null, demoSnapshot: null, fromBrowserGate: false});
    if (!user) return;
    isSwitchingAccountRef.current = true;
    try {
      await clearDemoDatabase();
      hasRunInitialSyncForUidRef.current = null;
      await finalizeOwnerSession(user, false, fromBrowserGate);
    } catch {
      // ignore switch error
    } finally {
      isSwitchingAccountRef.current = false;
    }
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setAuthReady(true);

      if (isSwitchingAccountRef.current) return;

      if (user) {
        setBrowserAccessNotice(null);
        setPwaLoginNotice(null);
        const storedUid =
          typeof window !== 'undefined'
            ? window.localStorage.getItem('kasir_esefha_active_uid')
            : null;

        if (storedUid && storedUid !== 'demo' && storedUid !== FREE_LOCAL_UID && storedUid !== user.uid) {
          isSwitchingAccountRef.current = true;
          try {
            // Setiap UID punya IndexedDB & outbox terpisah; cukup bersihkan cache sesi aktif lalu muat akun tujuan.
            clearCloudLocalState();
            hasRunInitialSyncForUidRef.current = null;
          } finally {
            isSwitchingAccountRef.current = false;
          }
          await finalizeOwnerSession(user, false, !detectStandaloneMode());
        } else if (!storedUid || storedUid === 'demo' || storedUid === FREE_LOCAL_UID) {
          try {
            const demoSummary = await getDemoMigrationSummary();
            if (
              demoSummary.productCount > 0 ||
              demoSummary.transactionCount > 0 ||
              demoSummary.supplierCount > 0 ||
              demoSummary.hasConfiguredProfile
            ) {
              setMigrateModal({
                isOpen: true,
                user,
                demoSnapshot: demoSummary.snapshot,
                fromBrowserGate: !detectStandaloneMode(),
              });
              return;
            }
          } catch {
            // ignore demo read errors
          }
          await finalizeOwnerSession(user, false, !detectStandaloneMode());
        } else {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
            window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
          }
          setFirebaseUser(user);
          setDemoModal((prev) => ({...prev, isOpen: false}));
          setLastCloudSyncAt(getLastCloudSyncAt(user.uid));
          setHasPendingCloud(hasPendingCloudChanges(user.uid));

          if (loadedProfileUidRef.current !== user.uid) {
            await reloadLocalDataForActiveUid(user.uid);
          }

          const adminAllowed = user.emailVerified ? await checkIsAdmin(user.uid) : false;
          setIsAdminUser(adminAllowed);
          setTrialStatus(getTrialStatus());

          const cachedStaff = loadCachedStaffList(user.uid);
          setStaffList(cachedStaff);

          if (
            user.emailVerified &&
            navigator.onLine &&
            hasRunInitialSyncForUidRef.current !== user.uid
          ) {
            const hasTimestamp =
              getLastDeltaSyncAt(user.uid) !== null || getLastCloudSyncAt(user.uid) !== null;
            if (hasTimestamp && getTrialStatus().hasCloudAccess) {
              void runDeltaSync(false);
            } else {
              void runCloudSync(false);
            }
          } else {
            const cachedTrial = getTrialStatus();
            const isBisnisOrDevCached =
              cachedTrial.hasFullAccess ||
              adminAllowed ||
              cachedTrial.isBusinessActive;
            if ((!detectStandaloneMode() || isDesktopPlatform()) && !isBisnisOrDevCached) {
              setTrialStatus(cachedTrial);
              setSessionEnteredPersisted(false);
              return;
            }
            setTrialStatus(cachedTrial);
          }

          try {
            const freshSettings = await loadStoreSettings();
            const freshCounts = await getDataCounts();
            if (
              !isOnboardingDone(user.uid) &&
              !hasCustomStoreProfileData(freshSettings) &&
              freshCounts.productCount === 0 &&
              freshCounts.transactionCount === 0
            ) {
              setShowOnboarding(true);
            }
          } catch {
            // ignore onboarding check error
          }
        }
      } else {
        hasRunInitialSyncForUidRef.current = null;
        setFirebaseUser(null);

        if (explicitSignOutRef.current) {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem('kasir_esefha_has_logged_in');
            window.localStorage.removeItem('kasir_esefha_active_uid');
          }
          clearCloudLocalState();
          setIsAdminUser(false);
          setTrialStatus(getTrialStatus());
          setStaffList([]);
        } else if (isActiveFreeLocalSession()) {
          // Pertahankan sesi Paket Gratis offline lokal khusus PWA HP & Tablet
          setIsAdminUser(false);
          setTrialStatus(getTrialStatus());
          setStaffList([]);
        } else if (!hasPreviousGoogleLogin()) {
          // Pengguna belum pernah masuk Google (murni mode demo — tidak menyimpan data ke localStorage)
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem('kasir_esefha_active_uid');
            window.localStorage.removeItem(SESSION_ENTERED_KEY);
          }
          setIsAdminUser(false);
          setTrialStatus(getTrialStatus());
          setStaffList([]);
        } else {
          // Auth memancarkan null sesaat (mis. setelah aplikasi ditutup lama / offline):
          // pertahankan active_uid, status tier cache, dan branding login agar DB akun tidak terganti ke demo.
          setTrialStatus(getTrialStatus());
        }
      }
      void refreshCounts();
    });

    const unsubscribeLocal = registerLocalChangeListener((event) => {
      void refreshCounts();
      if (!auth.currentUser || isSwitchingAccountRef.current) return;
      if (event.type === 'settings' && isSavingProfileToCloudRef.current) return;
      if (!getTrialStatus().hasCloudAccess) return;

      const currentUid = auth.currentUser.uid;
      isFlushingLocalChangeRef.current = true;
      setHasPendingCloud(true);
      void processLocalChangeForCloud(event)
        .then((synced) => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
          if (synced) {
            setLastCloudSyncAt(getLastCloudSyncAt(currentUid));
          }
        })
        .catch(() => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
        })
        .finally(() => {
          isFlushingLocalChangeRef.current = false;
        });
    });

    return () => {
      unsubscribeAuth();
      unsubscribeLocal();
    };
  }, [
    finalizeOwnerSession,
    refreshCounts,
    rejectNonBusinessDesktopSession,
    reloadLocalDataForActiveUid,
    runCloudSync,
    runDeltaSync,
  ]);

  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !isOnline ||
      isSyncingCloud ||
      isFlushingLocalChangeRef.current ||
      isSavingProfileToCloudRef.current ||
      isSwitchingAccountRef.current
    ) {
      return;
    }

    if (hasRunInitialSyncForUidRef.current !== firebaseUser.uid) {
      const hasTimestamp =
        getLastDeltaSyncAt(firebaseUser.uid) !== null ||
        getLastCloudSyncAt(firebaseUser.uid) !== null;
      if (hasTimestamp && trialStatus.hasCloudAccess) {
        void runDeltaSync(false);
      } else {
        void runCloudSync(false);
      }
      return;
    }

    if (trialStatus.hasCloudAccess && hasPendingCloud) {
      const currentUid = firebaseUser.uid;
      const wasOwnerSecurityDirty = isOwnerSecurityDirty(currentUid);
      isFlushingLocalChangeRef.current = true;
      void flushPendingCloudChanges()
        .then(() => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
          if (wasOwnerSecurityDirty && !isOwnerSecurityDirty(currentUid)) {
            setOwnerSecurityRevision((prev) => prev + 1);
          }
        })
        .catch(() => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
        })
        .finally(() => {
          isFlushingLocalChangeRef.current = false;
          setTodayFirestoreReads(getTodayEstimatedFirestoreReads(currentUid).reads);
        });
    }
  }, [
    authReady,
    firebaseUser,
    trialStatus.hasCloudAccess,
    isOnline,
    hasPendingCloud,
    isSyncingCloud,
    runCloudSync,
    runDeltaSync,
  ]);

  // Jadwalkan kirim ulang otomatis untuk kendala izin (*-IZIN) dengan jeda bertahap
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !trialStatus.hasCloudAccess ||
      !isSessionEntered ||
      activeCashier.role === 'demo' ||
      !isOnline
    ) {
      return;
    }

    const currentUid = firebaseUser.uid;
    const nextRetryAt = getNextSyncIssueRetryAt(currentUid);
    if (nextRetryAt === null) return;

    const delayMs = Math.max(1500, nextRetryAt - Date.now());
    const timerId = window.setTimeout(() => {
      if (
        document.visibilityState !== 'visible' ||
        !navigator.onLine ||
        isSwitchingAccountRef.current ||
        isSyncingCloudRef.current ||
        isSyncingDeltaRef.current ||
        isFlushingLocalChangeRef.current ||
        isSavingProfileToCloudRef.current
      ) {
        return;
      }
      isFlushingLocalChangeRef.current = true;
      void flushPendingCloudChanges()
        .then(() => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
        })
        .catch(() => {
          setHasPendingCloud(hasPendingCloudChanges(currentUid));
        })
        .finally(() => {
          isFlushingLocalChangeRef.current = false;
          setTodayFirestoreReads(getTodayEstimatedFirestoreReads(currentUid).reads);
          void refreshCounts();
        });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    authReady,
    firebaseUser,
    trialStatus.hasCloudAccess,
    isSessionEntered,
    activeCashier.role,
    isOnline,
    syncRetryNonce,
    refreshCounts,
  ]);

  // Sinkronkan hitungan perkiraan pembacaan Firestore lokal saat akun berubah
  useEffect(() => {
    setTodayFirestoreReads(getTodayEstimatedFirestoreReads(firebaseUser?.uid ?? null).reads);
  }, [firebaseUser?.uid]);

  // Penarikan delta adaptif hemat kuota (berlaku untuk Owner & Staff):
  // - Aktif (<10 menit sejak interaksi terakhir): tiap 120 detik
  // - Diam 10–30 menit: tiap 5 menit
  // - Diam >30 menit: berhenti sampai ada interaksi lagi, lalu tarik sekali saat aktif kembali
  // - Selalu berhenti saat aplikasi di latar belakang atau offline
  // - Segera tarik saat kembali terlihat atau kembali online
  useEffect(() => {
    const canPollDelta =
      authReady &&
      Boolean(firebaseUser?.emailVerified) &&
      trialStatus.hasCloudAccess &&
      isSessionEntered &&
      activeCashier.role !== 'demo' &&
      isOnline;

    if (!canPollDelta) {
      wasOnlineRef.current = isOnline;
      return;
    }

    const ACTIVE_INTERVAL_MS = 120_000;
    const IDLE_INTERVAL_MS = 5 * 60 * 1000;
    const IDLE_SLOW_AFTER_MS = 10 * 60 * 1000;
    const IDLE_STOP_AFTER_MS = 30 * 60 * 1000;

    // Jika baru kembali online dari offline, segera tarik perubahan delta
    if (!wasOnlineRef.current && isOnline && document.visibilityState === 'visible') {
      void runDeltaSync(false, {forceProfileAndStaffCheck: true});
    }
    wasOnlineRef.current = isOnline;

    let timeoutId: number | null = null;
    let scheduledDelayMs: number | null = null;

    const clearTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      scheduledDelayMs = null;
    };

    const scheduleNext = () => {
      clearTimer();
      if (document.visibilityState !== 'visible' || !navigator.onLine) {
        return;
      }
      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs >= IDLE_STOP_AFTER_MS) {
        isIdleStoppedRef.current = true;
        return;
      }
      isIdleStoppedRef.current = false;
      const delayMs = idleMs >= IDLE_SLOW_AFTER_MS ? IDLE_INTERVAL_MS : ACTIVE_INTERVAL_MS;
      scheduledDelayMs = delayMs;
      timeoutId = window.setTimeout(() => {
        timeoutId = null;
        scheduledDelayMs = null;
        if (document.visibilityState !== 'visible' || !navigator.onLine) {
          return;
        }
        const currentIdleMs = Date.now() - lastActivityAtRef.current;
        if (currentIdleMs >= IDLE_STOP_AFTER_MS) {
          isIdleStoppedRef.current = true;
          return;
        }
        void runDeltaSync(false);
        scheduleNext();
      }, delayMs);
    };

    const handleUserActivity = () => {
      const now = Date.now();
      const prevIdleMs = now - lastActivityAtRef.current;
      lastActivityAtRef.current = now;

      if (isIdleStoppedRef.current) {
        isIdleStoppedRef.current = false;
        if (document.visibilityState === 'visible' && navigator.onLine) {
          void runDeltaSync(false);
          scheduleNext();
        }
        return;
      }

      if (
        prevIdleMs >= IDLE_SLOW_AFTER_MS &&
        scheduledDelayMs === IDLE_INTERVAL_MS &&
        document.visibilityState === 'visible' &&
        navigator.onLine
      ) {
        scheduleNext();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (navigator.onLine) {
          void runDeltaSync(false, {forceProfileAndStaffCheck: true});
        }
        scheduleNext();
      } else {
        clearTimer();
      }
    };

    scheduleNext();
    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'click',
      'keydown',
      'touchstart',
    ];
    for (const evt of activityEvents) {
      window.addEventListener(evt, handleUserActivity, {passive: true});
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimer();
      for (const evt of activityEvents) {
        window.removeEventListener(evt, handleUserActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    authReady,
    firebaseUser,
    trialStatus.hasCloudAccess,
    isSessionEntered,
    activeCashier.role,
    isOnline,
    runDeltaSync,
  ]);

  const handleSaveProfile = async (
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
  ): Promise<{cloudSynced: boolean; pending: boolean; error?: string}> => {
    if (!isLoaded) return {cloudSynced: false, pending: false};
    isSavingProfileToCloudRef.current = true;
    try {
      const updated = await saveStoreSettings(profile);
      setSettings(updated);

      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        return {cloudSynced: false, pending: false};
      }

      if (profile.jenisUsaha) {
        void syncBusinessTypeToUserDoc(profile.jenisUsaha);
      }

      const cloudRes = await pushStoreSettingsToCloudNow();
      setTrialStatus(getTrialStatus());
      setHasPendingCloud(hasPendingCloudChanges());
      if (cloudRes.synced) {
        setLastCloudSyncAt(getLastCloudSyncAt() ?? Date.now());
        setCloudSyncStatus(null);
      } else if (cloudRes.error) {
        setCloudSyncStatus({type: 'error', text: cloudRes.error});
      }
      return {
        cloudSynced: cloudRes.synced,
        pending: cloudRes.pending,
        error: cloudRes.error,
      };
    } finally {
      isSavingProfileToCloudRef.current = false;
    }
  };

  const handleSelectTheme = async (themeId: ThemeId) => {
    const persistPrefs = !isDemoModeRef.current;
    applyDisplayPreferencesToDocument(themeId, colorMode, fontSize, displayStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: persistPrefs ? isFontSizeManual : fontSize !== 'normal',
    });
    if (!isLoaded) return;
    setSettings((prev) => ({...prev, themeId}));
    const updated = await saveStoreSettings({themeId});
    setSettings(updated);
  };

  const handleSelectColorMode = (nextMode: ColorModePreference) => {
    const persistPrefs = !isDemoModeRef.current;
    if (persistPrefs) {
      saveColorModePreference(nextMode);
    }
    setColorMode(nextMode);
    applyDisplayPreferencesToDocument(settings.themeId, nextMode, fontSize, displayStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: persistPrefs ? isFontSizeManual : fontSize !== 'normal',
    });
  };

  const handleSelectFontSize = (nextSize: FontSizePreference) => {
    const persistPrefs = !isDemoModeRef.current;
    if (persistPrefs) {
      saveFontSizePreference(nextSize, true);
    }
    setFontSize(nextSize);
    setIsFontSizeManual(true);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, nextSize, displayStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: true,
    });
  };

  const handleResetFontSizeOverride = () => {
    const persistPrefs = !isDemoModeRef.current;
    if (persistPrefs) {
      clearManualFontSizeOverride();
    }
    setFontSize('normal');
    setIsFontSizeManual(false);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, 'normal', displayStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: false,
    });
  };

  const handleSelectDisplayStyle = (nextStyle: DisplayStylePreference) => {
    const persistPrefs = !isDemoModeRef.current;
    const saved = persistPrefs ? saveDisplayStylePreference(nextStyle) : nextStyle;
    setDisplayStyle(saved);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, saved, {
      persistLastTheme: persistPrefs,
      manualFontOverride: persistPrefs ? isFontSizeManual : fontSize !== 'normal',
    });
  };

  const handleResetDisplayStyle = () => {
    const persistPrefs = !isDemoModeRef.current;
    const resetStyle = persistPrefs ? resetDisplayStylePreference() : DEFAULT_DISPLAY_STYLE;
    setDisplayStyle(resetStyle);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, resetStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: persistPrefs ? isFontSizeManual : fontSize !== 'normal',
    });
  };

  const handleSelectCashierLayout = async (cashierLayout: CashierLayout) => {
    if (!isLoaded) return;
    setSettings((prev) => ({...prev, cashierLayout}));
    const updated = await saveStoreSettings({cashierLayout});
    setSettings(updated);
  };

  const handleSelectLayoutMode = (mode: LayoutModePreference) => {
    const next = isDemoModeRef.current ? mode : saveLayoutModePreference(mode);
    setLayoutMode(next);
  };

  const handleRestoreComplete = (restoredSettings: StoreSettings) => {
    const persistPrefs = !isDemoModeRef.current;
    setSettings(restoredSettings);
    applyDisplayPreferencesToDocument(restoredSettings.themeId, colorMode, fontSize, displayStyle, {
      persistLastTheme: persistPrefs,
      manualFontOverride: persistPrefs ? isFontSizeManual : fontSize !== 'normal',
    });
  };

  const resolveRefreshCatalogConfirm = useCallback((confirmed: boolean) => {
    const current = refreshCatalogConfirmRef.current;
    refreshCatalogConfirmRef.current = null;
    setRefreshCatalogConfirm(null);
    current?.resolve(confirmed);
  }, []);

  const handleProceedRefreshCatalogConfirm = useCallback(() => {
    const current = refreshCatalogConfirmRef.current;
    if (!current) return;
    if (
      current.step === 'summary' &&
      current.cloudCount === 0 &&
      current.localCount > 0
    ) {
      const nextStepState = {
        ...current,
        step: 'confirm_empty_cloud' as const,
      };
      refreshCatalogConfirmRef.current = nextStepState;
      setRefreshCatalogConfirm(nextStepState);
      return;
    }
    resolveRefreshCatalogConfirm(true);
  }, [resolveRefreshCatalogConfirm]);

  const handleRefreshCatalog = useCallback(async (autoReason?: 'missing_cursor' | 'stale_cursor') => {
    const user = auth.currentUser;
    if (!user || isSwitchingAccountRef.current || isRefreshingCatalogRef.current) return;

    if (hasActiveTransactionRef.current) {
      if (autoReason) {
        autoCatalogRefreshReasonRef.current = autoReason;
      }
      pendingCatalogRefreshRef.current = true;
      setPendingCatalogRefresh(true);
      setCatalogRefreshStatus({
        type: 'info',
        text: 'Keranjang kasir masih berisi. Penyegaran katalog ditunda sampai transaksi selesai.',
      });
      return;
    }

    pendingCatalogRefreshRef.current = false;
    setPendingCatalogRefresh(false);
    isRefreshingCatalogRef.current = true;
    setIsRefreshingCatalog(true);
    setCatalogRefreshStatus(
      autoReason === 'missing_cursor'
        ? {
            type: 'info',
            text: 'Menyiapkan penanda sinkronisasi produk berbasis waktu server (migrasi sekali jalan).',
          }
        : autoReason === 'stale_cursor'
          ? {
              type: 'info',
              text: 'Perangkat ini belum menarik perubahan produk lebih dari 60 hari. Menjalankan penyegaran katalog lengkap.',
            }
          : null,
    );

    try {
      const result = await refreshCatalogFromCloud({
        confirmReplace: ({localCount, cloudCount}) =>
          new Promise<boolean>((resolve) => {
            const nextState = {
              localCount,
              cloudCount,
              step: 'summary' as const,
              resolve,
            };
            refreshCatalogConfirmRef.current = nextState;
            setRefreshCatalogConfirm(nextState);
          }),
      });
      if (result.incompleteCloudRead) {
        const warningText =
          result.warningMessage ||
          'Peringatan: pembacaan produk dari cloud mencapai batas halaman maksimum sehingga hasilnya mungkin tidak lengkap. Katalog lokal tidak diubah dan tidak ada produk lokal yang dihapus.';
        setCloudProductLimitWarning(warningText);
        setCatalogRefreshStatus({
          type: 'info',
          text: warningText,
        });
        setTodayFirestoreReads(getTodayEstimatedFirestoreReads(user.uid).reads);
        return;
      }
      if (result.cancelled) {
        if (autoReason) {
          autoCatalogRefreshDeclinedKeyRef.current = `${user.uid}:${autoReason}`;
        }
        setCatalogRefreshStatus({
          type: 'info',
          text: 'Penyegaran katalog dibatalkan. Katalog produk lokal tidak diubah.',
        });
        setTodayFirestoreReads(getTodayEstimatedFirestoreReads(user.uid).reads);
        return;
      }
      autoCatalogRefreshDeclinedKeyRef.current = null;
      autoCatalogRefreshReasonRef.current = null;
      setCloudProductLimitWarning(null);
      setLegacyProductsCount(0);
      setHasPendingCloud(hasPendingCloudChanges(user.uid));
      setDataRefreshNonce((prev) => prev + 1);
      if (!hasActiveTransactionRef.current) {
        setCloudSyncRevision((prev) => prev + 1);
      }
      const discardedEdits = result.discardedLocalEdits ?? [];
      if (discardedEdits.length > 0) {
        const uniqueNames = Array.from(
          new Set(discardedEdits.map((item) => item.nama.trim()).filter(Boolean)),
        );
        setTombstoneNotice(
          uniqueNames.length === 1
            ? `Perubahan lokal untuk produk ${uniqueNames[0]} dibuang karena produk sudah dihapus oleh Owner.`
            : `Perubahan lokal untuk ${uniqueNames.length} produk (${uniqueNames.slice(0, 3).join(', ')}) dibuang karena produk sudah dihapus oleh Owner.`,
        );
      }
      const discardedSuffix =
        discardedEdits.length > 0
          ? ` ${discardedEdits.length} perubahan lokal dibuang karena produk sudah dihapus oleh Owner.`
          : '';
      setCatalogRefreshStatus({
        type: 'ok',
        text: `Katalog disegarkan: ${result.beforeCount} → ${result.afterCount} produk.${discardedSuffix}`,
      });
      setTodayFirestoreReads(getTodayEstimatedFirestoreReads(user.uid).reads);
      void refreshCounts();
    } catch (error) {
      setHasPendingCloud(hasPendingCloudChanges(user.uid));
      const msg =
        error instanceof Error && error.message
          ? error.message
          : getUserFriendlyErrorMessage(error);
      setCatalogRefreshStatus({
        type: 'error',
        text: msg || 'Gagal menyegarkan katalog produk.',
      });
    } finally {
      isRefreshingCatalogRef.current = false;
      setIsRefreshingCatalog(false);
    }
  }, [refreshCounts]);

  useEffect(() => {
    if (autoCatalogRefreshNonce === 0) return;
    const reason = autoCatalogRefreshReasonRef.current;
    if (!reason) return;
    if (hasActiveTransactionRef.current) return;
    void handleRefreshCatalog(reason);
  }, [autoCatalogRefreshNonce, handleRefreshCatalog]);

  const handleCartProductIdsChange = useCallback((ids: string[]) => {
    activeCartProductIdsRef.current = new Set(ids);
  }, []);

  const handleTransactionStateChange = useCallback(
    (active: boolean) => {
      hasActiveTransactionRef.current = active;
      setHasActiveTransaction(active);
      if (!active && pendingDeletedProductsRef.current.length > 0) {
        const idsToDelete = pendingDeletedProductsRef.current.map((item) => item.id);
        pendingDeletedProductsRef.current = [];
        setDeletedInCartWarnings([]);
        void deleteLocalProductsByIds(idsToDelete)
          .then(() => {
            setDataRefreshNonce((prev) => prev + 1);
            if (!hasActiveTransactionRef.current) {
              setCloudSyncRevision((prev) => prev + 1);
            }
            void refreshCounts();
          })
          .catch(() => {
            // abaikan; sinkron berikutnya akan mencoba menghapus ulang
          });
      }
      if (!active && pendingStaffEvictionRef.current) {
        const msg = pendingStaffEvictionRef.current;
        pendingStaffEvictionRef.current = null;
        evictStaffToLogin(msg);
        return;
      }
      if (!active && pendingCatalogRefreshRef.current) {
        pendingCatalogRefreshRef.current = false;
        setPendingCatalogRefresh(false);
        void handleRefreshCatalog(autoCatalogRefreshReasonRef.current ?? undefined);
      }
    },
    [evictStaffToLogin, handleRefreshCatalog, refreshCounts],
  );

  const handleCartSummaryChange = useCallback(
    (summary: {itemCount: number; grandTotal: number}) => {
      setKasirCartSummary((prev) =>
        prev.itemCount === summary.itemCount && prev.grandTotal === summary.grandTotal
          ? prev
          : summary,
      );
    },
    [],
  );

  const handleGoogleSignIn = async (fromBrowserGate = false) => {
    setCloudSyncStatus(null);
    setBrowserAccessNotice(null);
    setPwaLoginNotice(null);
    const previousStoredUid =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('kasir_esefha_active_uid')
        : null;
    isSwitchingAccountRef.current = true;
    try {
      const signedUser = await signInWithGoogle();
      if (signedUser) {
        hasRunInitialSyncForUidRef.current = null;
        if (!previousStoredUid || previousStoredUid === 'demo') {
          try {
            const demoSummary = await getDemoMigrationSummary();
            if (
              demoSummary.productCount > 0 ||
              demoSummary.transactionCount > 0 ||
              demoSummary.supplierCount > 0 ||
              demoSummary.hasConfiguredProfile
            ) {
              setMigrateModal({
                isOpen: true,
                user: signedUser,
                demoSnapshot: demoSummary.snapshot,
                fromBrowserGate,
              });
              return;
            }
          } catch {
            // ignore demo read error
          }
        }
        await finalizeOwnerSession(signedUser, !fromBrowserGate, fromBrowserGate);
      }
    } catch (error) {
      const msg = getUserFriendlyErrorMessage(error);
      if (msg) {
        if (fromBrowserGate) {
          setBrowserAccessNotice(msg);
        } else if (!isSessionEntered && isStandaloneMode) {
          setPwaLoginNotice(msg);
        } else {
          setCloudSyncStatus({type: 'error', text: msg});
        }
      }
    } finally {
      isSwitchingAccountRef.current = false;
    }
  };

  const performGoogleSignOut = async () => {
    resolveRefreshCatalogConfirm(false);
    setCloudProductLimitWarning(null);
    setCloudSyncStatus(null);
    setBrowserAccessNotice(null);
    setShowSignOutPendingModal(false);
    isSwitchingAccountRef.current = true;
    explicitSignOutRef.current = true;
    try {
      const prevUid = firebaseUser?.uid;
      await signOutFromFirebase();
      hasRunInitialSyncForUidRef.current = null;
      if (prevUid) {
        setCashierDeviceMode(prevUid, false);
        clearRegularBindingCache(prevUid);
      }
      setIsCashierDeviceMode(false);
      setDeviceConflict(null);
      setDeviceTransferError(null);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('kasir_esefha_has_logged_in');
        window.localStorage.removeItem('kasir_esefha_active_uid');
        window.localStorage.removeItem(SESSION_ENTERED_KEY);
      }
      clearCloudLocalState();
      setHasPendingCloud(false);
      setLastCloudSyncAt(null);
      clearCachedLoginBranding();
      setCachedBranding(loadCachedLoginBranding());
      clearActiveCashierSession();
      resetDemoMemoryDb();
      resetDemoReceiptSettings();
      setColorMode(DEFAULT_COLOR_MODE);
      setFontSize('normal');
      setIsFontSizeManual(false);
      setDisplayStyle(DEFAULT_DISPLAY_STYLE);
      setActiveCashier({...DEFAULT_CASHIER_SESSION, role: 'demo', staffName: 'Demo'});
      setFirebaseUser(null);
      setIsAdminUser(false);
      setStaffList([]);
      setTrialStatus(getTrialStatus());
      await reloadLocalDataForActiveUid(null);
      setActiveTab('beranda');
      if (isStandaloneMode) {
        setSessionEnteredPersisted(false);
      }
      setCloudSyncStatus({
        type: 'ok',
        text: 'Berhasil keluar dari akun Google. Data lokal tetap tersimpan di perangkat.',
      });
    } catch (error) {
      const msg = getUserFriendlyErrorMessage(error);
      if (msg) {
        setCloudSyncStatus({type: 'error', text: msg});
      }
    } finally {
      explicitSignOutRef.current = false;
      isSwitchingAccountRef.current = false;
    }
  };

  const handleGoogleSignOut = async (forceSignOut = false) => {
    const activeUid = firebaseUser?.uid ?? null;
    const shouldCheckCloudPending =
      !forceSignOut &&
      Boolean(activeUid) &&
      (getTrialStatus().hasCloudAccess || isAdminUser) &&
      hasPendingCloudChanges(activeUid);

    if (shouldCheckCloudPending) {
      if (navigator.onLine) {
        setIsFlushingBeforeSignOut(true);
        try {
          await flushPendingCloudChanges();
        } catch {
          // handle below if changes still pending
        } finally {
          setIsFlushingBeforeSignOut(false);
        }
      }
      const stillPending = hasPendingCloudChanges(activeUid);
      setHasPendingCloud(stillPending);
      if (stillPending) {
        setShowSignOutPendingModal(true);
        return;
      }
    }

    await performGoogleSignOut();
  };

  const handleContinueAsOwner = () => {
    if (deviceConflict) return;
    const ownerUidValue = firebaseUser?.uid ?? null;
    const nextCashier: ActiveCashierSession = {
      role: 'owner',
      staffId: null,
      staffName: 'Owner',
      username: null,
      ownerUid: ownerUidValue,
    };
    setActiveCashier(nextCashier);
    saveActiveCashierSession(nextCashier);
    setHasPendingCloud(hasPendingCloudChanges(ownerUidValue));
    setSessionEnteredPersisted(true);
    setActiveTab('beranda');
    if (
      ownerUidValue &&
      firebaseUser?.emailVerified &&
      navigator.onLine &&
      (trialStatus.hasCloudAccess || isAdminUser) &&
      isOwnerSecurityDirty(ownerUidValue)
    ) {
      void handleSyncOwnerSecurity();
    }
  };

  const handleStaffAuthenticated = (session: ActiveCashierSession) => {
    setActiveCashier(session);
    saveActiveCashierSession(session);
    setSessionEnteredPersisted(true);
    setActiveTab('kasir');
  };

  const handleEnterDemoMode = () => {
    // Jika sebelumnya berada di Paket Gratis, lepaskan pointer active_uid saja
    // agar database lokal free_local tetap aman dan tidak tersentuh Mode Demo.
    if (typeof window !== 'undefined') {
      try {
        if (window.localStorage.getItem('kasir_esefha_active_uid') === FREE_LOCAL_UID) {
          window.localStorage.removeItem('kasir_esefha_active_uid');
        }
        window.localStorage.removeItem(SESSION_ENTERED_KEY);
      } catch {
        // ignore storage errors
      }
    }
    deleteLegacyDemoIndexedDb();
    resetDemoMemoryDb();
    resetDemoReceiptSettings();
    const freshSettings = {...DEFAULT_STORE_SETTINGS};
    setSettings(freshSettings);
    setDataCounts({productCount: 0, transactionCount: 0});
    setColorMode(DEFAULT_COLOR_MODE);
    setFontSize('normal');
    setIsFontSizeManual(false);
    setDisplayStyle(DEFAULT_DISPLAY_STYLE);
    applyDisplayPreferencesToDocument(
      freshSettings.themeId,
      DEFAULT_COLOR_MODE,
      'normal',
      DEFAULT_DISPLAY_STYLE,
      {persistLastTheme: false, manualFontOverride: false},
    );
    const nextCashier: ActiveCashierSession = {
      role: 'demo',
      staffId: null,
      staffName: 'Demo',
      username: null,
      ownerUid: null,
    };
    setActiveCashier(nextCashier);
    // Mode Demo bersifat sementara di memori saja (tidak disimpan di localStorage)
    setIsSessionEntered(true);
    setActiveTab('beranda');
  };

  const handleEnterFreeMode = () => {
    // Paket Gratis strictly hanya boleh diaktifkan di PWA standalone HP & Tablet
    if (!detectStandaloneMode() || isDesktopPlatform()) {
      setPwaLoginNotice(
        'Paket Gratis hanya dapat diakses melalui aplikasi PWA di HP & Tablet.',
      );
      return;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('kasir_esefha_active_uid', FREE_LOCAL_UID);
      } catch {
        // ignore storage errors
      }
    }
    void requestPersistentStorage();
    const nextCashier: ActiveCashierSession = {
      role: 'owner',
      staffId: null,
      staffName: 'Owner',
      username: null,
      ownerUid: null,
    };
    setActiveCashier(nextCashier);
    saveActiveCashierSession(nextCashier);
    setSessionEnteredPersisted(true);
    setActiveTab('beranda');
    void reloadLocalDataForActiveUid(FREE_LOCAL_UID);
  };

  const handleSwitchCashier = () => {
    setPwaLoginNotice(null);
    setActiveTab('beranda');
    if (isDemoModeRef.current) {
      resetDemoMemoryDb();
      resetDemoReceiptSettings();
      setSettings({...DEFAULT_STORE_SETTINGS});
      setDataCounts({productCount: 0, transactionCount: 0});
    }
    setSessionEnteredPersisted(false);
  };

  const handleToggleCashierDeviceMode = (enabled: boolean) => {
    const uid = firebaseUser?.uid || cachedBranding.ownerUid;
    setCashierDeviceMode(uid, enabled);
    setIsCashierDeviceMode(enabled);
  };

  useEffect(() => {
    const uid = firebaseUser?.uid || cachedBranding.ownerUid;
    setIsCashierDeviceMode(isCashierDeviceModeEnabled(uid));
  }, [firebaseUser?.uid, cachedBranding.ownerUid]);

  const handleOnboardingSkip = () => {
    const activeUid = firebaseUser?.uid || auth.currentUser?.uid || loadedProfileUidRef.current;
    markOnboardingDone(activeUid);
    void requestPersistentStorage();
    setShowOnboarding(false);
  };

  const handleOnboardingAddFirstProduct = () => {
    const activeUid = firebaseUser?.uid || auth.currentUser?.uid || loadedProfileUidRef.current;
    markOnboardingDone(activeUid);
    void requestPersistentStorage();
    setShowOnboarding(false);
    setActiveTab('produk');
    setOpenAddProductNonce((prev) => prev + 1);
  };

  useEffect(() => {
    return () => {
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
    };
  }, []);

  const isMainAppActive = isLoaded && !isAdminRoute && Boolean(firebaseUser);

  const handleRootBackPress = useCallback((): 'stay' | 'exit' => {
    const now = Date.now();
    if (now - lastRootBackAtRef.current <= 2000) {
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
        exitHintTimerRef.current = null;
      }
      setExitHintVisible(false);
      return 'exit';
    }

    lastRootBackAtRef.current = now;
    setExitHintVisible(true);
    if (exitHintTimerRef.current !== null) {
      window.clearTimeout(exitHintTimerRef.current);
    }
    exitHintTimerRef.current = window.setTimeout(() => {
      setExitHintVisible(false);
      exitHintTimerRef.current = null;
    }, 2000);
    return 'stay';
  }, []);

  useBackHandler(isMainAppActive && activeTab !== 'kasir', () => setActiveTab('kasir'));
  useBackHandler(isMainAppActive && showOnboarding, handleOnboardingSkip);
  useBackHandler(isMainAppActive && isHelpOpen, () => setIsHelpOpen(false));
  useBackHandler(isMainAppActive && isRatingDialogOpen, () => setIsRatingDialogOpen(false));
  useMobileBackGuard({
    enabled: isMainAppActive,
    onRootBack: handleRootBackPress,
  });

  const handleQuickBackup = async () => {
    if (isQuickBackingUp) return;
    setIsQuickBackingUp(true);
    try {
      const snapshot = await exportAllDataSnapshot();
      const payload = await buildSignedBackupPayload(
        snapshot,
        undefined,
        undefined,
        firebaseUser ? {uid: firebaseUser.uid, email: firebaseUser.email} : null,
      );
      const filename = createBackupFilename(snapshot.settings.namaUsaha, 'backup');
      downloadBackupFile(payload, filename);
      recordBackupCompleted();
      setBackupReminder({shouldRemind: false, daysSinceBackup: 0, hasNeverBackedUp: false});
    } catch {
      setActiveTab('pengaturan');
    } finally {
      setIsQuickBackingUp(false);
    }
  };

  const handleSnoozeBackupReminder = () => {
    snoozeBackupReminder(24);
    setBackupReminder((prev) => ({...prev, shouldRemind: false}));
  };

  const handleBackupCompleted = useCallback(() => {
    setBackupReminder({shouldRemind: false, daysSinceBackup: 0, hasNeverBackedUp: false});
  }, []);

  const isStaffSession = activeCashier.role === 'staff';
  const canAccessInsight =
    Boolean(firebaseUser) && trialStatus.accountTier === 'bisnis' && !isStaffSession;
  const visibleNavItems = NAV_ITEMS;

  const activeNav =
    activeTab === 'monitoring'
      ? {key: 'monitoring' as const, label: 'Monitoring'}
      : (visibleNavItems.find((item) => item.key === activeTab) ??
        visibleNavItems.find((item) => item.key === 'kasir') ??
        visibleNavItems[0]);
  const hasRememberedGoogleSession = hasPreviousGoogleLogin();
  const isFreeMode =
    Boolean(firebaseUser) && !trialStatus.hasCloudAccess && !isAdminUser;
  const sayangDataNudge = (() => {
    void sayangDataNonce;
    const creationTimeMs = firebaseUser?.metadata?.creationTime
      ? Date.parse(firebaseUser.metadata.creationTime)
      : null;
    return getSayangDataNudgeState({
      isFreeMode,
      isStaffSession,
      transactionCount: dataCounts.transactionCount,
      firstLoginAtMs:
        creationTimeMs && Number.isFinite(creationTimeMs) ? creationTimeMs : null,
    });
  })();
  const showSayangDataCard =
    sayangDataNudge.shouldShow &&
    !hasActiveTransaction &&
    !showOnboarding &&
    !isStaffSession;
  const isDemoMode = false;
  isDemoModeRef.current = false;
  setReceiptWatermarkLocked(!trialStatus.hasCloudAccess && !isAdminUser);
  const isDesktopView = resolveIsDesktopView(layoutMode);
  const containerWidthClass = isDesktopView
    ? 'max-w-[1280px]'
    : activeTab === 'kasir'
      ? 'max-w-6xl min-[1024px]:max-w-[1380px]'
      : activeTab === 'beranda' ||
          activeTab === 'laporan' ||
          activeTab === 'monitoring'
        ? 'max-w-6xl'
        : 'max-w-4xl';
  const canAccessBusinessMonitoring =
    Boolean(firebaseUser) && (trialStatus.hasFullAccess || isAdminUser) && !isStaffSession;
  const canManageRegularStaff =
    Boolean(firebaseUser) &&
    trialStatus.isRegularActive &&
    !trialStatus.hasFullAccess &&
    !isAdminUser &&
    !isStaffSession;
  const hasCustomHeaderBanner =
    (trialStatus.hasFullAccess || isAdminUser) && Boolean(settings.headerBannerDataUrl);
  const currentAccountTier: AccountTier = trialStatus.isBusinessActive
    ? 'bisnis'
    : trialStatus.isRegularActive
      ? 'reguler'
      : 'gratis';
  const currentPaketLabel =
    trialStatus.isDeveloper || isAdminUser
      ? 'Developer'
      : currentAccountTier === 'bisnis'
        ? 'Akun Bisnis'
        : currentAccountTier === 'reguler'
          ? 'Akun Reguler'
          : 'Akun Gratis';
  const firstLoginAtMs = (() => {
    const raw = firebaseUser?.metadata?.creationTime;
    if (!raw) return null;
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : null;
  })();
  const showRatingPrompt =
    ratingPromptRevision >= 0 &&
    shouldShowBerandaRatingPrompt({
      uid: firebaseUser?.uid ?? null,
      isStaffSession,
      isOnline,
      hasActiveTransaction,
      showOnboarding,
      transactionCount: dataCounts.transactionCount,
      firstLoginAtMs,
    });
  const hasBlockingOverlay =
    showOnboarding ||
    isHelpOpen ||
    isRatingDialogOpen ||
    Boolean(deviceConflict) ||
    demoModal.isOpen ||
    migrateModal.isOpen ||
    showSignOutPendingModal ||
    Boolean(refreshCatalogConfirm) ||
    hasDomOverlayOpen;
  const isFloatingKasirVisible =
    isLoaded &&
    activeTab !== 'kasir' &&
    !(isDesktopView && activeTab === 'beranda') &&
    !hasBlockingOverlay &&
    !isFormInputFocused;

  if (isAdminRoute) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        <Suspense fallback={<LazyPageFallback />}>
          <AdminPage onBack={navigateFromAdmin} />
        </Suspense>
      </div>
    );
  }

  // Tunggu Firebase Auth memulihkan sesi (baik di browser maupun PWA standalone)
  // agar banner "Mode Demo" atau tombol demo tidak sempat berkedip saat refresh.
  if (!authReady && hasRememberedGoogleSession) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col items-center justify-center bg-canvas text-ink p-4">
        <BrandLogo className="h-12 w-auto object-contain mb-3" />
        <p className="text-sm font-medium text-muted">Memulihkan sesi...</p>
      </div>
    );
  }

  // Portal Akun Web: semua akun tetap bisa login di browser / desktop PWA.
  // Selain Akun Bisnis aktif (atau Admin), tampilkan halaman sambutan & panduan aplikasi HP/Tablet
  // tanpa memaksa logout dan tanpa menyinkronkan data kasir ke desktop/browser.
  const isBusinessOrAdminSession =
    trialStatus.hasFullAccess || isAdminUser || trialStatus.isBusinessActive;
  const shouldShowWebAccountPortal =
    Boolean(firebaseUser) &&
    !isBusinessOrAdminSession &&
    (!isStandaloneMode || isDesktopPlatform());

  if (shouldShowWebAccountPortal && firebaseUser) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        {needRefresh && (
          <div className="fixed top-[calc(env(safe-area-inset-top,0px)+16px)] right-4 left-4 sm:left-auto sm:max-w-md z-50">
            <PwaUpdateBanner
              hasActiveTransaction={false}
              isUpdating={isUpdating}
              onApplyUpdate={() => void applyUpdate(false)}
              className="shadow-xl"
            />
          </div>
        )}
        <WebAccountPortalPage
          userEmail={firebaseUser.email}
          userUid={firebaseUser.uid}
          storeName={settings.namaUsaha}
          trialStatus={trialStatus}
          isSigningOut={isSyncingCloud}
          onSignOut={() => void handleGoogleSignOut(true)}
        />
      </div>
    );
  }

  // Gate 1: Semua browser (Windows, Android, iOS non-standalone) menampilkan Landing Page
  // kecuali akun Google terverifikasi dengan Akun Bisnis aktif (atau Admin).
  const canUseBrowserWeb = Boolean(firebaseUser) && isBusinessOrAdminSession;
  if (!isStandaloneMode && !canUseBrowserWeb) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        {needRefresh && (
          <div className="fixed top-[calc(env(safe-area-inset-top,0px)+16px)] right-4 left-4 sm:left-auto sm:max-w-md z-50">
            <PwaUpdateBanner
              hasActiveTransaction={false}
              isUpdating={isUpdating}
              onApplyUpdate={() => void applyUpdate(false)}
              className="shadow-xl"
            />
          </div>
        )}
        <PwaLandingGate
          onOwnerGoogleSignIn={() => void handleGoogleSignIn(true)}
          isSigningIn={isSyncingCloud}
          accessNotice={browserAccessNotice}
          onDismissNotice={() => setBrowserAccessNotice(null)}
        />
      </div>
    );
  }

  // Gate 2: PWA standalone (semua platform) menampilkan Login Page terstruktur terlebih dahulu
  if (isStandaloneMode && !isSessionEntered) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        {needRefresh && (
          <div className="fixed top-[calc(env(safe-area-inset-top,0px)+16px)] right-4 left-4 sm:left-auto sm:max-w-md z-50">
            <PwaUpdateBanner
              hasActiveTransaction={false}
              isUpdating={isUpdating}
              onApplyUpdate={() => void applyUpdate(false)}
              className="shadow-xl"
            />
          </div>
        )}
        <PwaLoginPage
          branding={cachedBranding}
          staffList={staffList}
          isSignedInOwner={Boolean(firebaseUser)}
          ownerUid={firebaseUser?.uid ?? cachedBranding.ownerUid}
          ownerEmail={firebaseUser?.email ?? null}
          isCashierDeviceMode={isCashierDeviceMode}
          isCloudSyncEnabled={trialStatus.hasCloudAccess || isAdminUser}
          isSubscriptionInactive={Boolean(trialStatus.expiredFromTier)}
          securityRevision={ownerSecurityRevision}
          onSyncOwnerSecurity={handleSyncOwnerSecurity}
          onReauthenticateOwner={reauthenticateOwnerWithGooglePassword}
          onRefreshStaffCache={
            trialStatus.hasCloudAccess ? handleRefreshStaffCache : undefined
          }
          isSigningIn={isSyncingCloud}
          statusMessage={pwaLoginNotice}
          onOwnerGoogleSignIn={() => void handleGoogleSignIn(false)}
          onOwnerSignOut={() => void handleGoogleSignOut()}
          onContinueAsOwner={handleContinueAsOwner}
          onStaffAuthenticated={handleStaffAuthenticated}
        />
        <DeviceBindingModal
          conflict={deviceConflict}
          isTransferring={isTransferringDevice}
          errorMessage={deviceTransferError}
          onTransferToThisDevice={(slot) => void handleTransferRegularDevice(slot)}
          onSignOut={() => void handleGoogleSignOut(true)}
        />
      </div>
    );
  }

  const effectiveFontSize = isFontSizeManual
    ? fontSize
    : displayStyle === 'besar'
      ? 'besar'
      : 'normal';

  return (
    <div className="font-kasir min-h-dvh flex flex-col min-[1024px]:flex-row bg-canvas text-ink">
      <aside
        aria-label={`Menu utama (${activeNav.label})`}
        className={`hidden min-[1024px]:flex flex-col shrink-0 sticky top-0 h-dvh bg-tabbar border-r border-line z-40 transition-colors duration-150 ${
          isSidebarCollapsed ? 'w-[76px]' : 'w-[240px]'
        }`}
      >
        <div
          className={`h-[84px] border-b border-line/60 flex items-center shrink-0 ${
            isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5 gap-2.5'
          }`}
        >
          {isSidebarCollapsed ? (
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 font-extrabold text-xl select-none"
              style={getEsefhaIconChipStyle('beranda')}
              aria-hidden="true"
            >
              M
            </div>
          ) : (
            <BrandLogo className="h-12 w-auto object-contain object-left" />
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1" aria-label="Navigasi samping">
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.key;
            const isKasir = item.key === 'kasir';
            const roleVars = ICON_TONE_CSS_VARS[ESEFHA_ICON_ROLE_MAP[item.iconName]];

            const buttonStyleClass = isActive
              ? isKasir
                ? 'bg-accent text-accent-fg font-bold shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-accent)_55%,transparent)]'
                : 'font-bold'
              : 'text-muted hover:text-ink hover:bg-surface-subtle font-semibold';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={isSidebarCollapsed ? item.label : undefined}
                title={isSidebarCollapsed ? item.label : undefined}
                style={
                  isActive && !isKasir
                    ? {backgroundColor: roleVars.bg, color: roleVars.fg}
                    : undefined
                }
                className={`w-full ui-btn min-h-[42px] rounded-xl flex items-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  isSidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3 text-left'
                } ${buttonStyleClass}`}
              >
                <EsefhaIcon
                  name={item.iconName}
                  variant={isActive ? 'active' : 'inactive'}
                  size={20}
                  colorMode={isActive && isKasir ? 'inherit' : 'semantic'}
                  className="w-5 h-5 shrink-0"
                  aria-hidden={true}
                />
                {!isSidebarCollapsed && (
                  <span className="text-sm leading-none whitespace-nowrap truncate">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-2 border-t border-line/60 shrink-0 space-y-1">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-expanded={!isSidebarCollapsed}
            aria-label={isSidebarCollapsed ? 'Luaskan menu samping' : 'Ciutkan menu samping'}
            title={isSidebarCollapsed ? 'Luaskan menu samping' : 'Ciutkan menu samping'}
            className={`w-full min-h-[40px] rounded-xl flex items-center text-muted hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              isSidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3 text-left'
            }`}
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold whitespace-nowrap truncate">
                  Ciutkan Menu
                </span>
              </>
            )}
          </button>
          {!isSidebarCollapsed && (
            <p className="px-3 pb-0.5 text-xs text-muted truncate">
              MejaNota &middot; Esefha Labs
            </p>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
      {activeTab !== 'beranda' && (
      <header
        className={`relative border-b transition-colors duration-150 overflow-hidden ${
          hasCustomHeaderBanner
            ? 'border-black/20 text-white bg-neutral-900'
            : 'bg-header text-header-fg border-header-line/70'
        }`}
      >
        {hasCustomHeaderBanner && settings.headerBannerDataUrl && (
          <>
            <img
              src={settings.headerBannerDataUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/45 to-black/65 pointer-events-none"
            />
          </>
        )}

        <div
          className={`relative z-10 ${containerWidthClass} mx-auto px-2.5 sm:px-4 h-[82px] sm:h-[84px] flex items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-[72px] h-[72px] rounded-2xl flex items-center justify-center overflow-hidden shrink-0 ${
                settings.logoDataUrl
                  ? 'bg-surface p-0.5'
                  : hasCustomHeaderBanner
                    ? 'bg-white/15 text-white'
                    : 'bg-surface-subtle'
              }`}
              style={
                !settings.logoDataUrl && !hasCustomHeaderBanner
                  ? getIconFgStyle('azure')
                  : undefined
              }
            >
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt={settings.namaUsaha}
                  referrerPolicy="no-referrer"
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
            <div className="min-w-0 flex-1">
              <h1
                className={`text-base sm:text-lg font-bold tracking-tight truncate leading-tight ${
                  hasCustomHeaderBanner ? 'text-white' : 'text-header-fg'
                }`}
              >
                {settings.namaUsaha}
              </h1>
              {(firebaseUser || isFreeMode) && (
                <p
                  className={`text-xs font-medium truncate mt-0.5 ${
                    hasCustomHeaderBanner ? 'text-white/85' : 'text-muted'
                  }`}
                >
                  {isStaffSession
                    ? `Kasir: ${activeCashier.staffName}`
                    : trialStatus.isDeveloper || isAdminUser
                      ? 'Developer · Akses Penuh'
                      : trialStatus.isBusinessActive
                        ? 'Owner · Akun Bisnis'
                        : trialStatus.isRegularActive
                          ? 'Owner · Akun Reguler'
                          : 'Owner · Akun Gratis'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold whitespace-nowrap shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1.5"
              aria-label={isOnline ? 'Status koneksi online' : 'Status koneksi offline'}
            >
              {isOnline ? (
                <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasCustomHeaderBanner ? 'text-amber-200' : 'text-warn-fg'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span
                className={
                  hasCustomHeaderBanner
                    ? isOnline
                      ? 'text-white'
                      : 'text-amber-200'
                    : isOnline
                      ? 'text-header-fg'
                      : 'text-warn-fg'
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </span>

            {(canAccessBusinessMonitoring || canManageRegularStaff) && (
              <button
                type="button"
                onClick={() => handleOpenMonitoring('monitoring')}
                aria-label="Buka Dashboard Monitoring"
                className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'monitoring'
                    ? 'bg-accent text-accent-fg font-bold'
                    : hasCustomHeaderBanner
                      ? 'text-white/90 hover:bg-white/15'
                      : 'text-ink hover:bg-surface-subtle'
                }`}
              >
                <EsefhaIcon
                  name="monitoring"
                  variant={activeTab === 'monitoring' ? 'active' : 'inactive'}
                  size={16}
                  colorMode={
                    activeTab === 'monitoring' || hasCustomHeaderBanner
                      ? 'inherit'
                      : 'semantic'
                  }
                  className="w-4 h-4 shrink-0"
                  aria-hidden={true}
                />
                <span className="hidden md:inline">Monitoring</span>
              </button>
            )}

            {isStandaloneMode ? (
              <button
                type="button"
                onClick={handleSwitchCashier}
                aria-label="Ganti shift kasir"
                className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  hasCustomHeaderBanner
                    ? 'text-white/90 hover:bg-white/15'
                    : 'text-ink hover:bg-surface-subtle'
                }`}
              >
                <LogOut
                  className="w-4 h-4 shrink-0"
                  style={hasCustomHeaderBanner ? undefined : getIconFgStyle('indigo')}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">Ganti Shift</span>
              </button>
            ) : (
              firebaseUser && (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  aria-label="Keluar akun Google"
                  className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    hasCustomHeaderBanner
                      ? 'text-white/90 hover:bg-white/15'
                      : 'text-ink hover:text-danger-fg hover:bg-danger-bg/60'
                  }`}
                >
                  <LogOut
                    className="w-4 h-4 shrink-0"
                    style={hasCustomHeaderBanner ? undefined : getIconFgStyle('rose')}
                    aria-hidden="true"
                  />
                  <span className="hidden md:inline">Keluar</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              aria-label="Buka panduan bantuan"
              className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                hasCustomHeaderBanner
                  ? 'text-white/90 hover:bg-white/15'
                  : 'text-ink hover:bg-surface-subtle'
              }`}
            >
              <EsefhaIcon
                name="bantuan"
                variant="active"
                size={16}
                colorMode={hasCustomHeaderBanner ? 'inherit' : 'semantic'}
                className="w-4 h-4 shrink-0"
                aria-hidden={true}
              />
              <span className="hidden sm:inline">Bantuan</span>
            </button>
          </div>
        </div>
      </header>
      )}

      <main
        className={`flex-1 w-full ${containerWidthClass} mx-auto px-2.5 sm:px-4 ui-stack ${
          activeTab === 'kasir'
            ? 'pt-1.5 pb-20 min-[1024px]:pt-2.5 min-[1024px]:pb-4'
            : 'pt-2 pb-20 min-[1024px]:pt-3 min-[1024px]:pb-4'
        }`}
      >
        {needRefresh && (
          <PwaUpdateBanner
            hasActiveTransaction={hasActiveTransaction}
            isUpdating={isUpdating}
            onApplyUpdate={() => void applyUpdate(hasActiveTransaction)}
          />
        )}

        {!isOnline && (
          <p className="rounded-xl text-xs font-medium text-warn-fg bg-warn-bg px-3.5 py-2.5">
            Mode offline aktif. Semua transaksi tetap berjalan dan tersimpan di perangkatmu.
          </p>
        )}

        {showSayangDataCard && activeTab !== 'kasir' && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-accent-soft/45 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-surface text-accent flex items-center justify-center shrink-0 mt-0.5">
                <Cloud className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-ink">
                  Catatan usaha Anda makin rapi
                </p>
                <p className="text-xs text-ink/80 leading-relaxed">
                  {sayangDataNudge.triggerReason === 'transactions'
                    ? `Sudah ${sayangDataNudge.transactionCount.toLocaleString('id-ID')} transaksi tercatat di perangkat ini. Yuk biasakan backup manual berkala, atau aktifkan Cloud agar data otomatis tercadangkan.`
                    : `Sudah ${sayangDataNudge.daysActive.toLocaleString('id-ID')} hari menggunakan MejaNota di perangkat ini. Yuk biasakan backup manual berkala, atau aktifkan Cloud agar data otomatis tercadangkan.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
              <button
                type="button"
                onClick={() => void handleQuickBackup()}
                disabled={isQuickBackingUp}
                className="min-h-[40px] rounded-xl inline-flex items-center gap-1.5 bg-surface text-ink px-3 text-xs font-semibold hover:bg-surface-subtle transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isQuickBackingUp ? 'Menyiapkan...' : 'Backup Manual'}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenLicensePage}
                className="min-h-[40px] rounded-xl inline-flex items-center gap-1.5 bg-accent text-accent-fg px-3.5 text-xs font-bold hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Aktifkan Cloud</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  snoozeSayangDataNudge();
                  setSayangDataNonce((prev) => prev + 1);
                }}
                aria-label="Ingatkan nanti"
                className="min-h-[40px] px-2.5 rounded-xl text-muted hover:text-ink text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Nanti
              </button>
            </div>
          </div>
        )}

        {!showSayangDataCard &&
          activeTab !== 'kasir' &&
          backupReminder.shouldRemind &&
          !isDemoMode &&
          !hasActiveTransaction &&
          !showOnboarding &&
          !isStaffSession && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-warn-bg border border-warn-line px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-warn-fg">
                {backupReminder.hasNeverBackedUp
                  ? `Sudah ${backupReminder.daysSinceBackup} hari belum backup data`
                  : `Sudah ${backupReminder.daysSinceBackup} hari sejak backup terakhir`}
              </p>
              <p className="text-xs text-ink/80">
                Simpan salinan data usaha ke file JSON secara berkala agar catatan tetap aman.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleQuickBackup()}
                disabled={isQuickBackingUp}
                className="min-h-[40px] rounded-xl inline-flex items-center gap-1.5 bg-accent text-accent-fg px-3.5 py-1.5 text-xs font-bold hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isQuickBackingUp ? 'Menyiapkan...' : 'Backup Sekarang'}</span>
              </button>
              <button
                type="button"
                onClick={handleSnoozeBackupReminder}
                aria-label="Ingatkan nanti"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-ink hover:bg-surface/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {isFreeMode && !isStaffSession && activeTab !== 'kasir' && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs ${
              trialStatus.expiredFromTier
                ? 'bg-warn-bg border border-warn-line text-warn-fg'
                : 'bg-surface-subtle text-ink'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="font-bold text-xs shrink-0">
                {trialStatus.expiredFromTier ? 'Masa Aktif Habis' : 'Akun Gratis'}
              </span>
              <span className="opacity-55" aria-hidden="true">
                ·
              </span>
              <span className="leading-snug text-muted">
                {trialStatus.expiredFromTier
                  ? `Akun ${trialStatus.expiredFromTier === 'bisnis' ? 'Bisnis' : 'Reguler'} berakhir — aktif di Akun Gratis (1 HP · Anti-Macet).`
                  : 'Lokal di perangkat ini (lancar offline) · Struk memakai watermark MejaNota'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenLicensePage}
              className="font-semibold text-accent hover:underline cursor-pointer text-left sm:text-right whitespace-nowrap shrink-0"
            >
              {trialStatus.expiredFromTier ? 'Perpanjang Paket' : 'Lihat Paket Cloud'}
            </button>
          </div>
        )}

        {trialStatus.isWriteLocked && (
          <div
            role="alert"
            className="rounded-2xl bg-danger-bg border border-danger-line text-danger-fg px-4 py-3 text-sm font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {trialStatus.lockReason ??
                  'Fitur transaksi dan produk baru dikunci. Hubungkan internet atau buka halaman Lisensi.'}
              </span>
            </div>
            {trialStatus.isExpired && !trialStatus.isClockTampered && !trialStatus.isOfflineExpired && (
              <button
                type="button"
                onClick={handleOpenLicensePage}
                className="min-h-[44px] rounded-xl px-3.5 py-1.5 bg-surface text-danger-fg border border-danger-line text-xs font-bold hover:border-ink/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
              >
                Buka Halaman Lisensi
              </button>
            )}
          </div>
        )}

        {cloudProductLimitWarning && (
          <div
            role="alert"
            className="rounded-2xl bg-warn-bg border border-warn-line text-warn-fg px-4 py-3 text-xs sm:text-sm font-semibold flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-snug">{cloudProductLimitWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setCloudProductLimitWarning(null)}
              aria-label="Tutup peringatan"
              className="min-h-[36px] min-w-[36px] -mr-1 -my-1 rounded-xl flex items-center justify-center text-warn-fg/80 hover:text-warn-fg hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {tombstoneNotice && (
          <div
            role="status"
            className="rounded-2xl bg-warn-bg border border-warn-line text-warn-fg px-4 py-3 text-xs sm:text-sm font-semibold flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-snug">{tombstoneNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setTombstoneNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="min-h-[36px] min-w-[36px] -mr-1 -my-1 rounded-xl flex items-center justify-center text-warn-fg/80 hover:text-warn-fg hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!isLoaded ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
            <BrandLogo
              alt="Logo MejaNota"
              className="h-12 w-auto object-contain"
            />
            <p className="text-sm text-muted">Memuat data usaha...</p>
          </div>
        ) : (
        <>
          <div
            className={
              activeTab === 'kasir'
                ? 'flex-1 min-h-0 animate-module-transition'
                : 'hidden'
            }
            aria-hidden={activeTab !== 'kasir'}
          >
            <CashierPage
              key={`kasir-${loadedProfileUid ?? 'demo'}-${cloudSyncRevision}`}
              isActive={activeTab === 'kasir'}
              dataRefreshNonce={dataRefreshNonce}
              settings={settings}
              displayStyle={displayStyle}
              fontSize={effectiveFontSize}
              onGoToProducts={() => setActiveTab('produk')}
              onTransactionStateChange={handleTransactionStateChange}
              onCartSummaryChange={handleCartSummaryChange}
              onCartProductIdsChange={handleCartProductIdsChange}
              ownerDeletedWarnings={deletedInCartWarnings}
              isTrialExpired={trialStatus.isWriteLocked}
              isDemoMode={isDemoMode}
              transactionCount={dataCounts.transactionCount}
              onOpenDemoLimit={handleOpenDemoLimit}
              onOpenLicense={handleOpenLicensePage}
              activeCashier={activeCashier}
            />
          </div>

          {activeTab !== 'kasir' && (
          <div key={activeTab} className="flex-1 min-w-0 animate-module-transition">
            {activeTab === 'beranda' && (
              <BerandaPage
                key={`beranda-${cloudSyncRevision}`}
                settings={settings}
                displayStyle={displayStyle}
                fontSize={effectiveFontSize}
                activeCashier={activeCashier}
                isBusinessTier={canAccessInsight}
                hasCloudAccess={trialStatus.hasCloudAccess || isAdminUser}
                dataRefreshNonce={dataRefreshNonce}
                isStandaloneMode={isStandaloneMode}
                isOnline={isOnline}
                canAccessBusinessMonitoring={
                  canAccessBusinessMonitoring || canManageRegularStaff
                }
                onGoToKasir={() => setActiveTab('kasir')}
                onGoToProducts={() => setActiveTab('produk')}
                onOpenLicense={handleOpenLicensePage}
                onOpenHelp={() => setIsHelpOpen(true)}
                onSwitchCashier={isStandaloneMode ? handleSwitchCashier : undefined}
                onSignOut={firebaseUser ? () => void handleGoogleSignOut() : undefined}
                onOpenMonitoring={
                  canAccessBusinessMonitoring || canManageRegularStaff
                    ? () => handleOpenMonitoring('monitoring')
                    : undefined
                }
                onOpenAddProduct={() => {
                  setActiveTab('produk');
                  setOpenAddProductNonce((prev) => prev + 1);
                }}
                onOpenStockView={(view) => {
                  setStockViewRequest({
                    view,
                    nonce: Date.now(),
                    returnToBeranda: true,
                  });
                  setActiveTab('pengaturan');
                }}
                onOpenHistory={() => {
                  setLaporanSubTabRequest({tab: 'riwayat', nonce: Date.now()});
                  setActiveTab('laporan');
                }}
                onOpenInsightTeam={
                  canAccessInsight
                    ? () => {
                        const nonce = Date.now();
                        setInsightSubTabRequest({tab: 'tim', nonce});
                        setLaporanSubTabRequest({tab: 'insight', nonce});
                        setActiveTab('laporan');
                      }
                    : undefined
                }
                showRatingPrompt={showRatingPrompt}
                onOpenRating={() => setIsRatingDialogOpen(true)}
                onSnoozeRating={() => {
                  snoozeRatingPrompt(firebaseUser?.uid ?? null);
                  setRatingPromptRevision((prev) => prev + 1);
                }}
                onDismissRating={() => {
                  dismissRatingPromptPermanently(firebaseUser?.uid ?? null);
                  setRatingPromptRevision((prev) => prev + 1);
                }}
              />
            )}

            {activeTab === 'produk' && (
              <ProductsPage
                key={`produk-${cloudSyncRevision}`}
                displayStyle={displayStyle}
                fontSize={effectiveFontSize}
                isDesktopView={isDesktopView}
                activeCashier={activeCashier}
                initialOpenAddNonce={openAddProductNonce}
                onInitialAddHandled={() => setOpenAddProductNonce(0)}
                initialInStockOnlyNonce={openInStockProductsNonce}
                onInitialInStockHandled={() => setOpenInStockProductsNonce(0)}
                initialEditProductRequest={editProductRequest}
                onInitialEditHandled={() => setEditProductRequest(null)}
                isTrialExpired={trialStatus.isWriteLocked}
                isDemoMode={isDemoMode}
                onOpenDemoLimit={handleOpenDemoLimit}
                onOpenLicense={handleOpenLicensePage}
              />
            )}

            {activeTab === 'laporan' && (
              <Suspense fallback={<LazyPageFallback />}>
                <LaporanPage
                  key={`laporan-${cloudSyncRevision}`}
                  settings={settings}
                  displayStyle={displayStyle}
                  fontSize={effectiveFontSize}
                  isDesktopView={isDesktopView}
                  activeCashier={activeCashier}
                  isBusinessTier={canAccessInsight}
                  ownerUid={firebaseUser?.uid ?? null}
                  dataRefreshNonce={dataRefreshNonce}
                  subTabRequest={laporanSubTabRequest}
                  onConsumeSubTabRequest={() => setLaporanSubTabRequest(null)}
                  insightSubTabRequest={insightSubTabRequest}
                  onConsumeInsightSubTabRequest={() => setInsightSubTabRequest(null)}
                  onOpenProductsInStock={() => {
                    setOpenInStockProductsNonce((prev) => prev + 1);
                    setActiveTab('produk');
                  }}
                  onOpenRestock={() => {
                    setStockViewRequest({view: 'stock_in', nonce: Date.now()});
                    setActiveTab('pengaturan');
                  }}
                  onRestockProduct={(productId) => {
                    setStockViewRequest({
                      view: 'stock_in',
                      nonce: Date.now(),
                      prefillProductId: productId,
                    });
                    setActiveTab('pengaturan');
                  }}
                  onEditProductForDiscount={(productId) => {
                    setEditProductRequest({productId, nonce: Date.now()});
                    setActiveTab('produk');
                  }}
                  onLoadOlderTransactions={
                    trialStatus.hasCloudAccess && firebaseUser?.emailVerified && isOnline
                      ? handleLoadOlderTransactions
                      : undefined
                  }
                />
              </Suspense>
            )}

            {activeTab === 'monitoring' &&
              (canAccessBusinessMonitoring || canManageRegularStaff) &&
              firebaseUser && (
                <Suspense fallback={<LazyPageFallback />}>
                  <BusinessMonitoringPage
                    key={`monitoring-${cloudSyncRevision}`}
                    ownerUid={firebaseUser.uid}
                    namaUsaha={settings.namaUsaha}
                    isOnline={isOnline}
                    initialSection={canManageRegularStaff ? 'staff' : monitoringSection}
                    maxStaffCount={canManageRegularStaff ? 1 : 9}
                    staffOnlyMode={canManageRegularStaff}
                    onStaffListUpdated={setStaffList}
                    onSyncTransactions={() => void runCloudSync(true)}
                    isSyncingCloud={isSyncingCloud}
                  />
                </Suspense>
              )}

            {activeTab === 'pengaturan' && (
              <Suspense fallback={<LazyPageFallback />}>
                <SettingsPage
                  key={`pengaturan-${cloudSyncRevision}`}
                  settings={settings}
                  onSaveProfile={handleSaveProfile}
                  onSelectTheme={handleSelectTheme}
                  onSelectCashierLayout={handleSelectCashierLayout}
                  colorMode={colorMode}
                  onSelectColorMode={handleSelectColorMode}
                  fontSize={fontSize}
                  isFontSizeManual={isFontSizeManual}
                  onSelectFontSize={handleSelectFontSize}
                  onResetFontSizeOverride={handleResetFontSizeOverride}
                  displayStyle={displayStyle}
                  onSelectDisplayStyle={handleSelectDisplayStyle}
                  onResetDisplayStyle={handleResetDisplayStyle}
                  layoutMode={layoutMode}
                  onSelectLayoutMode={handleSelectLayoutMode}
                  onRestoreComplete={handleRestoreComplete}
                  onBackupCompleted={handleBackupCompleted}
                  onOpenHelp={() => setIsHelpOpen(true)}
                  firebaseUser={firebaseUser}
                  authReady={authReady}
                  isSyncingCloud={isSyncingCloud}
                  isSyncingDelta={isSyncingDelta}
                  lastCloudSyncAt={lastCloudSyncAt}
                  lastDeltaSyncAt={lastDeltaSyncAt}
                  todayFirestoreReads={todayFirestoreReads}
                  hasPendingCloud={hasPendingCloud}
                  cloudSyncStatus={cloudSyncStatus}
                  onGoogleSignIn={() => void handleGoogleSignIn(false)}
                  onGoogleSignOut={() => void handleGoogleSignOut()}
                  onSyncCloudNow={() => runCloudSync(true)}
                  onDeltaSyncNow={() =>
                    void runDeltaSync(true, {forceProfileAndStaffCheck: true, isManual: true})
                  }
                  onRefreshCatalog={() => void handleRefreshCatalog()}
                  isRefreshingCatalog={isRefreshingCatalog}
                  pendingCatalogRefresh={pendingCatalogRefresh}
                  catalogRefreshStatus={catalogRefreshStatus}
                  legacyProductsCount={legacyProductsCount}
                  hasActiveTransaction={hasActiveTransaction}
                  onOpenAdmin={navigateToAdmin}
                  openLicenseNonce={openLicenseNonce}
                  onConsumeLicenseNonce={() => setOpenLicenseNonce(0)}
                  focusLoginNonce={focusLoginNonce}
                  onConsumeFocusLoginNonce={() => setFocusLoginNonce(0)}
                  activeCashier={activeCashier}
                  onSwitchCashier={isStandaloneMode ? handleSwitchCashier : undefined}
                  onOpenMonitoring={
                    canAccessBusinessMonitoring || canManageRegularStaff
                      ? handleOpenMonitoring
                      : undefined
                  }
                  isCashierDeviceMode={isCashierDeviceMode}
                  onToggleCashierDeviceMode={handleToggleCashierDeviceMode}
                  isOwnerSecurityCloudEnabled={trialStatus.hasCloudAccess || isAdminUser}
                  ownerSecurityRevision={ownerSecurityRevision}
                  onSyncOwnerSecurity={handleSyncOwnerSecurity}
                  onRefreshEntitlement={handleRefreshEntitlement}
                  stockViewRequest={stockViewRequest}
                  onConsumeStockViewRequest={() => setStockViewRequest(null)}
                  onReturnToBeranda={() => setActiveTab('beranda')}
                />
              </Suspense>
            )}
          </div>
          )}
        </>
        )}
      </main>

      {showOnboarding && (
        <OnboardingModal
          settings={settings}
          isFreeTier={!trialStatus.hasCloudAccess && !isAdminUser}
          onSaveProfile={async (profile) => {
            await handleSaveProfile(profile);
            const activeUid = firebaseUser?.uid || auth.currentUser?.uid || loadedProfileUidRef.current;
            markOnboardingDone(activeUid);
          }}
          onSelectTheme={handleSelectTheme}
          onSkip={handleOnboardingSkip}
          onAddFirstProduct={handleOnboardingAddFirstProduct}
        />
      )}

      <FocusedStageDialog
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        zIndexClass="z-50"
        maxWidthClass="sm:max-w-3xl"
        ariaLabel="Pusat Bantuan"
      >
        <HelpPage
          onBack={() => setIsHelpOpen(false)}
          onRatingSubmitted={() => setRatingPromptRevision((prev) => prev + 1)}
          supportContext={{
            namaUsaha: settings.namaUsaha,
            userUid: firebaseUser?.uid ?? null,
            tier: currentAccountTier,
            paketLabel: currentPaketLabel,
            peran: isStaffSession ? 'Staff' : 'Owner',
            isOnline,
            lastSyncAt: lastDeltaSyncAt ?? lastCloudSyncAt,
          }}
        />
      </FocusedStageDialog>

      <CompactDialog
        isOpen={isRatingDialogOpen && Boolean(firebaseUser?.uid) && !isStaffSession}
        onClose={() => setIsRatingDialogOpen(false)}
        icon={<Star className="w-5 h-5" aria-hidden="true" />}
        title="Penilaian Aplikasi"
        subtitle="Pilih 1 sampai 5 bintang sesuai pengalaman Anda menggunakan MejaNota."
        maxWidthClass="max-w-md"
      >
        {firebaseUser?.uid && (
          <AppRatingForm
            hideHeader
            userUid={firebaseUser.uid}
            namaUsaha={settings.namaUsaha}
            tier={currentAccountTier}
            paketLabel={currentPaketLabel}
            isOnline={isOnline}
            lastSyncLabel={
              lastDeltaSyncAt ?? lastCloudSyncAt
                ? new Intl.DateTimeFormat('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date((lastDeltaSyncAt ?? lastCloudSyncAt) as number))
                : 'Belum ada'
            }
            onSubmitted={() => setRatingPromptRevision((prev) => prev + 1)}
            onClose={() => setIsRatingDialogOpen(false)}
          />
        )}
      </CompactDialog>

      <DeviceBindingModal
        conflict={deviceConflict}
        isTransferring={isTransferringDevice}
        errorMessage={deviceTransferError}
        onTransferToThisDevice={(slot) => void handleTransferRegularDevice(slot)}
        onSignOut={() => void handleGoogleSignOut(true)}
      />



      <MigrateDemoDataModal
        isOpen={migrateModal.isOpen}
        userEmail={migrateModal.user?.email || 'Akun Google'}
        onConfirmMigrate={() => void handleConfirmMigrateDemo()}
        onDiscardLocal={() => void handleDiscardLocalDemo()}
        onClose={() =>
          setMigrateModal({isOpen: false, user: null, demoSnapshot: null, fromBrowserGate: false})
        }
      />

      <CompactDialog
        isOpen={showSignOutPendingModal}
        onClose={() => setShowSignOutPendingModal(false)}
        busy={isFlushingBeforeSignOut}
        labelledBy="signout-pending-title"
        iconTone="warn"
        icon={<AlertTriangle className="w-5 h-5" />}
        title="Perubahan Belum Tersinkron"
        subtitle="Ada antrean data yang belum terkirim ke cloud"
      >
        <p className="text-sm text-muted leading-relaxed">
          Sebagian perubahan profil, gambar, atau data usaha di perangkat ini belum sempat terkirim ke server cloud. Perubahan tetap aman di perangkat ini dan akan dikirim saat Anda masuk lagi dengan akun yang sama.
        </p>

        <div className="space-y-2 pt-1">
          {isOnline && (
            <button
              type="button"
              disabled={isFlushingBeforeSignOut}
              onClick={() => {
                setShowSignOutPendingModal(false);
                void handleGoogleSignOut(false);
              }}
              className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isFlushingBeforeSignOut ? 'Menyinkronkan...' : 'Coba Sinkronkan & Keluar'}
            </button>
          )}
          <button
            type="button"
            disabled={isFlushingBeforeSignOut}
            onClick={() => void handleGoogleSignOut(true)}
            className="w-full min-h-[44px] rounded-xl bg-surface-subtle text-ink text-sm font-bold hover:text-danger-fg hover:bg-danger-bg/60 transition-colors disabled:opacity-60 cursor-pointer"
          >
            Tetap Keluar (Simpan Antrean)
          </button>
          <button
            type="button"
            disabled={isFlushingBeforeSignOut}
            onClick={() => setShowSignOutPendingModal(false)}
            className="w-full min-h-[42px] rounded-xl text-sm font-semibold text-muted hover:text-ink cursor-pointer"
          >
            Batal
          </button>
        </div>
      </CompactDialog>

      <CompactDialog
        isOpen={Boolean(refreshCatalogConfirm)}
        onClose={() => resolveRefreshCatalogConfirm(false)}
        labelledBy="refresh-catalog-confirm-title"
        iconTone={refreshCatalogConfirm?.step === 'confirm_empty_cloud' ? 'danger' : 'warn'}
        icon={<AlertTriangle className="w-5 h-5" />}
        title={
          refreshCatalogConfirm?.step === 'confirm_empty_cloud'
            ? 'Hapus Semua Produk Lokal?'
            : 'Konfirmasi Segarkan Katalog'
        }
        subtitle={
          refreshCatalogConfirm?.step === 'confirm_empty_cloud'
            ? 'Konfirmasi tambahan karena katalog di cloud kosong'
            : 'Periksa jumlah produk sebelum mengganti katalog lokal'
        }
      >
        {refreshCatalogConfirm && refreshCatalogConfirm.step === 'summary' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-surface-subtle p-3 border border-line/60">
                <p className="text-xs text-muted">Produk lokal sekarang</p>
                <p className="text-lg font-extrabold text-ink font-kasir-num mt-0.5">
                  {refreshCatalogConfirm.localCount.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-xl bg-surface-subtle p-3 border border-line/60">
                <p className="text-xs text-muted">Produk di cloud</p>
                <p className="text-lg font-extrabold text-ink font-kasir-num mt-0.5">
                  {refreshCatalogConfirm.cloudCount.toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              Katalog produk lokal di perangkat ini akan diganti agar sama dengan daftar produk di cloud. Transaksi, kasbon, supplier, riwayat stok, dan pengaturan tetap aman.
            </p>

            {refreshCatalogConfirm.cloudCount === 0 && refreshCatalogConfirm.localCount > 0 && (
              <p className="rounded-xl bg-danger-bg border border-danger-line px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-danger-fg leading-snug">
                Perhatian: jumlah produk di cloud saat ini 0, sedangkan perangkat ini memiliki{' '}
                {refreshCatalogConfirm.localCount.toLocaleString('id-ID')} produk lokal.
              </p>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleProceedRefreshCatalogConfirm}
                className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                {refreshCatalogConfirm.cloudCount === 0 && refreshCatalogConfirm.localCount > 0
                  ? 'Lanjutkan'
                  : 'Ganti Katalog Lokal'}
              </button>
              <button
                type="button"
                onClick={() => resolveRefreshCatalogConfirm(false)}
                className="w-full min-h-[44px] rounded-xl bg-surface-subtle text-ink text-sm font-semibold hover:bg-surface-subtle/80 transition-colors cursor-pointer"
              >
                Batal
              </button>
            </div>
          </>
        )}

        {refreshCatalogConfirm && refreshCatalogConfirm.step === 'confirm_empty_cloud' && (
          <>
            <p className="text-sm text-ink font-semibold leading-relaxed">
              Katalog di cloud kosong (0 produk), sedangkan di perangkat ini ada{' '}
              {refreshCatalogConfirm.localCount.toLocaleString('id-ID')} produk lokal.
            </p>
            <p className="text-sm text-danger-fg font-semibold leading-relaxed">
              Jika Anda melanjutkan, semua produk lokal akan dihapus.
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={() => resolveRefreshCatalogConfirm(false)}
                className="w-full min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleProceedRefreshCatalogConfirm}
                className="w-full min-h-[44px] rounded-xl bg-surface-subtle text-danger-fg text-sm font-semibold hover:bg-danger-bg transition-colors cursor-pointer"
              >
                Ya, Hapus Semua Produk Lokal
              </button>
            </div>
          </>
        )}
      </CompactDialog>

      </div>

      {/* Tombol mengambang "Kasir" di pojok kanan bawah (mode desktop/sidebar >= 1024px, selain tab Kasir dan Beranda pada tampilan desktop) */}
      <div
        aria-hidden={!isFloatingKasirVisible}
        className={`hidden min-[1024px]:block fixed z-30 bottom-6 right-6 transition-[opacity,transform] duration-[120ms] ease-out motion-reduce:transition-none motion-reduce:transform-none ${
          isFloatingKasirVisible
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-2 scale-95 pointer-events-none'
        }`}
      >
        <button
          type="button"
          tabIndex={isFloatingKasirVisible ? 0 : -1}
          onClick={() => setActiveTab('kasir')}
          aria-label="Kembali ke Kasir"
          className="min-h-[48px] min-w-[48px] ui-btn-lg rounded-2xl bg-accent text-accent-fg hover:bg-accent-hover active:scale-[0.98] motion-reduce:active:scale-100 px-4 py-2.5 flex items-center gap-2.5 shadow-[0_10px_24px_-6px_color-mix(in_srgb,var(--color-accent)_55%,rgba(15,23,42,0.45))] transition-[background-color,transform] duration-[120ms] motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-w-[calc(100vw-2rem)]"
        >
          <EsefhaIcon
            name="kasir"
            variant="active"
            size={20}
            colorMode="inherit"
            className="w-5 h-5 shrink-0"
            aria-hidden={true}
          />
          <span className="flex flex-col items-start text-left leading-tight min-w-0">
            <span className="text-sm font-extrabold tracking-tight whitespace-nowrap">
              Kasir
            </span>
            {kasirCartSummary.itemCount > 0 && (
              <span className="font-kasir-num text-xs font-semibold text-accent-fg whitespace-nowrap">
                {kasirCartSummary.itemCount.toLocaleString('id-ID')} item,{' '}
                {formatRupiah(kasirCartSummary.grandTotal)}
              </span>
            )}
          </span>
        </button>
      </div>

      <nav
        aria-label={`Menu utama (${activeNav.label})`}
        className="min-[1024px]:hidden fixed bottom-0 left-0 right-0 z-40 bg-tabbar border-t border-line/70 pb-safe transition-colors duration-150"
      >
        <div className="max-w-4xl mx-auto grid grid-cols-5 h-14 items-stretch">
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.key;
            const isKasir = item.key === 'kasir';
            const roleVars = ICON_TONE_CSS_VARS[ESEFHA_ICON_ROLE_MAP[item.iconName]];

            if (isKasir) {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  aria-current={isActive ? 'page' : undefined}
                  style={isActive ? {color: 'var(--accent)'} : undefined}
                  className={`relative h-14 min-h-[44px] flex flex-col items-center justify-end pb-[8px] gap-0.5 px-1 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                    isActive ? 'font-bold' : 'text-ink font-semibold'
                  }`}
                >
                  <span
                    className={`flex items-center justify-center w-12 h-12 shrink-0 rounded-full ring-4 ring-tabbar transition-all duration-150 ${
                      isActive
                        ? 'bg-accent text-accent-fg shadow-[0_8px_18px_-4px_color-mix(in_srgb,var(--color-accent)_60%,rgba(15,23,42,0.45))] scale-[1.03]'
                        : 'bg-tabbar text-ink border border-line shadow-[0_6px_14px_-4px_rgba(15,23,42,0.22)] hover:border-accent/50'
                    }`}
                  >
                    <EsefhaIcon
                      name={item.iconName}
                      variant={isActive ? 'active' : 'inactive'}
                      size={22}
                      colorMode={isActive ? 'inherit' : 'semantic'}
                      className="w-[22px] h-[22px]"
                      aria-hidden={true}
                    />
                  </span>
                  <span className="text-xs leading-none whitespace-nowrap truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                style={isActive ? {color: roleVars.fg} : undefined}
                className={`relative h-14 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  isActive ? 'font-bold' : 'text-muted hover:text-ink font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    style={{backgroundColor: roleVars.fg}}
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full"
                  />
                )}
                <span
                  style={isActive ? getEsefhaIconChipStyle(item.iconName) : undefined}
                  className="flex items-center justify-center w-10 h-6 rounded-xl transition-colors duration-150"
                >
                  <EsefhaIcon
                    name={item.iconName}
                    variant={isActive ? 'active' : 'inactive'}
                    size={19}
                    colorMode="semantic"
                    className="w-[19px] h-[19px]"
                    aria-hidden={true}
                  />
                </span>
                <span className="text-xs leading-none whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {exitHintVisible && (
        <OverlayPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 min-[1024px]:bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl bg-ink text-surface text-xs sm:text-sm font-semibold shadow-[0_12px_28px_-8px_rgba(15,23,42,0.45)] max-w-[90vw] text-center pointer-events-none animate-pop-in"
          >
            {hasActiveTransaction
              ? 'Masih ada barang di keranjang. Tekan sekali lagi untuk keluar.'
              : 'Tekan sekali lagi untuk keluar'}
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
