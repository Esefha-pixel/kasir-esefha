import {
  AlertTriangle,
  Banknote,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Landmark,
  Minus,
  Percent,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createTransaction,
  createTransactionId,
  DEMO_LIMITS,
  getActiveShift,
  getNotaDatePrefix,
  loadProducts,
  loadTransactions,
  type CashierLayout,
  type CustomerRecord,
  type PaymentMethod,
  type ProductItem,
  type ShiftRecord,
  type StoreSettings,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatRupiah, parseDigitsInput} from '../utils/format';
import type {DisplayStylePreference, FontSizePreference} from '../utils/displayPreferences';
import {getEsefhaIconChipStyle, getIconFgStyle} from '../utils/iconColors';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {BarcodeScannerPage, isBarcodeScannerSupported} from './BarcodeScannerPage';
import {CustomersPage} from './CustomersPage';
import {EsefhaIcon} from './icons/EsefhaIcon';
import {ReceiptPage} from './ReceiptPage';
import {ShiftPage} from './ShiftPage';
import {useBackHandler} from '../utils/mobileBackStack';
import {AdaptivePanel} from './SurfaceLayer';

interface CashierPageProps {
  isActive?: boolean;
  dataRefreshNonce?: number;
  settings: StoreSettings;
  displayStyle?: DisplayStylePreference;
  fontSize?: FontSizePreference;
  onGoToProducts: () => void;
  onTransactionStateChange?: (hasActiveTransaction: boolean) => void;
  onCartSummaryChange?: (summary: {itemCount: number; grandTotal: number}) => void;
  onCartProductIdsChange?: (ids: string[]) => void;
  ownerDeletedWarnings?: Array<{id: string; nama: string}>;
  isTrialExpired?: boolean;
  isDemoMode?: boolean;
  transactionCount?: number;
  onOpenDemoLimit?: (reason: 'transaction' | 'product') => void;
  onOpenLicense?: () => void;
  activeCashier?: ActiveCashierSession;
}

interface CartEntry {
  productId: string;
  qty: number;
  priceAtAdd: number;
}

type DiscountMode = 'rp' | 'persen';
type CashierTab =
  | {kind: 'favorit'}
  | {kind: 'sering'}
  | {kind: 'semua'}
  | {kind: 'kategori'; value: string};

const STANDARD_CASH_DENOMINATIONS = [
  5000,
  10000,
  20000,
  50000,
  100000,
  150000,
  200000,
  300000,
  500000,
  1000000,
];

function formatCompactCashLabel(amount: number): string {
  if (amount >= 1000000 && amount % 1000000 === 0) {
    return `${amount / 1000000}jt`;
  }
  if (amount >= 1000 && amount % 1000 === 0) {
    return `${amount / 1000}rb`;
  }
  return formatRupiah(amount);
}

function getSmartQuickCashOptions(grandTotal: number): Array<{label: string; amount: number}> {
  if (grandTotal <= 0) {
    return [
      {label: '20rb', amount: 20000},
      {label: '50rb', amount: 50000},
      {label: '100rb', amount: 100000},
    ];
  }

  const next50k = Math.ceil((grandTotal + 1) / 50000) * 50000;
  const next100k = Math.ceil((grandTotal + 1) / 100000) * 100000;
  const candidates = Array.from(
    new Set([...STANDARD_CASH_DENOMINATIONS, next50k, next100k, next100k + 100000]),
  )
    .filter((amount) => amount > grandTotal)
    .sort((a, b) => a - b)
    .slice(0, 3);

  return candidates.map((amount) => ({
    label: formatCompactCashLabel(amount),
    amount,
  }));
}

const LIST_ROW_METRICS: Record<
  DisplayStylePreference,
  Record<FontSizePreference, {height: number; rowClass: string; titleClass: string; metaClass: string}>
