import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {getKodeAkun, MAX_BUSINESS_STAFF} from '../config/lisensi';
import {
  deleteCloudStaff,
  listCloudStaff,
  upsertCloudStaff,
} from '../db/firebaseSync';
import {loadTransactions, type TransactionRecord} from '../db/indexedDb';
import {getUserFriendlyErrorMessage} from '../firebase';
import {formatDateTimeId, formatRupiah} from '../utils/format';
import {resetStaffPinLockout} from '../utils/ownerSecurity';
import {
  generatePinSalt,
  generateRandomPin,
  generateStaffUsername,
  hashStaffPin,
} from '../utils/pinCrypto';
import {
  loadCachedStaffList,
  saveCachedStaffList,
  type StaffMemberRecord,
} from '../utils/staffAndBranding';

interface BusinessMonitoringPageProps {
  ownerUid: string;
  namaUsaha: string;
  isOnline: boolean;
  initialSection?: 'monitoring' | 'staff';
  onStaffListUpdated?: (staff: StaffMemberRecord[]) => void;
  onSyncTransactions?: () => void;
  isSyncingCloud?: boolean;
}

type TimeRangeKey = 'hari_ini' | '7_hari' | '30_hari' | 'semua';

interface IssuedCredential {
  displayName: string;
  username: string;
  pin: string;
  actionLabel: string;
}

const TIME_RANGE_OPTIONS: Array<{key: TimeRangeKey; label: string}> = [
  {key: 'hari_ini', label: 'Hari Ini'},
  {key: '7_hari', label: '7 Hari'},
  {key: '30_hari', label: '30 Hari'},
  {key: 'semua', label: 'Semua'},
];

function getRangeStartMs(range: TimeRangeKey): number {
  const now = new Date();
  if (range === 'hari_ini') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return start.getTime();
  }
  if (range === '7_hari') {
    return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  }
  if (range === '30_hari') {
    return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  }
  return 0;
}

function getDominantPayment(counts: {tunai: number; qris: number; transfer: number}): string {
  const entries: Array<[string, number]> = [
    ['Tunai', counts.tunai],
    ['QRIS', counts.qris],
    ['Transfer', counts.transfer],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][1] > 0 ? entries[0][0] : '-';
}

