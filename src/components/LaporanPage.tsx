import {Lightbulb} from 'lucide-react';
import React, {lazy, Suspense, useEffect, useState} from 'react';
import type {StoreSettings} from '../db/indexedDb';
import type {InsightSubTab} from '../pages/InsightPage';
import type {DisplayStylePreference} from '../utils/displayPreferences';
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
  displayStyle = 'nyaman',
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
        className={`grid ${tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-2xl bg-surface border border-line shadow-[0_1px_2px_rgba(23,43,77,0.03)]`}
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
              className={`min-h-[44px] rounded-xl px-2 sm:px-3 inline-flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-accent text-accent-fg shadow-xs'
                  : 'text-muted hover:text-ink hover:bg-surface-subtle/60'
              }`}
            >
              {item.icon === 'insight' ? (
                <Lightbulb className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              ) : (
                <EsefhaIcon
                  name={item.icon}
                  variant={isActive ? 'active' : 'inactive'}
                  size={18}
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
