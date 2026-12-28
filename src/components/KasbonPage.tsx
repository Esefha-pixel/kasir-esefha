import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Cloud,
  History,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  addKasbonPayment,
  deleteKasbon,
  loadCustomers,
  loadKasbon,
  saveKasbon,
  type CustomerRecord,
  type KasbonItem,
} from '../db/indexedDb';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {CompactDialog} from './SurfaceLayer';

export interface KasbonPageProps {
  storeName: string;
  hasCloudAccess: boolean;
  isStaffSession: boolean;
  onOpenLicense?: () => void;
  onBack: () => void;
  onDataChanged?: () => void;
}

type KasbonFilter = 'belum_lunas' | 'jatuh_tempo' | 'lunas' | 'semua';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDueDiffDays(dateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const due = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  return Math.round((due - today) / (24 * 60 * 60 * 1000));
}

function formatDueDateId(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function buildPoliteWaUrl(item: KasbonItem, storeName: string): string | null {
  const phone = normalizeWhatsAppPhone(item.whatsapp);
  if (phone.length < 9) return null;

  const duePart = item.jatuhTempo
    ? ` (jatuh tempo ${formatDueDateId(item.jatuhTempo)})`
    : '';
  const notePart = item.catatan.trim() ? `\nCatatan: ${item.catatan.trim()}` : '';
  const shop = storeName.trim() || 'Toko Kami';
  const message =
    `Halo Kak ${item.namaPelanggan},\n\n` +
    `Salam hangat dari ${shop}. Izin mengingatkan dengan sopan terkait catatan kasbon yang masih tersisa sebesar *${formatRupiah(item.sisa)}*${duePart}.${notePart}\n\n` +
    `Jika sudah berkenan atau ada waktu untuk pembayaran, boleh konfirmasi kembali ya Kak. Jika sudah transfer/membayar, mohon abaikan pesan ini. Terima kasih banyak atas kepercayaannya.`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function parseDigitsAmount(value: string): number {
  const digits = value.replace(/\D/g, '');
  if (!digits) return 0;
  return Math.min(1_000_000_000, Number(digits));
}

export const KasbonPage: React.FC<KasbonPageProps> = ({
  storeName,
  hasCloudAccess,
  isStaffSession,
  onOpenLicense,
  onBack,
  onDataChanged,
}) => {
  const [items, setItems] = useState<KasbonItem[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<KasbonFilter>('belum_lunas');
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<{tone: 'ok' | 'error'; text: string} | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KasbonItem | null>(null);
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formNominal, setFormNominal] = useState('');
  const [formJatuhTempo, setFormJatuhTempo] = useState('');
  const [formCatatan, setFormCatatan] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);

  const [payTarget, setPayTarget] = useState<KasbonItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [isSavingPay, setIsSavingPay] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<KasbonItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KasbonItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canManage = hasCloudAccess && !isStaffSession;

  const refreshData = useCallback(async () => {
    if (!canManage) {
      setIsLoading(false);
      return;
    }
    try {
      const [kasbonRows, customerRows] = await Promise.all([
        loadKasbon(),
        loadCustomers(),
      ]);
      setItems(kasbonRows);
      setCustomers(customerRows);
    } catch {
      setFeedback({tone: 'error', text: 'Gagal memuat data Buku Kasbon.'});
    } finally {
      setIsLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const summary = useMemo(() => {
    let totalSisa = 0;
    let aktifCount = 0;
    let dueCount = 0;
    const todayKey = getTodayDateKey();

    for (const item of items) {
      if (item.status === 'belum_lunas' && item.sisa > 0) {
        totalSisa += item.sisa;
        aktifCount += 1;
        if (item.jatuhTempo && item.jatuhTempo <= todayKey) {
          dueCount += 1;
        }
      }
    }
    return {totalSisa, aktifCount, dueCount};
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayKey = getTodayDateKey();
    return items.filter((item) => {
      if (filter === 'belum_lunas' && item.status !== 'belum_lunas') return false;
      if (filter === 'lunas' && item.status !== 'lunas') return false;
      if (
        filter === 'jatuh_tempo' &&
        (item.status !== 'belum_lunas' || !item.jatuhTempo || item.jatuhTempo > todayKey)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.namaPelanggan.toLowerCase().includes(q) ||
        item.whatsapp.toLowerCase().includes(q) ||
        item.catatan.toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const openCreateForm = () => {
    setEditingItem(null);
    setFormCustomerId('');
    setFormNama('');
    setFormWhatsapp('');
    setFormNominal('');
    setFormJatuhTempo('');
    setFormCatatan('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (item: KasbonItem) => {
    setEditingItem(item);
    setFormCustomerId('');
    setFormNama(item.namaPelanggan);
    setFormWhatsapp(item.whatsapp);
    setFormNominal(String(item.nominal));
    setFormJatuhTempo(item.jatuhTempo);
    setFormCatatan(item.catatan);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSelectCustomer = (customerId: string) => {
    setFormCustomerId(customerId);
    const selected = customers.find((c) => c.id === customerId);
    if (!selected) return;
    setFormNama(selected.nama);
    if (selected.whatsapp) {
      setFormWhatsapp(selected.whatsapp);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formNama.trim();
    const cleanNominal = parseDigitsAmount(formNominal);
    if (!cleanName) {
      setFormError('Nama pelanggan wajib diisi.');
      return;
    }
    if (cleanNominal < 1) {
      setFormError('Nominal kasbon harus lebih dari Rp0.');
      return;
    }
    if (editingItem && cleanNominal < editingItem.totalDibayar) {
      setFormError(
        `Nominal tidak boleh kurang dari jumlah yang sudah dibayar (${formatRupiah(editingItem.totalDibayar)}).`,
      );
      return;
    }

    setIsSavingForm(true);
    setFormError(null);
    try {
      await saveKasbon({
        id: editingItem?.id,
        namaPelanggan: cleanName,
        whatsapp: formWhatsapp.trim(),
        nominal: cleanNominal,
        jatuhTempo: formJatuhTempo.trim(),
        catatan: formCatatan.trim(),
      });
      setFormOpen(false);
      setFeedback({
        tone: 'ok',
        text: editingItem ? 'Catatan kasbon diperbarui.' : 'Kasbon baru berhasil dicatat.',
      });
      await refreshData();
      onDataChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan kasbon.');
    } finally {
      setIsSavingForm(false);
    }
  };

  const openPayModal = (item: KasbonItem) => {
    setPayTarget(item);
    setPayAmount('');
    setPayNote('');
    setPayError(null);
  };

  const handleSubmitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const cleanAmount = parseDigitsAmount(payAmount);
    if (cleanAmount < 1) {
      setPayError('Masukkan nominal pembayaran lebih dari Rp0.');
      return;
    }

    setIsSavingPay(true);
    setPayError(null);
    try {
      const updated = await addKasbonPayment(payTarget.id, cleanAmount, payNote.trim());
      setPayTarget(null);
      setFeedback({
        tone: 'ok',
        text:
          updated.status === 'lunas'
            ? `Kasbon ${updated.namaPelanggan} sekarang LUNAS.`
            : `Cicilan ${formatRupiah(Math.min(cleanAmount, payTarget.sisa))} tercatat.`,
      });
      await refreshData();
      onDataChanged?.();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setIsSavingPay(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteKasbon(deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({tone: 'ok', text: 'Catatan kasbon dihapus.'});
      await refreshData();
      onDataChanged?.();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus catatan kasbon.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const renderHeader = (subtitle: string) => (
    <div className="flex items-center gap-3 pb-3 border-b border-line">
      <button
        type="button"
        onClick={onBack}
        aria-label="Kembali"
        className="min-h-[44px] min-w-[44px] rounded-xl border border-line bg-surface flex items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
      </button>
      <div className="min-w-0 flex-1">
        <h2 className="text-base sm:text-lg font-bold text-ink truncate flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <span>Buku Kasbon</span>
        </h2>
        <p className="text-xs text-muted truncate">{subtitle}</p>
      </div>
      {canManage && (
        <button
          type="button"
          onClick={openCreateForm}
          className="min-h-[44px] rounded-xl bg-accent text-accent-fg px-3.5 inline-flex items-center gap-1.5 text-xs font-bold hover:bg-accent-hover cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Catat</span>
        </button>
      )}
    </div>
  );

  if (!hasCloudAccess) {
    return (
      <div className="font-kasir space-y-4 p-4 sm:p-5">
        {renderHeader('Catat piutang pelanggan & tagih sopan lewat WhatsApp')}

        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-ink">
                Fitur Khusus Akun Reguler &amp; Bisnis
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                Rapikan catatan bon pelanggan tanpa buku kertas yang mudah terselip. Semua data
                otomatis tersinkron ke cloud sehingga aman dibuka kapan saja.
              </p>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="rounded-xl border border-dashed border-line bg-surface-subtle/60 p-3.5 space-y-2.5 select-none opacity-80"
          >
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-surface border border-line p-2.5">
                <p className="text-[10px] text-muted">Belum Lunas</p>
                <p className="font-kasir-num text-xs sm:text-sm font-bold text-ink">Rp425.000</p>
              </div>
              <div className="rounded-lg bg-surface border border-line p-2.5">
                <p className="text-[10px] text-muted">Catatan Aktif</p>
                <p className="font-kasir-num text-xs sm:text-sm font-bold text-ink">4 orang</p>
              </div>
              <div className="rounded-lg bg-surface border border-line p-2.5">
                <p className="text-[10px] text-muted">Jatuh Tempo</p>
                <p className="font-kasir-num text-xs sm:text-sm font-bold text-warn-fg">1 perlu sapa</p>
              </div>
            </div>
            <div className="rounded-lg bg-surface border border-line px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-ink truncate">Contoh Pelanggan</p>
                <p className="text-[11px] text-muted">Sisa Rp125.000 · Cicilan tercatat rapi</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-ok-bg text-ok-fg border border-ok-line px-2 py-1 text-[11px] font-bold shrink-0">
                <MessageCircle className="w-3 h-3" />
                Tagih WA
              </span>
            </div>
          </div>

          <ul className="space-y-2 text-xs sm:text-sm text-ink">
            <li className="flex items-start gap-2">
              <Wallet className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <span>Catat kasbon, cicilan bertahap, hingga pelunasan dengan riwayat lengkap.</span>
            </li>
            <li className="flex items-start gap-2">
              <MessageCircle className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <span>Tombol Tagih WA dengan pesan pengingat yang sopan tanpa biaya tambahan.</span>
            </li>
            <li className="flex items-start gap-2">
              <Cloud className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <span>Otomatis tersinkron ke cloud &amp; tetap bisa dicatat saat koneksi terputus.</span>
            </li>
          </ul>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {onOpenLicense && (
              <button
                type="button"
                onClick={onOpenLicense}
                className="min-h-[46px] flex-1 rounded-xl bg-accent text-accent-fg px-4 text-sm font-bold hover:bg-accent-hover cursor-pointer"
              >
                Aktifkan Akun Reguler
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="min-h-[46px] rounded-xl border border-line bg-surface-subtle text-ink px-4 text-sm font-semibold hover:border-ink/40 cursor-pointer"
            >
              Nanti Dulu
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (isStaffSession) {
    return (
      <div className="font-kasir space-y-4 p-4 sm:p-5">
        {renderHeader('Akses khusus Owner')}
        <section className="rounded-2xl border border-line bg-surface p-6 text-center space-y-2">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-surface-subtle border border-line flex items-center justify-center text-muted">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-ink">
            Buku Kasbon dikelola oleh Owner
          </h3>
          <p className="text-xs sm:text-sm text-muted max-w-sm mx-auto">
            Silakan hubungi Owner jika ada pelanggan yang ingin mencatat kasbon atau melakukan
            pembayaran cicilan.
          </p>
        </section>
      </div>
    );
  }

  const parsedPayNominal = parseDigitsAmount(payAmount);
  const payWillSettle = Boolean(payTarget && parsedPayNominal >= payTarget.sisa);

  return (
    <div className="font-kasir space-y-4 p-4 sm:p-5">
      {renderHeader('Tersinkron ke cloud · tetap lancar saat offline')}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.tone === 'ok'
              ? 'bg-ok-bg border-ok-line text-ok-fg'
              : 'bg-danger-bg border-danger-line text-danger-fg'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl border border-line bg-surface p-3 space-y-0.5">
          <p className="text-[11px] font-medium text-muted">Total Belum Lunas</p>
          <p className="font-kasir-num text-sm sm:text-base font-bold text-ink truncate">
            {formatRupiah(summary.totalSisa)}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3 space-y-0.5">
          <p className="text-[11px] font-medium text-muted">Catatan Aktif</p>
          <p className="font-kasir-num text-sm sm:text-base font-bold text-accent">
            {summary.aktifCount.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3 space-y-0.5">
          <p className="text-[11px] font-medium text-muted">Jatuh Tempo</p>
          <p
            className={`font-kasir-num text-sm sm:text-base font-bold ${
              summary.dueCount > 0 ? 'text-danger-fg' : 'text-ink'
            }`}
          >
            {summary.dueCount.toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="relative">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, nomor WA, atau catatan..."
            className="w-full min-h-[44px] rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              {key: 'belum_lunas', label: 'Belum Lunas'},
              {key: 'jatuh_tempo', label: 'Jatuh Tempo'},
              {key: 'lunas', label: 'Lunas'},
              {key: 'semua', label: 'Semua'},
            ] as Array<{key: KasbonFilter; label: string}>
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab.key
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-surface text-ink border-line hover:bg-surface-subtle'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-sm text-muted">Memuat catatan kasbon...</div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center space-y-2">
          <BookOpen className="w-7 h-7 text-muted mx-auto" aria-hidden="true" />
          <p className="text-sm font-bold text-ink">
            {items.length === 0 ? 'Belum ada catatan kasbon' : 'Tidak ada catatan pada filter ini'}
          </p>
          <p className="text-xs text-muted">
            {items.length === 0
              ? 'Tekan tombol Catat di atas untuk mencatat kasbon pertama pelanggan.'
              : 'Coba ganti kata kunci pencarian atau pilih tab lain.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isLunas = item.status === 'lunas' || item.sisa <= 0;
            const dueDiff = item.jatuhTempo ? getDueDiffDays(item.jatuhTempo) : null;
            const waUrl = !isLunas ? buildPoliteWaUrl(item, storeName) : null;

            let dueBadgeClass = 'bg-surface-subtle text-muted border-line';
            let dueLabel = item.jatuhTempo ? formatDueDateId(item.jatuhTempo) : '';
            if (!isLunas && dueDiff !== null) {
              if (dueDiff < 0) {
                dueBadgeClass = 'bg-danger-bg text-danger-fg border-danger-line';
                dueLabel = `Lewat ${Math.abs(dueDiff)} hr · ${formatDueDateId(item.jatuhTempo)}`;
              } else if (dueDiff === 0) {
                dueBadgeClass = 'bg-warn-bg text-warn-fg border-warn-line';
                dueLabel = `Hari ini · ${formatDueDateId(item.jatuhTempo)}`;
              } else if (dueDiff <= 3) {
                dueBadgeClass = 'bg-warn-bg text-warn-fg border-warn-line';
                dueLabel = `${dueDiff} hr lagi · ${formatDueDateId(item.jatuhTempo)}`;
              }
            }

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4 space-y-3 shadow-[0_1px_2px_rgba(23,43,77,0.03)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-ink truncate">{item.namaPelanggan}</h3>
                      {isLunas ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-[11px] font-bold text-ok-fg">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Lunas
                        </span>
                      ) : dueLabel ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${dueBadgeClass}`}
                        >
                          <CalendarClock className="w-3 h-3" aria-hidden="true" />
                          {dueLabel}
                        </span>
                      ) : null}
                    </div>
                    {item.whatsapp && (
                      <p className="font-kasir-num text-xs text-muted">{item.whatsapp}</p>
                    )}
                    {item.catatan && (
                      <p className="text-xs text-ink/80 leading-relaxed">{item.catatan}</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-muted">{isLunas ? 'Total' : 'Sisa'}</p>
                    <p
                      className={`font-kasir-num text-sm sm:text-base font-bold ${
                        isLunas ? 'text-ok-fg' : 'text-accent'
                      }`}
                    >
                      {formatRupiah(isLunas ? item.nominal : item.sisa)}
                    </p>
                  </div>
                </div>

                {!isLunas && item.totalDibayar > 0 && (
                  <p className="font-kasir-num text-[11px] text-muted border-t border-line pt-2">
                    Total kasbon {formatRupiah(item.nominal)} · Sudah dibayar{' '}
                    <span className="font-semibold text-ok-fg">
                      {formatRupiah(item.totalDibayar)}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line">
                  {!isLunas && (
                    <button
                      type="button"
                      onClick={() => openPayModal(item)}
                      className="min-h-[40px] rounded-xl bg-accent text-accent-fg px-3 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-accent-hover cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Bayar / Cicil</span>
                    </button>
                  )}

                  {!isLunas && waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] rounded-xl border border-ok-line bg-ok-bg text-ok-fg px-3 text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tagih WA</span>
                    </a>
                  )}

                  {item.payments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHistoryTarget(item)}
                      className="min-h-[40px] rounded-xl border border-line bg-surface-subtle text-ink px-3 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-ink/40 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Riwayat ({item.payments.length})</span>
                    </button>
                  )}

                  <div className="flex items-center gap-1 ml-auto">
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      aria-label={`Edit kasbon ${item.namaPelanggan}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-line bg-surface flex items-center justify-center text-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Hapus kasbon ${item.namaPelanggan}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-line bg-surface flex items-center justify-center text-muted hover:text-danger-fg hover:bg-danger-bg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {!isLunas && !waUrl && (
                  <p className="text-[11px] text-muted">
                    Tambahkan nomor WhatsApp di tombol Edit agar bisa kirim pengingat sopan langsung.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Kasbon Dialog */}
      <CompactDialog
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        busy={isSavingForm}
        title={editingItem ? 'Edit Catatan Kasbon' : 'Catat Kasbon Baru'}
        subtitle={
          editingItem
            ? `Sudah dibayar: ${formatRupiah(editingItem.totalDibayar)}`
            : 'Data otomatis tersinkron ke cloud.'
        }
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={isSavingForm}
              className="min-h-[46px] flex-1 rounded-xl border border-line bg-surface-subtle text-ink text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="submit"
              form="kasbon-entry-form"
              disabled={isSavingForm}
              className="min-h-[46px] flex-1 rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover cursor-pointer disabled:opacity-60"
            >
              {isSavingForm ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        }
      >
        <form id="kasbon-entry-form" onSubmit={(e) => void handleSubmitForm(e)} className="space-y-3">
          {!editingItem && customers.length > 0 && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink">Pilih dari Pelanggan (opsional)</span>
              <select
                value={formCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:outline-none focus:border-accent"
              >
                <option value="">— Isi manual —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                    {c.whatsapp ? ` · ${c.whatsapp}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink">Nama Pelanggan *</span>
            <input
              type="text"
              value={formNama}
              onChange={(e) => setFormNama(e.target.value)}
              maxLength={100}
              placeholder="Contoh: Bu Siti"
              required
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:outline-none focus:border-accent"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink">Nomor WhatsApp (opsional)</span>
            <input
              type="tel"
              value={formWhatsapp}
              onChange={(e) => setFormWhatsapp(e.target.value)}
              maxLength={30}
              placeholder="Contoh: 081234567890"
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink font-kasir-num focus:outline-none focus:border-accent"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink">Nominal Kasbon (Rp) *</span>
            <input
              type="text"
              inputMode="numeric"
              value={formNominal ? parseDigitsAmount(formNominal).toLocaleString('id-ID') : ''}
              onChange={(e) => setFormNominal(e.target.value.replace(/\D/g, ''))}
              placeholder="50.000"
              required
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink font-kasir-num font-bold focus:outline-none focus:border-accent"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink">Jatuh Tempo (opsional)</span>
            <input
              type="date"
              value={formJatuhTempo}
              onChange={(e) => setFormJatuhTempo(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink font-kasir-num focus:outline-none focus:border-accent"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink">Catatan (opsional)</span>
            <textarea
              value={formCatatan}
              onChange={(e) => setFormCatatan(e.target.value)}
              maxLength={250}
              rows={2}
              placeholder="Misal: Sembako & kopi 2 bungkus"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-accent resize-none"
            />
          </label>

          {formError && (
            <p className="rounded-xl border border-danger-line bg-danger-bg px-3 py-2 text-xs font-semibold text-danger-fg">
              {formError}
            </p>
          )}
        </form>
      </CompactDialog>

      {/* Payment / Installment Dialog */}
      <CompactDialog
        isOpen={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        busy={isSavingPay}
        title="Catat Pembayaran Kasbon"
        subtitle={
          payTarget
            ? `${payTarget.namaPelanggan} · Sisa ${formatRupiah(payTarget.sisa)}`
            : undefined
        }
        footer={
          payTarget ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                disabled={isSavingPay}
                className="min-h-[46px] flex-1 rounded-xl border border-line bg-surface-subtle text-ink text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="submit"
                form="kasbon-pay-form"
                disabled={isSavingPay}
                className="min-h-[46px] flex-1 rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover cursor-pointer disabled:opacity-60"
              >
                {isSavingPay ? 'Menyimpan...' : 'Catat Bayar'}
              </button>
            </div>
          ) : undefined
        }
      >
        {payTarget && (
          <form id="kasbon-pay-form" onSubmit={(e) => void handleSubmitPay(e)} className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Nominal Bayar (Rp) *</span>
                <button
                  type="button"
                  onClick={() => setPayAmount(String(payTarget.sisa))}
                  className="text-xs font-bold text-accent hover:underline cursor-pointer"
                >
                  Lunasi Semua ({formatRupiah(payTarget.sisa)})
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={payAmount ? parseDigitsAmount(payAmount).toLocaleString('id-ID') : ''}
                onChange={(e) => setPayAmount(e.target.value.replace(/\D/g, ''))}
                placeholder="Masukkan nominal bayar"
                required
                className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink font-kasir-num font-bold focus:outline-none focus:border-accent"
              />
              {parsedPayNominal > 0 && (
                <p className="font-kasir-num text-xs text-muted">
                  {payWillSettle
                    ? 'Status akan berubah menjadi LUNAS.'
                    : `Sisa setelah pembayaran: ${formatRupiah(payTarget.sisa - parsedPayNominal)}`}
                </p>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink">Catatan (opsional)</span>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                maxLength={120}
                placeholder="Misal: Tunai / Transfer BCA"
                className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:outline-none focus:border-accent"
              />
            </label>

            {payError && (
              <p className="rounded-xl border border-danger-line bg-danger-bg px-3 py-2 text-xs font-semibold text-danger-fg">
                {payError}
              </p>
            )}
          </form>
        )}
      </CompactDialog>

      {/* Payment History Dialog */}
      <CompactDialog
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Riwayat Pembayaran"
        subtitle={
          historyTarget
            ? `${historyTarget.namaPelanggan} · ${historyTarget.payments.length} kali bayar`
            : undefined
        }
      >
        {historyTarget && (
          <div className="space-y-2.5">
            <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40 overflow-hidden">
              {historyTarget.payments
                .slice()
                .sort((a, b) => b.paidAt - a.paidAt)
                .map((p) => (
                  <div key={p.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-kasir-num text-xs text-muted">
                        {formatDateTimeId(p.paidAt)}
                      </p>
                      {p.note && <p className="text-xs text-ink truncate">{p.note}</p>}
                    </div>
                    <span className="font-kasir-num text-xs sm:text-sm font-bold text-ok-fg shrink-0">
                      +{formatRupiah(p.amount)}
                    </span>
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setHistoryTarget(null)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface-subtle text-ink text-sm font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}
      </CompactDialog>

      {/* Delete Confirm Dialog */}
      <CompactDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        busy={isDeleting}
        iconTone="danger"
        icon={<Trash2 className="w-5 h-5" />}
        title="Hapus catatan kasbon?"
        subtitle={
          deleteTarget
            ? `Catatan ${deleteTarget.namaPelanggan} (${formatRupiah(deleteTarget.nominal)}) akan dihapus permanen.`
            : undefined
        }
      >
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            disabled={isDeleting}
            className="min-h-[44px] flex-1 rounded-xl border border-line bg-surface-subtle text-ink text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDelete()}
            disabled={isDeleting}
            className="min-h-[44px] flex-1 rounded-xl bg-danger-fg text-white text-sm font-bold hover:opacity-90 cursor-pointer disabled:opacity-60"
          >
            {isDeleting ? 'Menghapus...' : 'Hapus'}
          </button>
        </div>
      </CompactDialog>
    </div>
  );
};
