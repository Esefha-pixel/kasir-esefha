import {ArrowLeft, Eye, Image as ImageIcon, Printer, ReceiptText, RotateCcw, Store, Type} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {StoreSettings, TransactionRecord} from '../db/indexedDb';
import {
  DEFAULT_RECEIPT_SETTINGS,
  FREE_WATERMARK_TEXT,
  isReceiptWatermarkLocked,
  loadReceiptSettings,
  MAX_RECEIPT_FOOTER_LENGTH,
  resetReceiptSettingsToDefault,
  saveReceiptSettings,
  type ReceiptFontSize,
  type ReceiptFormat,
  type ReceiptLogoSize,
  type ReceiptPaperWidth,
  type ReceiptSettings,
} from '../utils/receiptSettings';
import {getTrialStatus} from '../db/firebaseSync';
import {ReceiptPaperPreview} from './ReceiptPage';

interface ReceiptSettingsPageProps {
  settings: StoreSettings;
  isDemoMode?: boolean;
  onBack: () => void;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => {
  return (
    <div className={`flex items-center justify-between gap-3 py-2.5 ${disabled ? 'opacity-80' : ''}`}>
      <label htmlFor={id} className={`min-w-0 flex-1 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="block text-xs text-muted mt-0.5">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
        } ${
          checked ? 'bg-accent border-accent' : 'bg-surface-subtle border-line'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
};

export const ReceiptSettingsPage: React.FC<ReceiptSettingsPageProps> = ({
  settings,
  isDemoMode = false,
  onBack,
}) => {
  const watermarkLocked = isReceiptWatermarkLocked();
  const [receiptSettings, setReceiptSettings] = useState<ReceiptSettings>(() =>
    isDemoMode ? {...DEFAULT_RECEIPT_SETTINGS} : loadReceiptSettings(),
  );
  const [resetNotice, setResetNotice] = useState(false);

  const sampleTransaction = useMemo<TransactionRecord>(
    () => ({
      id: 'MN1501-001-K4',
      createdAt: new Date(2026, 0, 15, 10, 30).getTime(),
      items: [
        {
          productId: 'contoh-1',
          jenis: 'produk',
          namaSaatDijual: 'Kopi Susu Aren',
          satuanSaatDijual: 'cup',
          hargaJualSaatDijual: 18000,
          hargaModalSaatDijual: 9000,
          qty: 2,
          subtotal: 36000,
        },
        {
          productId: 'contoh-2',
          jenis: 'produk',
          namaSaatDijual: 'Roti Bakar Cokelat',
          satuanSaatDijual: 'porsi',
          hargaJualSaatDijual: 15000,
          hargaModalSaatDijual: 8000,
          qty: 1,
          subtotal: 15000,
        },
      ],
      subtotal: 51000,
      diskon: 3000,
      total: 48000,
      metodePembayaran: 'tunai',
      jumlahBayar: 50000,
      kembalian: 2000,
      status: 'selesai',
    }),
    [],
  );

  const updateSettings = (patch: Partial<ReceiptSettings>) => {
    setResetNotice(false);
    setReceiptSettings((prev) => {
      const next = {...prev, ...patch};
      return isDemoMode ? next : saveReceiptSettings(next);
    });
  };

  const handleResetDefaults = () => {
    const defaults = isDemoMode
      ? {...DEFAULT_RECEIPT_SETTINGS}
      : resetReceiptSettingsToDefault();
    setReceiptSettings(defaults);
    setResetNotice(true);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Pengaturan"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface-subtle text-ink hover:bg-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-ink truncate">Pengaturan Struk</h2>
            <p className="text-xs text-muted">
              {isDemoMode
                ? 'Berlaku sementara untuk pratinjau, cetak, dan WhatsApp selama Mode Demo (hilang saat refresh).'
                : 'Berlaku untuk pratinjau, cetak hitam putih, dan bagikan ke WhatsApp. Disimpan di perangkat ini.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3.5">
          {/* Logo */}
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">Logo Struk</h3>
            </div>
            <div className="p-4 space-y-3.5">
              <ToggleRow
                id="receipt-show-logo"
                label="Tampilkan logo usaha"
                description="Logo dicetak hitam putih agar tajam di kertas struk."
                checked={receiptSettings.showLogo}
                onChange={(val) => updateSettings({showLogo: val})}
              />

              <div className="border-t border-line/60 pt-3 space-y-2">
                <p className="text-xs font-semibold text-muted">Ukuran logo</p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1">
                  {(
                    [
                      {key: 'kecil', label: 'Kecil'},
                      {key: 'sedang', label: 'Sedang'},
                    ] as const satisfies readonly {key: ReceiptLogoSize; label: string}[]
                  ).map((option) => {
                    const isSelected = receiptSettings.logoSize === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        disabled={!receiptSettings.showLogo}
                        aria-pressed={isSelected}
                        onClick={() => updateSettings({logoSize: option.key})}
                        className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isSelected
                            ? 'bg-surface text-ink shadow-xs'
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

          {/* Kop Struk */}
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60 flex items-center gap-2">
              <Store className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">Kop Struk</h3>
            </div>
            <div className="px-4 py-1.5 divide-y divide-line/60">
              <ToggleRow
                id="receipt-show-store-name"
                label="Tampilkan nama usaha"
                checked={receiptSettings.showStoreName}
                onChange={(val) => updateSettings({showStoreName: val})}
              />
              <ToggleRow
                id="receipt-show-address"
                label="Tampilkan alamat"
                checked={receiptSettings.showAddress}
                onChange={(val) => updateSettings({showAddress: val})}
              />
              <ToggleRow
                id="receipt-show-whatsapp"
                label="Tampilkan nomor WhatsApp"
                checked={receiptSettings.showWhatsapp}
                onChange={(val) => updateSettings({showWhatsapp: val})}
              />
            </div>
          </section>

          {/* Info Transaksi */}
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60 flex items-center gap-2">
              <Eye className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">Info Transaksi</h3>
            </div>
            <div className="px-4 py-1.5 divide-y divide-line/60">
              <ToggleRow
                id="receipt-show-trx-number"
                label="Tampilkan nomor transaksi"
                checked={receiptSettings.showTransactionNumber}
                onChange={(val) => updateSettings({showTransactionNumber: val})}
              />
              <ToggleRow
                id="receipt-show-cashier"
                label="Tampilkan kasir"
                description="Memakai label umum (tidak menampilkan email atau nama akun)."
                checked={receiptSettings.showCashierName}
                onChange={(val) => updateSettings({showCashierName: val})}
              />
              <ToggleRow
                id="receipt-show-date"
                label="Tampilkan tanggal & waktu"
                checked={receiptSettings.showDate}
                onChange={(val) => updateSettings({showDate: val})}
              />
            </div>
          </section>

          {/* Kertas & Huruf */}
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60 flex items-center gap-2">
              <Printer className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">
                Kertas &amp; Ukuran Huruf
              </h3>
            </div>
            <div className="p-4 space-y-3.5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted">Lebar kertas</p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1">
                  {(
                    [
                      {key: '58mm', label: '58 mm (Kecil)'},
                      {key: '80mm', label: '80 mm (Lebar)'},
                    ] as const satisfies readonly {key: ReceiptPaperWidth; label: string}[]
                  ).map((option) => {
                    const isSelected = receiptSettings.paperWidth === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateSettings({paperWidth: option.key})}
                        className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isSelected
                            ? 'bg-surface text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-line/60 pt-3 space-y-2">
                <p className="text-xs font-semibold text-muted flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ukuran huruf struk</span>
                </p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1">
                  {(
                    [
                      {key: 'normal', label: 'Normal'},
                      {key: 'besar', label: 'Besar'},
                    ] as const satisfies readonly {key: ReceiptFontSize; label: string}[]
                  ).map((option) => {
                    const isSelected = receiptSettings.fontSize === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateSettings({fontSize: option.key})}
                        className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isSelected
                            ? 'bg-surface text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-line/60 pt-3 space-y-2">
                <p className="text-xs font-semibold text-muted flex items-center gap-1.5">
                  <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gaya format struk</span>
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-subtle p-1">
                  {(
                    [
                      {key: 'standar', label: 'Standar'},
                      {key: 'ringkas', label: 'Ringkas'},
                      {key: 'profesional', label: 'Profesional Pro'},
                    ] as const satisfies readonly {key: ReceiptFormat; label: string}[]
                  ).map((option) => {
                    const isSelected = receiptSettings.receiptFormat === option.key;
                    const hasCloudAccess = getTrialStatus().hasCloudAccess;
                    const isLocked = option.key === 'profesional' && !hasCloudAccess;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          if (isLocked) {
                            window.alert('Format Profesional Retail khusus untuk Akun Berbayar (Reguler/Bisnis). Upgrade akun Anda untuk menggunakan format ini.');
                            return;
                          }
                          updateSettings({receiptFormat: option.key});
                        }}
                        className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isSelected
                            ? 'bg-surface text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        } ${isLocked ? 'opacity-75' : ''}`}
                      >
                        {option.label} {isLocked ? '🔒' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Kaki Struk */}
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60">
              <h3 className="text-sm font-bold text-ink">Kaki Struk</h3>
            </div>
            <div className="p-4 space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="receipt-footer-note" className="text-xs font-bold text-ink">
                    Catatan kaki bebas
                  </label>
                  <span className="font-kasir-num text-xs text-muted">
                    {receiptSettings.footerNote.length}/{MAX_RECEIPT_FOOTER_LENGTH}
                  </span>
                </div>
                <textarea
                  id="receipt-footer-note"
                  rows={3}
                  maxLength={MAX_RECEIPT_FOOTER_LENGTH}
                  value={receiptSettings.footerNote}
                  onChange={(e) =>
                    updateSettings({
                      footerNote: e.target.value.slice(0, MAX_RECEIPT_FOOTER_LENGTH),
                    })
                  }
                  placeholder="Contoh: Terima kasih atau info rekening BCA 1234567890"
                  className="w-full rounded-xl bg-field border border-line px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent resize-y"
                />
              </div>

              <div className="border-t border-line/60 pt-2">
                <ToggleRow
                  id="receipt-show-brand"
                  label={
                    watermarkLocked
                      ? `Watermark "${FREE_WATERMARK_TEXT}"`
                      : 'Tampilkan "by Esefha Labs" di kaki struk'
                  }
                  description={
                    watermarkLocked
                      ? 'Tampil otomatis di Akun Gratis sebagai bentuk dukungan MejaNota. Upgrade ke Akun Reguler kapan saja untuk menampilkan logo dan identitas toko Anda sendiri.'
                      : undefined
                  }
                  checked={watermarkLocked ? true : receiptSettings.showBrandFooter}
                  disabled={watermarkLocked}
                  onChange={(val) => updateSettings({showBrandFooter: val})}
                />
              </div>
            </div>
          </section>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="w-full min-h-[44px] rounded-xl inline-flex items-center justify-center gap-2 bg-surface-subtle text-ink px-4 py-2 text-sm font-bold hover:bg-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kembalikan ke bawaan</span>
            </button>

            {resetNotice && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-ok-bg text-ok-fg text-center"
              >
                Tampilan struk dikembalikan ke pengaturan bawaan.
              </p>
            )}
          </div>
        </div>

        {/* Live Sample Preview on same page */}
        <aside className="lg:col-span-5 lg:sticky lg:top-4 space-y-3">
          <section className="bg-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line/60 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Pratinjau Struk
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Berubah langsung memakai data contoh ({receiptSettings.paperWidth}).
                </p>
              </div>
              <span className="font-kasir-num text-xs font-bold px-2.5 py-1 rounded-lg bg-surface-subtle text-ink">
                {receiptSettings.paperWidth}
              </span>
            </div>

            <div className="p-3.5 sm:p-4 bg-surface-subtle/60">
              <ReceiptPaperPreview
                transaction={sampleTransaction}
                settings={settings}
                receiptSettings={receiptSettings}
                isSamplePreview
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
