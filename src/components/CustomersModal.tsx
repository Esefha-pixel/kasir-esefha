import {Pencil, Plus, Search, Trash2, X} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  deleteCustomer,
  loadCustomers,
  loadTransactions,
  saveCustomer,
  type CustomerRecord,
  type TransactionRecord,
} from '../db/indexedDb';
import {formatRupiah, parseDigitsInput} from '../utils/format';
import {EsefhaIcon} from './icons/EsefhaIcon';

interface CustomersModalProps {
  mode?: 'manage' | 'pick';
  selectedCustomerId?: string | null;
  onSelectCustomer?: (customer: CustomerRecord | null) => void;
  onClose: () => void;
}

export const CustomersModal: React.FC<CustomersModalProps> = ({
  mode = 'manage',
  selectedCustomerId = null,
  onSelectCustomer,
  onClose,
}) => {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [diskonInput, setDiskonInput] = useState('');
  const [catatan, setCatatan] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const refreshData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [custRows, txRows] = await Promise.all([loadCustomers(), loadTransactions()]);
      setCustomers(custRows);
      setTransactions(txRows);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const customerStats = useMemo(() => {
    const map = new Map<string, {count: number; total: number}>();
    for (const tx of transactions) {
      if (tx.status === 'dibatalkan' || !tx.customerId) continue;
      const cur = map.get(tx.customerId) ?? {count: 0, total: 0};
      cur.count += 1;
      cur.total += Math.max(0, Math.round(tx.total));
      map.set(tx.customerId, cur);
    }
    return map;
  }, [transactions]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.whatsapp.toLowerCase().includes(q) ||
        c.catatan.toLowerCase().includes(q),
    );
  }, [customers, searchQuery]);

  const openNewForm = () => {
    setEditingId(null);
    setNama('');
    setWhatsapp('');
    setDiskonInput('');
    setCatatan('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (cust: CustomerRecord) => {
    setEditingId(cust.id);
    setNama(cust.nama);
    setWhatsapp(cust.whatsapp);
    setDiskonInput(cust.diskonPersen > 0 ? String(cust.diskonPersen) : '');
    setCatatan(cust.catatan);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!nama.trim()) {
      setFormError('Nama pelanggan wajib diisi.');
      return;
    }
    setIsSaving(true);
    setFormError(null);
    try {
      const saved = await saveCustomer({
        ...(editingId ? {id: editingId} : {}),
        nama,
        whatsapp,
        diskonPersen: diskonInput.trim() === '' ? 0 : Number(diskonInput),
        catatan,
      });
      setIsFormOpen(false);
      await refreshData();
      if (mode === 'pick' && onSelectCustomer) {
        onSelectCustomer(saved);
        onClose();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (cust: CustomerRecord) => {
    await deleteCustomer(cust.id);
    if (selectedCustomerId === cust.id && onSelectCustomer) {
      onSelectCustomer(null);
    }
    await refreshData();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 pb-20 sm:pb-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customers-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="animate-sheet-up w-full max-w-lg max-h-[calc(90dvh-5rem)] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl overflow-hidden">
        <div className="pt-3 px-5 pb-3 border-b border-line shrink-0">
          <div className="w-10 h-1.5 bg-line rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <EsefhaIcon
                  name="pelanggan"
                  variant="active"
                  size={20}
                  secondaryColor="var(--color-accent-secondary)"
                />
              </span>
              <div className="min-w-0">
                <h2 id="customers-modal-title" className="text-base font-bold text-ink truncate">
                  {mode === 'pick' ? 'Pilih Pelanggan' : 'Daftar Pelanggan & Member'}
                </h2>
                <p className="text-xs text-muted truncate">
                  {customers.length} pelanggan tersimpan lokal
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup daftar pelanggan"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isFormOpen ? (
            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  {editingId ? 'Ubah Data Pelanggan' : 'Pelanggan Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                >
                  Batal
                </button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-danger-bg border border-danger-line px-3 py-2 text-xs font-semibold text-danger-fg"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="cust-nama" className="block text-xs font-bold text-ink">
                  Nama Pelanggan / Member
                </label>
                <input
                  id="cust-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Ibu Sari / Member Silver"
                  maxLength={100}
                  autoFocus
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="cust-wa" className="block text-xs font-bold text-ink">
                    No. HP / WhatsApp
                  </label>
                  <input
                    id="cust-wa"
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="0812..."
                    maxLength={30}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm font-kasir-num text-ink focus:outline-2 focus:outline-accent"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cust-diskon" className="block text-xs font-bold text-ink">
                    Diskon Member Otomatis (%)
                  </label>
                  <input
                    id="cust-diskon"
                    type="text"
                    inputMode="numeric"
                    value={diskonInput}
                    onChange={(e) => {
                      const d = parseDigitsInput(e.target.value);
                      setDiskonInput(d === '' ? '' : String(Math.min(100, Number(d))));
                    }}
                    placeholder="0"
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm font-kasir-num text-right font-bold text-ink focus:outline-2 focus:outline-accent"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cust-note" className="block text-xs font-bold text-ink">
                  Catatan (Opsional)
                </label>
                <input
                  id="cust-note"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Misal: Langganan gula pasir tiap minggu"
                  maxLength={250}
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 text-sm text-ink focus:outline-2 focus:outline-accent"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full min-h-[48px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan Pelanggan'}
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama atau no. HP..."
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3 text-sm text-ink focus:outline-2 focus:outline-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={openNewForm}
                  className="min-h-[44px] rounded-xl bg-accent text-accent-fg px-3.5 inline-flex items-center gap-1.5 text-xs font-bold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              </div>

              {mode === 'pick' && onSelectCustomer && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCustomer(null);
                    onClose();
                  }}
                  className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                    selectedCustomerId === null
                      ? 'border-accent bg-accent-soft/50 text-ink font-bold'
                      : 'border-line bg-surface-subtle/50 text-ink hover:border-accent/40 font-semibold'
                  }`}
                >
                  <span className="text-sm">Pelanggan Umum (Tanpa Member)</span>
                  <span className="text-xs text-muted">Default</span>
                </button>
              )}

              {isLoading ? (
                <p className="py-8 text-center text-sm text-muted">Memuat daftar pelanggan...</p>
              ) : filteredCustomers.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-bold text-ink">
                    {searchQuery ? 'Pelanggan tidak ditemukan' : 'Belum ada data pelanggan'}
                  </p>
                  <p className="text-xs text-muted max-w-xs mx-auto">
                    Simpan pelanggan tetap beserta diskon member otomatis agar muncul di struk kasir.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-line border border-line rounded-2xl overflow-hidden">
                  {filteredCustomers.map((cust) => {
                    const stats = customerStats.get(cust.id);
                    const isPicked = mode === 'pick' && selectedCustomerId === cust.id;
                    const metaParts: string[] = [];
                    if (cust.whatsapp) metaParts.push(cust.whatsapp);
                    if (cust.diskonPersen > 0) metaParts.push(`Diskon ${cust.diskonPersen}%`);
                    if (stats && stats.count > 0) {
                      metaParts.push(`${stats.count}x belanja · ${formatRupiah(stats.total)}`);
                    }

                    return (
                      <div
                        key={cust.id}
                        className={`p-3 flex items-center justify-between gap-2 ${
                          isPicked ? 'bg-accent-soft/50' : 'bg-surface hover:bg-surface-subtle/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (mode === 'pick' && onSelectCustomer) {
                              onSelectCustomer(cust);
                              onClose();
                            } else {
                              openEditForm(cust);
                            }
                          }}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-sm font-bold text-ink truncate">{cust.nama}</p>
                          <p className="text-[11px] text-muted truncate font-kasir-num">
                            {metaParts.length > 0 ? metaParts.join(' · ') : cust.catatan || 'Tanpa nomor HP'}
                          </p>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(cust)}
                            aria-label={`Ubah ${cust.nama}`}
                            className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(cust)}
                            aria-label={`Hapus ${cust.nama}`}
                            className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-muted hover:text-danger-fg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
