import React, {useEffect, useState} from 'react';
import type {StoreSettings} from '../db/indexedDb';
import type {DisplayStylePreference} from '../utils/displayPreferences';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {HistoryPage} from './HistoryPage';
import {ReportsPage} from './ReportsPage';
import {EsefhaIcon} from './icons/EsefhaIcon';

export type LaporanSubTab = 'laporan' | 'riwayat';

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
  onLoadOlderTransactions?: () => Promise<number>;
  onOpenProductsInStock?: () => void;
  onOpenRestock?: () => void;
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
  onLoadOlderTransactions,
  onOpenProductsInStock,
  onOpenRestock,
}) => {
  const isStaffSession = activeCashier?.role === 'staff';
  const [subTab, setSubTab] = useState<LaporanSubTab>(() =>
    subTabRequest ? subTabRequest.tab : isStaffSession ? 'riwayat' : 'laporan',
  );
  const [historyDateRequest, setHistoryDateRequest] = useState<{
    mode: 'semua' | 'hari_ini' | '7_hari';
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (subTabRequest && subTabRequest.nonce > 0) {
      setSubTab(subTabRequest.tab);
      onConsumeSubTabRequest?.();
    }
  }, [subTabRequest, onConsumeSubTabRequest]);

  return (
    <div className="font-kasir ui-stack">
      <div
        role="tablist"
        aria-label="Bagian Laporan dan Riwayat Transaksi"
        className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-surface border border-line shadow-[0_1px_2px_rgba(23,43,77,0.03)]"
      >
        {(
          [
            {key: 'laporan', label: 'Ringkasan Laporan', icon: 'laporan'},
            {key: 'riwayat', label: 'Riwayat Transaksi', icon: 'riwayat'},
          ] as const
        ).map((item) => {
          const isActive = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(item.key)}
              className={`min-h-[44px] rounded-xl px-3 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-accent text-accent-fg shadow-xs'
                  : 'text-muted hover:text-ink hover:bg-surface-subtle/60'
              }`}
            >
              <EsefhaIcon
                name={item.icon}
                variant={isActive ? 'active' : 'inactive'}
                size={18}
                aria-hidden={true}
              />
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
        ) : (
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
        )}
      </div>
    </div>
  );
};
