import {
  BarChart3,
  Calculator,
  Package,
  ReceiptText,
  Settings,
  Store,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {CashierPage} from './components/CashierPage';
import {EmptyTabPage} from './components/EmptyTabPage';
import {HistoryPage} from './components/HistoryPage';
import {ProductsPage} from './components/ProductsPage';
import {SettingsPage} from './components/SettingsPage';
import {
  DEFAULT_STORE_SETTINGS,
  loadStoreSettings,
  saveStoreSettings,
  type StoreSettings,
} from './db/indexedDb';
import {applyThemeToDocument, type ThemeId} from './themes';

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

  useEffect(() => {
    let active = true;
    loadStoreSettings().then((loaded) => {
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

  const handleRestoreComplete = (restoredSettings: StoreSettings) => {
    setSettings(restoredSettings);
    applyThemeToDocument(restoredSettings.themeId);
  };

  const activeNav = NAV_ITEMS.find((item) => item.key === activeTab) ?? NAV_ITEMS[0];
  const containerWidthClass = activeTab === 'kasir' ? 'max-w-5xl' : 'max-w-3xl';

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="bg-surface border-b border-line">
        <div className={`${containerWidthClass} mx-auto px-4 h-15 flex items-center justify-between gap-4`}>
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

          <span className="text-sm font-semibold text-muted whitespace-nowrap shrink-0">
            {activeNav.label}
          </span>
        </div>
      </header>

      <main className={`flex-1 w-full ${containerWidthClass} mx-auto px-4 pt-5 pb-24`}>
        {!isLoaded ? (
          <div className="py-16 text-center text-sm text-muted">Memuat data usaha...</div>
        ) : (
          <>
            {activeTab === 'kasir' && (
              <CashierPage
                settings={settings}
                onGoToProducts={() => setActiveTab('produk')}
              />
            )}

            {activeTab === 'produk' && <ProductsPage />}

            {activeTab === 'riwayat' && <HistoryPage settings={settings} />}

            {activeTab === 'laporan' && (
              <EmptyTabPage
                title="Menu Laporan"
                description="Halaman laporan masih kosong untuk tahap ini dan siap diisi pada tahap berikutnya."
                icon={BarChart3}
              />
            )}

            {activeTab === 'pengaturan' && (
              <SettingsPage
                settings={settings}
                onSaveProfile={handleSaveProfile}
                onSelectTheme={handleSelectTheme}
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
