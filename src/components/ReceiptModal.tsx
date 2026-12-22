import {CheckCircle2, MessageCircle, Printer, Store, X} from 'lucide-react';
import React from 'react';
import {createPortal} from 'react-dom';
import type {PaymentMethod, StoreSettings, TransactionRecord} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {
  loadReceiptSettings,
  RECEIPT_CASHIER_LABEL,
  type ReceiptSettings,
} from '../utils/receiptSettings';

interface ReceiptModalProps {
  transaction: TransactionRecord;
  settings: StoreSettings;
  receiptSettings?: ReceiptSettings;
  title?: string;
  showSuccessBanner?: boolean;
  closeLabel?: string;
  onClose: () => void;
}

export interface ReceiptPaperPreviewProps {
  transaction: TransactionRecord;
  settings: StoreSettings;
  receiptSettings: ReceiptSettings;
  isSamplePreview?: boolean;
}

function paymentLabel(method: PaymentMethod): string {
  if (method === 'tunai') return 'Tunai';
  if (method === 'transfer') return 'Transfer';
  return 'QRIS';
}

export function buildWhatsAppReceiptText(
  tx: TransactionRecord,
  settings: StoreSettings,
  receiptSettings: ReceiptSettings = loadReceiptSettings(),
): string {
  const lines: string[] = [];

  if (receiptSettings.showStoreName && settings.namaUsaha.trim()) {
    lines.push(`*${settings.namaUsaha.trim()}*`);
  }
  if (receiptSettings.showAddress && settings.alamat.trim()) {
    lines.push(settings.alamat.trim());
  }
  if (receiptSettings.showWhatsapp && settings.whatsapp.trim()) {
    lines.push(`WA: ${settings.whatsapp.trim()}`);
  }
  if (lines.length > 0) {
    lines.push('------------------------------');
  }

  const metaLines: string[] = [];
  if (receiptSettings.showTransactionNumber) {
    metaLines.push(`No: ${tx.id}`);
  }
  if (receiptSettings.showCashierName) {
    metaLines.push(`Kasir: ${tx.staffName?.trim() || RECEIPT_CASHIER_LABEL}`);
  }
  if (tx.customerName?.trim()) {
    metaLines.push(`Pelanggan: ${tx.customerName.trim()}`);
  }
  if (receiptSettings.showDate) {
    metaLines.push(`Waktu: ${formatDateTimeId(tx.createdAt)}`);
  }
  if ((tx.status ?? 'selesai') === 'dibatalkan') {
    metaLines.push('Status: *DIBATALKAN*');
  }
  if (metaLines.length > 0) {
    lines.push(...metaLines);
    lines.push('------------------------------');
  }

  for (const item of tx.items) {
    lines.push(item.namaSaatDijual);
    const unit = item.satuanSaatDijual ? ` ${item.satuanSaatDijual}` : '';
    lines.push(
      `  ${item.qty}${unit} x ${formatRupiah(item.hargaJualSaatDijual)} = ${formatRupiah(item.subtotal)}`,
    );
  }

  lines.push('------------------------------');
  lines.push(`Subtotal: ${formatRupiah(tx.subtotal)}`);
  lines.push(`Diskon: ${tx.diskon > 0 ? `-${formatRupiah(tx.diskon)}` : formatRupiah(0)}`);
  lines.push(`*Total: ${formatRupiah(tx.total)}*`);
  lines.push(`Bayar (${paymentLabel(tx.metodePembayaran)}): ${formatRupiah(tx.jumlahBayar)}`);
  lines.push(`Kembalian: ${formatRupiah(tx.kembalian)}`);

  const footerText = receiptSettings.footerNote.trim();
  if (footerText || receiptSettings.showBrandFooter) {
    lines.push('------------------------------');
    if (footerText) {
      lines.push(footerText);
    }
    if (receiptSettings.showBrandFooter) {
      lines.push('by Esefha Labs');
    }
  }

  return lines.join('\n');
}

