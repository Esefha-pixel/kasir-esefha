import {
  AlertTriangle,
  Download,
  HelpCircle,
  RefreshCw,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import {EsefhaIcon} from './components/icons/EsefhaIcon';
import type {EsefhaIconName} from './components/icons/EsefhaIconRegistry';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {useCallback, useEffect, useRef, useState} from 'react';
import {CashierPage} from './components/CashierPage';
import {AdminPage} from './components/AdminPage';
import {DemoLimitModal} from './components/DemoLimitModal';
import {HelpModal} from './components/HelpModal';
import {MigrateDemoDataModal} from './components/MigrateDemoDataModal';
import {PwaLandingGate} from './components/PwaLandingGate';
import {HistoryPage} from './components/HistoryPage';
import {OnboardingModal} from './components/OnboardingModal';
import {ProductsPage} from './components/ProductsPage';
import {ReportsPage} from './components/ReportsPage';
import {SettingsPage} from './components/SettingsPage';
import {
  getLastCloudSyncAt,
  getTrialStatus,
  hasPendingCloudChanges,
  processLocalChangeForCloud,
  syncAllWithCloud,
  type TrialStatusInfo,
} from './db/firebaseSync';
import {
  clearAllLocalDataForAccountSwitch,
  DEFAULT_STORE_SETTINGS,
  DEMO_LIMITS,
  exportAllDataSnapshot,
  getDataCounts,
  loadStoreSettings,
  registerLocalChangeListener,
  removeSeededTestProducts,
  saveStoreSettings,
  type CashierLayout,
  type DataCounts,
  type StoreSettings,
} from './db/indexedDb';
import {auth, signInWithGoogle, signOutFromFirebase} from './firebase';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAUpdate} from './hooks/usePWAUpdate';
import {type ThemeId} from './themes';
import {
  applyDisplayPreferencesToDocument,
  clearManualFontSizeOverride,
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
  buildBackupPayload,
  createBackupFilename,
  downloadBackupFile,
} from './utils/backup';
import {
  evaluateBackupReminder,
  isOnboardingDone,
  markOnboardingDone,
  recordBackupCompleted,
  requestPersistentStorage,
  snoozeBackupReminder,
  type BackupReminderInfo,
} from './utils/storagePersistence';

