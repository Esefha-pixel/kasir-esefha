import {CheckCircle2, MessageCircle, Printer, X} from 'lucide-react';
import React from 'react';
import {createPortal} from 'react-dom';
import type {PaymentMethod, StoreSettings, TransactionRecord} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';

interface ReceiptModalProps {
  transaction: TransactionRecord;
  settings: StoreSettings;
  title?: string;
  showSuccessBanner?: boolean;
  closeLabel?: string;
  onClose: () => void;
}

function paymentLabel(method: PaymentMethod): string {
  if (method === 'tunai') return 'Tunai';
  if (method === 'transfer') return 'Transfer';
  return 'QRIS';
}

export function buildWhatsAppReceiptText(
  tx: TransactionRecord,
  settings: StoreSettings,
): string {
  const lines: string[] = [];
  lines.push(`*${settings.namaUsaha}*`);
  if (settings.alamat.trim()) {
    lines.push(settings.alamat.trim());
  }
  if (settings.whatsapp.trim()) {
    lines.push(`WA: ${settings.whatsapp.trim()}`);
  }
  lines.push('------------------------------');
  lines.push(`No: ${tx.id}`);
  lines.push(`Waktu: ${formatDateTimeId(tx.createdAt)}`);
  if ((tx.status ?? 'selesai') === 'dibatalkan') {
    lines.push('Status: *DIBATALKAN*');
  }
  lines.push('------------------------------');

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
  lines.push('------------------------------');
  lines.push('Terima kasih telah berbelanja');
  lines.push('by Esefha Labs');

  return lines.join('\n');
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
  title = 'Struk Transaksi',
  showSuccessBanner = false,
  closeLabel = 'Tutup',
  onClose,
}) => {
  const isCanceled = (transaction.status ?? 'selesai') === 'dibatalkan';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    buildWhatsAppReceiptText(transaction, settings),
  )}`;

  const handlePrint = () => {
    window.print();
  };

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="receipt-print-root" aria-hidden="true">
            <div className="text-center mb-2">
              {settings.logoDataUrl && (
                <img
                  src={settings.logoDataUrl}
                  alt={settings.namaUsaha}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-contain mx-auto mb-1 grayscale"
                />
              )}
              <div className="font-bold text-xs uppercase">{settings.namaUsaha}</div>
              {settings.alamat.trim() && (
                <div className="text-[10px] whitespace-pre-line">{settings.alamat.trim()}</div>
              )}
              {settings.whatsapp.trim() && (
                <div className="text-[10px]">WA: {settings.whatsapp.trim()}</div>
              )}
            </div>

            <div className="border-t border-dashed border-black my-1.5" />

            <div className="text-[10px] space-y-0.5">
              <div>No: {transaction.id}</div>
              <div>Tgl: {formatDateTimeId(transaction.createdAt)}</div>
              {isCanceled && <div className="font-bold">STATUS: DIBATALKAN</div>}
            </div>

            <div className="border-t border-dashed border-black my-1.5" />

            <div className="space-y-1 text-[10px]">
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

            <div className="space-y-0.5 text-[10px]">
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
              <div className="flex justify-between font-bold text-[11px] pt-0.5">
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

            <div className="border-t border-dashed border-black my-2" />

            <div className="text-center text-[10px] space-y-0.5">
              <div>Terima kasih</div>
              <div>by Esefha Labs</div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
      >
        <div className="animate-sheet-up w-full max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl">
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
            <div className="mx-auto max-w-[300px] rounded-xl bg-white text-slate-900 border border-slate-200 p-4 font-mono text-xs leading-relaxed shadow-xs">
              <div className="text-center space-y-1">
                {settings.logoDataUrl && (
                  <img
                    src={settings.logoDataUrl}
                    alt={settings.namaUsaha}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-contain mx-auto rounded-lg"
                  />
                )}
                <p className="font-bold text-sm text-slate-900">{settings.namaUsaha}</p>
                {settings.alamat.trim() && (
                  <p className="text-[11px] text-slate-600 whitespace-pre-line">
                    {settings.alamat.trim()}
                  </p>
                )}
                {settings.whatsapp.trim() && (
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    WA: {settings.whatsapp.trim()}
                  </p>
                )}
              </div>

              <div className="border-t border-dashed border-slate-300 my-3" />

              <div className="space-y-0.5 text-[11px] text-slate-700 tabular-nums">
                <p>No: {transaction.id}</p>
                <p>Waktu: {formatDateTimeId(transaction.createdAt)}</p>
                {isCanceled && (
                  <p className="font-bold text-red-700 pt-0.5">STATUS: DIBATALKAN</p>
                )}
              </div>

              <div className="border-t border-dashed border-slate-300 my-3" />

              <ul className="space-y-2 text-[11px]">
                {transaction.items.map((item, idx) => (
                  <li key={`${item.productId}-${idx}`}>
                    <p className="font-semibold text-slate-900">{item.namaSaatDijual}</p>
                    <div className="flex items-center justify-between gap-2 text-slate-700 tabular-nums">
                      <span>
                        {item.qty}
                        {item.satuanSaatDijual ? ` ${item.satuanSaatDijual}` : ''} x{' '}
                        {formatRupiah(item.hargaJualSaatDijual)}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="border-t border-dashed border-slate-300 my-3" />

              <div className="space-y-1 text-[11px] tabular-nums">
                <div className="flex justify-between text-slate-700">
                  <span>Subtotal</span>
                  <span>{formatRupiah(transaction.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Diskon</span>
                  <span>
                    {transaction.diskon > 0
                      ? `-${formatRupiah(transaction.diskon)}`
                      : formatRupiah(0)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-xs text-slate-900 pt-1">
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

              <div className="border-t border-dashed border-slate-300 my-3" />

              <div className="text-center text-[11px] text-slate-600 space-y-0.5">
                <p>Terima kasih telah berbelanja</p>
                <p className="font-semibold text-slate-800">by Esefha Labs</p>
              </div>
            </div>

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
                <span>Cetak 58 mm</span>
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
