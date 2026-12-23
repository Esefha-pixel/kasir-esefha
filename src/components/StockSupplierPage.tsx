import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  deleteSupplier,
  loadProducts,
  loadStockMovements,
  loadSuppliers,
  recordStockIn,
  recordStockOpnameBatch,
  recordStockOutBatch,
  saveSupplier,
  type HppUpdateMode,
  type ProductItem,
  type StockMovementItem,
  type StockMovementType,
  type SupplierItem,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {EsefhaIcon} from './icons/EsefhaIcon';
import type {EsefhaIconName} from './icons/EsefhaIconRegistry';

export type StockSupplierView = 'stock_in' | 'stock_out' | 'opname' | 'laporan' | 'supplier';

const STOCK_VIEW_ICON_MAP: Record<StockSupplierView, EsefhaIconName> = {
  stock_in: 'barang_masuk',
  stock_out: 'barang_keluar',
  opname: 'opname',
  laporan: 'mutasi',
  supplier: 'supplier',
};

interface StockSupplierPageProps {
  initialView: StockSupplierView;
  onBack: () => void;
  storeName?: string;
  initialStockInProductId?: string | null;
  onInitialStockInConsumed?: () => void;
}

type MovementFilter = 'semua' | 'masuk' | 'keluar' | 'opname' | 'penjualan';
type PeriodFilter = 'hari_ini' | '7_hari' | '30_hari' | 'semua';

interface StockInDraftLine {
  productId: string;
  nama: string;
  satuan: string;
  stokSekarang: number;
  hargaModalLama: number | null;
  qty: string;
  hargaModalBaru: string;
  hppMode: HppUpdateMode;
}

interface StockOutDraftLine {
  productId: string;
  nama: string;
  satuan: string;
  stokSekarang: number;
  qty: string;
}

const VIEW_META: Record<StockSupplierView, {title: string; subtitle: string; tabLabel: string}> = {
  stock_in: {
    title: 'Barang Masuk',
    subtitle: 'Catat restok dan hitung HPP otomatis.',
    tabLabel: 'Masuk',
  },
  stock_out: {
    title: 'Barang Keluar',
    subtitle: 'Catat pengurangan stok non-penjualan.',
    tabLabel: 'Keluar',
  },
  opname: {
    title: 'Opname Stok',
    subtitle: 'Sesuaikan stok fisik produk dan catat selisihnya.',
    tabLabel: 'Opname',
  },
  laporan: {
    title: 'Mutasi Stok',
    subtitle: 'Riwayat pergerakan stok per periode.',
    tabLabel: 'Mutasi',
  },
  supplier: {
    title: 'Supplier',
    subtitle: 'Kelola data dan kontak supplier.',
    tabLabel: 'Supplier',
  },
};

const VIEW_ORDER: StockSupplierView[] = ['stock_in', 'stock_out', 'opname', 'laporan', 'supplier'];

const STOCK_OUT_REASONS: Array<{key: string; label: string; type: 'rusak' | 'retur'}> = [
  {key: 'rusak', label: 'Rusak / Kedaluwarsa', type: 'rusak'},
  {key: 'dipakai', label: 'Dipakai Sendiri', type: 'rusak'},
  {key: 'hilang', label: 'Hilang / Selisih', type: 'rusak'},
  {key: 'retur', label: 'Retur Supplier', type: 'retur'},
];

const MOVEMENT_META: Record<StockMovementType, {label: string; badgeClass: string}> = {
  masuk: {
    label: 'Masuk',
    badgeClass: 'bg-ok-bg border-ok-line text-ok-fg',
  },
  opname: {
    label: 'Opname',
    badgeClass: 'bg-accent-soft border-line text-accent-soft-fg',
  },
  rusak: {
    label: 'Keluar',
    badgeClass: 'bg-danger-bg border-danger-line text-danger-fg',
  },
  retur: {
    label: 'Retur',
    badgeClass: 'bg-warn-bg border-warn-line text-warn-fg',
  },
  penjualan: {
    label: 'Penjualan',
    badgeClass: 'bg-surface-subtle border-line text-muted',
  },
  batal_penjualan: {
    label: 'Batal Jual',
    badgeClass: 'bg-accent-soft border-line text-accent-soft-fg',
  },
};

