import {isDemoStorageMode, isFreeLocalMode} from '../db/indexedDb';

export type ReceiptLogoSize = 'kecil' | 'sedang';
export type ReceiptPaperWidth = '58mm' | '80mm';
export type ReceiptFontSize = 'normal' | 'besar';
export type ReceiptFormat = 'standar' | 'ringkas' | 'profesional';

export const MAX_RECEIPT_FOOTER_LENGTH = 120;
export const RECEIPT_CASHIER_LABEL = 'Petugas Kasir';
export const FREE_WATERMARK_TEXT = 'disupport oleh mejanota.web.id';

let runtimeWatermarkLocked = true;

export function setReceiptWatermarkLocked(locked: boolean): void {
  runtimeWatermarkLocked = Boolean(locked);
}

export function isReceiptWatermarkLocked(): boolean {
  return runtimeWatermarkLocked || isFreeLocalMode();
}

export interface ReceiptSettings {
  showLogo: boolean;
  logoSize: ReceiptLogoSize;
  showStoreName: boolean;
  showAddress: boolean;
  showWhatsapp: boolean;
  footerNote: string;
  showBrandFooter: boolean;
  paperWidth: ReceiptPaperWidth;
  fontSize: ReceiptFontSize;
  showTransactionNumber: boolean;
  showCashierName: boolean;
  showDate: boolean;
  receiptFormat: ReceiptFormat;
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  showLogo: true,
  logoSize: 'sedang',
  showStoreName: true,
  showAddress: true,
  showWhatsapp: true,
  footerNote: 'Terima kasih telah berbelanja',
  showBrandFooter: true,
  paperWidth: '58mm',
  fontSize: 'normal',
  showTransactionNumber: true,
  showCashierName: true,
  showDate: true,
  receiptFormat: 'standar',
};

const RECEIPT_SETTINGS_STORAGE_KEY = 'kasir_esefha_receipt_settings_v1';

let demoMemoryReceiptSettings: ReceiptSettings = {...DEFAULT_RECEIPT_SETTINGS};

export function resetDemoReceiptSettings(): void {
  demoMemoryReceiptSettings = {...DEFAULT_RECEIPT_SETTINGS};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeReceiptSettings(raw: unknown): ReceiptSettings {
  if (!isRecord(raw)) {
    return {...DEFAULT_RECEIPT_SETTINGS};
  }

  return {
    showLogo:
      typeof raw.showLogo === 'boolean' ? raw.showLogo : DEFAULT_RECEIPT_SETTINGS.showLogo,
    logoSize: raw.logoSize === 'kecil' || raw.logoSize === 'sedang'
      ? raw.logoSize
      : DEFAULT_RECEIPT_SETTINGS.logoSize,
    showStoreName:
      typeof raw.showStoreName === 'boolean'
        ? raw.showStoreName
        : DEFAULT_RECEIPT_SETTINGS.showStoreName,
    showAddress:
      typeof raw.showAddress === 'boolean'
        ? raw.showAddress
        : DEFAULT_RECEIPT_SETTINGS.showAddress,
    showWhatsapp:
      typeof raw.showWhatsapp === 'boolean'
        ? raw.showWhatsapp
        : DEFAULT_RECEIPT_SETTINGS.showWhatsapp,
    footerNote:
      typeof raw.footerNote === 'string'
        ? raw.footerNote.slice(0, MAX_RECEIPT_FOOTER_LENGTH)
        : DEFAULT_RECEIPT_SETTINGS.footerNote,
    showBrandFooter:
      typeof raw.showBrandFooter === 'boolean'
        ? raw.showBrandFooter
        : DEFAULT_RECEIPT_SETTINGS.showBrandFooter,
    paperWidth:
      raw.paperWidth === '80mm' || raw.paperWidth === '58mm'
        ? raw.paperWidth
        : DEFAULT_RECEIPT_SETTINGS.paperWidth,
    fontSize:
      raw.fontSize === 'besar' || raw.fontSize === 'normal'
        ? raw.fontSize
        : DEFAULT_RECEIPT_SETTINGS.fontSize,
    showTransactionNumber:
      typeof raw.showTransactionNumber === 'boolean'
        ? raw.showTransactionNumber
        : DEFAULT_RECEIPT_SETTINGS.showTransactionNumber,
    showCashierName:
      typeof raw.showCashierName === 'boolean'
        ? raw.showCashierName
        : DEFAULT_RECEIPT_SETTINGS.showCashierName,
    showDate:
      typeof raw.showDate === 'boolean' ? raw.showDate : DEFAULT_RECEIPT_SETTINGS.showDate,
    receiptFormat:
      raw.receiptFormat === 'ringkas' ||
      raw.receiptFormat === 'profesional' ||
      raw.receiptFormat === 'standar'
        ? raw.receiptFormat
        : DEFAULT_RECEIPT_SETTINGS.receiptFormat,
  };
}

export function loadReceiptSettings(): ReceiptSettings {
  const watermarkLocked = isReceiptWatermarkLocked();
  if (isDemoStorageMode()) {
    return watermarkLocked
      ? {...demoMemoryReceiptSettings, showBrandFooter: true}
      : {...demoMemoryReceiptSettings};
  }
  if (typeof window === 'undefined') {
    return {...DEFAULT_RECEIPT_SETTINGS};
  }
  try {
    const raw = window.localStorage.getItem(RECEIPT_SETTINGS_STORAGE_KEY);
    if (!raw) return {...DEFAULT_RECEIPT_SETTINGS};
    const parsed: unknown = JSON.parse(raw);
    const normalized = normalizeReceiptSettings(parsed);
    return watermarkLocked ? {...normalized, showBrandFooter: true} : normalized;
  } catch {
    return {...DEFAULT_RECEIPT_SETTINGS};
  }
}

export function saveReceiptSettings(next: ReceiptSettings): ReceiptSettings {
  const watermarkLocked = isReceiptWatermarkLocked();
  const normalized = normalizeReceiptSettings(
    watermarkLocked ? {...next, showBrandFooter: true} : next,
  );
  if (isDemoStorageMode()) {
    demoMemoryReceiptSettings = normalized;
    return {...normalized};
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECEIPT_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage quota errors
    }
  }
  return normalized;
}

export function resetReceiptSettingsToDefault(): ReceiptSettings {
  return saveReceiptSettings(DEFAULT_RECEIPT_SETTINGS);
}