export const BusinessMonitoringPage: React.FC<BusinessMonitoringPageProps> = ({
  ownerUid,
  namaUsaha,
  isOnline,
  initialSection = 'monitoring',
  onStaffListUpdated,
  onSyncTransactions,
  isSyncingCloud = false,
}) => {
  const [section, setSection] = useState<'monitoring' | 'staff'>(initialSection);
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('hari_ini');
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [staffList, setStaffList] = useState<StaffMemberRecord[]>(() =>
    loadCachedStaffList(ownerUid),
  );
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [notice, setNotice] = useState<{type: 'ok' | 'error'; text: string} | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add Staff form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPin, setNewPin] = useState(() => generateRandomPin(6));
  const [isSavingStaff, setIsSavingStaff] = useState(false);

  // Reset PIN modal
  const [resetTarget, setResetTarget] = useState<StaffMemberRecord | null>(null);
  const [resetPinValue, setResetPinValue] = useState('');
  const [isResettingPin, setIsResettingPin] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StaffMemberRecord | null>(null);
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);

  // One-time credential banner
  const [issuedCredential, setIssuedCredential] = useState<IssuedCredential | null>(null);

  const kodeAkun = useMemo(() => getKodeAkun(ownerUid), [ownerUid]);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadAll = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const localTx = await loadTransactions();
      setTransactions(localTx);

      const cached = loadCachedStaffList(ownerUid);
      setStaffList(cached);

      if (isOnline && ownerUid) {
        try {
          const remoteStaff = await listCloudStaff(ownerUid);
          setStaffList(remoteStaff);
          saveCachedStaffList(ownerUid, remoteStaff);
          onStaffListUpdated?.(remoteStaff);
        } catch (err) {
          const friendly = getUserFriendlyErrorMessage(err);
          if (friendly) {
            setNotice({type: 'error', text: friendly});
          }
        }
      }
    } finally {
      setIsLoadingData(false);
    }
  }, [ownerUid, isOnline, onStaffListUpdated]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyText = useCallback(async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard error
    }
  }, []);

  const filteredTransactions = useMemo(() => {
    const startMs = getRangeStartMs(timeRange);
    return transactions
      .filter((tx) => tx.createdAt >= startMs)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [transactions, timeRange]);

  const kpi = useMemo(() => {
    let omzet = 0;
    let completedCount = 0;
    let voidCount = 0;
    for (const tx of filteredTransactions) {
      if (tx.status === 'dibatalkan') {
        voidCount += 1;
      } else {
        completedCount += 1;
        omzet += tx.total;
      }
    }
    const avgOrder = completedCount > 0 ? Math.round(omzet / completedCount) : 0;
    return {omzet, completedCount, avgOrder, voidCount};
  }, [filteredTransactions]);

  const staffPerformance = useMemo(() => {
    interface Agg {
      key: string;
      name: string;
      roleLabel: 'Owner' | 'Staff';
      isActive: boolean;
      completedCount: number;
      voidCount: number;
      omzet: number;
      payments: {tunai: number; qris: number; transfer: number};
      lastTxAt: number;
    }

    const map = new Map<string, Agg>();
    map.set('owner', {
      key: 'owner',
      name: 'Owner',
      roleLabel: 'Owner',
      isActive: true,
      completedCount: 0,
      voidCount: 0,
      omzet: 0,
      payments: {tunai: 0, qris: 0, transfer: 0},
      lastTxAt: 0,
    });

    for (const s of staffList) {
      map.set(s.id, {
        key: s.id,
        name: s.displayName,
        roleLabel: 'Staff',
        isActive: s.isActive,
        completedCount: 0,
        voidCount: 0,
        omzet: 0,
        payments: {tunai: 0, qris: 0, transfer: 0},
        lastTxAt: 0,
      });
    }

    for (const tx of filteredTransactions) {
      const txStaffKey = tx.staffId ? tx.staffId : 'owner';
      let entry = map.get(txStaffKey);
      if (!entry) {
        entry = {
          key: txStaffKey,
          name: tx.staffName || 'Kasir Lain',
          roleLabel: tx.staffId ? 'Staff' : 'Owner',
          isActive: false,
          completedCount: 0,
          voidCount: 0,
          omzet: 0,
          payments: {tunai: 0, qris: 0, transfer: 0},
          lastTxAt: 0,
        };
        map.set(txStaffKey, entry);
      }

      if (tx.createdAt > entry.lastTxAt) {
        entry.lastTxAt = tx.createdAt;
      }

      if (tx.status === 'dibatalkan') {
        entry.voidCount += 1;
      } else {
        entry.completedCount += 1;
        entry.omzet += tx.total;
        if (tx.metodePembayaran === 'qris') {
          entry.payments.qris += 1;
        } else if (tx.metodePembayaran === 'transfer') {
          entry.payments.transfer += 1;
        } else {
          entry.payments.tunai += 1;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.omzet - a.omzet);
  }, [filteredTransactions, staffList]);

  const handleOpenAddForm = () => {
    setNotice(null);
    setNewDisplayName('');
    setNewUsername('');
    setNewPin(generateRandomPin(6));
    setShowAddForm(true);
  };

  const handleDisplayNameChange = (value: string) => {
    setNewDisplayName(value);
    if (value.trim().length >= 2) {
      const existing = staffList.map((s) => s.username);
      setNewUsername(generateStaffUsername(value, existing));
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (staffList.length >= MAX_BUSINESS_STAFF) {
      setNotice({
        type: 'error',
        text: `Batas maksimal ${MAX_BUSINESS_STAFF} akun staff sudah tercapai.`,
      });
      return;
    }

    if (!isOnline) {
      setNotice({
        type: 'error',
        text: 'Hubungkan internet terlebih dahulu untuk menambahkan akun staff ke cloud.',
      });
      return;
    }

    const cleanName = newDisplayName.trim().slice(0, 60);
    const cleanUsername = newUsername
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 32);
    const cleanPin = newPin.trim().replace(/\D/g, '');

    if (cleanName.length < 2) {
      setNotice({type: 'error', text: 'Nama staff minimal 2 karakter.'});
      return;
    }
    if (cleanUsername.length < 3) {
      setNotice({type: 'error', text: 'Username minimal 3 karakter (huruf/angka).'});
      return;
    }
    if (staffList.some((s) => s.username.toLowerCase() === cleanUsername)) {
      setNotice({type: 'error', text: 'Username sudah dipakai staff lain.'});
      return;
    }
    if (cleanPin.length !== 6) {
      setNotice({type: 'error', text: 'PIN staff baru harus terdiri dari 6 digit angka.'});
      return;
    }

    setIsSavingStaff(true);
    try {
      const salt = generatePinSalt();
      const pinHash = await hashStaffPin(cleanPin, salt);
      const now = Date.now();
      const record: StaffMemberRecord = {
        id: `staff_${now}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId: ownerUid,
        username: cleanUsername,
        displayName: cleanName,
        pinHash,
        pinSalt: salt,
        isActive: true,
        clientCreatedAt: now,
        clientUpdatedAt: now,
      };

      const nextList = [...staffList, record];
      await upsertCloudStaff(ownerUid, record, true, nextList.length);
      setStaffList(nextList);
      saveCachedStaffList(ownerUid, nextList);
      onStaffListUpdated?.(nextList);

      setIssuedCredential({
        displayName: cleanName,
        username: cleanUsername,
        pin: cleanPin,
        actionLabel: 'Akun staff baru berhasil dibuat',
      });
      setShowAddForm(false);
      setNewDisplayName('');
      setNewUsername('');
      setNewPin(generateRandomPin(6));
    } catch (err) {
      const friendly = getUserFriendlyErrorMessage(err);
      setNotice({
        type: 'error',
        text: friendly || 'Gagal menyimpan akun staff. Silakan coba lagi.',
      });
    } finally {
      setIsSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (target: StaffMemberRecord) => {
    if (!isOnline) {
      setNotice({
        type: 'error',
        text: 'Hubungkan internet untuk mengubah status aktif staff.',
      });
      return;
    }
    setNotice(null);
    const updated: StaffMemberRecord = {
      ...target,
      isActive: !target.isActive,
      clientUpdatedAt: Date.now(),
    };
    try {
      await upsertCloudStaff(ownerUid, updated, false, staffList.length);
      const nextList = staffList.map((s) => (s.id === target.id ? updated : s));
      setStaffList(nextList);
      saveCachedStaffList(ownerUid, nextList);
      onStaffListUpdated?.(nextList);
      setNotice({
        type: 'ok',
        text: updated.isActive
          ? `${target.displayName} diaktifkan kembali.`
          : `${target.displayName} dinonaktifkan sementara.`,
      });
    } catch (err) {
      const friendly = getUserFriendlyErrorMessage(err);
      setNotice({
        type: 'error',
        text: friendly || 'Gagal mengubah status staff.',
      });
    }
  };

  const handleConfirmResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (!isOnline) {
      setNotice({
        type: 'error',
        text: 'Hubungkan internet untuk mereset PIN staff.',
      });
      return;
    }
    const cleanPin = resetPinValue.trim().replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setNotice({type: 'error', text: 'PIN baru harus terdiri dari 6 digit angka.'});
      return;
    }

    setIsResettingPin(true);
    setNotice(null);
    try {
      const salt = generatePinSalt();
      const pinHash = await hashStaffPin(cleanPin, salt);
      const updated: StaffMemberRecord = {
        ...resetTarget,
        pinHash,
        pinSalt: salt,
        clientUpdatedAt: Date.now(),
      };
      await upsertCloudStaff(ownerUid, updated, false, staffList.length);
      resetStaffPinLockout(ownerUid, resetTarget.username);
      const nextList = staffList.map((s) => (s.id === resetTarget.id ? updated : s));
      setStaffList(nextList);
      saveCachedStaffList(ownerUid, nextList);
      onStaffListUpdated?.(nextList);

      setIssuedCredential({
        displayName: resetTarget.displayName,
        username: resetTarget.username,
        pin: cleanPin,
        actionLabel: 'PIN staff berhasil diperbarui',
      });
      setResetTarget(null);
      setResetPinValue('');
    } catch (err) {
      const friendly = getUserFriendlyErrorMessage(err);
      setNotice({
        type: 'error',
        text: friendly || 'Gagal memperbarui PIN staff.',
      });
    } finally {
      setIsResettingPin(false);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteTarget) return;
    if (!isOnline) {
      setNotice({
        type: 'error',
        text: 'Hubungkan internet untuk menghapus akun staff.',
      });
      return;
    }
    setIsDeletingStaff(true);
    setNotice(null);
    try {
      const nextList = staffList.filter((s) => s.id !== deleteTarget.id);
      await deleteCloudStaff(ownerUid, deleteTarget.id, nextList.length);
      setStaffList(nextList);
      saveCachedStaffList(ownerUid, nextList);
      onStaffListUpdated?.(nextList);
      setNotice({
        type: 'ok',
        text: `Akun staff ${deleteTarget.displayName} berhasil dihapus.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      const friendly = getUserFriendlyErrorMessage(err);
      setNotice({
        type: 'error',
        text: friendly || 'Gagal menghapus akun staff.',
      });
    } finally {
      setIsDeletingStaff(false);
    }
  };

  if (resetTarget) {
    return (
      <div className="font-kasir animate-module-transition ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => !isResettingPin && setResetTarget(null)}
            disabled={isResettingPin}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <KeyRound className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-ink truncate">
              Reset PIN Staff
            </h2>
            <p className="text-xs text-muted truncate">
              {resetTarget.displayName} ({resetTarget.username})
            </p>
          </div>
        </div>

        <form
          onSubmit={handleConfirmResetPin}
          className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4"
        >
          <p className="text-sm text-muted">
            Buat PIN baru untuk <strong className="text-ink">{resetTarget.displayName}</strong> (
            {resetTarget.username}).
          </p>
          <div>
            <label htmlFor="reset-pin-input" className="block text-xs font-bold text-ink mb-1">
              PIN Baru (6 angka)
            </label>
            <div className="flex gap-2">
              <input
                id="reset-pin-input"
                type="text"
                inputMode="numeric"
                value={resetPinValue}
                onChange={(e) => setResetPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                required
                className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3 text-base font-mono tracking-widest text-ink focus:outline-2 focus:outline-accent"
              />
              <button
                type="button"
                onClick={() => setResetPinValue(generateRandomPin(6))}
                className="min-h-[44px] px-3 rounded-xl bg-surface-subtle border border-line text-xs font-bold text-ink cursor-pointer"
              >
                Acak
              </button>
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              disabled={isResettingPin}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isResettingPin}
              className="flex-1 min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              {isResettingPin ? 'Menyimpan...' : 'Simpan PIN'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (deleteTarget) {
    return (
      <div className="font-kasir animate-module-transition ui-stack">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => !isDeletingStaff && setDeleteTarget(null)}
            disabled={isDeletingStaff}
            aria-label="Kembali"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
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
              Hapus Akun Staff?
            </h2>
            <p className="text-xs text-muted truncate">
              {deleteTarget.displayName} ({deleteTarget.username})
            </p>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
          <p className="text-sm text-muted leading-relaxed">
            Akun <strong className="text-ink">{deleteTarget.displayName}</strong> (
            {deleteTarget.username}) tidak bisa lagi digunakan untuk login shift. Riwayat
            transaksi lama tetap tersimpan.
          </p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeletingStaff}
              className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteStaff()}
              disabled={isDeletingStaff}
              className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white text-sm font-bold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {isDeletingStaff ? 'Menghapus...' : 'Hapus Staff'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-kasir space-y-4">
      {/* Header panel */}
      <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink truncate">
              Monitoring Bisnis &amp; Staff
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Khusus Owner Akun Bisnis · {namaUsaha}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onSyncTransactions && (
            <button
              type="button"
              onClick={onSyncTransactions}
              disabled={isSyncingCloud || !isOnline}
              className="min-h-[42px] px-3.5 rounded-xl bg-surface-subtle border border-line text-ink text-xs font-bold inline-flex items-center gap-1.5 hover:border-ink/40 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Sinkron Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={isLoadingData}
            className="min-h-[42px] px-3.5 rounded-xl bg-accent text-accent-fg text-xs font-bold inline-flex items-center gap-1.5 hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      </section>

      {/* Sub-navigation */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-surface border border-line">
        <button
          type="button"
          onClick={() => setSection('monitoring')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            section === 'monitoring'
              ? 'bg-accent text-accent-fg shadow-xs'
              : 'text-muted hover:text-ink'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Performa Penjualan</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('staff')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            section === 'staff'
              ? 'bg-accent text-accent-fg shadow-xs'
              : 'text-muted hover:text-ink'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Kelola Staff ({staffList.length}/{MAX_BUSINESS_STAFF})
          </span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-ok-bg border-ok-line text-ok-fg'
              : 'bg-danger-bg border-danger-line text-danger-fg'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pesan"
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {issuedCredential && (
        <div className="rounded-2xl bg-ok-bg border border-ok-line text-ok-fg p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide">
                {issuedCredential.actionLabel}
              </p>
              <p className="text-sm font-bold mt-0.5">{issuedCredential.displayName}</p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCredential(null)}
              aria-label="Tutup info login staff"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs opacity-90 leading-relaxed">
            Catat dan berikan detail login ini kepada staff sekarang. Demi keamanan, PIN hanya
            ditampilkan satu kali dan disimpan dalam bentuk terenkripsi (hash).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
            <div className="rounded-xl bg-surface text-ink border border-ok-line/60 px-3 py-2">
              <span className="block text-[10px] font-sans font-semibold text-muted uppercase">
                Username
              </span>
              <span className="font-bold text-sm">{issuedCredential.username}</span>
            </div>
            <div className="rounded-xl bg-surface text-ink border border-ok-line/60 px-3 py-2">
              <span className="block text-[10px] font-sans font-semibold text-muted uppercase">
                PIN Kasir
              </span>
              <span className="font-bold text-sm">{issuedCredential.pin}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void copyText(
                'cred',
                `Login Staff MejaNota - ${namaUsaha}\nUsername: ${issuedCredential.username}\nPIN: ${issuedCredential.pin}`,
              )
            }
            className="min-h-[40px] px-3.5 rounded-xl bg-surface text-ink border border-ok-line text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-subtle cursor-pointer"
          >
            {copiedKey === 'cred' ? (
              <>
                <Check className="w-3.5 h-3.5 text-ok-fg" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin Info Login</span>
              </>
            )}
          </button>
        </div>
      )}

      {section === 'monitoring' ? (
        <div className="space-y-4">
          {/* Time Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {TIME_RANGE_OPTIONS.map((opt) => {
              const active = timeRange === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setTimeRange(opt.key)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'bg-surface text-ink border-line hover:border-ink/40'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-surface border border-line p-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                Total Omzet
              </p>
              <p className="mt-1.5 text-lg sm:text-xl font-bold text-ink font-kasir-num truncate">
                {formatRupiah(kpi.omzet)}
              </p>
            </div>
            <div className="rounded-2xl bg-surface border border-line p-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                Transaksi Selesai
              </p>
              <p className="mt-1.5 text-lg sm:text-xl font-bold text-ink font-kasir-num">
                {kpi.completedCount.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-2xl bg-surface border border-line p-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                Rata-rata Order
              </p>
              <p className="mt-1.5 text-lg sm:text-xl font-bold text-ink font-kasir-num truncate">
                {formatRupiah(kpi.avgOrder)}
              </p>
            </div>
            <div className="rounded-2xl bg-surface border border-line p-4 shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                Dibatalkan (Void)
              </p>
              <p
                className={`mt-1.5 text-lg sm:text-xl font-bold font-kasir-num ${
                  kpi.voidCount > 0 ? 'text-danger-fg' : 'text-ink'
                }`}
              >
                {kpi.voidCount.toLocaleString('id-ID')}
              </p>
            </div>
          </div>

          {/* Per-Staff Performance */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">Performa per Kasir</h3>
                <p className="text-xs text-muted">
                  Perbandingan omzet, jumlah transaksi, pembatalan, dan metode pembayaran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('staff')}
                className="text-xs font-bold text-accent hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Atur Staff
              </button>
            </div>

            {isLoadingData ? (
              <div className="p-8 text-center text-xs text-muted">Memuat data performa...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-[11px] font-bold uppercase tracking-wide text-muted">
                      <th className="py-2.5 px-4">Kasir</th>
                      <th className="py-2.5 px-3 text-right">Omzet</th>
                      <th className="py-2.5 px-3 text-right">Porsi</th>
                      <th className="py-2.5 px-3 text-right">Selesai</th>
                      <th className="py-2.5 px-3 text-right">Rata-rata</th>
                      <th className="py-2.5 px-3 text-right">Void</th>
                      <th className="py-2.5 px-3">Dominan</th>
                      <th className="py-2.5 px-4 text-right">Transaksi Terakhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-xs sm:text-sm">
                    {staffPerformance.map((row) => {
                      const sharePct = kpi.omzet > 0 ? Math.round((row.omzet / kpi.omzet) * 100) : 0;
                      const avg =
                        row.completedCount > 0 ? Math.round(row.omzet / row.completedCount) : 0;
                      return (
                        <tr key={row.key} className="hover:bg-surface-subtle/50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-ink">{row.name}</div>
                            <div className="text-[11px] text-muted">
                              {row.roleLabel}
                              {row.roleLabel === 'Staff' && !row.isActive ? ' · Nonaktif' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-ink font-kasir-num whitespace-nowrap">
                            {formatRupiah(row.omzet)}
                          </td>
                          <td className="py-3 px-3 text-right font-kasir-num whitespace-nowrap">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span className="text-xs font-semibold text-ink">{sharePct}%</span>
                              <span className="w-14 h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                                <span
                                  className="block h-full bg-accent rounded-full"
                                  style={{width: `${Math.min(100, sharePct)}%`}}
                                />
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-kasir-num text-ink">
                            {row.completedCount}
                          </td>
                          <td className="py-3 px-3 text-right font-kasir-num text-muted whitespace-nowrap">
                            {formatRupiah(avg)}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-kasir-num font-bold ${
                              row.voidCount > 0 ? 'text-danger-fg' : 'text-muted'
                            }`}
                          >
                            {row.voidCount}
                          </td>
                          <td className="py-3 px-3 text-xs font-semibold text-ink">
                            {getDominantPayment(row.payments)}
                          </td>
                          <td className="py-3 px-4 text-right text-[11px] text-muted font-kasir-num whitespace-nowrap">
                            {row.lastTxAt > 0 ? formatDateTimeId(row.lastTxAt) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Latest Transactions */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="px-4 sm:px-5 py-3.5 border-b border-line">
              <h3 className="text-sm font-bold text-ink">Transaksi Terbaru</h3>
              <p className="text-xs text-muted">
                Menampilkan maksimal 20 transaksi terbaru lengkap dengan nama kasir.
              </p>
            </div>
            {filteredTransactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                Belum ada transaksi pada rentang waktu yang dipilih.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {filteredTransactions.slice(0, 20).map((tx) => {
                  const isVoid = tx.status === 'dibatalkan';
                  return (
                    <div
                      key={tx.id}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink font-kasir-num">
                            {formatRupiah(tx.total)}
                          </span>
                          <span className="text-xs font-semibold text-accent">
                            {tx.staffName || 'Owner'}
                          </span>
                          {isVoid && (
                            <span className="text-[11px] font-bold text-danger-fg uppercase">
                              Void
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted font-kasir-num mt-0.5 truncate">
                          {formatDateTimeId(tx.createdAt)} · {tx.metodePembayaran.toUpperCase()} ·{' '}
                          {tx.items.reduce((sum, i) => sum + i.qty, 0)} item
                          {isVoid && tx.cancelReason ? ` · Alasan: ${tx.cancelReason}` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-muted shrink-0">
                        #{tx.id.slice(-5).toUpperCase()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Kode Akun Pemilik */}
          <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                Kode Akun Pemilik Usaha
              </p>
              <p className="text-2xl font-bold font-mono tracking-wider text-ink">{kodeAkun}</p>
              <p className="text-xs text-muted">
                Kode identitas toko untuk keperluan dukungan atau konfirmasi lisensi. Login staff cukup memakai username dan PIN.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyText('kode', kodeAkun)}
              className="min-h-[44px] px-4 rounded-xl bg-surface-subtle border border-line text-ink text-xs font-bold inline-flex items-center justify-center gap-2 hover:border-ink/40 cursor-pointer shrink-0"
            >
              {copiedKey === 'kode' ? (
                <>
                  <Check className="w-4 h-4 text-ok-fg" aria-hidden="true" />
                  <span>Kode Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin Kode</span>
                </>
              )}
            </button>
          </section>

          {/* Add Staff button / form */}
          <section className="rounded-2xl bg-surface border border-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
            <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Daftar Staff Kasir ({staffList.length}/{MAX_BUSINESS_STAFF})
                </h3>
                <p className="text-xs text-muted">
                  Login shift staff aktif pada perangkat toko yang sudah terhubung dengan akun Owner.
                </p>
              </div>
              {!showAddForm && (
                <button
                  type="button"
                  onClick={handleOpenAddForm}
                  disabled={staffList.length >= MAX_BUSINESS_STAFF}
                  className="min-h-[42px] px-3.5 rounded-xl bg-accent text-accent-fg text-xs font-bold inline-flex items-center gap-1.5 hover:bg-accent-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah Staff</span>
                </button>
              )}
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddStaff}
                className="p-4 sm:p-5 bg-surface-subtle/60 border-b border-line space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink inline-flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-accent" aria-hidden="true" />
                    <span>Buat Akun Staff Baru</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="text-xs font-bold text-muted hover:text-ink cursor-pointer"
                  >
                    Batal
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="staff-display-name"
                      className="block text-xs font-bold text-ink mb-1"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="staff-display-name"
                      type="text"
                      value={newDisplayName}
                      onChange={(e) => handleDisplayNameChange(e.target.value)}
                      maxLength={60}
                      placeholder="Mis. Rina Putri"
                      required
                      className="w-full min-h-[44px] rounded-xl bg-surface border border-line px-3 text-sm text-ink focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-username"
                      className="block text-xs font-bold text-ink mb-1"
                    >
                      Username (otomatis / ubah)
                    </label>
                    <input
                      id="staff-username"
                      type="text"
                      value={newUsername}
                      onChange={(e) =>
                        setNewUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                      }
                      maxLength={32}
                      placeholder="rina24"
                      required
                      className="w-full min-h-[44px] rounded-xl bg-surface border border-line px-3 text-sm font-mono text-ink focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-pin"
                      className="block text-xs font-bold text-ink mb-1"
                    >
                      PIN (6 angka)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="staff-pin"
                        type="text"
                        inputMode="numeric"
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        maxLength={6}
                        required
                        className="w-full min-h-[44px] rounded-xl bg-surface border border-line px-3 text-sm font-mono tracking-widest text-ink focus:outline-2 focus:outline-accent"
                      />
                      <button
                        type="button"
                        onClick={() => setNewPin(generateRandomPin(6))}
                        className="min-h-[44px] px-3 rounded-xl bg-surface border border-line text-xs font-bold text-ink hover:border-ink/40 cursor-pointer shrink-0"
                      >
                        Acak
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-surface border border-line text-xs font-bold text-ink cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingStaff}
                    className="min-h-[42px] px-4 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingStaff ? 'Menyimpan...' : 'Simpan Staff'}
                  </button>
                </div>
              </form>
            )}

            {staffList.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted space-y-1">
                <p className="font-bold text-ink text-sm">Belum ada akun staff</p>
                <p>Tambahkan hingga {MAX_BUSINESS_STAFF} staff agar transaksi tercatat per kasir.</p>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {staffList.map((member) => (
                  <div
                    key={member.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-ink truncate">{member.displayName}</p>
                        <span
                          className={`text-[11px] font-bold uppercase ${
                            member.isActive ? 'text-ok-fg' : 'text-danger-fg'
                          }`}
                        >
                          {member.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <p className="text-xs text-muted font-mono mt-0.5">
                        Username: <span className="text-ink font-semibold">{member.username}</span> ·
                        PIN terenkripsi
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(member);
                          setResetPinValue(generateRandomPin(6));
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-surface-subtle border border-line text-xs font-bold text-ink inline-flex items-center gap-1.5 hover:border-ink/40 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset PIN</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStaffActive(member)}
                        className="min-h-[38px] px-3 rounded-xl bg-surface-subtle border border-line text-xs font-bold text-ink inline-flex items-center gap-1.5 hover:border-ink/40 cursor-pointer"
                      >
                        {member.isActive ? (
                          <>
                            <UserX className="w-3.5 h-3.5 text-warn-fg" aria-hidden="true" />
                            <span>Nonaktifkan</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-ok-fg" aria-hidden="true" />
                            <span>Aktifkan</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(member)}
                        aria-label={`Hapus ${member.displayName}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-danger-bg border border-danger-line text-danger-fg inline-flex items-center justify-center hover:opacity-90 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