type TabKey = 'kasir' | 'produk' | 'riwayat' | 'laporan' | 'pengaturan';

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  iconName: EsefhaIconName;
}> = [
  {key: 'kasir', label: 'Kasir', iconName: 'kasir'},
  {key: 'produk', label: 'Produk', iconName: 'produk'},
  {key: 'riwayat', label: 'Riwayat', iconName: 'riwayat'},
  {key: 'laporan', label: 'Laporan', iconName: 'laporan'},
  {key: 'pengaturan', label: 'Pengaturan', iconName: 'pengaturan'},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('kasir');
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasActiveTransaction, setHasActiveTransaction] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [openAddProductNonce, setOpenAddProductNonce] = useState(0);
  const [openLicenseNonce, setOpenLicenseNonce] = useState(0);
  const [focusLoginNonce, setFocusLoginNonce] = useState(0);
  const [backupReminder, setBackupReminder] = useState<BackupReminderInfo>({
    shouldRemind: false,
    daysSinceBackup: 0,
    hasNeverBackedUp: true,
  });
  const [isQuickBackingUp, setIsQuickBackingUp] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(() => getLastCloudSyncAt());
  const [hasPendingCloud, setHasPendingCloud] = useState<boolean>(() => hasPendingCloudChanges());
  const [trialStatus, setTrialStatus] = useState<TrialStatusInfo>(() => getTrialStatus());
  const [cloudSyncRevision, setCloudSyncRevision] = useState(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [dataCounts, setDataCounts] = useState<DataCounts>({productCount: 0, transactionCount: 0});
  const [demoModal, setDemoModal] = useState<{
    isOpen: boolean;
    reason: 'transaction' | 'product';
  }>({isOpen: false, reason: 'transaction'});
  const [migrateModal, setMigrateModal] = useState<{
    isOpen: boolean;
    user: User | null;
  }>({isOpen: false, user: null});
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname;
    const hash = window.location.hash;
    return path === '/admin' || path.startsWith('/admin/') || hash === '#admin' || hash === '#/admin';
  });
  const [colorMode, setColorMode] = useState<ColorModePreference>(() => loadColorModePreference());
  const [fontSize, setFontSize] = useState<FontSizePreference>(() => loadFontSizePreference());
  const [isFontSizeManual, setIsFontSizeManual] = useState<boolean>(() =>
    hasManualFontSizeOverride(),
  );
  const [displayStyle, setDisplayStyle] = useState<DisplayStylePreference>(() =>
    loadDisplayStylePreference(),
  );
  const hasActiveTransactionRef = useRef(false);

  const [isDesktopWeb, setIsDesktopWeb] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & {standalone?: boolean}).standalone === true;
    const isWideScreen = window.innerWidth >= 1024;
    const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
    return isWideScreen && !isStandalone && !isMobileDevice;
  });

  useEffect(() => {
    const handleResize = () => {
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & {standalone?: boolean}).standalone === true;
      const isWideScreen = window.innerWidth >= 1024;
      const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent,
      );
      setIsDesktopWeb(isWideScreen && !isStandalone && !isMobileDevice);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isOnline = useOnlineStatus();
  const {needRefresh, isUpdating, applyUpdate} = usePWAUpdate();

  useEffect(() => {
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, displayStyle);
  }, [settings.themeId, colorMode, fontSize, displayStyle]);

  useEffect(() => {
    if (colorMode !== 'ikut') return;
    return subscribeSystemColorMode(() => {
      applyDisplayPreferencesToDocument(settings.themeId, 'ikut', fontSize, displayStyle);
    });
  }, [colorMode, settings.themeId, fontSize, displayStyle]);

  useEffect(() => {
    const handleLocationCheck = () => {
      const path = window.location.pathname;
      const hash = window.location.hash;
      setIsAdminRoute(path === '/admin' || path.startsWith('/admin/') || hash === '#admin' || hash === '#/admin');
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

  const handleFocusLoginScreen = useCallback(() => {
    setActiveTab('pengaturan');
    setFocusLoginNonce((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void requestPersistentStorage();

    (async () => {
      try {
        await removeSeededTestProducts();
        const [loaded, counts, reminder] = await Promise.all([
          loadStoreSettings(),
          getDataCounts(),
          evaluateBackupReminder(),
        ]);
        if (!active) return;
        setSettings(loaded);
        applyDisplayPreferencesToDocument(loaded.themeId, colorMode, fontSize, displayStyle);
        setBackupReminder(reminder);
        setDataCounts(counts);

        if (
          !isOnboardingDone() &&
          loaded.updatedAt === 0 &&
          counts.productCount === 0 &&
          counts.transactionCount === 0
        ) {
          setShowOnboarding(true);
        }
      } catch (err) {
        console.error('Failed to initialize local store settings:', err);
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

  const runCloudSync = useCallback(async (showFeedback: boolean) => {
    if (!auth.currentUser) return;
    setIsSyncingCloud(true);
    if (showFeedback) setCloudSyncStatus(null);
    try {
      const summary = await syncAllWithCloud();
      setLastCloudSyncAt(summary.syncedAt);
      setHasPendingCloud(hasPendingCloudChanges());
      setTrialStatus(getTrialStatus());
      if (summary.updatedSettings) {
        setSettings(summary.updatedSettings);
        applyDisplayPreferencesToDocument(
          summary.updatedSettings.themeId,
          colorMode,
          fontSize,
          displayStyle,
        );
      }
      if (
        (summary.downloadedProducts > 0 ||
          summary.downloadedTransactions > 0 ||
          summary.updatedSettings !== null) &&
        !hasActiveTransactionRef.current
      ) {
        setCloudSyncRevision((prev) => prev + 1);
      }
      if (showFeedback) {
        setCloudSyncStatus({
          type: 'ok',
          text: `Sinkronisasi selesai (${summary.uploadedProducts + summary.downloadedProducts} produk, ${summary.uploadedTransactions + summary.downloadedTransactions} transaksi diperbarui).`,
        });
      }
    } catch (error) {
      setHasPendingCloud(hasPendingCloudChanges());
      setTrialStatus(getTrialStatus());
      if (showFeedback) {
        setCloudSyncStatus({
          type: 'error',
          text:
            error instanceof Error
              ? error.message
              : 'Gagal menyinkronkan data ke Cloud. Data lokal tetap aman.',
        });
      }
    } finally {
      setIsSyncingCloud(false);
      void refreshCounts();
    }
  }, [refreshCounts]);

  const handleOpenDemoLimit = useCallback((reason: 'transaction' | 'product') => {
    setDemoModal({isOpen: true, reason});
  }, []);

  const handleCloseDemoLimit = useCallback(() => {
    setDemoModal((prev) => ({...prev, isOpen: false}));
  }, []);

  const handleConfirmMigrateDemo = async () => {
    const user = migrateModal.user;
    setMigrateModal({isOpen: false, user: null});
    if (!user) return;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
      window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
    }
    setFirebaseUser(user);
    if (user.emailVerified && navigator.onLine) {
      await runCloudSync(true);
    }
    void refreshCounts();
  };

  const handleDiscardLocalDemo = async () => {
    const user = migrateModal.user;
    setMigrateModal({isOpen: false, user: null});
    if (!user) return;
    try {
      const freshSettings = await clearAllLocalDataForAccountSwitch();
      setSettings(freshSettings);
      window.localStorage.removeItem('kasir_esefha_cloud_outbox_v1');
      window.localStorage.removeItem('kasir_esefha_cloud_last_sync_v1');
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
      window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
    }
    setFirebaseUser(user);
    if (user.emailVerified && navigator.onLine) {
      await runCloudSync(false);
    }
    void refreshCounts();
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setAuthReady(true);
      setTrialStatus(getTrialStatus());
      if (user) {
        if (typeof window !== 'undefined') {
          const storedUid = window.localStorage.getItem('kasir_esefha_active_uid');
          if (storedUid && storedUid !== user.uid) {
            try {
              const freshSettings = await clearAllLocalDataForAccountSwitch();
              setSettings(freshSettings);
              window.localStorage.removeItem('kasir_esefha_cloud_outbox_v1');
              window.localStorage.removeItem('kasir_esefha_cloud_last_sync_v1');
            } catch {
              // ignore
            }
            window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
            window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
            setFirebaseUser(user);
            setDemoModal((prev) => ({...prev, isOpen: false}));
            if (user.emailVerified && navigator.onLine) {
              void runCloudSync(false);
            }
          } else if (!storedUid || storedUid === 'demo') {
            const counts = await getDataCounts();
            if (counts.productCount > 0 || counts.transactionCount > 0) {
              setMigrateModal({isOpen: true, user});
              return;
            } else {
              window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
              window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
              setFirebaseUser(user);
              setDemoModal((prev) => ({...prev, isOpen: false}));
              if (user.emailVerified && navigator.onLine) {
                void runCloudSync(false);
              }
            }
          } else {
            window.localStorage.setItem('kasir_esefha_active_uid', user.uid);
            window.localStorage.setItem('kasir_esefha_has_logged_in', '1');
            setFirebaseUser(user);
            setDemoModal((prev) => ({...prev, isOpen: false}));
            if (user.emailVerified && navigator.onLine) {
              void runCloudSync(false);
            }
          }
        }
      } else {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem('kasir_esefha_has_logged_in');
          window.localStorage.setItem('kasir_esefha_active_uid', 'demo');
          window.localStorage.removeItem('kasir_esefha_cloud_outbox_v1');
          window.localStorage.removeItem('kasir_esefha_cloud_last_sync_v1');
        }
        setFirebaseUser(null);
      }
      void refreshCounts();
    });

    const unsubscribeLocal = registerLocalChangeListener((event) => {
      void refreshCounts();
      if (!auth.currentUser) return;
      setHasPendingCloud(true);
      void processLocalChangeForCloud(event)
        .then((synced) => {
          setHasPendingCloud(hasPendingCloudChanges());
          if (synced) {
            setLastCloudSyncAt(getLastCloudSyncAt());
          }
        })
        .catch((error) => {
          setHasPendingCloud(hasPendingCloudChanges());
          setCloudSyncStatus({
            type: 'error',
            text:
              error instanceof Error
                ? error.message
                : 'Gagal mengirim perubahan ke Cloud.',
          });
        });
    });

    return () => {
      unsubscribeAuth();
      unsubscribeLocal();
    };
  }, [runCloudSync, refreshCounts]);

  useEffect(() => {
    if (authReady && firebaseUser && firebaseUser.emailVerified && isOnline && hasPendingCloud) {
      void runCloudSync(false);
    }
  }, [authReady, firebaseUser, isOnline, hasPendingCloud, runCloudSync]);

  const handleSaveProfile = async (profile: {
    namaUsaha: string;
    logoDataUrl: string | null;
    alamat: string;
    whatsapp: string;
  }) => {
    const updated = await saveStoreSettings(profile);
    setSettings(updated);
  };

  const handleSelectTheme = async (themeId: ThemeId) => {
    applyDisplayPreferencesToDocument(themeId, colorMode, fontSize, displayStyle);
    setSettings((prev) => ({...prev, themeId}));
    const updated = await saveStoreSettings({themeId});
    setSettings(updated);
  };

  const handleSelectColorMode = (nextMode: ColorModePreference) => {
    saveColorModePreference(nextMode);
    setColorMode(nextMode);
    applyDisplayPreferencesToDocument(settings.themeId, nextMode, fontSize, displayStyle);
  };

  const handleSelectFontSize = (nextSize: FontSizePreference) => {
    saveFontSizePreference(nextSize, true);
    setFontSize(nextSize);
    setIsFontSizeManual(true);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, nextSize, displayStyle);
  };

  const handleResetFontSizeOverride = () => {
    clearManualFontSizeOverride();
    setFontSize('normal');
    setIsFontSizeManual(false);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, 'normal', displayStyle);
  };

  const handleSelectDisplayStyle = (nextStyle: DisplayStylePreference) => {
    const saved = saveDisplayStylePreference(nextStyle);
    setDisplayStyle(saved);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, saved);
  };

  const handleResetDisplayStyle = () => {
    const resetStyle = resetDisplayStylePreference();
    setDisplayStyle(resetStyle);
    applyDisplayPreferencesToDocument(settings.themeId, colorMode, fontSize, resetStyle);
  };

  const handleSelectCashierLayout = async (cashierLayout: CashierLayout) => {
    setSettings((prev) => ({...prev, cashierLayout}));
    const updated = await saveStoreSettings({cashierLayout});
    setSettings(updated);
  };

  const handleRestoreComplete = (restoredSettings: StoreSettings) => {
    setSettings(restoredSettings);
    applyDisplayPreferencesToDocument(restoredSettings.themeId, colorMode, fontSize, displayStyle);
  };

  const handleTransactionStateChange = useCallback((active: boolean) => {
    hasActiveTransactionRef.current = active;
    setHasActiveTransaction(active);
  }, []);

  const handleGoogleSignIn = async () => {
    setCloudSyncStatus(null);
    try {
      await signInWithGoogle();
      await runCloudSync(true);
    } catch (error) {
      setCloudSyncStatus({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Gagal masuk dengan akun Google.',
      });
    }
  };

  const handleGoogleSignOut = async () => {
    setCloudSyncStatus(null);
    try {
      await signOutFromFirebase();
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('kasir_esefha_active_uid');
        window.localStorage.removeItem('kasir_esefha_cloud_outbox_v1');
        window.localStorage.removeItem('kasir_esefha_cloud_last_sync_v1');
      }
      setCloudSyncStatus({
        type: 'ok',
        text: 'Berhasil keluar dari akun Google. Data lokal tetap tersimpan di perangkat.',
      });
    } catch {
      setCloudSyncStatus({
        type: 'error',
        text: 'Gagal keluar dari akun Google.',
      });
    }
  };

  const handleOnboardingSkip = () => {
    markOnboardingDone();
    setShowOnboarding(false);
    void requestPersistentStorage();
  };

  const handleOnboardingAddFirstProduct = () => {
    markOnboardingDone();
    setShowOnboarding(false);
    setActiveTab('produk');
    setOpenAddProductNonce((prev) => prev + 1);
    void requestPersistentStorage();
  };

  const handleQuickBackup = async () => {
    if (isQuickBackingUp) return;
    setIsQuickBackingUp(true);
    try {
      const snapshot = await exportAllDataSnapshot();
      const payload = buildBackupPayload(snapshot);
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

  const activeNav = NAV_ITEMS.find((item) => item.key === activeTab) ?? NAV_ITEMS[0];
  const containerWidthClass =
    activeTab === 'kasir' || activeTab === 'laporan' ? 'max-w-6xl' : 'max-w-4xl';
  const isDemoMode = !firebaseUser;

  if (isAdminRoute) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        <AdminPage onBack={navigateFromAdmin} />
      </div>
    );
  }

  if (isDesktopWeb && !trialStatus.isLifetimeLicensed && !isAdminRoute) {
    return (
      <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
        <PwaLandingGate
          onGoogleSignIn={handleGoogleSignIn}
          onOpenLicense={handleOpenLicensePage}
          onInstallPwa={() => {
            if (typeof window !== 'undefined') {
              window.alert('Silakan pilih opsi "Install App" atau "Add to Home Screen" dari menu browser Anda untuk menggunakan Kasir Esefha sebagai aplikasi PWA seluler.');
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="font-kasir min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="bg-header text-header-fg border-b border-header-line shadow-[0_1px_2px_rgba(23,43,77,0.03)] transition-colors duration-150">
        <div
          className={`${containerWidthClass} mx-auto px-3.5 sm:px-5 h-16 sm:h-[68px] flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center overflow-hidden shrink-0 ${
                settings.logoDataUrl
                  ? 'bg-surface border border-line p-1 shadow-[0_1px_2px_rgba(23,43,77,0.05)]'
                  : 'bg-header-chip border border-header-chip-line text-accent'
              }`}
            >
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt={settings.namaUsaha}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <Store className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight text-header-fg truncate leading-tight">
                {settings.namaUsaha}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-semibold whitespace-nowrap shrink-0">
            <span
              className="inline-flex items-center gap-1.5 text-header-fg"
              aria-label={isOnline ? 'Status koneksi online' : 'Status koneksi offline'}
            >
              {isOnline ? (
                <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-warn-fg shrink-0" aria-hidden="true" />
              )}
              <span className={isOnline ? 'text-header-fg' : 'text-warn-fg'}>
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </span>
            <span className="hidden md:inline text-muted/60" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-muted font-medium">{activeNav.label}</span>
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              aria-label="Buka panduan bantuan"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-surface-subtle/75 border border-line px-3 py-1.5 text-xs font-bold text-ink hover:border-accent/40 hover:bg-accent-soft/45 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <HelpCircle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
              <span>Bantuan</span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full ${containerWidthClass} mx-auto px-3.5 sm:px-5 ui-stack ${
          activeTab === 'kasir' ? 'pt-3 pb-36' : 'pt-4 pb-24'
        }`}
      >
        {needRefresh && (
          <div
            role="status"
            aria-live="polite"
            className="bg-surface border border-accent/40 rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.05)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Versi baru tersedia</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {hasActiveTransaction
                  ? 'Selesaikan transaksi yang sedang berjalan terlebih dahulu sebelum memperbarui.'
                  : 'Perbarui untuk memakai versi terbaru. Data usaha, produk, dan transaksi tidak akan terhapus.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void applyUpdate(hasActiveTransaction)}
              disabled={hasActiveTransaction || isUpdating}
              className="min-h-[44px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg px-4 py-2 text-xs sm:text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${isUpdating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isUpdating ? 'Memperbarui...' : 'Perbarui'}</span>
            </button>
          </div>
        )}

        {!isOnline && (
          <p className="rounded-xl text-xs font-medium text-warn-fg bg-warn-bg border border-warn-line px-3.5 py-2.5">
            Mode offline aktif. Semua transaksi tetap berjalan dan tersimpan di perangkat Anda.
          </p>
        )}

        {backupReminder.shouldRemind && !hasActiveTransaction && !showOnboarding && (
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
                Simpan salinan data usaha ke file JSON agar aman jika perangkat bermasalah.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleQuickBackup()}
                disabled={isQuickBackingUp}
                className="min-h-[44px] rounded-xl inline-flex items-center gap-1.5 bg-accent text-accent-fg px-3.5 py-1.5 text-xs font-bold hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isQuickBackingUp ? 'Menyiapkan...' : 'Backup Sekarang'}</span>
              </button>
              <button
                type="button"
                onClick={handleSnoozeBackupReminder}
                aria-label="Ingatkan nanti"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border border-warn-line bg-surface text-ink hover:border-ink/40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {isDemoMode && !trialStatus.isExpired && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-surface border border-line shadow-[0_1px_2px_rgba(23,43,77,0.03)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-accent tracking-wide uppercase text-[11px]">
                Mode Demo
              </span>
              <span className="text-muted/60" aria-hidden="true">
                ·
              </span>
              <span className="text-ink font-kasir-num">
                Maks. {DEMO_LIMITS.MAX_TRANSACTIONS} transaksi ({dataCounts.transactionCount}/{DEMO_LIMITS.MAX_TRANSACTIONS}) &bull; Maks. {DEMO_LIMITS.MAX_PRODUCTS} produk ({dataCounts.productCount}/{DEMO_LIMITS.MAX_PRODUCTS})
              </span>
            </div>
            <button
              type="button"
              onClick={handleFocusLoginScreen}
              disabled={isSyncingCloud}
              className="font-bold text-accent hover:underline cursor-pointer text-left sm:text-right whitespace-nowrap shrink-0"
            >
              {isSyncingCloud ? 'Menghubungkan...' : 'Masuk dengan Google & Mulai Trial 14 Hari →'}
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
                  '⚠️ Fitur transaksi dan produk baru dikunci. Silakan hubungkan internet atau buka halaman Lisensi.'}
              </span>
            </div>
            {trialStatus.isExpired && !trialStatus.isClockTampered && !trialStatus.isOfflineExpired && (
              <button
                type="button"
                onClick={handleOpenLicensePage}
                className="min-h-[44px] rounded-xl px-3.5 py-1.5 bg-surface text-danger-fg border border-danger-line text-xs font-bold hover:border-ink/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
              >
                Buka Halaman Lisensi →
              </button>
            )}
          </div>
        )}

        {!isLoaded ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
            <img
              src="/logo-kasir-esefha.png"
              alt="Logo Kasir Esefha"
              width={855}
              height={335}
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain"
            />
            <p className="text-sm text-muted">Memuat data usaha...</p>
          </div>
        ) : (
          <>
            {activeTab === 'kasir' && (
              <CashierPage
                key={`kasir-${cloudSyncRevision}`}
                settings={settings}
                displayStyle={displayStyle}
                onGoToProducts={() => setActiveTab('produk')}
                onTransactionStateChange={handleTransactionStateChange}
                isTrialExpired={trialStatus.isWriteLocked}
                isDemoMode={isDemoMode}
                transactionCount={dataCounts.transactionCount}
                onOpenDemoLimit={handleOpenDemoLimit}
                onOpenLicense={handleOpenLicensePage}
              />
            )}

            {activeTab === 'produk' && (
              <ProductsPage
                key={`produk-${cloudSyncRevision}`}
                displayStyle={displayStyle}
                initialOpenAddNonce={openAddProductNonce}
                onInitialAddHandled={() => setOpenAddProductNonce(0)}
                isTrialExpired={trialStatus.isWriteLocked}
                isDemoMode={isDemoMode}
                onOpenDemoLimit={handleOpenDemoLimit}
                onOpenLicense={handleOpenLicensePage}
              />
            )}

            {activeTab === 'riwayat' && (
              <HistoryPage
                key={`riwayat-${cloudSyncRevision}`}
                settings={settings}
                displayStyle={displayStyle}
              />
            )}

            {activeTab === 'laporan' && (
              <ReportsPage key={`laporan-${cloudSyncRevision}`} displayStyle={displayStyle} />
            )}

            {activeTab === 'pengaturan' && (
              <SettingsPage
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
                onRestoreComplete={handleRestoreComplete}
                onBackupCompleted={handleBackupCompleted}
                onOpenHelp={() => setIsHelpOpen(true)}
                firebaseUser={firebaseUser}
                authReady={authReady}
                isSyncingCloud={isSyncingCloud}
                lastCloudSyncAt={lastCloudSyncAt}
                hasPendingCloud={hasPendingCloud}
                cloudSyncStatus={cloudSyncStatus}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleSignOut={handleGoogleSignOut}
                onSyncCloudNow={() => void runCloudSync(true)}
                onOpenAdmin={navigateToAdmin}
                openLicenseNonce={openLicenseNonce}
                onConsumeLicenseNonce={() => setOpenLicenseNonce(0)}
                focusLoginNonce={focusLoginNonce}
                onConsumeFocusLoginNonce={() => setFocusLoginNonce(0)}
              />
            )}
          </>
        )}
      </main>

      {showOnboarding && (
        <OnboardingModal
          settings={settings}
          onSaveProfile={handleSaveProfile}
          onSelectTheme={handleSelectTheme}
          onSkip={handleOnboardingSkip}
          onAddFirstProduct={handleOnboardingAddFirstProduct}
        />
      )}

      {isHelpOpen && <HelpModal onClose={() => setIsHelpOpen(false)} />}

      <DemoLimitModal
        isOpen={demoModal.isOpen}
        reason={demoModal.reason}
        onClose={handleCloseDemoLimit}
        onGoogleSignIn={handleGoogleSignIn}
        isSigningIn={isSyncingCloud}
      />

      <MigrateDemoDataModal
        isOpen={migrateModal.isOpen}
        userEmail={migrateModal.user?.email || 'Akun Google'}
        onConfirmMigrate={handleConfirmMigrateDemo}
        onDiscardLocal={handleDiscardLocalDemo}
        onClose={() => setMigrateModal({isOpen: false, user: null})}
      />

      <nav
        aria-label="Menu utama"
        className="fixed bottom-0 left-0 right-0 z-40 bg-tabbar border-t border-line shadow-[0_-2px_10px_rgba(23,43,77,0.04)] pb-safe transition-colors duration-150"
      >
        <div className="max-w-4xl mx-auto grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  isActive ? 'text-accent font-bold' : 'text-muted hover:text-ink font-medium'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-12 h-8 rounded-xl transition-colors duration-150 ${
                    isActive ? 'bg-accent-soft text-accent' : 'text-muted'
                  }`}
                >
                  <EsefhaIcon
                    name={item.iconName}
                    variant={isActive ? 'active' : 'inactive'}
                    size={20}
                    secondaryColor={isActive ? 'var(--color-accent-secondary)' : undefined}
                    className="w-5 h-5"
                    aria-hidden={true}
                  />
                </span>
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