> = {
  ringkas: {
    normal: {
      height: 48,
      rowClass: 'h-[48px] pl-3 pr-2',
      titleClass: 'text-sm font-medium text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight',
    },
    besar: {
      height: 52,
      rowClass: 'h-[52px] pl-3 pr-2',
      titleClass: 'text-sm font-medium text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight',
    },
    sangat_besar: {
      height: 58,
      rowClass: 'h-[58px] pl-3 pr-2',
      titleClass: 'text-sm font-medium text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight',
    },
  },
  nyaman: {
    normal: {
      height: 54,
      rowClass: 'h-[54px] pl-3.5 pr-2.5',
      titleClass: 'text-sm font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
    besar: {
      height: 58,
      rowClass: 'h-[58px] pl-3.5 pr-2.5',
      titleClass: 'text-sm font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
    sangat_besar: {
      height: 64,
      rowClass: 'h-[64px] pl-3.5 pr-2.5',
      titleClass: 'text-sm font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
  },
  besar: {
    normal: {
      height: 64,
      rowClass: 'h-[64px] pl-3.5 pr-3',
      titleClass: 'text-base font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
    besar: {
      height: 68,
      rowClass: 'h-[68px] pl-3.5 pr-3',
      titleClass: 'text-base font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
    sangat_besar: {
      height: 74,
      rowClass: 'h-[74px] pl-3.5 pr-3',
      titleClass: 'text-base font-semibold text-ink truncate leading-tight',
      metaClass: 'text-xs truncate leading-tight mt-0.5',
    },
  },
};

const GRID_ROW_METRICS: Record<
  DisplayStylePreference,
  Record<FontSizePreference, {height: number; rowClass: string; cellPadClass: string; titleClass: string}>
> = {
  ringkas: {
    normal: {
      height: 112,
      rowClass: 'h-[112px]',
      cellPadClass: 'p-2',
      titleClass: 'text-xs sm:text-sm font-medium text-ink leading-snug line-clamp-2',
    },
    besar: {
      height: 118,
      rowClass: 'h-[118px]',
      cellPadClass: 'p-2',
      titleClass: 'text-xs sm:text-sm font-medium text-ink leading-snug line-clamp-2',
    },
    sangat_besar: {
      height: 126,
      rowClass: 'h-[126px]',
      cellPadClass: 'p-2',
      titleClass: 'text-xs sm:text-sm font-medium text-ink leading-snug line-clamp-2',
    },
  },
  nyaman: {
    normal: {
      height: 126,
      rowClass: 'h-[126px]',
      cellPadClass: 'p-2.5',
      titleClass: 'text-sm font-semibold text-ink leading-snug line-clamp-2',
    },
    besar: {
      height: 132,
      rowClass: 'h-[132px]',
      cellPadClass: 'p-2.5',
      titleClass: 'text-sm font-semibold text-ink leading-snug line-clamp-2',
    },
    sangat_besar: {
      height: 140,
      rowClass: 'h-[140px]',
      cellPadClass: 'p-2.5',
      titleClass: 'text-sm font-semibold text-ink leading-snug line-clamp-2',
    },
  },
  besar: {
    normal: {
      height: 144,
      rowClass: 'h-[144px]',
      cellPadClass: 'p-3',
      titleClass: 'text-sm sm:text-base font-semibold text-ink leading-snug line-clamp-2',
    },
    besar: {
      height: 152,
      rowClass: 'h-[152px]',
      cellPadClass: 'p-3',
      titleClass: 'text-sm sm:text-base font-semibold text-ink leading-snug line-clamp-2',
    },
    sangat_besar: {
      height: 160,
      rowClass: 'h-[160px]',
      cellPadClass: 'p-3',
      titleClass: 'text-sm sm:text-base font-semibold text-ink leading-snug line-clamp-2',
    },
  },
};

const OVERSCAN_ROWS = 4;

export const CashierPage: React.FC<CashierPageProps> = ({
  isActive = true,
  dataRefreshNonce = 0,
  settings,
  displayStyle = 'ringkas',
  fontSize = 'normal',
  onGoToProducts,
  onTransactionStateChange,
  onCartSummaryChange,
  onCartProductIdsChange,
  ownerDeletedWarnings,
  isTrialExpired = false,
  isDemoMode = false,
  transactionCount = 0,
  onOpenDemoLimit,
  onOpenLicense,
  activeCashier,
}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [soldCounts, setSoldCounts] = useState<Map<string, number>>(() => new Map());
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTabKey, setActiveTabKey] = useState<string>('semua');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyValue, setEditingQtyValue] = useState('');

  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isCartExpanded, setIsCartExpanded] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('rp');
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [cashInput, setCashInput] = useState('');

  const [txId, setTxId] = useState<string>(() => createTransactionId());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingLockRef = useRef(false);
  const onCartProductIdsChangeRef = useRef(onCartProductIdsChange);
  onCartProductIdsChangeRef.current = onCartProductIdsChange;

  useEffect(() => {
    onCartProductIdsChangeRef.current?.(cart.map((entry) => entry.productId));
  }, [cart]);

  useEffect(() => {
    return () => {
      onCartProductIdsChangeRef.current?.([]);
    };
  }, []);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [totalPulseKey, setTotalPulseKey] = useState(0);
  const [completedTx, setCompletedTx] = useState<TransactionRecord | null>(null);

  useBackHandler(isActive && Boolean(completedTx), () => setCompletedTx(null));
  useBackHandler(isActive && isScannerOpen, () => setIsScannerOpen(false));

  useEffect(() => {
    if (!isActive || isSubmitting || completedTx || cart.length > 0) return;
    if (!txId.startsWith(getNotaDatePrefix())) {
      setTxId(createTransactionId());
    }
  }, [isActive, isSubmitting, completedTx, cart.length, txId]);

  useEffect(() => {
    if (!isPaymentOpen || typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsPaymentOpen(false);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [isPaymentOpen]);

  useEffect(() => {
    if (cart.length <= 4 && isCartExpanded) {
      setIsCartExpanded(false);
    }
  }, [cart.length, isCartExpanded]);
  const [activeShift, setActiveShift] = useState<ShiftRecord | null>(null);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSpacerRef = useRef<HTMLDivElement | null>(null);
  const bottomSpacerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportSize, setViewportSize] = useState({width: 360, height: 420});

  const scannerSupported = useMemo(() => isBarcodeScannerSupported(), []);
  const layoutMode: CashierLayout = settings.cashierLayout === 'kotak' ? 'kotak' : 'daftar';

  useEffect(() => {
    onTransactionStateChange?.(cart.length > 0 || isSubmitting);
  }, [cart.length, isSubmitting, onTransactionStateChange]);

  useEffect(() => {
    return () => {
      onTransactionStateChange?.(false);
    };
  }, [onTransactionStateChange]);

  // Pintasan keyboard khusus layar lebar (>= 1024px): "/" fokus ke pencarian produk
  useEffect(() => {
    if (!isActive) return;

    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (typeof window === 'undefined' || !window.matchMedia('(min-width: 1024px)').matches) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      event.preventDefault();
      const input = searchInputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isActive]);

  const computeSoldCounts = (transactions: TransactionRecord[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status === 'dibatalkan') continue;
      for (const line of tx.items) {
        counts.set(line.productId, (counts.get(line.productId) ?? 0) + line.qty);
      }
    }
    return counts;
  };

  const refreshData = useCallback(async () => {
    const [prodRows, txRows, shiftRow] = await Promise.all([
      loadProducts(),
      loadTransactions(),
      getActiveShift(),
    ]);
    setProducts(prodRows);
    setSoldCounts(computeSoldCounts(txRows));
    setActiveShift(shiftRow);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadProducts(), loadTransactions(), getActiveShift()])
      .then(([prodRows, txRows, shiftRow]) => {
        if (!active) return;
        setProducts(prodRows);
        setSoldCounts(computeSoldCounts(txRows));
        setActiveShift(shiftRow);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isActive || isLoading) return;
    void refreshData();
  }, [isActive, isLoading, refreshData]);

  useEffect(() => {
    if (isLoading || dataRefreshNonce === 0) return;
    void loadProducts().then((rows) => {
      setProducts(rows);
    });
  }, [dataRefreshNonce, isLoading]);

  useEffect(() => {
    if (!isActive) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setViewportSize({
          width: el.clientWidth,
          height: el.clientHeight,
        });
      }
    };

    const raf = window.requestAnimationFrame(updateSize);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => {
        window.cancelAnimationFrame(raf);
        observer.disconnect();
      };
    }

    window.addEventListener('resize', updateSize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateSize);
    };
  }, [isActive, isLoading, products.length]);

  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.productId, entry.qty);
    }
    return map;
  }, [cart]);

  const searchableProducts = useMemo(() => {
    return products.map((item) => ({
      item,
      namaLower: item.nama.toLowerCase(),
      kodeLower: (item.kode ?? '').toLowerCase(),
      barcodeLower: (item.barcode ?? '').toLowerCase(),
      kategoriLower: item.kategori.toLowerCase(),
      satuanLower: item.satuan.toLowerCase(),
    }));
  }, [products]);

  const categoryTabs = useMemo(() => {
    const unique = new Set<string>();
    for (const p of products) {
      const cat = p.kategori.trim();
      if (cat) unique.add(cat);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [products]);

  const activeTab: CashierTab = useMemo(() => {
    if (activeTabKey === 'favorit') return {kind: 'favorit'};
    if (activeTabKey === 'sering') return {kind: 'sering'};
    if (activeTabKey === 'semua') return {kind: 'semua'};
    if (activeTabKey.startsWith('kat:')) {
      return {kind: 'kategori', value: activeTabKey.slice(4)};
    }
    return {kind: 'semua'};
  }, [activeTabKey]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched: ProductItem[] = [];
    for (const entry of searchableProducts) {
      const {item} = entry;
      if (activeTab.kind === 'favorit' && item.favorit !== true) continue;
      if (activeTab.kind === 'sering' && (soldCounts.get(item.id) ?? 0) <= 0) continue;
      if (activeTab.kind === 'kategori' && item.kategori.trim() !== activeTab.value) continue;

      if (q) {
        const hit =
          entry.namaLower.includes(q) ||
          entry.kodeLower.includes(q) ||
          entry.barcodeLower.includes(q) ||
          entry.kategoriLower.includes(q) ||
          entry.satuanLower.includes(q);
        if (!hit) continue;
      }

      matched.push(item);
    }

    if (activeTab.kind === 'sering') {
      matched.sort((a, b) => {
        const diff = (soldCounts.get(b.id) ?? 0) - (soldCounts.get(a.id) ?? 0);
        return diff !== 0 ? diff : a.nama.localeCompare(b.nama, 'id');
      });
    }

    return matched;
  }, [searchableProducts, activeTab, searchQuery, soldCounts]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [searchQuery, activeTabKey, layoutMode]);

  const listMetrics = LIST_ROW_METRICS[displayStyle][fontSize];
  const gridMetrics = GRID_ROW_METRICS[displayStyle][fontSize];
  const gridCols =
    layoutMode === 'kotak'
      ? displayStyle === 'ringkas'
        ? viewportSize.width >= 768
          ? 4
          : viewportSize.width >= 540
            ? 3
            : 2
        : displayStyle === 'besar'
          ? 2
          : viewportSize.width >= 640
            ? 3
            : 2
      : 1;
  const rowHeight = layoutMode === 'kotak' ? gridMetrics.height : listMetrics.height;
  const totalRows = Math.ceil(filteredProducts.length / gridCols);

  const startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
  const visibleRowCapacity = Math.ceil(viewportSize.height / rowHeight);
  const endRow = Math.min(totalRows, startRow + visibleRowCapacity + OVERSCAN_ROWS * 2);

  const topSpacerHeight = startRow * rowHeight;
  const bottomSpacerHeight = Math.max(0, (totalRows - endRow) * rowHeight);

  useLayoutEffect(() => {
    if (topSpacerRef.current) {
      topSpacerRef.current.style.height = `${topSpacerHeight}px`;
    }
    if (bottomSpacerRef.current) {
      bottomSpacerRef.current.style.height = `${bottomSpacerHeight}px`;
    }
  }, [topSpacerHeight, bottomSpacerHeight]);

  const visibleRows = useMemo(() => {
    const rows: Array<{rowIndex: number; items: ProductItem[]}> = [];
    for (let r = startRow; r < endRow; r += 1) {
      const startIndex = r * gridCols;
      rows.push({
        rowIndex: r,
        items: filteredProducts.slice(startIndex, startIndex + gridCols),
      });
    }
    return rows;
  }, [filteredProducts, startRow, endRow, gridCols]);

  const detailedCart = useMemo(() => {
    return cart
      .map((entry) => {
        const product = productMap.get(entry.productId);
        if (!product) return null;
        // Pertahankan harga saat item dimasukkan agar tampilan keranjang tidak berubah mendadak di tengah transaksi.
        const unitPrice = Math.max(0, Math.round(entry.priceAtAdd));
        const latestPrice = Math.max(0, Math.round(product.hargaJual));
        return {
          product,
          qty: entry.qty,
          unitPrice,
          latestPrice,
          priceChanged: latestPrice !== unitPrice,
          lineTotal: unitPrice * entry.qty,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [cart, productMap]);

  const priceChangeWarnings = useMemo(
    () => detailedCart.filter((row) => row.priceChanged),
    [detailedCart],
  );

  const activeOwnerDeletedWarnings = useMemo(() => {
    if (!ownerDeletedWarnings || ownerDeletedWarnings.length === 0 || cart.length === 0) {
      return [];
    }
    const cartIds = new Set(cart.map((entry) => entry.productId));
    return ownerDeletedWarnings.filter((item) => cartIds.has(item.id));
  }, [cart, ownerDeletedWarnings]);

  const applyLatestCartPrices = () => {
    setCart((prev) =>
      prev.map((entry) => {
        const product = productMap.get(entry.productId);
        if (!product) return entry;
        return {...entry, priceAtAdd: Math.max(0, Math.round(product.hargaJual))};
      }),
    );
    bumpTotalBar();
  };

  const totalItemsCount = useMemo(
    () => detailedCart.reduce((sum, item) => sum + item.qty, 0),
    [detailedCart],
  );

  const subtotal = useMemo(
    () => detailedCart.reduce((sum, item) => sum + item.lineTotal, 0),
    [detailedCart],
  );

  const discountRupiah = useMemo(() => {
    if (subtotal <= 0 || discountInput.trim() === '') return 0;
    const raw = Number(discountInput);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    if (discountMode === 'persen') {
      const pct = Math.min(100, Math.round(raw));
      return Math.min(subtotal, Math.round((subtotal * pct) / 100));
    }
    return Math.min(subtotal, Math.round(raw));
  }, [subtotal, discountMode, discountInput]);

  const grandTotal = Math.max(0, subtotal - discountRupiah);

  useEffect(() => {
    onCartSummaryChange?.({itemCount: totalItemsCount, grandTotal});
  }, [totalItemsCount, grandTotal, onCartSummaryChange]);

  useEffect(() => {
    return () => {
      onCartSummaryChange?.({itemCount: 0, grandTotal: 0});
    };
  }, [onCartSummaryChange]);

  const cashReceived = useMemo(() => {
    if (cashInput.trim() === '') return 0;
    const parsed = Number(cashInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
  }, [cashInput]);

  const cashShortfall =
    paymentMethod === 'tunai' && cashReceived < grandTotal ? grandTotal - cashReceived : 0;
  const cashChange =
    paymentMethod === 'tunai' && cashReceived >= grandTotal ? cashReceived - grandTotal : 0;
  const isCashInsufficient = paymentMethod === 'tunai' && cashReceived < grandTotal;
  const smartQuickCashOptions = useMemo(
    () => getSmartQuickCashOptions(grandTotal),
    [grandTotal],
  );

  const bumpTotalBar = () => {
    setTotalPulseKey((prev) => prev + 1);
  };

  const addOrIncrementItem = (product: ProductItem) => {
    setErrorMessage(null);
    const currentQty = cartQtyMap.get(product.id) ?? 0;

    if (product.jenis === 'produk' && product.stok !== null) {
      if (product.stok <= 0) {
        setErrorMessage(`Stok "${product.nama}" sudah habis.`);
        return false;
      }
      if (currentQty + 1 > product.stok) {
        setErrorMessage(`Jumlah "${product.nama}" mencapai batas stok (${product.stok}).`);
        return false;
      }
    }

    setCart((prev) => {
      const existing = prev.find((e) => e.productId === product.id);
      if (existing) {
        return prev.map((e) =>
          e.productId === product.id ? {...e, qty: e.qty + 1} : e,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          qty: 1,
          priceAtAdd: Math.max(0, Math.round(product.hargaJual)),
        },
      ];
    });
    bumpTotalBar();
    return true;
  };

  const updateItemQty = (productId: string, nextQty: number) => {
    setErrorMessage(null);
    const product = productMap.get(productId);
    if (!product) return;

    const cleanQty = Math.trunc(nextQty);
    if (cleanQty <= 0) {
      setCart((prev) => prev.filter((e) => e.productId !== productId));
      bumpTotalBar();
      return;
    }

    if (product.jenis === 'produk' && product.stok !== null && cleanQty > product.stok) {
      setErrorMessage(`Stok "${product.nama}" hanya tersedia ${product.stok}.`);
      return;
    }

    setCart((prev) => {
      const exists = prev.some((e) => e.productId === productId);
      if (!exists) {
        return [
          ...prev,
          {
            productId,
            qty: cleanQty,
            priceAtAdd: Math.max(0, Math.round(product.hargaJual)),
          },
        ];
      }
      return prev.map((e) => (e.productId === productId ? {...e, qty: cleanQty} : e));
    });
    bumpTotalBar();
  };

  const removeItem = (productId: string) => {
    setErrorMessage(null);
    setCart((prev) => prev.filter((e) => e.productId !== productId));
    bumpTotalBar();
  };

  const clearCart = () => {
    setErrorMessage(null);
    setCart([]);
    setSelectedCustomer(null);
    setDiscountInput('');
    setDiscountOpen(false);
    setIsCartExpanded(false);
    setCashInput('');
    setEditingQtyId(null);
    setIsPaymentOpen(false);
  };

  const startEditingQty = (productId: string, currentQty: number) => {
    setEditingQtyId(productId);
    setEditingQtyValue(String(currentQty));
  };

  const commitEditingQty = (productId: string) => {
    if (editingQtyId !== productId) return;
    const trimmed = editingQtyValue.trim();
    setEditingQtyId(null);
    if (trimmed === '') return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    updateItemQty(productId, parsed);
  };

  const handleExactCodeMatch = (rawCode: string, fromScanner: boolean): boolean => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return false;

    const exactMatches = products.filter(
      (p) =>
        p.barcode?.trim().toLowerCase() === clean ||
        p.kode?.trim().toLowerCase() === clean,
    );

    if (exactMatches.length === 1) {
      const added = addOrIncrementItem(exactMatches[0]);
      if (added) {
        setScanNotice(`+1 ${exactMatches[0].nama}`);
        if (!fromScanner) {
          setSearchQuery('');
        }
      }
      return true;
    }

    if (exactMatches.length > 1) {
      setSearchQuery(rawCode.trim());
      setActiveTabKey('semua');
      setScanNotice(`Ditemukan ${exactMatches.length} barang dengan kode "${rawCode.trim()}".`);
      return true;
    }

    if (fromScanner) {
      setErrorMessage(`Barcode "${rawCode.trim()}" belum terdaftar di daftar produk.`);
      setSearchQuery(rawCode.trim());
      setActiveTabKey('semua');
      return true;
    }

    return false;
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const matchedExact = handleExactCodeMatch(searchQuery, false);
      if (
        !matchedExact &&
        typeof window !== 'undefined' &&
        window.matchMedia('(min-width: 1024px)').matches &&
        searchQuery.trim() !== '' &&
        filteredProducts.length > 0
      ) {
        const firstMatch = filteredProducts[0];
        const added = addOrIncrementItem(firstMatch);
        if (added) {
          setScanNotice(`+1 ${firstMatch.nama}`);
          setSearchQuery('');
        }
      }
    }
  };

  const handleCheckout = async () => {
    if (submittingLockRef.current || isSubmitting) return;
    setErrorMessage(null);

    if (isTrialExpired) {
      setErrorMessage('Masa trial Anda telah berakhir. Transaksi baru tidak dapat diproses.');
      return;
    }

    if (isDemoMode && transactionCount >= DEMO_LIMITS.MAX_TRANSACTIONS) {
      onOpenDemoLimit?.('transaction');
      return;
    }

    if (detailedCart.length === 0) {
      setErrorMessage('Pilih minimal satu produk atau jasa terlebih dahulu.');
      return;
    }

    if (paymentMethod === 'tunai') {
      if (cashInput.trim() === '' || cashReceived < grandTotal) {
        setErrorMessage(
          `Pembayaran tunai kurang ${formatRupiah(Math.max(0, grandTotal - cashReceived))}.`,
        );
        return;
      }
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
      const effectiveTxId = txId.startsWith(getNotaDatePrefix())
        ? txId
        : createTransactionId();
      if (effectiveTxId !== txId) {
        setTxId(effectiveTxId);
      }
      const saved = await createTransaction({
        id: effectiveTxId,
        items: detailedCart.map((row) => ({
          productId: row.product.id,
          qty: row.qty,
        })),
        diskon: discountRupiah,
        metodePembayaran: paymentMethod,
        jumlahBayar: paymentMethod === 'tunai' ? cashReceived : grandTotal,
        staffId: activeCashier?.role === 'staff' ? activeCashier.staffId : null,
        staffName: activeCashier?.staffName ?? 'Owner',
        customerId: selectedCustomer?.id ?? null,
        customerName: selectedCustomer?.nama ?? null,
        shiftId: activeShift?.id ?? null,
      });

      setCompletedTx(saved);
      setCart([]);
      setSelectedCustomer(null);
      setDiscountInput('');
      setCashInput('');
      setPaymentMethod('tunai');
      setIsPaymentOpen(false);
      setIsCartExpanded(false);
      setDiscountOpen(false);
      setEditingQtyId(null);
      setTxId(createTransactionId());
      await refreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyelesaikan transaksi. Coba lagi.';
      if (msg.includes('Batas mode demo')) {
        onOpenDemoLimit?.('transaction');
      }
      setErrorMessage(msg);
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="font-kasir py-16 text-center text-sm text-muted">Memuat data kasir...</div>;
  }

  if (products.length === 0 && !completedTx) {
    return (
      <section className="font-kasir flex flex-col items-center justify-center text-center py-10 px-5 bg-surface rounded-2xl">
        <div
          style={getEsefhaIconChipStyle('produk')}
          className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
        >
          <EsefhaIcon
            name="produk"
            variant="active"
            size={28}
          />
        </div>
        <h2 className="text-base font-bold text-ink">Belum ada produk atau jasa</h2>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
          Tambahkan produk atau layanan usaha Anda di menu Produk sebelum mulai bertransaksi.
        </p>
        <button
          type="button"
          onClick={onGoToProducts}
          className="mt-5 min-h-[46px] rounded-xl inline-flex items-center gap-2 bg-accent text-accent-fg px-6 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Isi Menu Produk</span>
        </button>
      </section>
    );
  }

  const checkoutFooterDisabled =
    isTrialExpired ||
    isSubmitting ||
    detailedCart.length === 0 ||
    (paymentMethod === 'tunai' && (cashInput.trim() === '' || isCashInsufficient));

  const checkoutActionLabel = isTrialExpired
    ? 'Trial Berakhir'
    : isSubmitting
      ? 'Memproses...'
      : `Bayar ${formatRupiah(grandTotal)}`;

  const renderCheckoutBody = (variant: 'mobile' | 'desktop') => {
    const isDesktop = variant === 'desktop';
    const discountInputId = isDesktop ? 'kasir-diskon-desktop' : 'kasir-diskon';
    const cashInputId = isDesktop ? 'kasir-uang-tunai-desktop' : 'kasir-uang-tunai';
    const shouldCollapseCart = detailedCart.length > 4 && !isCartExpanded;
    const displayedCart = shouldCollapseCart ? detailedCart.slice(0, 4) : detailedCart;
    const hiddenItemsCount = Math.max(0, detailedCart.length - displayedCart.length);

    return (
      <div className={isDesktop ? 'space-y-3' : 'space-y-2.5'}>
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl bg-danger-bg text-danger-fg px-3 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2"
          >
            <span>{errorMessage}</span>
            {isTrialExpired && onOpenLicense && (
              <button
                type="button"
                onClick={onOpenLicense}
                className="underline font-bold cursor-pointer"
              >
                Buka Lisensi →
              </button>
            )}
          </div>
        )}

        {activeOwnerDeletedWarnings.length > 0 && (
          <div
            role="alert"
            className="rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3 py-2 text-xs space-y-1"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                {activeOwnerDeletedWarnings.map((item) => (
                  <p key={item.id} className="font-semibold">
                    Produk {item.nama} sudah dihapus oleh Owner
                  </p>
                ))}
                <p className="font-normal opacity-90">
                  Transaksi ini tetap bisa diselesaikan. Produk akan dihapus dari perangkat setelah transaksi selesai.
                </p>
              </div>
            </div>
          </div>
        )}

        {priceChangeWarnings.length > 0 && (
          <div
            role="alert"
            className="rounded-xl bg-warn-bg text-warn-fg px-3 py-2 text-xs space-y-1.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold">Perubahan harga dari perangkat lain</p>
                <ul className="space-y-0.5">
                  {priceChangeWarnings.map((item) => (
                    <li key={item.product.id} className="truncate">
                      <span className="font-medium">{item.product.nama}</span>:{' '}
                      <span className="font-kasir-num">{formatRupiah(item.unitPrice)}</span>{' '}
                      → <span className="font-kasir-num font-bold">{formatRupiah(item.latestPrice)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              onClick={applyLatestCartPrices}
              className="min-h-[36px] w-full rounded-lg bg-surface text-ink px-3 text-xs font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              Perbarui ke Harga Terbaru
            </button>
          </div>
        )}

        {detailedCart.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-muted">
              {isDesktop
                ? 'Keranjang masih kosong. Pilih barang di sebelah kiri atau tekan "/" untuk mencari.'
                : 'Keranjang masih kosong. Ketuk barang di daftar kasir untuk memulai.'}
            </p>
            {!isDesktop && (
              <button
                type="button"
                onClick={() => setIsPaymentOpen(false)}
                className="min-h-[42px] rounded-xl bg-surface-subtle px-5 text-sm font-semibold text-ink cursor-pointer"
              >
                Kembali ke Daftar Barang
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-surface overflow-hidden">
              <ul className="divide-y divide-dashed divide-line">
                {displayedCart.map(({product, qty, unitPrice, lineTotal}) => {
                  const isEditingThis = editingQtyId === product.id;
                  const atStockLimit =
                    product.jenis === 'produk' &&
                    product.stok !== null &&
                    qty >= product.stok;
                  return (
                    <li
                      key={product.id}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink truncate leading-tight">
                          {product.nama}
                        </p>
                        <p className="font-kasir-num text-xs text-muted truncate leading-tight">
                          {formatRupiah(unitPrice)}
                          {product.satuan ? ` / ${product.satuan}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center rounded-lg bg-surface-subtle">
                          <button
                            type="button"
                            onClick={() => updateItemQty(product.id, qty - 1)}
                            aria-label={
                              qty === 1
                                ? `Hapus ${product.nama} dari keranjang`
                                : `Kurangi jumlah ${product.nama}`
                            }
                            className="min-w-[34px] min-h-[38px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                          >
                            {qty === 1 ? (
                              <Trash2 className="w-3.5 h-3.5 text-danger-fg" aria-hidden="true" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>

                          {isEditingThis ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              value={editingQtyValue}
                              autoFocus
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) =>
                                setEditingQtyValue(parseDigitsInput(e.target.value))
                              }
                              onBlur={() => commitEditingQty(product.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditingQty(product.id);
                                } else if (e.key === 'Escape') {
                                  setEditingQtyId(null);
                                }
                              }}
                              aria-label={`Ketik jumlah ${product.nama}`}
                              className="w-11 min-h-[38px] rounded-md px-1 bg-field ring-2 ring-accent text-center font-kasir-num text-xs font-bold text-ink focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingQty(product.id, qty)}
                              aria-label={`Ketik jumlah ${product.nama}`}
                              className="min-w-[28px] min-h-[38px] px-1 text-ink font-kasir-num text-xs font-bold text-center cursor-pointer"
                            >
                              {qty}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => updateItemQty(product.id, qty + 1)}
                            disabled={atStockLimit}
                            aria-label={`Tambah jumlah ${product.nama}`}
                            className="min-w-[34px] min-h-[38px] flex items-center justify-center text-ink hover:text-accent disabled:opacity-35 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <span className="font-kasir-num text-right text-sm font-bold text-ink min-w-[68px] whitespace-nowrap">
                          {formatRupiah(lineTotal)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {detailedCart.length > 4 && (
                <button
                  type="button"
                  onClick={() => setIsCartExpanded((prev) => !prev)}
                  className="w-full min-h-[36px] border-t border-dashed border-line px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-accent hover:bg-surface-subtle/60 transition-colors cursor-pointer"
                >
                  <span>
                    {isCartExpanded
                      ? 'Ringkas daftar item'
                      : `Lihat ${hiddenItemsCount} item lainnya (${detailedCart.length} baris)`}
                  </span>
                  {isCartExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            {/* Kontrol Pelanggan & Diskon 1 baris ringkas tanpa kotak berlapis */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 divide-x divide-line rounded-xl bg-surface-subtle overflow-hidden">
                <div className="flex items-center min-w-0">
                  <button
                    type="button"
                    onClick={() => setIsCustomerPickerOpen(true)}
                    className="flex-1 min-w-0 min-h-[42px] px-2.5 flex items-center gap-1.5 text-left hover:bg-surface/60 transition-colors cursor-pointer"
                  >
                    <EsefhaIcon
                      name="pelanggan"
                      variant={selectedCustomer ? 'active' : 'inactive'}
                      size={16}
                      className="shrink-0"
                      aria-hidden={true}
                    />
                    <span className="text-xs font-medium text-ink truncate">
                      {selectedCustomer ? selectedCustomer.nama : 'Pelanggan Umum'}
                    </span>
                  </button>
                  {selectedCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomer(null);
                        if (
                          discountMode === 'persen' &&
                          discountInput === String(selectedCustomer.diskonPersen)
                        ) {
                          setDiscountInput('');
                        }
                      }}
                      aria-label="Hapus pelanggan terpilih"
                      className="min-h-[42px] min-w-[34px] flex items-center justify-center text-muted hover:text-danger-fg cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDiscountOpen((prev) => !prev)}
                  aria-expanded={discountOpen}
                  className="min-w-0 min-h-[42px] px-2.5 flex items-center justify-between gap-1.5 text-left hover:bg-surface/60 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Percent className="w-3.5 h-3.5 shrink-0" style={getIconFgStyle('amber')} aria-hidden="true" />
                    <span
                      className={`text-xs truncate ${
                        discountRupiah > 0
                          ? 'font-semibold font-kasir-num text-danger-fg'
                          : 'font-medium text-ink'
                      }`}
                    >
                      {discountRupiah > 0 ? `-${formatRupiah(discountRupiah)}` : 'Diskon'}
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-accent shrink-0">
                    {discountOpen ? 'Tutup' : discountRupiah > 0 ? 'Ubah' : 'Atur'}
                  </span>
                </button>
              </div>

              {discountOpen && (
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl bg-surface-subtle p-1 gap-0.5 shrink-0">
                    {(['rp', 'persen'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setDiscountMode(mode);
                          setDiscountInput('');
                        }}
                        className={`min-h-[36px] min-w-[40px] rounded-lg px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                          discountMode === mode
                            ? 'bg-surface text-accent shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {mode === 'rp' ? 'Rp' : '%'}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 min-w-0">
                    {discountMode === 'rp' && (
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted pointer-events-none">
                        Rp
                      </span>
                    )}
                    <input
                      id={discountInputId}
                      type="text"
                      inputMode="numeric"
                      value={discountInput}
                      onChange={(e) => {
                        const digits = parseDigitsInput(e.target.value);
                        if (discountMode === 'persen' && digits !== '') {
                          setDiscountInput(String(Math.min(100, Number(digits))));
                        } else {
                          setDiscountInput(digits);
                        }
                      }}
                      placeholder={discountMode === 'rp' ? '0' : '0 - 100'}
                      aria-label="Nominal diskon"
                      className={`w-full min-h-[42px] rounded-xl bg-field border border-line py-1.5 font-kasir-num text-right text-sm font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent ${
                        discountMode === 'rp' ? 'pl-8 pr-3' : 'pl-3 pr-7'
                      }`}
                    />
                    {discountMode === 'persen' && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted pointer-events-none">
                        %
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {(discountRupiah > 0 || isDesktop) && (
              <div className="border-t border-b border-dashed border-line py-2 space-y-1 text-xs sm:text-sm">
                {(discountRupiah > 0 || isDesktop) && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Subtotal ({totalItemsCount} item)</span>
                    <span className="font-kasir-num text-right font-medium text-ink">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>
                )}
                {discountRupiah > 0 && (
                  <div className="flex items-center justify-between text-muted">
                    <span>Diskon</span>
                    <span className="font-kasir-num text-right font-semibold text-danger-fg">
                      -{formatRupiah(discountRupiah)}
                    </span>
                  </div>
                )}
                {isDesktop && (
                  <div className="pt-1 border-t border-dashed border-line flex items-center justify-between text-base font-bold text-ink">
                    <span>Total Tagihan</span>
                    <span
                      key={totalPulseKey}
                      className="font-kasir-num text-right text-lg animate-total-bump"
                    >
                      {formatRupiah(grandTotal)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Metode bayar 1 strip segmen menyatu tanpa kotak-kotak terpisah */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted">Metode Bayar</span>
              <div className="grid grid-cols-3 p-0.5 rounded-xl bg-surface-subtle gap-1">
                {(
                  [
                    {key: 'tunai', label: 'Tunai', icon: Banknote, tone: 'emerald'},
                    {key: 'transfer', label: 'Transfer', icon: Landmark, tone: 'azure'},
                    {key: 'qris', label: 'QRIS', icon: QrCode, tone: 'violet'},
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(m.key);
                        setErrorMessage(null);
                      }}
                      aria-pressed={active}
                      className={`min-h-[40px] rounded-lg flex items-center justify-center gap-1.5 px-2 text-xs sm:text-sm cursor-pointer transition-all whitespace-nowrap ${
                        active
                          ? 'bg-surface text-ink font-bold shadow-xs'
                          : 'text-muted hover:text-ink font-medium'
                      }`}
                    >
                      <Icon
                        className="w-4 h-4 shrink-0"
                        style={getIconFgStyle(m.tone)}
                        aria-hidden="true"
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === 'tunai' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={cashInputId} className="text-xs font-medium text-muted">
                    Uang Diterima
                  </label>
                  {cashInput.trim() !== '' && (
                    <span
                      className={`font-kasir-num text-xs font-bold ${
                        isCashInsufficient ? 'text-danger-fg' : 'text-ok-fg'
                      }`}
                    >
                      {isCashInsufficient
                        ? `Kurang ${formatRupiah(cashShortfall)}`
                        : `Kembalian ${formatRupiah(cashChange)}`}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                    Rp
                  </span>
                  <input
                    id={cashInputId}
                    type="text"
                    inputMode="numeric"
                    value={cashInput}
                    onChange={(e) => {
                      setCashInput(parseDigitsInput(e.target.value));
                      setErrorMessage(null);
                    }}
                    placeholder="0"
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3.5 py-1.5 font-kasir-num text-right text-lg font-bold text-ink placeholder:text-muted/60 focus:outline-2 focus:outline-accent"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCashInput(String(grandTotal));
                      setErrorMessage(null);
                    }}
                    className="min-h-[38px] rounded-lg bg-accent-soft text-accent-soft-fg px-1.5 text-xs font-bold hover:opacity-90 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Uang Pas
                  </button>
                  {smartQuickCashOptions.map((opt) => (
                    <button
                      key={opt.amount}
                      type="button"
                      onClick={() => {
                        setCashInput(String(opt.amount));
                        setErrorMessage(null);
                      }}
                      className="min-h-[38px] rounded-lg bg-surface-subtle text-ink hover:bg-accent-soft hover:text-accent-soft-fg px-1.5 font-kasir-num text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {cashInput.trim() !== '' && (
                  <div
                    className={`rounded-xl px-3 py-2 flex items-center justify-between text-xs sm:text-sm font-semibold ${
                      isCashInsufficient
                        ? 'bg-danger-bg text-danger-fg'
                        : 'bg-ok-bg text-ok-fg'
                    }`}
                  >
                    <span>{isCashInsufficient ? 'Uang Kurang' : 'Kembalian'}</span>
                    <span className="font-kasir-num text-right text-sm sm:text-base font-bold">
                      {formatRupiah(isCashInsufficient ? cashShortfall : cashChange)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                {paymentMethod === 'transfer'
                  ? `Pastikan dana transfer sebesar ${formatRupiah(grandTotal)} sudah masuk sebelum menyelesaikan transaksi.`
                  : `Pastikan pembayaran QRIS sebesar ${formatRupiah(grandTotal)} sudah berhasil sebelum menyelesaikan transaksi.`}
              </p>
            )}
          </>
        )}
      </div>
    );
  };

  if (isScannerOpen) {
    return (
      <div className="font-kasir animate-module-transition">
        <BarcodeScannerPage
          title="Scan Barcode Kasir"
          onDetected={(code) => {
            setIsScannerOpen(false);
            handleExactCodeMatch(code, true);
          }}
          onBack={() => setIsScannerOpen(false)}
        />
      </div>
    );
  }

  if (completedTx) {
    return (
      <div className="font-kasir animate-module-transition">
        <ReceiptPage
          transaction={completedTx}
          settings={settings}
          title="Transaksi Berhasil"
          showSuccessBanner
          closeLabel="Transaksi Baru"
          onBack={() => setCompletedTx(null)}
        />
      </div>
    );
  }

  return (
    <div className="font-kasir min-[1024px]:grid min-[1024px]:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_410px] min-[1024px]:gap-5 min-[1024px]:items-start">
      <div className="min-w-0 ui-stack">
      <div className="flex items-center ui-gap">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setScanNotice(null);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Cari barang atau barcode..."
            aria-label="Cari produk dari nama, kode, atau barcode"
            className="w-full ui-btn rounded-xl bg-surface border border-line pl-9 pr-10 py-1.5 text-sm text-ink placeholder:text-muted/75 focus:outline-2 focus:outline-accent transition-colors"
          />
          {!searchQuery && (
            <kbd
              aria-hidden="true"
              className="hidden min-[1024px]:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 min-w-[22px] h-5 px-1.5 rounded-md bg-surface-subtle text-[11px] font-mono font-semibold text-muted pointer-events-none"
            >
              /
            </kbd>
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setScanNotice(null);
              }}
              aria-label="Hapus pencarian"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsShiftModalOpen(true)}
          aria-label={activeShift ? 'Kelola shift aktif atau tutup kasir' : 'Buka shift kasir'}
          className={`ui-btn min-w-[42px] rounded-xl px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeShift
              ? 'bg-ok-bg text-ok-fg hover:opacity-90'
              : 'bg-surface-subtle text-ink hover:bg-accent-soft/60'
          }`}
        >
          <EsefhaIcon
            name="shift"
            variant={activeShift ? 'active' : 'inactive'}
            size={17}
            colorMode={activeShift ? 'inherit' : 'semantic'}
            aria-hidden={true}
          />
          <span className="hidden sm:inline">{activeShift ? 'Shift Aktif' : 'Shift'}</span>
        </button>

        {scannerSupported && (
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setScanNotice(null);
              setIsScannerOpen(true);
            }}
            aria-label="Scan barcode dengan kamera"
            className="ui-btn min-w-[42px] rounded-xl px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 bg-surface-subtle text-ink hover:bg-accent-soft/60 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Camera className="w-4 h-4 shrink-0" style={getIconFgStyle('cyan')} aria-hidden="true" />
            <span className="hidden sm:inline">Scan</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-b border-line">
        <div
          className="flex items-center overflow-x-auto no-scrollbar min-w-0 flex-1"
          role="tablist"
          aria-label="Kategori produk di kasir"
        >
          {(
            [
              {key: 'favorit', label: 'Favorit'},
              {key: 'sering', label: 'Sering terjual'},
              {key: 'semua', label: 'Semua'},
              ...categoryTabs.map((cat) => ({key: `kat:${cat}`, label: cat})),
            ] as const
          ).map((tab) => {
            const isSelected = activeTabKey === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTabKey(tab.key)}
                className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-accent text-accent font-bold'
                    : 'border-transparent text-muted hover:text-ink font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="font-kasir-num text-xs text-muted whitespace-nowrap shrink-0 pr-0.5">
          {filteredProducts.length.toLocaleString('id-ID')} item
        </span>
      </div>

      {activeOwnerDeletedWarnings.length > 0 && (
        <div
          role="alert"
          className="animate-pop-in rounded-xl bg-warn-bg border border-warn-line text-warn-fg px-3 py-2 text-xs sm:text-sm font-medium flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            {activeOwnerDeletedWarnings.map((item) => (
              <p key={item.id} className="font-semibold">
                Produk {item.nama} sudah dihapus oleh Owner
              </p>
            ))}
            <p className="text-xs opacity-90">
              Transaksi ini tetap bisa diselesaikan. Produk akan dihapus dari perangkat setelah transaksi selesai.
            </p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="animate-pop-in rounded-xl flex items-center justify-between gap-2 bg-danger-bg text-danger-fg px-3 py-1.5 text-xs sm:text-sm font-medium"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span>{errorMessage}</span>
            {isTrialExpired && onOpenLicense && (
              <button
                type="button"
                onClick={onOpenLicense}
                className="underline font-bold cursor-pointer"
              >
                Buka Halaman Lisensi →
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Tutup pesan kesalahan"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {scanNotice && !errorMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in rounded-xl flex items-center justify-between gap-2 bg-surface-subtle px-3 py-1 text-xs font-medium text-ink"
        >
          <span>{scanNotice}</span>
          <button
            type="button"
            onClick={() => setScanNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-surface border border-line rounded-2xl overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-bold text-ink">
              {activeTab.kind === 'favorit' && !searchQuery
                ? 'Belum ada barang favorit'
                : activeTab.kind === 'sering' && !searchQuery
                  ? 'Belum ada catatan penjualan'
                  : 'Tidak ada barang yang cocok'}
            </p>
            <p className="text-xs text-muted max-w-xs mx-auto">
              {activeTab.kind === 'favorit' && !searchQuery
                ? 'Tandai barang favorit di menu Produk agar cepat ditemukan di sini.'
                : activeTab.kind === 'sering' && !searchQuery
                  ? 'Barang yang paling sering terjual akan muncul otomatis di sini.'
                  : 'Coba ubah kata kunci atau pilih tab Semua.'}
            </p>
            {activeTabKey !== 'semua' && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveTabKey('semua');
                }}
                className="mt-2 ui-btn rounded-xl bg-surface-subtle px-4 text-xs font-semibold text-ink cursor-pointer"
              >
                Lihat Semua Barang
              </button>
            )}
          </div>
        ) : (
          <div
            ref={scrollContainerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className={`${
              cart.length > 0
                ? 'h-[calc(100dvh-19.5rem)] sm:h-[calc(100dvh-19rem)]'
                : 'h-[calc(100dvh-15rem)] sm:h-[calc(100dvh-14.75rem)]'
            } min-h-[300px] min-[1024px]:h-[calc(100dvh-11.25rem)] min-[1024px]:min-h-[420px] overflow-y-auto overscroll-contain`}
          >
            <div ref={topSpacerRef} aria-hidden="true" />

            {layoutMode === 'daftar' ? (
              <div className="divide-y divide-line">
                {visibleRows.map(({items}) => {
                  const item = items[0];
                  if (!item) return null;
                  const qtyInCart = cartQtyMap.get(item.id) ?? 0;
                  const isSelected = qtyInCart > 0;
                  const isEditingThis = editingQtyId === item.id;
                  const tracksStock = item.jenis === 'produk' && item.stok !== null;
                  const isOutOfStock = tracksStock && (item.stok ?? 0) <= 0;

                  const metaParts: string[] = [];
                  if (item.kode) metaParts.push(item.kode);
                  if (item.satuan) metaParts.push(item.satuan);
                  if (tracksStock) {
                    metaParts.push(isOutOfStock ? 'Habis (0)' : `Stok ${item.stok}`);
                  }

                  return (
                    <div
                      key={item.id}
                      className={`${listMetrics.rowClass} flex items-center justify-between gap-2 transition-colors ${
                        isSelected ? 'bg-accent-soft/45' : 'hover:bg-surface-subtle/55'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => addOrIncrementItem(item)}
                        disabled={isOutOfStock}
                        className="flex-1 min-w-0 h-full flex items-center justify-between gap-2.5 text-left disabled:opacity-45 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className={listMetrics.titleClass}>{item.nama}</p>
                          {metaParts.length > 0 && (
                            <p
                              className={`${listMetrics.metaClass} ${
                                isOutOfStock ? 'text-danger-fg font-semibold' : 'text-muted'
                              }`}
                            >
                              {metaParts.join(' · ')}
                            </p>
                          )}
                        </div>

                        <span className="font-kasir-num text-right text-sm font-bold text-ink whitespace-nowrap shrink-0">
                          {formatRupiah(item.hargaJual)}
                        </span>
                      </button>

                      {isSelected && (
                        <div className="inline-flex items-center rounded-lg bg-surface-subtle shrink-0 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateItemQty(item.id, qtyInCart - 1)}
                            aria-label={`Kurangi ${item.nama}`}
                            className="min-h-[38px] w-9 flex items-center justify-center text-ink hover:bg-surface active:scale-95 transition-transform duration-100 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          {isEditingThis ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              value={editingQtyValue}
                              autoFocus
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => setEditingQtyValue(parseDigitsInput(e.target.value))}
                              onBlur={() => commitEditingQty(item.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditingQty(item.id);
                                } else if (e.key === 'Escape') {
                                  setEditingQtyId(null);
                                }
                              }}
                              aria-label={`Ketik jumlah ${item.nama}`}
                              className="w-11 min-h-[38px] rounded-md px-1 bg-field ring-2 ring-accent text-center font-kasir-num text-xs font-bold text-ink focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingQty(item.id, qtyInCart)}
                              aria-label={`Ubah jumlah ${item.nama}, saat ini ${qtyInCart}`}
                              className="min-w-[34px] min-h-[38px] rounded-md px-1.5 bg-accent text-accent-fg font-kasir-num text-xs font-bold text-center active:scale-95 transition-transform duration-100 cursor-pointer"
                            >
                              {qtyInCart}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {visibleRows.map(({rowIndex, items}) => (
                  <div
                    key={rowIndex}
                    className={`${gridMetrics.rowClass} grid divide-x divide-line ${
                      gridCols === 4
                        ? 'grid-cols-4'
                        : gridCols === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2'
                    }`}
                  >
                    {items.map((item) => {
                      const qtyInCart = cartQtyMap.get(item.id) ?? 0;
                      const isSelected = qtyInCart > 0;
                      const isEditingThis = editingQtyId === item.id;
                      const tracksStock = item.jenis === 'produk' && item.stok !== null;
                      const isOutOfStock = tracksStock && (item.stok ?? 0) <= 0;

                      return (
                        <div
                          key={item.id}
                          className={`h-full ${gridMetrics.cellPadClass} flex flex-col justify-between transition-colors ${
                            isSelected
                              ? 'bg-accent-soft/45'
                              : 'bg-surface hover:bg-surface-subtle/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => addOrIncrementItem(item)}
                            disabled={isOutOfStock}
                            className="flex-1 min-h-0 text-left flex flex-col justify-between disabled:opacity-45 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className={gridMetrics.titleClass}>{item.nama}</p>
                              <p
                                className={`text-xs truncate mt-0.5 ${
                                  isOutOfStock ? 'text-danger-fg font-semibold' : 'text-muted'
                                }`}
                              >
                                {tracksStock
                                  ? isOutOfStock
                                    ? 'Habis (0)'
                                    : `Stok ${item.stok}`
                                  : item.satuan || item.kategori || 'Siap jual'}
                              </p>
                            </div>

                            {!isSelected && (
                              <p className="font-kasir-num text-right text-sm font-bold text-ink">
                                {formatRupiah(item.hargaJual)}
                              </p>
                            )}
                          </button>

                          {isSelected && (
                            <div className="pt-1 flex items-center justify-between gap-1">
                              <span className="font-kasir-num text-right text-xs font-bold text-ink truncate">
                                {formatRupiah(item.hargaJual)}
                              </span>
                              <div className="inline-flex items-center rounded-lg bg-surface-subtle shrink-0 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => updateItemQty(item.id, qtyInCart - 1)}
                                  aria-label={`Kurangi ${item.nama}`}
                                  className="min-h-[36px] min-w-[32px] flex items-center justify-center text-ink cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                {isEditingThis ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={editingQtyValue}
                                    autoFocus
                                    onFocus={(e) => e.currentTarget.select()}
                                    onChange={(e) =>
                                      setEditingQtyValue(parseDigitsInput(e.target.value))
                                    }
                                    onBlur={() => commitEditingQty(item.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitEditingQty(item.id);
                                      } else if (e.key === 'Escape') {
                                        setEditingQtyId(null);
                                      }
                                    }}
                                    aria-label={`Ketik jumlah ${item.nama}`}
                                    className="w-10 min-h-[36px] rounded-md px-1 bg-field ring-2 ring-accent text-center font-kasir-num text-xs font-bold text-ink focus:outline-none"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditingQty(item.id, qtyInCart)}
                                    aria-label={`Ubah jumlah ${item.nama}, saat ini ${qtyInCart}`}
                                    className="min-w-[32px] min-h-[36px] rounded-md px-1 bg-accent text-accent-fg font-kasir-num text-xs font-bold text-center cursor-pointer"
                                  >
                                    {qtyInCart}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            <div ref={bottomSpacerRef} aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Bilah checkout mengambang saat keranjang terisi (mobile) */}
      {cart.length > 0 && (
        <div className="min-[1024px]:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px)+8px)] left-3 right-3 z-30">
          <div className="max-w-6xl mx-auto">
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setIsPaymentOpen(true);
              }}
              className="w-full min-h-[48px] ui-btn-lg rounded-2xl bg-accent text-accent-fg px-4 py-2 flex items-center justify-between gap-3 shadow-[0_10px_24px_-8px_color-mix(in_srgb,var(--color-accent)_55%,rgba(15,23,42,0.35))] hover:bg-accent-hover active:scale-[0.99] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="font-kasir-num text-xs sm:text-sm font-bold px-2 py-0.5 rounded-lg bg-white/20 whitespace-nowrap shrink-0">
                  {totalItemsCount} item
                </span>
                <span className="text-sm font-semibold truncate">Bayar Sekarang</span>
              </span>

              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  key={totalPulseKey}
                  className="animate-total-bump font-kasir-num text-right text-base sm:text-lg font-bold whitespace-nowrap"
                >
                  {formatRupiah(grandTotal)}
                </span>
                <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      )}

      </div>

      {/* Panel Struk & Pembayaran terpadu sisi kanan (layar lebar >= 1024px) */}
      <aside
        aria-label="Keranjang dan pembayaran"
        className="hidden min-[1024px]:flex min-[1024px]:flex-col min-[1024px]:sticky min-[1024px]:top-4"
      >
        <div className="flex flex-col min-h-0 max-h-[calc(100dvh-5.5rem)]">
          <div className="receipt-torn-edge shrink-0" aria-hidden="true" />
          <div className="flex-1 min-h-0 flex flex-col bg-surface text-ink border-x border-b border-line rounded-b-2xl shadow-lg overflow-hidden">
            <div className="px-3.5 py-2 border-b border-dashed border-line flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 id="kasir-receipt-panel-title-desktop" className="text-sm font-bold text-ink">
                  Keranjang &amp; Bayar
                </h2>
                <p className="font-kasir-num text-[11px] text-muted truncate">{txId}</p>
              </div>
              {detailedCart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={isSubmitting}
                  className="min-h-[36px] rounded-lg px-2 text-xs font-semibold text-danger-fg hover:bg-danger-bg cursor-pointer shrink-0"
                >
                  Kosongkan
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2.5">
              {renderCheckoutBody('desktop')}
            </div>

            {detailedCart.length > 0 && (
              <div className="px-3.5 py-3 border-t border-dashed border-line bg-surface shrink-0">
                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={checkoutFooterDisabled}
                  className="w-full min-h-[46px] ui-btn-lg rounded-xl bg-accent text-accent-fg text-sm sm:text-base font-bold hover:bg-accent-hover active:scale-[0.99] transition-colors duration-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {checkoutActionLabel}
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Dialog terpadu Keranjang + Pembayaran dalam 1 tampilan (mobile < 1024px) */}
      <AdaptivePanel
        isOpen={isPaymentOpen}
        onClose={() => {
          if (!isSubmitting) setIsPaymentOpen(false);
        }}
        busy={isSubmitting}
        title="Keranjang & Bayar"
        subtitle={`${totalItemsCount} item · ${txId}`}
        icon={<EsefhaIcon name="kasir" size={18} />}
        headerAction={
          detailedCart.length > 0 ? (
            <button
              type="button"
              onClick={clearCart}
              disabled={isSubmitting}
              className="min-h-[38px] rounded-lg px-2.5 text-xs font-semibold text-danger-fg hover:bg-danger-bg cursor-pointer"
            >
              Kosongkan
            </button>
          ) : undefined
        }
        footer={
          detailedCart.length > 0 ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-muted truncate">Total ({totalItemsCount} item)</p>
                <p className="font-kasir-num text-lg font-bold text-ink leading-tight whitespace-nowrap">
                  {formatRupiah(grandTotal)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                disabled={checkoutFooterDisabled}
                className="flex-1 max-w-[210px] min-h-[46px] ui-btn-lg rounded-xl bg-accent text-accent-fg px-4 text-sm font-bold hover:bg-accent-hover active:scale-[0.99] transition-colors duration-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {isTrialExpired
                  ? 'Trial Berakhir'
                  : isSubmitting
                    ? 'Memproses...'
                    : 'Bayar Sekarang'}
              </button>
            </div>
          ) : undefined
        }
      >
        {renderCheckoutBody('mobile')}
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={isCustomerPickerOpen}
        onClose={() => setIsCustomerPickerOpen(false)}
        hideHeader
        ariaLabel="Pilih Pelanggan"
      >
        <CustomersPage
          mode="pick"
          selectedCustomerId={selectedCustomer?.id ?? null}
          onSelectCustomer={(customer) => {
            setSelectedCustomer(customer);
            if (customer && customer.diskonPersen > 0) {
              setDiscountMode('persen');
              setDiscountInput(String(customer.diskonPersen));
            } else if (!customer && selectedCustomer && selectedCustomer.diskonPersen > 0) {
              setDiscountInput('');
            }
          }}
          onBack={() => setIsCustomerPickerOpen(false)}
        />
      </AdaptivePanel>

      <AdaptivePanel
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
        hideHeader
        ariaLabel="Manajemen Shift Kasir"
      >
        <ShiftPage
          openedByLabel={
            activeCashier?.role === 'staff'
              ? activeCashier.staffName
              : activeCashier?.role === 'demo'
                ? 'Demo'
                : 'Owner'
          }
          staffId={activeCashier?.role === 'staff' ? activeCashier.staffId : null}
          onShiftUpdated={() => void refreshData()}
          onBack={() => setIsShiftModalOpen(false)}
        />
      </AdaptivePanel>
    </div>
  );
};