function buildSupplierWaUrl(whatsapp: string, storeName: string, productHint?: string): string | null {
  const digits = whatsapp.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const cleanStore = storeName.trim() || 'Toko kami';
  const text = productHint
    ? `Halo, dari ${cleanStore}. Kami ingin pesan ulang ${productHint}. Mohon info stok dan harganya. Terima kasih.`
    : `Halo, dari ${cleanStore}. Kami ingin menanyakan stok dan pemesanan barang. Terima kasih.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function parseDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

function computePreviewHpp(
  stokLama: number,
  modalLama: number | null,
  qtyMasuk: number,
  modalBaruRaw: string,
  hppMode: HppUpdateMode,
): number | null {
  if (hppMode === 'none') return modalLama;
  if (modalBaruRaw.trim() === '') return modalLama;
  const modalBaru = Number(modalBaruRaw);
  if (!Number.isFinite(modalBaru) || modalBaru < 0) return modalLama;
  const cleanBaru = Math.round(modalBaru);
  if (hppMode === 'replace' || modalLama === null || stokLama <= 0 || qtyMasuk <= 0) {
    return cleanBaru;
  }
  return Math.round((stokLama * modalLama + qtyMasuk * cleanBaru) / (stokLama + qtyMasuk));
}

function getPeriodStartMs(period: PeriodFilter): number | null {
  if (period === 'semua') return null;
  const now = new Date();
  if (period === 'hari_ini') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  const days = period === '7_hari' ? 7 : 30;
  return Date.now() - days * 24 * 60 * 60 * 1000;
}

export const StockSupplierPage: React.FC<StockSupplierPageProps> = ({
  initialView,
  onBack,
  storeName = 'MejaNota',
  initialStockInProductId = null,
  onInitialStockInConsumed,
}) => {
  const [activeView, setActiveView] = useState<StockSupplierView>(initialView);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{type: 'ok' | 'error'; text: string} | null>(null);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  // Barang Masuk state
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [stockInNote, setStockInNote] = useState('');
  const [inQuery, setInQuery] = useState('');
  const [inLines, setInLines] = useState<StockInDraftLine[]>([]);
  const [isSavingIn, setIsSavingIn] = useState(false);

  // Stock Out state
  const [outReasonKey, setOutReasonKey] = useState('rusak');
  const [outNote, setOutNote] = useState('');
  const [outQuery, setOutQuery] = useState('');
  const [outLines, setOutLines] = useState<StockOutDraftLine[]>([]);
  const [isSavingOut, setIsSavingOut] = useState(false);

  // Stock Opname state
  const [opnameQuery, setOpnameQuery] = useState('');
  const [opnameDraft, setOpnameDraft] = useState<Record<string, string>>({});
  const [opnameNote, setOpnameNote] = useState('');
  const [isSavingOpname, setIsSavingOpname] = useState(false);

  // Report state
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('30_hari');
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('semua');
  const [reportQuery, setReportQuery] = useState('');

  // Supplier state
  const [supplierSearch, setSupplierSearch] = useState('');
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supNama, setSupNama] = useState('');
  const [supWa, setSupWa] = useState('');
  const [supAlamat, setSupAlamat] = useState('');
  const [supCatatan, setSupCatatan] = useState('');
  const [supError, setSupError] = useState<string | null>(null);
  const [isSavingSup, setIsSavingSup] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<SupplierItem | null>(null);

  const showToastMessage = useCallback((type: 'ok' | 'error', text: string) => {
    setToast({type, text});
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [loadedProducts, loadedSuppliers, loadedMovements] = await Promise.all([
        loadProducts(),
        loadSuppliers(),
        loadStockMovements(),
      ]);
      setProducts(loadedProducts.filter((p) => p.jenis === 'produk'));
      setSuppliers(loadedSuppliers);
      setMovements(loadedMovements);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!initialStockInProductId || isLoading) return;
    const found = products.find((p) => p.id === initialStockInProductId);
    if (found) {
      setActiveView('stock_in');
      setInLines((prev) => {
        if (prev.some((l) => l.productId === found.id)) return prev;
        return [
          ...prev,
          {
            productId: found.id,
            nama: found.nama,
            satuan: found.satuan || 'pcs',
            stokSekarang: found.stok ?? 0,
            hargaModalLama: found.hargaModal,
            qty: '1',
            hargaModalBaru: found.hargaModal !== null ? String(found.hargaModal) : '',
            hppMode: 'average',
          },
        ];
      });
    }
    onInitialStockInConsumed?.();
  }, [initialStockInProductId, isLoading, products, onInitialStockInConsumed]);

  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (p.stok === null) return false;
        if (p.stok <= 0) return true;
        return typeof p.stokMinimum === 'number' && p.stokMinimum > 0 && p.stok <= p.stokMinimum;
      })
      .sort((a, b) => (a.stok ?? 0) - (b.stok ?? 0));
  }, [products]);

  const inPickerProducts = useMemo(() => {
    const q = inQuery.trim().toLowerCase();
    const chosen = new Set(inLines.map((l) => l.productId));
    return products
      .filter((p) => !chosen.has(p.id))
      .filter((p) => {
        if (!q) return true;
        return (
          p.nama.toLowerCase().includes(q) ||
          (p.kode ?? '').toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [products, inQuery, inLines]);

  const outPickerProducts = useMemo(() => {
    const q = outQuery.trim().toLowerCase();
    const chosen = new Set(outLines.map((l) => l.productId));
    return products
      .filter((p) => !chosen.has(p.id) && (p.stok ?? 0) > 0)
      .filter((p) => {
        if (!q) return true;
        return (
          p.nama.toLowerCase().includes(q) ||
          (p.kode ?? '').toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [products, outQuery, outLines]);

  const addInProduct = (product: ProductItem) => {
    setInLines((prev) => {
      if (prev.some((l) => l.productId === product.id)) return prev;
      return [
        ...prev,
        {
          productId: product.id,
          nama: product.nama,
          satuan: product.satuan || 'pcs',
          stokSekarang: product.stok ?? 0,
          hargaModalLama: product.hargaModal,
          qty: '1',
          hargaModalBaru: product.hargaModal !== null ? String(product.hargaModal) : '',
          hppMode: 'average',
        },
      ];
    });
    setInQuery('');
  };

  const addOutProduct = (product: ProductItem) => {
    setOutLines((prev) => {
      if (prev.some((l) => l.productId === product.id)) return prev;
      return [
        ...prev,
        {
          productId: product.id,
          nama: product.nama,
          satuan: product.satuan || 'pcs',
          stokSekarang: product.stok ?? 0,
          qty: '1',
        },
      ];
    });
    setOutQuery('');
  };

  const handleSaveStockIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inLines.length === 0) {
      showToastMessage('error', 'Pilih minimal satu produk terlebih dahulu.');
      return;
    }

    const parsedItems = inLines.map((line) => ({
      productId: line.productId,
      qty: Number(line.qty || '0'),
      hargaModalBaru: line.hargaModalBaru.trim() !== '' ? Number(line.hargaModalBaru) : null,
      updateHargaModal: line.hppMode !== 'none',
      hppMode: line.hppMode,
    }));

    if (parsedItems.some((item) => !Number.isFinite(item.qty) || item.qty <= 0)) {
      showToastMessage('error', 'Jumlah masuk setiap produk harus lebih dari 0.');
      return;
    }

    const chosenSupplier = suppliers.find((s) => s.id === selectedSupplierId) ?? null;
    setIsSavingIn(true);
    try {
      await recordStockIn({
        supplierId: chosenSupplier?.id ?? null,
        supplierName: chosenSupplier?.nama ?? null,
        catatan: stockInNote,
        items: parsedItems,
      });
      setInLines([]);
      setStockInNote('');
      await refreshAll();
      showToastMessage('ok', `Barang masuk tersimpan (${parsedItems.length} produk).`);
    } catch (err) {
      showToastMessage('error', err instanceof Error ? err.message : 'Gagal menyimpan barang masuk.');
    } finally {
      setIsSavingIn(false);
    }
  };

  const handleSaveStockOut = async (event: React.FormEvent) => {
    event.preventDefault();
    if (outLines.length === 0) {
      showToastMessage('error', 'Pilih minimal satu produk terlebih dahulu.');
      return;
    }
    const parsedItems = outLines.map((line) => ({
      productId: line.productId,
      qty: Number(line.qty || '0'),
    }));
    if (parsedItems.some((item) => !Number.isFinite(item.qty) || item.qty <= 0)) {
      showToastMessage('error', 'Jumlah keluar setiap produk harus lebih dari 0.');
      return;
    }

    const reasonMeta = STOCK_OUT_REASONS.find((r) => r.key === outReasonKey) ?? STOCK_OUT_REASONS[0];
    setIsSavingOut(true);
    try {
      await recordStockOutBatch({
        type: reasonMeta.type,
        alasan: reasonMeta.label,
        catatan: outNote,
        items: parsedItems,
      });
      setOutLines([]);
      setOutNote('');
      await refreshAll();
      showToastMessage('ok', `Barang keluar tersimpan (${parsedItems.length} produk).`);
    } catch (err) {
      showToastMessage('error', err instanceof Error ? err.message : 'Gagal menyimpan barang keluar.');
    } finally {
      setIsSavingOut(false);
    }
  };

  const opnameProducts = useMemo(() => {
    const q = opnameQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.kode ?? '').toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, opnameQuery]);

  const opnameChangedItems = useMemo(() => {
    const list: Array<{productId: string; nama: string; before: number; after: number; delta: number}> = [];
    for (const p of products) {
      const raw = opnameDraft[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const target = Math.max(0, Math.round(Number(raw)));
      if (!Number.isFinite(target)) continue;
      const before = p.stok ?? 0;
      const delta = target - before;
      if (delta !== 0) {
        list.push({productId: p.id, nama: p.nama, before, after: target, delta});
      }
    }
    return list;
  }, [products, opnameDraft]);

  const handleSaveOpname = async (event: React.FormEvent) => {
    event.preventDefault();
    if (opnameChangedItems.length === 0) {
      showToastMessage('error', 'Ubah stok fisik minimal satu produk yang berselisih.');
      return;
    }
    setIsSavingOpname(true);
    try {
      await recordStockOpnameBatch({
        catatan: opnameNote,
        items: opnameChangedItems.map((i) => ({productId: i.productId, stokFisik: i.after})),
      });
      setOpnameDraft({});
      setOpnameNote('');
      await refreshAll();
      showToastMessage('ok', `Opname stok tersimpan (${opnameChangedItems.length} produk).`);
    } catch (err) {
      showToastMessage('error', err instanceof Error ? err.message : 'Gagal menyimpan opname.');
    } finally {
      setIsSavingOpname(false);
    }
  };

  const periodMovements = useMemo(() => {
    const startMs = getPeriodStartMs(periodFilter);
    if (startMs === null) return movements;
    return movements.filter((m) => m.createdAt >= startMs);
  }, [movements, periodFilter]);

  const reportSummary = useMemo(() => {
    let totalMasuk = 0;
    let totalKeluar = 0;
    let netOpname = 0;
    for (const m of periodMovements) {
      if (m.type === 'masuk') {
        totalMasuk += Math.max(0, m.delta);
      } else if (m.type === 'rusak' || m.type === 'retur' || m.type === 'penjualan') {
        totalKeluar += Math.abs(m.delta);
      } else if (m.type === 'opname') {
        netOpname += m.delta;
      }
    }
    return {totalMasuk, totalKeluar, netOpname};
  }, [periodMovements]);

  const filteredReportMovements = useMemo(() => {
    const q = reportQuery.trim().toLowerCase();
    return periodMovements.filter((m) => {
      if (movementFilter === 'masuk' && m.type !== 'masuk') return false;
      if (movementFilter === 'keluar' && m.type !== 'rusak' && m.type !== 'retur') return false;
      if (movementFilter === 'opname' && m.type !== 'opname') return false;
      if (
        movementFilter === 'penjualan' &&
        m.type !== 'penjualan' &&
        m.type !== 'batal_penjualan'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        (m.supplierName ?? '').toLowerCase().includes(q) ||
        m.catatan.toLowerCase().includes(q)
      );
    });
  }, [periodMovements, movementFilter, reportQuery]);

  const openAddSupplier = () => {
    setEditingSupplierId(null);
    setSupNama('');
    setSupWa('');
    setSupAlamat('');
    setSupCatatan('');
    setSupError(null);
    setShowSupplierModal(true);
  };

  const openEditSupplier = (supplier: SupplierItem) => {
    setEditingSupplierId(supplier.id);
    setSupNama(supplier.nama);
    setSupWa(supplier.whatsapp);
    setSupAlamat(supplier.alamat);
    setSupCatatan(supplier.catatan);
    setSupError(null);
    setShowSupplierModal(true);
  };

  const handleSaveSupplier = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supNama.trim()) {
      setSupError('Nama supplier wajib diisi.');
      return;
    }
    setIsSavingSup(true);
    setSupError(null);
    try {
      await saveSupplier({
        ...(editingSupplierId ? {id: editingSupplierId} : {}),
        nama: supNama,
        whatsapp: supWa,
        alamat: supAlamat,
        catatan: supCatatan,
      });
      setShowSupplierModal(false);
      await refreshAll();
      showToastMessage(
        'ok',
        editingSupplierId ? 'Data supplier diperbarui.' : 'Supplier baru ditambahkan.',
      );
    } catch (err) {
      setSupError(err instanceof Error ? err.message : 'Gagal menyimpan supplier.');
    } finally {
      setIsSavingSup(false);
    }
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!supplierToDelete) return;
    try {
      await deleteSupplier(supplierToDelete.id);
      if (selectedSupplierId === supplierToDelete.id) setSelectedSupplierId('');
      setSupplierToDelete(null);
      await refreshAll();
      showToastMessage('ok', 'Supplier dihapus.');
    } catch (err) {
      showToastMessage('error', err instanceof Error ? err.message : 'Gagal menghapus supplier.');
    }
  };

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.whatsapp.toLowerCase().includes(q) ||
        s.alamat.toLowerCase().includes(q) ||
        s.catatan.toLowerCase().includes(q),
    );
  }, [suppliers, supplierSearch]);

  const activeSupplierForLowStock = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) ?? suppliers[0] ?? null,
    [suppliers, selectedSupplierId],
  );

  const meta = VIEW_META[activeView];

  if (showSupplierModal) {
    return (
      <div className="font-kasir animate-module-transition ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSupplierModal(false)}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Truck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-ink truncate">
              {editingSupplierId ? 'Edit Supplier' : 'Tambah Supplier'}
            </h2>
            <p className="text-xs text-muted truncate">
              {editingSupplierId ? 'Perbarui kontak pemasok' : 'Simpan kontak pemasok baru'}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveSupplier}
          className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-3.5 text-ink"
        >
          <div>
            <label htmlFor="sup-nama" className="block text-xs font-bold text-ink mb-1">
              Nama Supplier *
            </label>
            <input
              id="sup-nama"
              type="text"
              maxLength={100}
              value={supNama}
              onChange={(e) => setSupNama(e.target.value)}
              placeholder="Contoh: Toko Sembako Berkah"
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
            />
          </div>
          <div>
            <label htmlFor="sup-wa" className="block text-xs font-bold text-ink mb-1">
              Nomor WhatsApp <span className="font-normal text-muted">(opsional)</span>
            </label>
            <input
              id="sup-wa"
              type="tel"
              maxLength={30}
              value={supWa}
              onChange={(e) => setSupWa(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm font-kasir-num text-ink focus:outline-2 focus:outline-accent"
            />
          </div>
          <div>
            <label htmlFor="sup-alamat" className="block text-xs font-bold text-ink mb-1">
              Alamat / Kota <span className="font-normal text-muted">(opsional)</span>
            </label>
            <input
              id="sup-alamat"
              type="text"
              maxLength={240}
              value={supAlamat}
              onChange={(e) => setSupAlamat(e.target.value)}
              placeholder="Pasar Induk / Nama Jalan"
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
            />
          </div>
          <div>
            <label htmlFor="sup-catatan" className="block text-xs font-bold text-ink mb-1">
              Catatan Barang Pasokan <span className="font-normal text-muted">(opsional)</span>
            </label>
            <textarea
              id="sup-catatan"
              rows={2}
              maxLength={250}
              value={supCatatan}
              onChange={(e) => setSupCatatan(e.target.value)}
              placeholder="Contoh: Minuman botol, kopi sachet, gula pasir"
              className="w-full rounded-xl bg-field border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-2 focus:outline-accent"
            />
          </div>
          {supError && (
            <p role="alert" className="text-xs font-semibold text-danger-fg">
              {supError}
            </p>
          )}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowSupplierModal(false)}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingSup}
              className="flex-1 min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              {isSavingSup ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (supplierToDelete) {
    return (
      <div className="font-kasir animate-module-transition ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSupplierToDelete(null)}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-10 h-10 rounded-xl bg-danger-bg text-danger-fg flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Trash2 className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-ink truncate">
              Hapus Supplier?
            </h2>
            <p className="text-xs text-muted truncate">{supplierToDelete.nama}</p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <p className="text-sm text-muted leading-relaxed">
            Kontak <strong className="text-ink">{supplierToDelete.nama}</strong> akan dihapus.
            Riwayat stok masuk sebelumnya tetap tersimpan.
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setSupplierToDelete(null)}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteSupplier()}
              className="flex-1 min-h-[44px] rounded-xl bg-danger-bg border border-danger-line text-danger-fg text-sm font-bold cursor-pointer"
            >
              Hapus
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-kasir ui-stack">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span
          className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <EsefhaIcon
            name={STOCK_VIEW_ICON_MAP[activeView]}
            variant="active"
            size={20}
            secondaryColor="var(--color-accent-secondary)"
          />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink truncate">{meta.title}</h2>
          <p className="text-xs text-muted truncate">{meta.subtitle}</p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Menu Stok dan Supplier"
        className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-surface-subtle border border-line"
      >
        {VIEW_ORDER.map((viewKey) => {
          const isActive = activeView === viewKey;
          return (
            <button
              key={viewKey}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveView(viewKey)}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold transition-colors truncate cursor-pointer ${
                isActive
                  ? 'bg-surface text-ink border border-line shadow-[0_1px_2px_rgba(23,43,77,0.06)]'
                  : 'text-muted border border-transparent hover:text-ink'
              }`}
            >
              {VIEW_META[viewKey].tabLabel}
            </button>
          );
        })}
      </div>

      <div key={activeView} className="animate-module-transition">
      {isLoading ? (
        <div className="bg-surface border border-line rounded-2xl p-6 text-center text-sm text-muted">
          Memuat data...
        </div>
      ) : activeView === 'stock_in' ? (
        <div className="space-y-4">
          {lowStockProducts.length > 0 && (
            <section className="rounded-2xl bg-warn-bg border border-warn-line p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-warn-fg shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-warn-fg">
                      {lowStockProducts.length} produk perlu restok
                    </p>
                    <p className="text-xs text-warn-fg/90 mt-0.5">
                      Ketuk produk untuk langsung menambahkannya ke daftar barang masuk.
                    </p>
                  </div>
                </div>
                {activeSupplierForLowStock?.whatsapp && (() => {
                  const listText = lowStockProducts
                    .slice(0, 5)
                    .map((p) => p.nama)
                    .join(', ');
                  const waUrl = buildSupplierWaUrl(
                    activeSupplierForLowStock.whatsapp,
                    storeName,
                    listText,
                  );
                  if (!waUrl) return null;
                  return (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-surface border border-warn-line px-3 py-1.5 text-xs font-bold text-warn-fg hover:bg-surface-subtle transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Pesan via WA</span>
                    </a>
                  );
                })()}
              </div>
              <div className="flex flex-wrap gap-2">
                {lowStockProducts.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addInProduct(p)}
                    className="min-h-[36px] rounded-xl bg-surface border border-warn-line px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="truncate max-w-[140px]">{p.nama}</span>
                    <span
                      className={`font-kasir-num font-bold ${
                        (p.stok ?? 0) <= 0 ? 'text-danger-fg' : 'text-warn-fg'
                      }`}
                    >
                      sisa {p.stok ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <form
            onSubmit={handleSaveStockIn}
            className="bg-surface border border-line rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="stk-supplier" className="block text-xs font-bold text-ink mb-1.5">
                  Supplier <span className="font-normal text-muted">(opsional)</span>
                </label>
                <select
                  id="stk-supplier"
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3 text-sm text-ink focus:outline-2 focus:outline-accent"
                >
                  <option value="">Tanpa supplier / belanja umum</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="stk-note" className="block text-xs font-bold text-ink mb-1.5">
                  Catatan <span className="font-normal text-muted">(opsional)</span>
                </label>
                <input
                  id="stk-note"
                  type="text"
                  maxLength={200}
                  value={stockInNote}
                  onChange={(e) => setStockInNote(e.target.value)}
                  placeholder="Contoh: Nota kulakan pagi"
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="stk-in-search" className="block text-xs font-bold text-ink">
                Tambah Produk
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="stk-in-search"
                  type="text"
                  value={inQuery}
                  onChange={(e) => setInQuery(e.target.value)}
                  placeholder="Cari nama, kode, atau barcode produk..."
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                />
              </div>
              {products.length === 0 ? (
                <p className="text-xs text-muted py-2">
                  Belum ada data produk barang. Tambahkan produk terlebih dahulu di tab Produk.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {inPickerProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addInProduct(p)}
                      className="min-h-[44px] rounded-xl bg-surface-subtle border border-line px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-accent/60 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-ink truncate">{p.nama}</p>
                        <p className="text-[11px] text-muted">
                          Stok: {p.stok === null ? 'Belum dilacak' : p.stok}
                          {p.hargaModal !== null ? ` · HPP: ${formatRupiah(p.hargaModal)}` : ''}
                        </p>
                      </div>
                      <ArrowDownLeft className="w-4 h-4 text-ok-fg shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {inLines.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-line">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  Daftar Barang Masuk ({inLines.length})
                </p>
                <div className="space-y-2.5">
                  {inLines.map((line) => {
                    const qtyNum = Math.max(0, Number(line.qty || '0'));
                    const previewHpp = computePreviewHpp(
                      line.stokSekarang,
                      line.hargaModalLama,
                      qtyNum,
                      line.hargaModalBaru,
                      line.hppMode,
                    );
                    return (
                      <div
                        key={line.productId}
                        className="rounded-xl bg-surface-subtle border border-line p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink truncate">{line.nama}</p>
                            <p className="text-[11px] text-muted">
                              Stok sekarang: {line.stokSekarang} {line.satuan}
                              {line.hargaModalLama !== null
                                ? ` · HPP lama: ${formatRupiah(line.hargaModalLama)}`
                                : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setInLines((prev) =>
                                prev.filter((item) => item.productId !== line.productId),
                              )
                            }
                            aria-label={`Hapus ${line.nama}`}
                            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-muted hover:text-danger-fg hover:bg-danger-bg cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-muted mb-1">
                              Jumlah Masuk
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={line.qty}
                              onChange={(e) => {
                                const cleaned = parseDigits(e.target.value);
                                setInLines((prev) =>
                                  prev.map((item) =>
                                    item.productId === line.productId ? {...item, qty: cleaned} : item,
                                  ),
                                );
                              }}
                              placeholder="0"
                              className="w-full min-h-[42px] rounded-xl bg-surface border border-line px-3 text-sm font-bold font-kasir-num text-ink focus:outline-2 focus:outline-accent"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-muted mb-1">
                              Harga Beli / Unit (Rp)
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={line.hargaModalBaru}
                              onChange={(e) => {
                                const cleaned = parseDigits(e.target.value);
                                setInLines((prev) =>
                                  prev.map((item) =>
                                    item.productId === line.productId
                                      ? {...item, hargaModalBaru: cleaned}
                                      : item,
                                  ),
                                );
                              }}
                              placeholder="Opsional"
                              className="w-full min-h-[42px] rounded-xl bg-surface border border-line px-3 text-sm font-kasir-num text-ink focus:outline-2 focus:outline-accent"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                {key: 'average', label: 'HPP Rata-rata'},
                                {key: 'replace', label: 'Ganti HPP'},
                                {key: 'none', label: 'Tetap'},
                              ] as const
                            ).map((mode) => (
                              <button
                                key={mode.key}
                                type="button"
                                onClick={() =>
                                  setInLines((prev) =>
                                    prev.map((item) =>
                                      item.productId === line.productId
                                        ? {...item, hppMode: mode.key}
                                        : item,
                                    ),
                                  )
                                }
                                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold border transition-colors cursor-pointer ${
                                  line.hppMode === mode.key
                                    ? 'bg-accent-soft border-accent text-accent-soft-fg'
                                    : 'bg-surface border-line text-muted'
                                }`}
                              >
                                {mode.label}
                              </button>
                            ))}
                          </div>
                          {line.hppMode !== 'none' && previewHpp !== null && (
                            <p className="text-[11px] font-medium text-muted">
                              Perkiraan HPP baru:{' '}
                              <span className="font-kasir-num font-bold text-ink">
                                {formatRupiah(previewHpp)}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  disabled={isSavingIn}
                  className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSavingIn ? 'Menyimpan...' : `Simpan Barang Masuk (${inLines.length} Produk)`}
                </button>
              </div>
            )}
          </form>
        </div>
      ) : activeView === 'stock_out' ? (
        <form
          onSubmit={handleSaveStockOut}
          className="bg-surface border border-line rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]"
        >
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-ink">Alasan Keluar</p>
            <div className="grid grid-cols-2 gap-2">
              {STOCK_OUT_REASONS.map((reason) => (
                <button
                  key={reason.key}
                  type="button"
                  onClick={() => setOutReasonKey(reason.key)}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold border transition-colors cursor-pointer ${
                    outReasonKey === reason.key
                      ? 'bg-danger-bg border-danger-line text-danger-fg'
                      : 'bg-surface-subtle border-line text-ink hover:border-ink/40'
                  }`}
                >
                  {reason.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="stk-out-note" className="block text-xs font-bold text-ink mb-1.5">
              Catatan Tambahan <span className="font-normal text-muted">(opsional)</span>
            </label>
            <input
              id="stk-out-note"
              type="text"
              maxLength={160}
              value={outNote}
              onChange={(e) => setOutNote(e.target.value)}
              placeholder="Contoh: Kemasan bocor di rak belakang"
              className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="stk-out-search" className="block text-xs font-bold text-ink">
              Pilih Produk (stok &gt; 0)
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="stk-out-search"
                type="text"
                value={outQuery}
                onChange={(e) => setOutQuery(e.target.value)}
                placeholder="Cari nama, kode, atau barcode produk..."
                className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
              />
            </div>

            {outPickerProducts.length === 0 ? (
              <p className="text-xs text-muted py-2">
                Tidak ada produk berstok tersedia untuk dikeluarkan.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                {outPickerProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addOutProduct(p)}
                    className="min-h-[44px] rounded-xl bg-surface-subtle border border-line px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-danger-line transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-ink truncate">{p.nama}</p>
                      <p className="text-[11px] text-muted">Stok tersedia: {p.stok ?? 0}</p>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-danger-fg shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {outLines.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-line">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                Daftar Barang Keluar ({outLines.length})
              </p>
              <div className="space-y-2.5">
                {outLines.map((line) => (
                  <div
                    key={line.productId}
                    className="rounded-xl bg-surface-subtle border border-line p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink truncate">{line.nama}</p>
                      <p className="text-[11px] text-muted">
                        Stok sekarang: {line.stokSekarang} {line.satuan}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={line.qty}
                        onChange={(e) => {
                          const cleaned = parseDigits(e.target.value);
                          setOutLines((prev) =>
                            prev.map((item) =>
                              item.productId === line.productId ? {...item, qty: cleaned} : item,
                            ),
                          );
                        }}
                        aria-label={`Jumlah keluar ${line.nama}`}
                        className="w-20 min-h-[40px] rounded-xl bg-surface border border-line px-2.5 text-center text-sm font-bold font-kasir-num text-ink focus:outline-2 focus:outline-accent"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setOutLines((prev) =>
                            prev.filter((item) => item.productId !== line.productId),
                          )
                        }
                        aria-label={`Hapus ${line.nama}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-muted hover:text-danger-fg hover:bg-danger-bg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={isSavingOut}
                className="w-full min-h-[48px] rounded-xl bg-danger-bg border border-danger-line text-danger-fg text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
              >
                {isSavingOut ? 'Menyimpan...' : `Simpan Barang Keluar (${outLines.length} Produk)`}
              </button>
            </div>
          )}
        </form>
      ) : activeView === 'opname' ? (
        <form onSubmit={handleSaveOpname} className="space-y-4">
          <div className="bg-surface border border-line rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={opnameQuery}
                  onChange={(e) => setOpnameQuery(e.target.value)}
                  placeholder="Cari produk untuk diopname..."
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                />
              </div>
              <input
                type="text"
                maxLength={200}
                value={opnameNote}
                onChange={(e) => setOpnameNote(e.target.value)}
                placeholder="Catatan opname (contoh: Hitung rak mingguan)"
                className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
              />
            </div>
            <p className="text-xs text-muted">
              Isi kolom <strong className="text-ink">Stok Fisik</strong> hanya pada produk yang ingin
              disesuaikan. Selisih dihitung otomatis.
            </p>
          </div>

          {opnameProducts.length === 0 ? (
            <div className="bg-surface border border-line rounded-2xl p-6 text-center space-y-1.5">
              <ClipboardCheck className="w-8 h-8 text-muted mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">Belum ada produk barang</p>
            </div>
          ) : (
            <div className="bg-surface border border-line rounded-2xl overflow-hidden divide-y divide-line">
              {opnameProducts.map((p) => {
                const systemStock = p.stok ?? 0;
                const rawDraft = opnameDraft[p.id];
                const hasDraft = rawDraft !== undefined && rawDraft.trim() !== '';
                const parsedDraft = hasDraft ? Math.max(0, Math.round(Number(rawDraft))) : systemStock;
                const diff = hasDraft && Number.isFinite(parsedDraft) ? parsedDraft - systemStock : 0;

                return (
                  <div key={p.id} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink truncate">{p.nama}</p>
                      <p className="text-xs text-muted font-kasir-num">
                        Stok sistem: {systemStock} {p.satuan || 'pcs'}
                      </p>
                      {hasDraft && diff !== 0 && (
                        <p
                          className={`text-xs font-bold font-kasir-num mt-0.5 ${
                            diff > 0 ? 'text-ok-fg' : 'text-danger-fg'
                          }`}
                        >
                          Selisih: {diff > 0 ? `+${diff}` : diff}
                        </p>
                      )}
                    </div>
                    <div className="w-24 shrink-0">
                      <label className="block text-[10px] font-semibold text-muted text-center mb-1">
                        Stok Fisik
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rawDraft ?? ''}
                        onChange={(e) => {
                          const cleaned = parseDigits(e.target.value);
                          setOpnameDraft((prev) => ({...prev, [p.id]: cleaned}));
                        }}
                        placeholder={String(systemStock)}
                        className="w-full min-h-[42px] rounded-xl bg-field border border-line px-2.5 text-center text-sm font-bold font-kasir-num text-ink focus:outline-2 focus:outline-accent"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {opnameChangedItems.length > 0 && (
            <button
              type="submit"
              disabled={isSavingOpname}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSavingOpname
                ? 'Menyimpan...'
                : `Simpan Opname (${opnameChangedItems.length} Produk Berselisih)`}
            </button>
          )}
        </form>
      ) : activeView === 'laporan' ? (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                {key: 'hari_ini', label: 'Hari Ini'},
                {key: '7_hari', label: '7 Hari'},
                {key: '30_hari', label: '30 Hari'},
                {key: 'semua', label: 'Semua'},
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriodFilter(p.key)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                  periodFilter === p.key
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-surface border-line text-ink hover:border-ink/40'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-surface border border-line rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold text-muted">Stok Masuk</p>
              <p className="mt-1 font-kasir-num text-lg font-extrabold text-ok-fg">
                +{reportSummary.totalMasuk}
              </p>
            </div>
            <div className="bg-surface border border-line rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold text-muted">Stok Keluar</p>
              <p className="mt-1 font-kasir-num text-lg font-extrabold text-danger-fg">
                -{reportSummary.totalKeluar}
              </p>
            </div>
            <div className="bg-surface border border-line rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold text-muted">Net Opname</p>
              <p className="mt-1 font-kasir-num text-lg font-extrabold text-ink">
                {reportSummary.netOpname > 0
                  ? `+${reportSummary.netOpname}`
                  : reportSummary.netOpname}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={reportQuery}
                onChange={(e) => setReportQuery(e.target.value)}
                placeholder="Cari produk, supplier, atau catatan..."
                className="w-full min-h-[44px] rounded-xl bg-surface border border-line pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  {key: 'semua', label: 'Semua'},
                  {key: 'masuk', label: 'Masuk'},
                  {key: 'keluar', label: 'Keluar'},
                  {key: 'opname', label: 'Opname'},
                  {key: 'penjualan', label: 'Jual'},
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setMovementFilter(f.key)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                    movementFilter === f.key
                      ? 'bg-accent-soft border-accent text-accent-soft-fg'
                      : 'bg-surface border-line text-ink hover:border-ink/40'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReportMovements.length === 0 ? (
            <div className="bg-surface border border-line rounded-2xl p-6 text-center space-y-1.5">
              <Package className="w-8 h-8 text-muted mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">Belum ada pergerakan stok di periode ini</p>
              <p className="text-xs text-muted">
                Setiap barang masuk, barang keluar, opname, penjualan, dan pembatalan akan muncul di sini.
              </p>
            </div>
          ) : (
            <div className="bg-surface border border-line rounded-2xl overflow-hidden divide-y divide-line">
              {filteredReportMovements.slice(0, 150).map((m) => {
                const movementMeta = MOVEMENT_META[m.type];
                const isPlus = m.delta >= 0;
                return (
                  <div key={m.id} className="p-3.5 sm:p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink truncate">{m.productName}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${movementMeta.badgeClass}`}
                        >
                          {movementMeta.label}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {formatDateTimeId(m.createdAt)}
                        {m.supplierName ? ` · ${m.supplierName}` : ''}
                      </p>
                      {m.catatan && <p className="text-xs text-ink/85">{m.catatan}</p>}
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <p
                        className={`text-sm font-extrabold font-kasir-num inline-flex items-center gap-0.5 ${
                          isPlus ? 'text-ok-fg' : 'text-danger-fg'
                        }`}
                      >
                        {isPlus ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isPlus ? `+${m.delta}` : m.delta}</span>
                      </p>
                      <p className="text-[11px] font-kasir-num text-muted">
                        {m.stokSebelum} → {m.stokSesudah}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Cari nama, nomor WA, atau barang pasokan..."
                className="w-full min-h-[44px] rounded-xl bg-surface border border-line pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
              />
            </div>
            <button
              type="button"
              onClick={openAddSupplier}
              className="min-h-[44px] rounded-xl inline-flex items-center justify-center gap-1.5 bg-accent text-accent-fg px-4 text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Supplier</span>
            </button>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="bg-surface border border-line rounded-2xl p-6 text-center space-y-2">
              <Truck className="w-8 h-8 text-muted mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">
                {suppliers.length === 0 ? 'Belum ada supplier tersimpan' : 'Supplier tidak ditemukan'}
              </p>
              <p className="text-xs text-muted max-w-xs mx-auto">
                Simpan kontak supplier agar mudah pesan ulang via WhatsApp dan mencatat asal kulakan.
              </p>
            </div>
          ) : (
            <div className="bg-surface border border-line rounded-2xl overflow-hidden divide-y divide-line">
              {filteredSuppliers.map((sup) => {
                const waUrl = buildSupplierWaUrl(sup.whatsapp, storeName);
                return (
                  <div
                    key={sup.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-ink truncate">{sup.nama}</p>
                      {sup.whatsapp && (
                        <p className="text-xs font-kasir-num text-muted">{sup.whatsapp}</p>
                      )}
                      {sup.alamat && <p className="text-xs text-muted">{sup.alamat}</p>}
                      {sup.catatan && (
                        <p className="text-xs text-ink/80 bg-surface-subtle rounded-lg px-2.5 py-1 inline-block">
                          {sup.catatan}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] rounded-xl inline-flex items-center gap-1.5 bg-ok-bg border border-ok-line text-ok-fg px-3 text-xs font-bold hover:opacity-90 transition-opacity"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Chat WA</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditSupplier(sup)}
                        aria-label={`Edit ${sup.nama}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-surface-subtle border border-line text-ink hover:border-accent cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSupplierToDelete(sup)}
                        aria-label={`Hapus ${sup.nama}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-danger-bg border border-danger-line text-danger-fg hover:opacity-90 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl border shadow-lg flex items-center gap-2 text-sm font-bold whitespace-nowrap pointer-events-none ${
            toast.type === 'ok'
              ? 'bg-ok-bg border-ok-line text-ok-fg'
              : 'bg-danger-bg border-danger-line text-danger-fg'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
};
