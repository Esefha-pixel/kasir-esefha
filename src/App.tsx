import {
  BarChart3,
  Calculator,
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  Store,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {CashierPage} from './components/CashierPage';
import {HistoryPage} from './components/HistoryPage';
import {ProductsPage} from './components/ProductsPage';
import {ReportsPage} from './components/ReportsPage';
import {SettingsPage} from './components/SettingsPage';
import {
  DEFAULT_STORE_SETTINGS,
  loadStoreSettings,
  saveStoreSettings,
  type CashierLayout,
  type StoreSettings,
} from './db/indexedDb';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAUpdate} from './hooks/usePWAUpdate';
import {applyThemeToDocument, type ThemeId} from './themes';
import {ensureTestProductsSeeded} from './utils/sampleProducts';

type TabKey = 'kasir' | 'produk' | 'riwayat' | 'laporan' | 'pengaturan';

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  icon: typeof Calculator;
}> = [
  {key: 'kasir', label: 'Kasir', icon: Calculator},
  {key: 'produk', label: 'Produk', icon: Package},
  {key: 'riwayat', label: 'Riwayat', icon: ReceiptText},
  {key: 'laporan', label: 'Laporan', icon: BarChart3},
  {key: 'pengaturan', label: 'Pengaturan', icon: Settings},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('kasir');
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasActiveTransaction, setHasActiveTransaction] = useState(false);

  const isOnline = useOnlineStatus();
  const {needRefresh, isUpdating, applyUpdate} = usePWAUpdate();

  useEffect(() => {
    let active = true;
    Promise.all([loadStoreSettings(), ensureTestProductsSeeded()]).then(([loaded]) => {
      if (!active) return;
      setSettings(loaded);
      applyThemeToDocument(loaded.themeId);
      setIsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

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
    applyThemeToDocument(themeId);
    setSettings((prev) => ({...prev, themeId}));
    const updated = await saveStoreSettings({themeId});
    setSettings(updated);
  };

  const handleSelectCashierLayout = async (cashierLayout: CashierLayout) => {
    setSettings((prev) => ({...prev, cashierLayout}));
    const updated = await saveStoreSettings({cashierLayout});
    setSettings(updated);
  };

  const handleRestoreComplete = (restoredSettings: StoreSettings) => {
    setSettings(restoredSettings);
    applyThemeToDocument(restoredSettings.themeId);
  };

  const handleTransactionStateChange = useCallback((active: boolean) => {
    setHasActiveTransaction(active);
  }, []);

  const activeNav = NAV_ITEMS.find((item) => item.key === activeTab) ?? NAV_ITEMS[0];
  const containerWidthClass = activeTab === 'kasir' ? 'max-w-5xl' : 'max-w-3xl';

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="bg-surface border-b border-line">
        <div
          className={`${containerWidthClass} mx-auto px-4 h-15 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-fg flex items-center justify-center overflow-hidden shrink-0">
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt={settings.namaUsaha}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <h1 className="text-base font-bold text-ink truncate">{settings.namaUsaha}</h1>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0">
            <span
              className={`inline-flex items-center gap-1 ${
                isOnline ? 'text-ok-fg' : 'text-warn-fg'
              }`}
              aria-label={isOnline ? 'Status koneksi online' : 'Status koneksi offline'}
            >
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>
            <span className="hidden sm:inline text-muted" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-muted">{activeNav.label}</span>
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full ${containerWidthClass} mx-auto px-3 sm:px-4 space-y-4 ${
          activeTab === 'kasir' ? 'pt-2.5 pb-36' : 'pt-4 pb-24'
        }`}
      >
        {needRefresh && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-surface border border-accent p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-fg px-4 py-2 text-xs sm:text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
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
          <p className="text-xs font-medium text-warn-fg bg-warn-bg border border-warn-line rounded-xl px-3.5 py-2">
            Mode offline aktif. Semua transaksi tetap berjalan dan tersimpan di perangkat Anda.
          </p>
        )}

        {!isLoaded ? (
          <div className="py-16 text-center text-sm text-muted">Memuat data usaha...</div>
        ) : (
          <>
            {activeTab === 'kasir' && (
              <CashierPage
                settings={settings}
                onGoToProducts={() => setActiveTab('produk')}
                onTransactionStateChange={handleTransactionStateChange}
              />
            )}

            {activeTab === 'produk' && <ProductsPage />}

            {activeTab === 'riwayat' && <HistoryPage settings={settings} />}

            {activeTab === 'laporan' && <ReportsPage />}

            {activeTab === 'pengaturan' && (
              <SettingsPage
                settings={settings}
                onSaveProfile={handleSaveProfile}
                onSelectTheme={handleSelectTheme}
                onSelectCashierLayout={handleSelectCashierLayout}
                onRestoreComplete={handleRestoreComplete}
              />
            )}
          </>
        )}
      </main>

      <nav
        aria-label="Menu utama"
        className="fixed bottom-0 left-0 right-0 z-40 bg-nav backdrop-blur-md border-t border-line pb-safe"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  isActive ? 'text-accent font-bold' : 'text-muted hover:text-ink font-medium'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-11 h-7 rounded-xl transition-colors ${
                    isActive ? 'bg-accent-soft text-accent-soft-fg' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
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