export const ReceiptPaperPreview: React.FC<ReceiptPaperPreviewProps> = ({
  transaction,
  settings,
  receiptSettings,
  isSamplePreview = false,
}) => {
  const isCanceled = (transaction.status ?? 'selesai') === 'dibatalkan';
  const isWide = receiptSettings.paperWidth === '80mm';
  const isLargeFont = receiptSettings.fontSize === 'besar';

  const displayName = settings.namaUsaha.trim() || 'MejaNota';
  const displayAddress =
    settings.alamat.trim() || (isSamplePreview ? 'Jl. Merdeka No. 12, Bandung' : '');
  const displayWhatsapp =
    settings.whatsapp.trim() || (isSamplePreview ? '081234567890' : '');

  const showLogoBlock = receiptSettings.showLogo && (Boolean(settings.logoDataUrl) || isSamplePreview);
  const hasHeader =
    showLogoBlock ||
    receiptSettings.showStoreName ||
    (receiptSettings.showAddress && Boolean(displayAddress)) ||
    (receiptSettings.showWhatsapp && Boolean(displayWhatsapp));

  const hasMeta =
    receiptSettings.showTransactionNumber ||
    receiptSettings.showCashierName ||
    Boolean(transaction.customerName?.trim()) ||
    receiptSettings.showDate ||
    isCanceled;

  const footerText = receiptSettings.footerNote.trim();
  const hasFooter = Boolean(footerText) || receiptSettings.showBrandFooter;

  const logoSizeClass = receiptSettings.logoSize === 'kecil' ? 'w-10 h-10' : 'w-14 h-14';
  const bodySizeClass = isLargeFont ? 'text-[13px]' : 'text-[11px]';
  const titleSizeClass = isLargeFont ? 'text-base' : 'text-sm';
  const totalSizeClass = isLargeFont ? 'text-sm' : 'text-xs';

  return (
    <div
      className={`mx-auto w-full rounded-xl bg-white text-slate-900 border border-slate-200 p-4 font-mono leading-relaxed shadow-xs transition-[max-width] duration-150 ${
        isWide ? 'max-w-[340px]' : 'max-w-[268px]'
      }`}
    >
      {hasHeader && (
        <div className="text-center space-y-1">
          {showLogoBlock &&
            (settings.logoDataUrl ? (
              <img
                src={settings.logoDataUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className={`${logoSizeClass} object-contain mx-auto rounded-lg`}
              />
            ) : (
              <div
                className={`${logoSizeClass} mx-auto rounded-lg border border-slate-300 bg-slate-100 text-slate-700 flex items-center justify-center`}
                aria-hidden="true"
              >
                <Store className={receiptSettings.logoSize === 'kecil' ? 'w-5 h-5' : 'w-7 h-7'} />
              </div>
            ))}
          {receiptSettings.showStoreName && (
            <p className={`font-bold text-slate-900 ${titleSizeClass}`}>{displayName}</p>
          )}
          {receiptSettings.showAddress && displayAddress && (
            <p className={`${bodySizeClass} text-slate-600 whitespace-pre-line`}>
              {displayAddress}
            </p>
          )}
          {receiptSettings.showWhatsapp && displayWhatsapp && (
            <p className={`${bodySizeClass} text-slate-600 tabular-nums`}>WA: {displayWhatsapp}</p>
          )}
        </div>
      )}

      {hasHeader && <div className="border-t border-dashed border-slate-300 my-3" />}

      {hasMeta && (
        <>
          <div className={`space-y-0.5 ${bodySizeClass} text-slate-700 tabular-nums`}>
            {receiptSettings.showTransactionNumber && (
              <p className="break-all">No: {transaction.id}</p>
            )}
            {receiptSettings.showCashierName && (
              <p>Kasir: {transaction.staffName?.trim() || RECEIPT_CASHIER_LABEL}</p>
            )}
            {transaction.customerName?.trim() && (
              <p>Pelanggan: {transaction.customerName.trim()}</p>
            )}
            {receiptSettings.showDate && <p>Waktu: {formatDateTimeId(transaction.createdAt)}</p>}
            {isCanceled && <p className="font-bold text-red-700 pt-0.5">STATUS: DIBATALKAN</p>}
          </div>
          <div className="border-t border-dashed border-slate-300 my-3" />
        </>
      )}

      <ul className={`space-y-2 ${bodySizeClass}`}>
        {transaction.items.map((item, idx) => (
          <li key={`${item.productId}-${idx}`}>
            <p className="font-semibold text-slate-900">{item.namaSaatDijual}</p>
            <div className="flex items-center justify-between gap-2 text-slate-700 tabular-nums">
              <span>
                {item.qty}
                {item.satuanSaatDijual ? ` ${item.satuanSaatDijual}` : ''} x{' '}
                {formatRupiah(item.hargaJualSaatDijual)}
              </span>
              <span className="font-semibold text-slate-900">{formatRupiah(item.subtotal)}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="border-t border-dashed border-slate-300 my-3" />

      <div className={`space-y-1 ${bodySizeClass} tabular-nums`}>
        <div className="flex justify-between text-slate-700">
          <span>Subtotal</span>
          <span>{formatRupiah(transaction.subtotal)}</span>
        </div>
        <div className="flex justify-between text-slate-700">
          <span>Diskon</span>
          <span>
            {transaction.diskon > 0 ? `-${formatRupiah(transaction.diskon)}` : formatRupiah(0)}
          </span>
        </div>
        <div className={`flex justify-between font-bold ${totalSizeClass} text-slate-900 pt-1`}>
          <span>Total</span>
          <span>{formatRupiah(transaction.total)}</span>
        </div>
        <div className="flex justify-between text-slate-700 pt-1">
          <span>Bayar ({paymentLabel(transaction.metodePembayaran)})</span>
          <span>{formatRupiah(transaction.jumlahBayar)}</span>
        </div>
        <div className="flex justify-between font-semibold text-slate-900">
          <span>Kembalian</span>
          <span>{formatRupiah(transaction.kembalian)}</span>
        </div>
      </div>

      {hasFooter && (
        <>
          <div className="border-t border-dashed border-slate-300 my-3" />
          <div className={`text-center ${bodySizeClass} text-slate-600 space-y-0.5`}>
            {footerText && <p className="whitespace-pre-line break-words">{footerText}</p>}
            {receiptSettings.showBrandFooter && (
              <p className="font-semibold text-slate-800">by Esefha Labs</p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
  receiptSettings: propReceiptSettings,
  title = 'Struk Transaksi',
  showSuccessBanner = false,
  closeLabel = 'Tutup',
  onClose,
}) => {
  const receiptSettings = propReceiptSettings ?? loadReceiptSettings();
  const isCanceled = (transaction.status ?? 'selesai') === 'dibatalkan';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    buildWhatsAppReceiptText(transaction, settings, receiptSettings),
  )}`;

  const handlePrint = () => {
    window.print();
  };

  const isWidePrint = receiptSettings.paperWidth === '80mm';
  const isLargePrint = receiptSettings.fontSize === 'besar';
  const printDetailSizeClass = isLargePrint ? 'text-[12px]' : 'text-[10px]';
  const printTitleSizeClass = isLargePrint ? 'text-sm' : 'text-xs';
  const printTotalSizeClass = isLargePrint ? 'text-[13px]' : 'text-[11px]';
  const printLogoSizeClass = receiptSettings.logoSize === 'kecil' ? 'w-9 h-9' : 'w-12 h-12';

  const hasPrintHeader =
    (receiptSettings.showLogo && Boolean(settings.logoDataUrl)) ||
    receiptSettings.showStoreName ||
    (receiptSettings.showAddress && Boolean(settings.alamat.trim())) ||
    (receiptSettings.showWhatsapp && Boolean(settings.whatsapp.trim()));

  const hasPrintMeta =
    receiptSettings.showTransactionNumber ||
    receiptSettings.showCashierName ||
    Boolean(transaction.customerName?.trim()) ||
    receiptSettings.showDate ||
    isCanceled;

  const printFooterText = receiptSettings.footerNote.trim();
  const hasPrintFooter = Boolean(printFooterText) || receiptSettings.showBrandFooter;

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            className={`receipt-print-root ${isWidePrint ? 'receipt-print-80mm' : ''} ${
              isLargePrint ? 'receipt-print-font-besar' : ''
            }`}
            aria-hidden="true"
          >
            <style>{`@media print { @page { size: ${receiptSettings.paperWidth} auto; margin: 0; } }`}</style>

            {hasPrintHeader && (
              <>
                <div className="text-center mb-2">
                  {receiptSettings.showLogo && settings.logoDataUrl && (
                    <img
                      src={settings.logoDataUrl}
                      alt={settings.namaUsaha}
                      referrerPolicy="no-referrer"
                      className={`${printLogoSizeClass} object-contain mx-auto mb-1 grayscale`}
                    />
                  )}
                  {receiptSettings.showStoreName && (
                    <div className={`font-bold ${printTitleSizeClass} uppercase`}>
                      {settings.namaUsaha}
                    </div>
                  )}
                  {receiptSettings.showAddress && settings.alamat.trim() && (
                    <div className={`${printDetailSizeClass} whitespace-pre-line`}>
                      {settings.alamat.trim()}
                    </div>
                  )}
                  {receiptSettings.showWhatsapp && settings.whatsapp.trim() && (
                    <div className={printDetailSizeClass}>WA: {settings.whatsapp.trim()}</div>
                  )}
                </div>
                <div className="border-t border-dashed border-black my-1.5" />
              </>
            )}

            {hasPrintMeta && (
              <>
                <div className={`${printDetailSizeClass} space-y-0.5`}>
                  {receiptSettings.showTransactionNumber && <div>No: {transaction.id}</div>}
                  {receiptSettings.showCashierName && (
                    <div>Kasir: {transaction.staffName?.trim() || RECEIPT_CASHIER_LABEL}</div>
                  )}
                  {transaction.customerName?.trim() && (
                    <div>Pelanggan: {transaction.customerName.trim()}</div>
                  )}
                  {receiptSettings.showDate && (
                    <div>Tgl: {formatDateTimeId(transaction.createdAt)}</div>
                  )}
                  {isCanceled && <div className="font-bold">STATUS: DIBATALKAN</div>}
                </div>
                <div className="border-t border-dashed border-black my-1.5" />
              </>
            )}

            <div className={`space-y-1 ${printDetailSizeClass}`}>
              {transaction.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`}>
                  <div className="font-bold">{item.namaSaatDijual}</div>
                  <div className="flex justify-between gap-2">
                    <span>
                      {item.qty}
                      {item.satuanSaatDijual ? ` ${item.satuanSaatDijual}` : ''} x{' '}
                      {formatRupiah(item.hargaJualSaatDijual)}
                    </span>
                    <span>{formatRupiah(item.subtotal)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-black my-1.5" />

            <div className={`space-y-0.5 ${printDetailSizeClass}`}>
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(transaction.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Diskon</span>
                <span>
                  {transaction.diskon > 0 ? `-${formatRupiah(transaction.diskon)}` : formatRupiah(0)}
                </span>
              </div>
              <div className={`flex justify-between font-bold ${printTotalSizeClass} pt-0.5`}>
                <span>Total</span>
                <span>{formatRupiah(transaction.total)}</span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span>Bayar ({paymentLabel(transaction.metodePembayaran)})</span>
                <span>{formatRupiah(transaction.jumlahBayar)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kembalian</span>
                <span>{formatRupiah(transaction.kembalian)}</span>
              </div>
            </div>

            {hasPrintFooter && (
              <>
                <div className="border-t border-dashed border-black my-2" />
                <div className={`text-center ${printDetailSizeClass} space-y-0.5`}>
                  {printFooterText && (
                    <div className="whitespace-pre-line break-words">{printFooterText}</div>
                  )}
                  {receiptSettings.showBrandFooter && <div>by Esefha Labs</div>}
                </div>
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4 pb-20 sm:pb-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
      >
        <div className="animate-sheet-up w-full max-w-md max-h-[calc(92dvh-5rem)] sm:max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl">
          <div className="pt-3 px-5 pb-3 border-b border-line shrink-0">
            <div className="w-10 h-1.5 bg-line rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {showSuccessBanner && (
                  <CheckCircle2
                    className="animate-success-pop w-6 h-6 text-ok-fg shrink-0"
                    aria-hidden="true"
                  />
                )}
                <h2 id="receipt-modal-title" className="text-base font-bold text-ink truncate">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup struk"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <ReceiptPaperPreview
              transaction={transaction}
              settings={settings}
              receiptSettings={receiptSettings}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-accent-soft text-accent-soft-fg px-3 py-2.5 text-xs sm:text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bagikan ke WA</span>
              </a>

              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-surface-subtle text-ink border border-line px-3 py-2.5 text-xs sm:text-sm font-bold hover:border-accent/60 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cetak {receiptSettings.paperWidth === '80mm' ? '80 mm' : '58 mm'}</span>
              </button>
            </div>

            <div className="pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                {closeLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
      {printPortal}
    </>
  );
};
