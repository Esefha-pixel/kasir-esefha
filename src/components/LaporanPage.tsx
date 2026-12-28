import {Lightbulb} from 'lucide-react';
import React, {lazy, Suspense, useEffect, useState} from 'react';
import type {StoreSettings} from '../db/indexedDb';
import type {InsightSubTab} from '../pages/InsightPage';
import type {DisplayStylePreference, FontSizePreference} from '../utils/displayPreferences';
import {getIconFgStyle} from '../utils/iconColors';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {HistoryPage} from './HistoryPage';
import {ReportsPage} from './ReportsPage';
import {EsefhaIcon} from './icons/EsefhaIcon';

const InsightPage = lazy(() =>
  import('../pages/InsightPage').then((m) => ({default: m.InsightPage})),
);

export type LaporanSubTab = 'laporan' | 'riwayat' | 'insight';

interface LaporanPageProps {
  settings: StoreSettings;
  displayStyle?: DisplayStylePreference;
  fontSize?: FontSizePreference;
  isDesktopView?: boolean;
  activeCashier?: ActiveCashierSession;
  isBusinessTier?: boolean;
  ownerUid?: string | null;
  dataRefreshNonce?: number;
  subTabRequest?: {tab: LaporanSubTab; nonce: number} | null;
  onConsumeSubTabRequest?: () => void;
  insightSubTabRequest?: {tab: InsightSubTab; nonce: number} | null;
  onConsumeInsightSubTabRequest?: () => void;
  onLoadOlderTransactions?: () => Promise<number>;
  onOpenProductsInStock?: () => void;
  onOpenRestock?: () => void;
  onRestockProduct?: (productId: string) => void;
  onEditProductForDiscount?: (productId: string) => void;
}

export const LaporanPage: React.FC<LaporanPageProps> = ({
  settings,
  displayStyle = 'ringkas',
  fontSize = 'normal',
  isDesktopView = false,
  activeCashier,
  isBusinessTier = false,
  ownerUid = null,
  dataRefreshNonce = 0,
  subTabRequest = null,
  onConsumeSubTabRequest,
  insightSubTabRequest = null,
  onConsumeInsightSubTabRequest,
  onLoadOlderTransactions,
  onOpenProductsInStock,
  onOpenRestock,
  onRestockProduct,
  onEditProductForDiscount,
}) => {
  const isStaffSession = activeCashier?.role === 'staff';
  const canShowInsight = isBusinessTier && !isStaffSession;
  const [subTab, setSubTab] = useState<LaporanSubTab>(() => {
    if (subTabRequest) {
      if (subTabRequest.tab === 'insight' && !canShowInsight) {
        return isStaffSession ? 'riwayat' : 'laporan';
      }
      return subTabRequest.tab;
    }
    return isStaffSession ? 'riwayat' : 'laporan';
  });
  const [historyDateRequest, setHistoryDateRequest] = useState<{
    mode: 'semua' | 'hari_ini' | '7_hari';
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (subTabRequest && subTabRequest.nonce > 0) {
      if (subTabRequest.tab === 'insight' && !canShowInsight) {
        setSubTab(isStaffSession ? 'riwayat' : 'laporan');
      } else {
        setSubTab(subTabRequest.tab);
      }
      onConsumeSubTabRequest?.();
    }
  }, [subTabRequest, onConsumeSubTabRequest, canShowInsight, isStaffSession]);

  useEffect(() => {
    if (subTab === 'insight' && !canShowInsight) {
      setSubTab(isStaffSession ? 'riwayat' : 'laporan');
    }
  }, [subTab, canShowInsight, isStaffSession]);

  const tabs: ReadonlyArray<{
    key: LaporanSubTab;
    label: string;
    icon: 'laporan' | 'riwayat' | 'insight';
  }> = canShowInsight
    ? [
        {key: 'laporan', label: 'Ringkasan', icon: 'laporan'},
        {key: 'riwayat', label: 'Riwayat', icon: 'riwayat'},
        {key: 'insight', label: 'Insight', icon: 'insight'},
      ]
    : [
        {key: 'laporan', label: 'Ringkasan Laporan', icon: 'laporan'},
        {key: 'riwayat', label: 'Riwayat Transaksi', icon: 'riwayat'},
      ];

  return (
    <div className="font-kasir ui-stack">
      <div
        role="tablist"
        aria-label="Bagian Laporan, Riwayat, dan Insight"
        className={`grid ${tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-0.5 rounded-xl bg-surface-subtle`}
      >
        {tabs.map((item) => {
          const isActive = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(item.key)}
              className={`min-h-[40px] rounded-lg px-2 sm:px-2.5 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {item.icon === 'insight' ? (
                <Lightbulb
                  className="w-[17px] h-[17px] shrink-0"
                  style={!isActive ? getIconFgStyle('amber') : undefined}
                  aria-hidden="true"
                />
              ) : (
                <EsefhaIcon
                  name={item.icon}
                  variant={isActive ? 'active' : 'inactive'}
                  size={17}
                  colorMode={isActive ? 'inherit' : 'semantic'}
                  aria-hidden={true}
                />
              )}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div key={subTab} className="animate-module-transition">
        {subTab === 'laporan' ? (
          <ReportsPage
            displayStyle={displayStyle}
            fontSize={fontSize}
            isBusinessTier={isBusinessTier}
            ownerUid={ownerUid}
            dataRefreshNonce={dataRefreshNonce}
            onOpenHistory={(mode = 'semua') => {
              setHistoryDateRequest({mode, nonce: Date.now()});
              setSubTab('riwayat');
            }}
            onOpenProductsInStock={onOpenProductsInStock}
            onOpenRestock={onOpenRestock}
          />
        ) : subTab === 'riwayat' ? (
          <HistoryPage
            settings={settings}
            displayStyle={displayStyle}
            fontSize={fontSize}
            isDesktopView={isDesktopView}
            activeCashier={activeCashier}
            dataRefreshNonce={dataRefreshNonce}
            onLoadOlderTransactions={onLoadOlderTransactions}
            dateModeRequest={historyDateRequest}
            onConsumeDateModeRequest={() => setHistoryDateRequest(null)}
          />
        ) : (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center text-sm text-muted">
                Memuat Insight...
              </div>
            }
          >
            <InsightPage
              settings={settings}
              dataRefreshNonce={dataRefreshNonce}
              subTabRequest={insightSubTabRequest}
              onConsumeSubTabRequest={onConsumeInsightSubTabRequest}
              onRestockProduct={onRestockProduct}
              onEditProductForDiscount={onEditProductForDiscount}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
};
