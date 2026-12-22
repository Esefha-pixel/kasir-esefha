import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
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
  deleteProduct,
  DEMO_LIMITS,
  loadProducts,
  saveProduct,
  type ProductItem,
  type ProductType,
} from '../db/indexedDb';
import {formatRupiah, parseDigitsInput} from '../utils/format';
import type {DisplayStylePreference} from '../utils/displayPreferences';
import type {ActiveCashierSession} from '../utils/staffAndBranding';
import {requestPersistentStorage} from '../utils/storagePersistence';
import {BarcodeScannerModal, isBarcodeScannerSupported} from './BarcodeScannerModal';

interface ProductsPageProps {
  displayStyle?: DisplayStylePreference;
  isDesktopView?: boolean;
  activeCashier?: ActiveCashierSession;
  initialOpenAddNonce?: number;
  onInitialAddHandled?: () => void;
  initialInStockOnlyNonce?: number;
  onInitialInStockHandled?: () => void;
  initialEditProductRequest?: {productId: string; nonce: number} | null;
  onInitialEditHandled?: () => void;
  isTrialExpired?: boolean;
  isDemoMode?: boolean;
  onOpenDemoLimit?: (reason: 'transaction' | 'product') => void;
  onOpenLicense?: () => void;
}

type FilterType = 'semua' | ProductType;
type ProductSortField =
  | 'default'
  | 'nama'
  | 'kode'
  | 'barcode'
  | 'kategori'
  | 'satuan'
  | 'stok'
  | 'hargaModal'
  | 'hargaJual';
type SortDirection = 'asc' | 'desc';

const ID_COLLATOR = new Intl.Collator('id-ID', {sensitivity: 'base', numeric: true});
const DESKTOP_TABLE_HEADER_HEIGHT = 44;

interface FormState {
  id?: string;
  jenis: ProductType;
  nama: string;
  kode: string;
  barcode: string;
  favorit: boolean;
  hargaJual: string;
  hargaModal: string;
  kategori: string;
  satuan: string;
  stok: string;
  stokMinimum: string;
}

const EMPTY_FORM: FormState = {
  jenis: 'produk',
  nama: '',
  kode: '',
  barcode: '',
  favorit: false,
  hargaJual: '',
  hargaModal: '',
  kategori: '',
  satuan: '',
  stok: '',
  stokMinimum: '',
};

const SUGGESTED_CATEGORIES = ['Makanan', 'Minuman', 'Sembako', 'ATK', 'Jasa', 'Lainnya'];
const SUGGESTED_UNITS = ['pcs', 'bungkus', 'porsi', 'cup', 'botol', 'kg', 'liter', 'jam', 'kali', 'paket'];

const PRODUCT_ROW_METRICS: Record<
  DisplayStylePreference,
  {height: number; rowClass: string; titleClass: string; metaClass: string}
> = {
  ringkas: {
    height: 54,
    rowClass: 'h-[54px] px-2.5 py-1.5',
    titleClass: 'text-sm font-semibold text-ink truncate leading-tight',
    metaClass: 'text-[11px] truncate leading-tight',
  },
  nyaman: {
    height: 64,
    rowClass: 'h-[64px] px-3 py-2',
    titleClass: 'text-sm sm:text-[15px] font-semibold text-ink truncate leading-tight',
    metaClass: 'mt-0.5 text-[11px] truncate leading-tight',
  },
  besar: {
    height: 78,
    rowClass: 'h-[78px] px-3.5 py-2.5',
    titleClass: 'text-base font-bold text-ink truncate leading-tight',
    metaClass: 'mt-1 text-xs truncate leading-tight',
  },
};

const OVERSCAN_ROWS = 4;

export const ProductsPage: React.FC<ProductsPageProps> = ({
  displayStyle = 'nyaman',
  isDesktopView = false,
  activeCashier,
  initialOpenAddNonce = 0,
  onInitialAddHandled,
  initialInStockOnlyNonce = 0,
  onInitialInStockHandled,
  initialEditProductRequest = null,
  onInitialEditHandled,
  isTrialExpired = false,
  isDemoMode = false,
  onOpenDemoLimit,
  onOpenLicense,
}) => {
  const canViewCost = activeCashier?.role !== 'staff';

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('semua');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortField, setSortField] = useState<ProductSortField>('default');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [itemToDelete, setItemToDelete] = useState<ProductItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [feedback, setFeedback] = useState<{type: 'ok' | 'error'; text: string} | null>(null);
  const scannerSupported = useMemo(() => isBarcodeScannerSupported(), []);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSpacerRef = useRef<HTMLDivElement | null>(null);
  const bottomSpacerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(420);

  useEffect(() => {
    let active = true;
    loadProducts()
      .then((rows) => {
        if (!active) return;
        setProducts(rows);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialOpenAddNonce > 0) {
      setForm({
        ...EMPTY_FORM,
        jenis: 'produk',
      });
      setFormError(null);
      setFeedback(null);
      setIsFormOpen(true);
      onInitialAddHandled?.();
    }
  }, [initialOpenAddNonce, onInitialAddHandled]);

  useEffect(() => {
    if (initialInStockOnlyNonce > 0) {
      setFilterType('produk');
      setInStockOnly(true);
      setSearchQuery('');
      onInitialInStockHandled?.();
    }
  }, [initialInStockOnlyNonce, onInitialInStockHandled]);

  useEffect(() => {
    if (!initialEditProductRequest || initialEditProductRequest.nonce <= 0 || isLoading) return;
    const found = products.find((p) => p.id === initialEditProductRequest.productId);
    if (found) {
      setForm({
        id: found.id,
        jenis: found.jenis,
        nama: found.nama,
        kode: found.kode ?? '',
        barcode: found.barcode ?? '',
        favorit: found.favorit === true,
        hargaJual: String(found.hargaJual),
        hargaModal: found.hargaModal !== null ? String(found.hargaModal) : '',
        kategori: found.kategori,
        satuan: found.satuan,
        stok: found.stok !== null ? String(found.stok) : '',
        stokMinimum:
          found.stokMinimum !== undefined && found.stokMinimum !== null
            ? String(found.stokMinimum)
            : '',
      });
      setFormError(null);
      setFeedback(null);
      setIsFormOpen(true);
    }
    onInitialEditHandled?.();
  }, [initialEditProductRequest, isLoading, products, onInitialEditHandled]);

  // ResizeObserver dipindahkan ke bawah setelah sortedProducts agar tidak memakai variabel sebelum deklarasi.

  const categorySuggestions = useMemo(() => {
    const existing = products
      .map((p) => p.kategori.trim())
      .filter((k) => k.length > 0);
    return Array.from(new Set([...existing, ...SUGGESTED_CATEGORIES]));
  }, [products]);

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

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched: ProductItem[] = [];
    for (const entry of searchableProducts) {
      const {item} = entry;
      if (filterType !== 'semua' && item.jenis !== filterType) {
        continue;
      }
      if (inStockOnly && (item.jenis !== 'produk' || typeof item.stok !== 'number' || item.stok <= 0)) {
        continue;
      }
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
    return matched;
  }, [searchableProducts, filterType, inStockOnly, searchQuery]);

  useEffect(() => {
    if (!canViewCost && sortField === 'hargaModal') {
      setSortField('default');
    }
  }, [canViewCost, sortField]);

  const sortedProducts = useMemo(() => {
    if (!isDesktopView || sortField === 'default') {
      return filteredProducts;
    }

    const dir = sortDir === 'asc' ? 1 : -1;
    const compareOptionalText = (aVal?: string | null, bVal?: string | null) => {
      const aTrim = (aVal ?? '').trim();
      const bTrim = (bVal ?? '').trim();
      if (!aTrim && !bTrim) return 0;
      if (!aTrim) return 1;
      if (!bTrim) return -1;
      return ID_COLLATOR.compare(aTrim, bTrim) * dir;
    };
    const compareOptionalNumber = (aVal: number | null, bVal: number | null) => {
      const aHas = typeof aVal === 'number' && Number.isFinite(aVal);
      const bHas = typeof bVal === 'number' && Number.isFinite(bVal);
      if (!aHas && !bHas) return 0;
      if (!aHas) return 1;
      if (!bHas) return -1;
      return (Number(aVal) - Number(bVal)) * dir;
    };

    const next = [...filteredProducts];
    next.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'nama':
          cmp = ID_COLLATOR.compare(a.nama, b.nama) * dir;
          break;
        case 'kode':
          cmp = compareOptionalText(a.kode, b.kode);
          break;
        case 'barcode':
          cmp = compareOptionalText(a.barcode, b.barcode);
          break;
        case 'kategori':
          cmp = compareOptionalText(a.kategori, b.kategori);
          break;
        case 'satuan':
          cmp = compareOptionalText(a.satuan, b.satuan);
          break;
        case 'stok': {
          const aStock = a.jenis === 'produk' ? a.stok : null;
          const bStock = b.jenis === 'produk' ? b.stok : null;
          cmp = compareOptionalNumber(aStock, bStock);
          break;
        }
        case 'hargaModal':
          cmp = compareOptionalNumber(a.hargaModal, b.hargaModal);
          break;
        case 'hargaJual':
          cmp = (a.hargaJual - b.hargaJual) * dir;
          break;
      }
      if (cmp !== 0) return cmp;
      return ID_COLLATOR.compare(a.nama, b.nama);
    });
    return next;
  }, [filteredProducts, isDesktopView, sortField, sortDir]);

  const hasVisibleProductRows = sortedProducts.length > 0;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateHeight = () => {
      setViewportHeight(el.clientHeight || 420);
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, [isLoading, products.length, hasVisibleProductRows, isDesktopView]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [searchQuery, filterType, sortField, sortDir, isDesktopView]);

  const rowMetrics = PRODUCT_ROW_METRICS[displayStyle];
  const rowHeight = rowMetrics.height;
  const activeHeaderHeight = isDesktopView ? DESKTOP_TABLE_HEADER_HEIGHT : 0;
  const totalCount = sortedProducts.length;
  const bodyScrollTop = Math.max(0, scrollTop - activeHeaderHeight);
  const bodyViewportHeight = Math.max(0, viewportHeight - activeHeaderHeight);
  const startIndex = Math.max(0, Math.floor(bodyScrollTop / rowHeight) - OVERSCAN_ROWS);
  const visibleCapacity = Math.ceil(bodyViewportHeight / rowHeight);
  const endIndex = Math.min(totalCount, startIndex + visibleCapacity + OVERSCAN_ROWS * 2);

  const topSpacerHeight = startIndex * rowHeight;
  const bottomSpacerHeight = Math.max(0, (totalCount - endIndex) * rowHeight);

  useLayoutEffect(() => {
    if (topSpacerRef.current) {
      topSpacerRef.current.style.height = `${topSpacerHeight}px`;
    }
    if (bottomSpacerRef.current) {
      bottomSpacerRef.current.style.height = `${bottomSpacerHeight}px`;
    }
  }, [topSpacerHeight, bottomSpacerHeight]);

  const visibleProducts = useMemo(
    () => sortedProducts.slice(startIndex, endIndex),
    [sortedProducts, startIndex, endIndex],
  );

  const selectedIndex = useMemo(() => {
    if (!isDesktopView || !selectedProductId) return -1;
    return sortedProducts.findIndex((p) => p.id === selectedProductId);
  }, [isDesktopView, selectedProductId, sortedProducts]);

  const scrollRowIntoView = useCallback(
    (index: number) => {
      const el = scrollContainerRef.current;
      if (!el || index < 0) return;
      const headerOffset = isDesktopView ? DESKTOP_TABLE_HEADER_HEIGHT : 0;
      const rowTopInBody = index * rowHeight;
      const rowBottomWithHeader = headerOffset + (index + 1) * rowHeight;
      const currentTop = el.scrollTop;
      const clientH = el.clientHeight || viewportHeight;

      if (rowTopInBody < currentTop) {
        el.scrollTop = rowTopInBody;
        setScrollTop(rowTopInBody);
      } else if (rowBottomWithHeader > currentTop + clientH) {
        const nextTop = Math.max(0, rowBottomWithHeader - clientH);
        el.scrollTop = nextTop;
        setScrollTop(nextTop);
      }
    },
    [isDesktopView, rowHeight, viewportHeight],
  );

  const toggleSort = (field: Exclude<ProductSortField, 'default'>) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const openAddForm = () => {
    if (isTrialExpired) {
      setFeedback({type: 'error', text: 'Masa trial Anda telah berakhir. Tambah produk dinonaktifkan.'});
      return;
    }
    if (isDemoMode && products.length >= DEMO_LIMITS.MAX_PRODUCTS) {
      onOpenDemoLimit?.('product');
      return;
    }
    setForm({
      ...EMPTY_FORM,
      jenis: filterType === 'jasa' ? 'jasa' : 'produk',
    });
    setFormError(null);
    setFeedback(null);
    setIsFormOpen(true);
  };

  const openEditForm = (item: ProductItem) => {
    if (isTrialExpired) {
      setFeedback({type: 'error', text: 'Masa trial kamu telah berakhir. Edit produk dinonaktifkan.'});
      return;
    }
    setForm({
      id: item.id,
      jenis: item.jenis,
      nama: item.nama,
      kode: item.kode ?? '',
      barcode: item.barcode ?? '',
      favorit: item.favorit === true,
      hargaJual: String(item.hargaJual),
      hargaModal: item.hargaModal !== null ? String(item.hargaModal) : '',
      kategori: item.kategori,
      satuan: item.satuan,
      stok: item.stok !== null ? String(item.stok) : '',
      stokMinimum:
        item.stokMinimum !== undefined && item.stokMinimum !== null
          ? String(item.stokMinimum)
          : '',
    });
    setFormError(null);
    setFeedback(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (isSaving) return;
    setIsFormOpen(false);
    setFormError(null);
  };

  const handleSubmitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = form.nama.trim();
    if (!trimmedName) {
      setFormError('Nama produk atau jasa wajib diisi.');
      return;
    }
    if (form.hargaJual.trim() === '') {
      setFormError('Harga jual wajib diisi.');
      return;
    }

    const hargaJualNum = Number(form.hargaJual);
    if (!Number.isFinite(hargaJualNum) || hargaJualNum < 0) {
      setFormError('Harga jual tidak valid.');
      return;
    }

    const hargaModalNum =
      form.hargaModal.trim() !== '' ? Number(form.hargaModal) : null;
    const stokNum =
      form.jenis === 'produk' && form.stok.trim() !== '' ? Number(form.stok) : null;
    const stokMinNum =
      form.jenis === 'produk' && form.stokMinimum.trim() !== ''
        ? Number(form.stokMinimum)
        : null;

    setIsSaving(true);
    setFormError(null);
    try {
      const saved = await saveProduct({
        id: form.id,
        jenis: form.jenis,
        nama: trimmedName,
        kode: form.kode.trim(),
        barcode: form.barcode.trim(),
        favorit: form.favorit,
        hargaJual: hargaJualNum,
        hargaModal: hargaModalNum,
        kategori: form.kategori.trim(),
        satuan: form.satuan.trim(),
        stok: stokNum,
        stokMinimum: stokMinNum,
      });

      setProducts((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        const next = exists
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...prev];
        return [...next].sort((a, b) => b.updatedAt - a.updatedAt);
      });

      setIsFormOpen(false);
      void requestPersistentStorage();
      setFeedback({
        type: 'ok',
        text: form.id ? 'Data berhasil diperbarui.' : 'Produk atau jasa berhasil ditambahkan.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data ke perangkat. Silakan coba lagi.';
      if (msg.includes('Batas mode demo')) {
        setIsFormOpen(false);
        onOpenDemoLimit?.('product');
      } else {
        setFormError(msg);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteProduct(itemToDelete.id);
      setProducts((prev) => prev.filter((p) => p.id !== itemToDelete.id));
      setFeedback({type: 'ok', text: `"${itemToDelete.nama}" telah dihapus.`});
      setItemToDelete(null);
    } catch {
      setFeedback({type: 'error', text: 'Gagal menghapus data dari perangkat.'});
      setItemToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleTableKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isDesktopView || isFormOpen || Boolean(itemToDelete) || isScannerOpen) return;
    if (sortedProducts.length === 0) return;

    const target = event.target as HTMLElement | null;
    if (event.key === 'ArrowDown') {
      if (target && target.closest('input, textarea, select')) return;
      event.preventDefault();
      const nextIndex =
        selectedIndex < 0 ? 0 : Math.min(sortedProducts.length - 1, selectedIndex + 1);
      const nextItem = sortedProducts[nextIndex];
      if (nextItem) {
        setSelectedProductId(nextItem.id);
        scrollRowIntoView(nextIndex);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (target && target.closest('input, textarea, select')) return;
      event.preventDefault();
      const nextIndex = selectedIndex <= 0 ? 0 : selectedIndex - 1;
      const nextItem = sortedProducts[nextIndex];
      if (nextItem) {
        setSelectedProductId(nextItem.id);
        scrollRowIntoView(nextIndex);
      }
      return;
    }

    if (event.key === 'Enter' && selectedIndex >= 0) {
      if (target && target.closest('button, a, input, textarea, select')) return;
      event.preventDefault();
      const item = sortedProducts[selectedIndex];
      if (item) {
        openEditForm(item);
      }
    }
  };

  const desktopGridColsClass = canViewCost
    ? 'grid-cols-[minmax(190px,2.2fr)_minmax(86px,0.85fr)_minmax(118px,1.15fr)_minmax(100px,0.95fr)_minmax(76px,0.75fr)_minmax(112px,1fr)_minmax(110px,1fr)_minmax(110px,1fr)_104px]'
    : 'grid-cols-[minmax(205px,2.4fr)_minmax(92px,0.95fr)_minmax(124px,1.25fr)_minmax(110px,1.05fr)_minmax(82px,0.85fr)_minmax(118px,1.05fr)_minmax(116px,1.05fr)_104px]';

  const renderSortIcon = (field: Exclude<ProductSortField, 'default'>) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
    );
  };

  return (
    <div className="font-kasir ui-stack">
      <div className="flex items-center ui-gap">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (isDesktopView && e.key === 'ArrowDown' && sortedProducts.length > 0) {
                e.preventDefault();
                const first = sortedProducts[0];
                if (first) {
                  setSelectedProductId(first.id);
                  scrollRowIntoView(0);
                  scrollContainerRef.current?.focus();
                }
              }
            }}
            placeholder="Cari nama, kode, barcode, atau kategori..."
            aria-label="Cari produk atau jasa"
            className="w-full ui-btn rounded-xl bg-surface border border-line shadow-[0_1px_2px_rgba(23,43,77,0.03)] pl-10 pr-11 py-2 text-sm text-ink placeholder:text-muted/75 focus:outline-2 focus:outline-accent transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="ui-btn rounded-xl inline-flex items-center justify-center gap-1.5 bg-accent text-accent-fg px-4 py-2 text-sm font-bold shadow-[0_2px_8px_rgba(8,125,235,0.2)] hover:bg-accent-hover active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tambah</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line">
        <div className="flex items-center" role="tablist" aria-label="Filter jenis">
          {(['semua', 'produk', 'jasa'] as const).map((typeKey) => {
            const isSelected = filterType === typeKey;
            const label =
              typeKey === 'semua' ? 'Semua' : typeKey === 'produk' ? 'Produk' : 'Jasa';
            return (
              <button
                key={typeKey}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFilterType(typeKey)}
                className={`ui-btn px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-accent text-accent font-bold'
                    : 'border-transparent text-muted hover:text-ink font-medium'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {isDesktopView ? (
          <p className="font-kasir-num text-right text-xs font-medium text-muted whitespace-nowrap shrink-0 pr-1 py-1">
            {sortedProducts.length.toLocaleString('id-ID')} dari{' '}
            {products.length.toLocaleString('id-ID')} item
            {isDemoMode
              ? ` (Batas Demo: maks. ${DEMO_LIMITS.MAX_PRODUCTS} produk)`
              : ''}
          </p>
        ) : (
          <p className="font-kasir-num text-right text-xs font-medium text-muted whitespace-nowrap shrink-0 pr-1">
            {filteredProducts.length.toLocaleString('id-ID')} / {products.length.toLocaleString('id-ID')} item
          </p>
        )}
      </div>

      {inStockOnly && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-accent-soft border border-accent/25 px-3 py-2 text-xs text-accent-soft-fg">
          <span className="font-semibold">Menampilkan produk yang masih ada stok (stok &gt; 0)</span>
          <button
            type="button"
            onClick={() => setInStockOnly(false)}
            className="font-bold underline hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tampilkan semua
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl flex items-center justify-between gap-3 px-3.5 py-2 text-xs sm:text-sm font-medium border ${
            feedback.type === 'ok'
              ? 'bg-ok-bg text-ok-fg border-ok-line'
              : 'bg-danger-bg text-danger-fg border-danger-line'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span>{feedback.text}</span>
            {feedback.type === 'error' && isTrialExpired && onOpenLicense && (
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
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="py-16 text-center text-sm text-muted">Memuat daftar produk...</div>
      ) : products.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-14 px-6 bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="w-14 h-14 rounded-2xl bg-accent-soft border border-accent/20 text-accent flex items-center justify-center mb-4">
            <Package className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-ink">Belum ada produk atau jasa</h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
            Tambahkan barang dagangan, menu warung, atau layanan jasa usaha Anda.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-5 min-h-[44px] rounded-xl inline-flex items-center gap-2 bg-accent text-accent-fg px-5 py-2.5 text-sm font-bold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Tambah Pertama</span>
          </button>
        </section>
      ) : filteredProducts.length === 0 ? (
        <section className="flex flex-col items-center justify-center text-center py-12 px-6 bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <h2 className="text-base font-bold text-ink">Tidak ditemukan</h2>
          <p className="mt-1.5 max-w-xs text-sm text-muted">
            Tidak ada produk atau jasa yang cocok dengan kata kunci atau filter saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterType('semua');
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line px-4 py-2 text-sm font-semibold hover:border-ink/50 transition-colors cursor-pointer"
          >
            Tampilkan Semua
          </button>
        </section>
      ) : isDesktopView ? (
        <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)] overflow-hidden">
          <div
            ref={scrollContainerRef}
            tabIndex={0}
            role="table"
            aria-label="Tabel daftar produk dan jasa"
            aria-rowcount={sortedProducts.length}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            onKeyDown={handleTableKeyDown}
            className="h-[calc(100dvh-16rem)] min-h-[360px] overflow-auto overscroll-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <div className={canViewCost ? 'min-w-[1040px]' : 'min-w-[920px]'}>
              <div
                role="rowgroup"
                className="sticky top-0 z-10 bg-surface-subtle border-b border-line"
              >
                <div
                  role="row"
                  className={`grid ${desktopGridColsClass} h-[44px] items-center text-xs font-bold uppercase tracking-wider text-muted`}
                >
                  {(
                    [
                      {field: 'nama', label: 'Nama', align: 'left'},
                      {field: 'kode', label: 'Kode', align: 'left'},
                      {field: 'barcode', label: 'Barcode', align: 'left'},
                      {field: 'kategori', label: 'Kategori', align: 'left'},
                      {field: 'satuan', label: 'Satuan', align: 'left'},
                      {field: 'stok', label: 'Stok', align: 'right'},
                      ...(canViewCost
                        ? [{field: 'hargaModal', label: 'Harga Modal', align: 'right'} as const]
                        : []),
                      {field: 'hargaJual', label: 'Harga Jual', align: 'right'},
                    ] as const
                  ).map((col) => {
                    const isSorted = sortField === col.field;
                    const ariaSort = isSorted
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none';
                    return (
                      <div key={col.field} role="columnheader" aria-sort={ariaSort} className="h-full">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.field)}
                          className={`w-full h-full min-h-[44px] px-3 flex items-center gap-1.5 hover:text-ink hover:bg-surface/60 transition-colors cursor-pointer ${
                            col.align === 'right' ? 'justify-end text-right' : 'justify-start text-left'
                          } ${isSorted ? 'text-ink' : 'text-muted'}`}
                        >
                          <span className="truncate">{col.label}</span>
                          {renderSortIcon(col.field)}
                        </button>
                      </div>
                    );
                  })}
                  <div
                    role="columnheader"
                    className="h-full px-3 flex items-center justify-center text-center"
                  >
                    Aksi
                  </div>
                </div>
              </div>

              <div role="rowgroup" className="divide-y divide-line">
                <div ref={topSpacerRef} aria-hidden="true" />
                {visibleProducts.map((item, offset) => {
                  const rowIndex = startIndex + offset;
                  const tracksStock = item.jenis === 'produk' && item.stok !== null;
                  const isOutOfStock = tracksStock && (item.stok ?? 0) <= 0;
                  const isLowStock =
                    tracksStock &&
                    !isOutOfStock &&
                    typeof item.stokMinimum === 'number' &&
                    item.stokMinimum > 0 &&
                    (item.stok ?? 0) <= item.stokMinimum;
                  const isRowSelected = item.id === selectedProductId;

                  return (
                    <div
                      key={item.id}
                      role="row"
                      aria-rowindex={rowIndex + 1}
                      aria-selected={isRowSelected}
                      onClick={() => {
                        setSelectedProductId(item.id);
                        scrollContainerRef.current?.focus({preventScroll: true});
                      }}
                      onDoubleClick={() => openEditForm(item)}
                      style={{height: `${rowHeight}px`}}
                      className={`grid ${desktopGridColsClass} items-center transition-colors cursor-pointer ${
                        isRowSelected
                          ? 'bg-accent-soft/55 ring-1 ring-inset ring-accent/40'
                          : 'hover:bg-surface-subtle/60'
                      }`}
                    >
                      <div role="cell" className="px-3 min-w-0 flex items-center gap-2">
                        {item.favorit && (
                          <Star
                            className="w-3.5 h-3.5 text-accent fill-current shrink-0"
                            aria-label="Favorit"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate leading-tight">
                            {item.nama}
                          </p>
                          <p className="text-[11px] text-muted truncate leading-tight">
                            {item.jenis === 'jasa' ? 'Jasa' : 'Produk'}
                          </p>
                        </div>
                      </div>

                      <div role="cell" className="px-3 min-w-0 text-xs font-medium text-ink truncate">
                        {item.kode?.trim() || <span className="text-muted">—</span>}
                      </div>

                      <div
                        role="cell"
                        className="px-3 min-w-0 font-kasir-num text-xs text-ink truncate"
                      >
                        {item.barcode?.trim() || <span className="text-muted">—</span>}
                      </div>

                      <div role="cell" className="px-3 min-w-0 text-xs text-ink truncate">
                        {item.kategori?.trim() || <span className="text-muted">—</span>}
                      </div>

                      <div role="cell" className="px-3 min-w-0 text-xs text-ink truncate">
                        {item.satuan?.trim() || <span className="text-muted">—</span>}
                      </div>

                      <div role="cell" className="px-3 min-w-0 flex items-center justify-end">
                        {!tracksStock ? (
                          <span className="text-xs text-muted">—</span>
                        ) : isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-danger-bg border border-danger-line px-2 py-0.5 font-kasir-num text-xs font-bold text-danger-fg whitespace-nowrap">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Habis (0)</span>
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-warn-bg border border-warn-line px-2 py-0.5 font-kasir-num text-xs font-bold text-warn-fg whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Menipis ({item.stok})</span>
                          </span>
                        ) : (
                          <span className="font-kasir-num text-sm font-semibold text-ink whitespace-nowrap">
                            {item.stok?.toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>

                      {canViewCost && (
                        <div
                          role="cell"
                          className="px-3 min-w-0 text-right font-kasir-num text-xs font-medium text-muted whitespace-nowrap"
                        >
                          {item.hargaModal !== null ? (
                            formatRupiah(item.hargaModal)
                          ) : (
                            <span>—</span>
                          )}
                        </div>
                      )}

                      <div
                        role="cell"
                        className="px-3 min-w-0 text-right font-kasir-num text-sm font-bold text-ink whitespace-nowrap"
                      >
                        {formatRupiah(item.hargaJual)}
                      </div>

                      <div role="cell" className="px-2 flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedProductId(item.id);
                            openEditForm(item);
                          }}
                          aria-label={`Ubah ${item.nama}`}
                          title="Ubah"
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-accent hover:bg-accent-soft/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedProductId(item.id);
                            if (isTrialExpired) {
                              setFeedback({
                                type: 'error',
                                text: 'Masa trial Anda telah berakhir. Hapus produk dinonaktifkan.',
                              });
                              return;
                            }
                            setItemToDelete(item);
                          }}
                          aria-label={`Hapus ${item.nama}`}
                          title="Hapus"
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-danger-fg hover:bg-danger-bg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomSpacerRef} aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)] overflow-hidden">
          <div
            ref={scrollContainerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="h-[calc(100dvh-16rem)] min-h-[360px] overflow-y-auto overscroll-contain"
          >
            <div ref={topSpacerRef} aria-hidden="true" />
            <ul className="divide-y divide-line">
              {visibleProducts.map((item) => {
                const tracksStock = item.jenis === 'produk' && item.stok !== null;
                const isOutOfStock = tracksStock && (item.stok ?? 0) <= 0;
                const isLowStock =
                  tracksStock &&
                  !isOutOfStock &&
                  typeof item.stokMinimum === 'number' &&
                  item.stokMinimum > 0 &&
                  (item.stok ?? 0) <= item.stokMinimum;
                const metaParts: string[] = [item.jenis === 'jasa' ? 'Jasa' : 'Produk'];
                if (item.kode) metaParts.push(item.kode);
                if (item.barcode) metaParts.push(item.barcode);
                if (item.kategori) metaParts.push(item.kategori);
                if (item.satuan) metaParts.push(item.satuan);
                if (tracksStock) {
                  metaParts.push(
                    isOutOfStock
                      ? 'Habis (0)'
                      : isLowStock
                        ? `Menipis (${item.stok})`
                        : `Stok ${item.stok}`,
                  );
                }
                if (item.hargaModal !== null) {
                  metaParts.push(`Modal ${formatRupiah(item.hargaModal)}`);
                }

                return (
                  <li
                    key={item.id}
                    className={`${rowMetrics.rowClass} flex items-center justify-between gap-2 hover:bg-surface-subtle/60 transition-colors`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.favorit && (
                          <Star
                            className="w-3.5 h-3.5 text-accent fill-current shrink-0"
                            aria-label="Favorit"
                          />
                        )}
                        <p className={rowMetrics.titleClass}>
                          {item.nama}
                        </p>
                      </div>
                      <p
                        className={`${rowMetrics.metaClass} ${
                          isOutOfStock
                            ? 'text-danger-fg font-semibold'
                            : isLowStock
                              ? 'text-warn-fg font-semibold'
                              : 'text-muted'
                        }`}
                      >
                        {metaParts.join(' · ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-kasir-num text-right text-[15px] font-bold text-ink whitespace-nowrap mr-1.5">
                        {formatRupiah(item.hargaJual)}
                      </span>

                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        aria-label={`Ubah ${item.nama}`}
                        className="min-h-[44px] min-w-[44px] ui-btn rounded-xl flex items-center justify-center text-muted hover:text-accent hover:bg-accent-soft/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isTrialExpired) {
                            setFeedback({type: 'error', text: 'Masa trial Anda telah berakhir. Hapus produk dinonaktifkan.'});
                            return;
                          }
                          setItemToDelete(item);
                        }}
                        aria-label={`Hapus ${item.nama}`}
                        className="min-h-[44px] min-w-[44px] ui-btn rounded-xl flex items-center justify-center text-danger-fg hover:bg-danger-bg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div ref={bottomSpacerRef} aria-hidden="true" />
          </div>
        </div>
      )}

      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-form-title"
        >
          <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden text-ink">
            <div className="px-4 py-3.5 border-b border-line shrink-0 flex items-center justify-between gap-3">
              <h2 id="product-form-title" className="text-base font-bold text-ink">
                {form.id ? 'Ubah Produk / Jasa' : 'Tambah Produk / Jasa'}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                aria-label="Tutup formulir"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div>
                <span className="block text-xs font-bold uppercase text-muted mb-1.5">Jenis</span>
                <div className="grid grid-cols-2 rounded-xl border border-line bg-surface-subtle p-1 gap-1">
                  {(['produk', 'jasa'] as const).map((jenisKey) => {
                    const active = form.jenis === jenisKey;
                    return (
                      <button
                        key={jenisKey}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            jenis: jenisKey,
                            stok: jenisKey === 'jasa' ? '' : prev.stok,
                            stokMinimum: jenisKey === 'jasa' ? '' : prev.stokMinimum,
                          }))
                        }
                        aria-pressed={active}
                        className={`ui-btn rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-accent-fg shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {jenisKey === 'produk' ? 'Produk (Barang)' : 'Jasa (Layanan)'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="prd-nama" className="block text-sm font-semibold text-ink mb-1.5">
                  Nama {form.jenis === 'jasa' ? 'Jasa' : 'Produk'}
                </label>
                <input
                  id="prd-nama"
                  type="text"
                  value={form.nama}
                  onChange={(e) => {
                    setForm((prev) => ({...prev, nama: e.target.value}));
                    setFormError(null);
                  }}
                  placeholder={
                    form.jenis === 'jasa'
                      ? 'Contoh: Cuci Motor / Potong Rambut'
                      : 'Contoh: Es Teh Manis / Beras 5 kg'
                  }
                  maxLength={100}
                  autoFocus
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="prd-harga-jual"
                    className="block text-sm font-semibold text-ink mb-1.5"
                  >
                    Harga Jual
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="prd-harga-jual"
                      type="text"
                      inputMode="numeric"
                      value={form.hargaJual}
                      onChange={(e) => {
                        setForm((prev) => ({
                          ...prev,
                          hargaJual: parseDigitsInput(e.target.value),
                        }));
                        setFormError(null);
                      }}
                      placeholder="0"
                      className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3.5 py-2 font-kasir-num text-right text-sm font-bold text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  {form.hargaJual !== '' && (
                    <p className="mt-1 font-kasir-num text-right text-xs text-muted">
                      {formatRupiah(Number(form.hargaJual))}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="prd-harga-modal"
                    className="block text-sm font-semibold text-ink mb-1.5"
                  >
                    Harga Modal <span className="font-normal text-muted">(opsional)</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="prd-harga-modal"
                      type="text"
                      inputMode="numeric"
                      value={form.hargaModal}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          hargaModal: parseDigitsInput(e.target.value),
                        }))
                      }
                      placeholder="Kosongkan jika tidak perlu"
                      className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3.5 py-2 font-kasir-num text-right text-sm font-bold text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  {form.hargaModal !== '' && (
                    <p className="mt-1 font-kasir-num text-right text-xs text-muted">
                      {formatRupiah(Number(form.hargaModal))}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="prd-kategori"
                    className="block text-sm font-semibold text-ink mb-1.5"
                  >
                    Kategori
                  </label>
                  <input
                    id="prd-kategori"
                    type="text"
                    list="kategori-saran"
                    value={form.kategori}
                    onChange={(e) =>
                      setForm((prev) => ({...prev, kategori: e.target.value}))
                    }
                    placeholder="Contoh: Minuman, Sembako, Jasa"
                    maxLength={50}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                  />
                  <datalist id="kategori-saran">
                    {categorySuggestions.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="prd-satuan"
                    className="block text-sm font-semibold text-ink mb-1.5"
                  >
                    Satuan
                  </label>
                  <input
                    id="prd-satuan"
                    type="text"
                    list="satuan-saran"
                    value={form.satuan}
                    onChange={(e) =>
                      setForm((prev) => ({...prev, satuan: e.target.value}))
                    }
                    placeholder={
                      form.jenis === 'jasa'
                        ? 'Contoh: kali, jam, paket'
                        : 'Contoh: pcs, cup, bungkus, kg'
                    }
                    maxLength={30}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                  />
                  <datalist id="satuan-saran">
                    {SUGGESTED_UNITS.map((unit) => (
                      <option key={unit} value={unit} />
                    ))}
                  </datalist>
                </div>
              </div>

              {form.jenis === 'produk' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prd-stok" className="block text-sm font-semibold text-ink mb-1.5">
                      Stok <span className="font-normal text-muted">(opsional)</span>
                    </label>
                    <input
                      id="prd-stok"
                      type="text"
                      inputMode="numeric"
                      value={form.stok}
                      onChange={(e) =>
                        setForm((prev) => ({...prev, stok: parseDigitsInput(e.target.value)}))
                      }
                      placeholder="Kosongkan jika tidak dilacak"
                      className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 font-kasir-num text-right text-sm font-bold text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="prd-stok-min" className="block text-sm font-semibold text-ink mb-1.5">
                      Batas Menipis <span className="font-normal text-muted">(opsional)</span>
                    </label>
                    <input
                      id="prd-stok-min"
                      type="text"
                      inputMode="numeric"
                      value={form.stokMinimum}
                      onChange={(e) =>
                        setForm((prev) => ({...prev, stokMinimum: parseDigitsInput(e.target.value)}))
                      }
                      placeholder="Contoh: 5"
                      className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 font-kasir-num text-right text-sm font-bold text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                    />
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-surface-subtle border border-line px-3.5 py-2.5 text-xs text-muted">
                  Untuk layanan jasa, kolom stok tidak diperlukan.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prd-kode" className="block text-sm font-semibold text-ink mb-1.5">
                    Kode Barang <span className="font-normal text-muted">(opsional)</span>
                  </label>
                  <input
                    id="prd-kode"
                    type="text"
                    value={form.kode}
                    onChange={(e) => setForm((prev) => ({...prev, kode: e.target.value}))}
                    placeholder="Contoh: MNM-01"
                    maxLength={40}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                  />
                </div>

                <div>
                  <label htmlFor="prd-barcode" className="block text-sm font-semibold text-ink mb-1.5">
                    Barcode <span className="font-normal text-muted">(opsional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="prd-barcode"
                      type="text"
                      value={form.barcode}
                      onChange={(e) => setForm((prev) => ({...prev, barcode: e.target.value}))}
                      placeholder="Contoh: 8991234567890"
                      maxLength={80}
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 font-kasir-num text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                    />
                    {scannerSupported && (
                      <button
                        type="button"
                        onClick={() => setIsScannerOpen(true)}
                        aria-label="Scan barcode dengan kamera"
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface-subtle border border-line text-ink hover:border-accent/50 cursor-pointer shrink-0"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-3 rounded-xl bg-surface-subtle border border-line px-3.5 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.favorit}
                  onChange={(e) => setForm((prev) => ({...prev, favorit: e.target.checked}))}
                  className="w-4 h-4 accent-accent cursor-pointer"
                />
                <span className="text-sm font-semibold text-ink">
                  Tampilkan di tab Favorit Kasir
                </span>
              </label>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl bg-danger-bg text-danger-fg border border-danger-line px-3.5 py-2.5 text-sm font-medium"
                >
                  {formError}
                </p>
              )}

              <div className="pt-2 pb-safe flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isSaving}
                  className="flex-1 min-h-[48px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold hover:border-ink/50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? 'Menyimpan...' : form.id ? 'Simpan Perubahan' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="w-full max-w-sm bg-surface border border-line rounded-2xl shadow-xl text-ink p-5">
            <h3 id="delete-confirm-title" className="text-base font-bold text-ink">
              Hapus {itemToDelete.jenis === 'jasa' ? 'Jasa' : 'Produk'}?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Anda yakin ingin menghapus{' '}
              <strong className="text-ink">{itemToDelete.nama}</strong>? Data yang dihapus tidak
              dapat dikembalikan.
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                disabled={isDeleting}
                className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white text-sm font-bold hover:bg-red-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isScannerOpen && (
        <BarcodeScannerModal
          title="Scan Barcode Produk"
          onDetected={(code) => {
            setForm((prev) => ({...prev, barcode: code}));
            setIsScannerOpen(false);
          }}
          onClose={() => setIsScannerOpen(false)}
        />
      )}
    </div>
  );
};
