import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle,
  Clock,
  Download,
  FileQuestion,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  StickyNote,
  Trash2,
  Users,
  UserX,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {auth, db, getUserFriendlyErrorMessage} from '../firebase';
import {
  checkIsAdmin,
  REGULAR_TRANSFER_COOLDOWN_MS,
  resetOwnerSecurityAsAdmin,
} from '../db/firebaseSync';
import {
  type AccountTier,
  DEVELOPER_LABEL,
  getKodeAkun,
  MAX_BUSINESS_STAFF,
  TIER_LABELS,
} from '../config/lisensi';
import {formatDateTimeId} from '../utils/format';
import {updateEntitlementAsAdmin} from '../utils/paymentApi';

interface AdminPageProps {
  onBack: () => void;
}

export interface AdminUserData {
  uid: string;
  email: string;
  displayName: string;
  createdAtMs: number;
  trialStartedAtMs: number;
  trialEndsAtMs: number;
  isLifetimeLicensed: boolean;
  accountTier: AccountTier;
  businessExpiresAtMs: number | null;
  activationNote: string;
  staffCount: number;
}

interface AdminDeviceBindingInfo {
  exists: boolean;
  activeDeviceLabel: string;
  transferCount: number;
  boundAtMs: number | null;
  lastTransferAtMs: number | null;
  nextTransferAtMs: number | null;
  canTransfer: boolean;
}

function readTimestampMs(val: unknown): number | null {
  if (!val || typeof val !== 'object') return null;
  const obj = val as {toMillis?: () => number; seconds?: number};
  if (typeof obj.toMillis === 'function') {
    const ms = obj.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
    return obj.seconds * 1000;
  }
  return null;
}

type AdminFilterKey =
  | 'semua'
  | 'trial_aktif'
  | 'trial_habis'
  | 'reguler'
  | 'bisnis_aktif'
  | 'bisnis_expired';

const FILTER_OPTIONS: Array<{key: AdminFilterKey; label: string}> = [
  {key: 'semua', label: 'Semua'},
  {key: 'trial_aktif', label: 'Trial Aktif'},
  {key: 'trial_habis', label: 'Trial Habis'},
  {key: 'reguler', label: 'Akun Reguler'},
  {key: 'bisnis_aktif', label: 'Akun Bisnis'},
  {key: 'bisnis_expired', label: 'Bisnis Expired'},
];

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isBusinessAccountActive(u: AdminUserData, now: number): boolean {
  return (
    u.accountTier === 'bisnis' &&
    u.businessExpiresAtMs !== null &&
    u.businessExpiresAtMs > now
  );
}

function isBusinessAccountExpired(u: AdminUserData, now: number): boolean {
  return (
    u.accountTier === 'bisnis' &&
    (u.businessExpiresAtMs === null || u.businessExpiresAtMs <= now)
  );
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const AdminPage: React.FC<AdminPageProps> = ({onBack}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [users, setUsers] = useState<AdminUserData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<AdminFilterKey>('semua');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{type: 'ok' | 'error'; text: string} | null>(
    null,
  );

  // Note modal state
  const [noteTarget, setNoteTarget] = useState<AdminUserData | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Device binding modal state (Akun Reguler)
  const [deviceTarget, setDeviceTarget] = useState<AdminUserData | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<AdminDeviceBindingInfo | null>(null);
  const [isLoadingDevice, setIsLoadingDevice] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [confirmResetDevice, setConfirmResetDevice] = useState(false);
  const [isResettingDevice, setIsResettingDevice] = useState(false);

  // Emergency Owner PIN reset modal state (Akun Bisnis)
  const [resetPinTarget, setResetPinTarget] = useState<AdminUserData | null>(null);
  const [isResettingPin, setIsResettingPin] = useState(false);
  const [resetPinError, setResetPinError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    if (!authReady) return;

    if (!currentUser || !currentUser.emailVerified) {
      setIsAuthorizedAdmin(false);
      setIsCheckingAdmin(false);
      return;
    }

    setIsCheckingAdmin(true);
    void checkIsAdmin(currentUser.uid).then((allowed) => {
      if (!active) return;
      setIsAuthorizedAdmin(allowed);
      setIsCheckingAdmin(false);
    });

    return () => {
      active = false;
    };
  }, [authReady, currentUser]);

  const loadAllUsers = useCallback(async () => {
    if (!isAuthorizedAdmin) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setStatusNotice(null);
    try {
      const snap = await getDocs(collection(db, 'users'));
      const list: AdminUserData[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdMs = d.createdAt?.toMillis
          ? d.createdAt.toMillis()
          : d.createdAt?.seconds
            ? d.createdAt.seconds * 1000
            : Date.now();
        const trialStartedMs = d.trial_started_at?.toMillis
          ? d.trial_started_at.toMillis()
          : d.trial_started_at?.seconds
            ? d.trial_started_at.seconds * 1000
            : d.trial_ends_at?.toMillis
              ? d.trial_ends_at.toMillis() - 14 * 86400000
              : createdMs;
        const trialEndsMs = trialStartedMs + 14 * 24 * 60 * 60 * 1000;
        const isLifetimeLicensed = Boolean(d.is_lifetime_licensed);
        const businessExpiresAtMs = d.business_expires_at?.toMillis
          ? d.business_expires_at.toMillis()
          : d.business_expires_at?.seconds
            ? d.business_expires_at.seconds * 1000
            : null;
        const accountTier: AccountTier =
          d.account_tier === 'bisnis'
            ? 'bisnis'
            : d.account_tier === 'reguler' || isLifetimeLicensed
              ? 'reguler'
              : 'trial';

        return {
          uid: docSnap.id,
          email: typeof d.email === 'string' ? d.email : '-',
          displayName:
            typeof d.displayName === 'string' && d.displayName.trim()
              ? d.displayName
              : 'Tanpa Nama',
          createdAtMs: createdMs,
          trialStartedAtMs: trialStartedMs,
          trialEndsAtMs: trialEndsMs,
          isLifetimeLicensed,
          accountTier,
          businessExpiresAtMs,
          activationNote: typeof d.activation_note === 'string' ? d.activation_note : '',
          staffCount:
            typeof d.staff_count === 'number' && Number.isFinite(d.staff_count)
              ? Math.max(0, Math.min(MAX_BUSINESS_STAFF, Math.trunc(d.staff_count)))
              : 0,
        };
      });

      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setUsers(list);
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStatusNotice({type: 'error', text: msg || 'Gagal memuat daftar pelanggan.'});
    } finally {
      setIsLoading(false);
    }
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    if (isAuthorizedAdmin) {
      void loadAllUsers();
    }
  }, [isAuthorizedAdmin, loadAllUsers]);

  const handleSetRegular = async (target: AdminUserData) => {
    if (updatingUid) return;
    setUpdatingUid(target.uid);
    setStatusNotice(null);
    try {
      await updateEntitlementAsAdmin(target.uid, 'set_regular');
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                accountTier: 'reguler',
                isLifetimeLicensed: true,
                businessExpiresAtMs: null,
              }
            : u,
        ),
      );
      setStatusNotice({
        type: 'ok',
        text: `${target.email} diatur ke Akun Reguler aktif.`,
      });
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStatusNotice({type: 'error', text: msg || 'Gagal mengubah status ke Akun Reguler.'});
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleActivateOrExtendBusiness = async (target: AdminUserData) => {
    if (updatingUid) return;
    setUpdatingUid(target.uid);
    setStatusNotice(null);
    try {
      const res = await updateEntitlementAsAdmin(target.uid, 'activate_business');
      const nextExpiryMs = res.business_expires_at ? Date.parse(res.business_expires_at) : null;
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                accountTier: 'bisnis',
                isLifetimeLicensed: true,
                businessExpiresAtMs:
                  nextExpiryMs && Number.isFinite(nextExpiryMs) ? nextExpiryMs : null,
              }
            : u,
        ),
      );
      setStatusNotice({
        type: 'ok',
        text: nextExpiryMs
          ? `Akun Bisnis aktif untuk ${target.email} sampai ${formatDateTimeId(nextExpiryMs)}.`
          : `Akun Bisnis aktif untuk ${target.email}.`,
      });
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStatusNotice({
        type: 'error',
        text: msg || 'Gagal mengaktifkan atau memperpanjang Akun Bisnis.',
      });
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleRevokeToTrial = async (target: AdminUserData) => {
    if (updatingUid) return;
    setUpdatingUid(target.uid);
    setStatusNotice(null);
    try {
      await updateEntitlementAsAdmin(target.uid, 'revoke_trial');
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                accountTier: 'trial',
                isLifetimeLicensed: false,
                businessExpiresAtMs: null,
              }
            : u,
        ),
      );
      setStatusNotice({
        type: 'ok',
        text: `Lisensi dicabut. ${target.email} dikembalikan ke status Trial.`,
      });
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStatusNotice({type: 'error', text: msg || 'Gagal mencabut lisensi.'});
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTarget || isSavingNote) return;
    setIsSavingNote(true);
    setStatusNotice(null);
    const cleaned = noteDraft.trim().slice(0, 250);
    try {
      await updateDoc(doc(db, 'users', noteTarget.uid), {
        activation_note: cleaned,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === noteTarget.uid ? {...u, activationNote: cleaned} : u)),
      );
      setStatusNotice({
        type: 'ok',
        text: `Catatan untuk ${noteTarget.email} berhasil disimpan.`,
      });
      setNoteTarget(null);
      setNoteDraft('');
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStatusNotice({type: 'error', text: msg || 'Gagal menyimpan catatan.'});
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleOpenDeviceModal = async (target: AdminUserData) => {
    setDeviceTarget(target);
    setDeviceInfo(null);
    setDeviceError(null);
    setConfirmResetDevice(false);
    setIsLoadingDevice(true);
    try {
      const snap = await getDoc(doc(db, 'users', target.uid, 'device_binding', 'reguler'));
      if (!snap.exists()) {
        setDeviceInfo({
          exists: false,
          activeDeviceLabel: '-',
          transferCount: 0,
          boundAtMs: null,
          lastTransferAtMs: null,
          nextTransferAtMs: null,
          canTransfer: true,
        });
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      const boundAtMs = readTimestampMs(d.boundAt);
      const lastTransferAtMs = readTimestampMs(d.lastTransferAt);
      const nextTransferAtMs =
        lastTransferAtMs !== null ? lastTransferAtMs + REGULAR_TRANSFER_COOLDOWN_MS : null;
      setDeviceInfo({
        exists: true,
        activeDeviceLabel:
          typeof d.activeDeviceLabel === 'string' && d.activeDeviceLabel.trim()
            ? d.activeDeviceLabel.trim()
            : 'Perangkat Tidak Dikenal',
        transferCount:
          typeof d.transferCount === 'number' && Number.isFinite(d.transferCount)
            ? Math.max(0, Math.floor(d.transferCount))
            : 0,
        boundAtMs,
        lastTransferAtMs,
        nextTransferAtMs,
        canTransfer: nextTransferAtMs === null || Date.now() >= nextTransferAtMs,
      });
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setDeviceError(msg || 'Gagal memuat info perangkat aktif.');
    } finally {
      setIsLoadingDevice(false);
    }
  };

  const handleResetDeviceBinding = async () => {
    if (!deviceTarget || isResettingDevice) return;
    setIsResettingDevice(true);
    setDeviceError(null);
    try {
      await deleteDoc(doc(db, 'users', deviceTarget.uid, 'device_binding', 'reguler'));
      setStatusNotice({
        type: 'ok',
        text: `Kunci perangkat untuk ${deviceTarget.email} berhasil direset. Pelanggan dapat login di perangkat baru.`,
      });
      setDeviceTarget(null);
      setDeviceInfo(null);
      setConfirmResetDevice(false);
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setDeviceError(msg || 'Gagal mereset kunci perangkat.');
    } finally {
      setIsResettingDevice(false);
    }
  };

  const handleConfirmResetOwnerPin = async () => {
    if (!resetPinTarget || isResettingPin) return;
    setIsResettingPin(true);
    setResetPinError(null);
    setStatusNotice(null);
    try {
      await resetOwnerSecurityAsAdmin(resetPinTarget.uid);
      setStatusNotice({
        type: 'ok',
        text: `PIN Owner & Kode Pemulihan untuk ${resetPinTarget.email} berhasil direset. Minta pemilik toko membuka aplikasi saat online untuk membuat PIN 6 digit baru.`,
      });
      setResetPinTarget(null);
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setResetPinError(msg || 'Gagal mereset PIN Owner.');
    } finally {
      setIsResettingPin(false);
    }
  };

  const stats = useMemo(() => {
    const now = Date.now();
    let trialAktif = 0;
    let trialHabis = 0;
    let reguler = 0;
    let bisnisAktif = 0;
    let bisnisExpiringSoon = 0;

    for (const u of users) {
      if (currentUser && u.uid === currentUser.uid && isAuthorizedAdmin) {
        continue;
      }
      if (u.accountTier === 'bisnis') {
        if (isBusinessAccountActive(u, now)) {
          bisnisAktif += 1;
          if (u.businessExpiresAtMs !== null && u.businessExpiresAtMs - now <= SEVEN_DAYS_MS) {
            bisnisExpiringSoon += 1;
          }
        }
      } else if (u.accountTier === 'reguler' || u.isLifetimeLicensed) {
        reguler += 1;
      } else if (u.trialEndsAtMs > now) {
        trialAktif += 1;
      } else {
        trialHabis += 1;
      }
    }

    const totalCustomers =
      currentUser && isAuthorizedAdmin
        ? users.filter((u) => u.uid !== currentUser.uid).length
        : users.length;

    return {
      total: totalCustomers,
      trialAktif,
      trialHabis,
      reguler,
      bisnisAktif,
      bisnisExpiringSoon,
    };
  }, [users, currentUser, isAuthorizedAdmin]);

  const filteredUsers = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();

    return users.filter((u) => {
      const isDevRow = Boolean(currentUser && u.uid === currentUser.uid && isAuthorizedAdmin);
      if (activeFilter !== 'semua' && isDevRow) {
        return false;
      }
      if (activeFilter === 'trial_aktif') {
        if (u.accountTier !== 'trial' || u.isLifetimeLicensed || u.trialEndsAtMs <= now) {
          return false;
        }
      } else if (activeFilter === 'trial_habis') {
        if (u.accountTier !== 'trial' || u.isLifetimeLicensed || u.trialEndsAtMs > now) {
          return false;
        }
      } else if (activeFilter === 'reguler') {
        if (u.accountTier !== 'reguler' && !(u.accountTier === 'trial' && u.isLifetimeLicensed)) {
          return false;
        }
      } else if (activeFilter === 'bisnis_aktif') {
        if (!isBusinessAccountActive(u, now)) return false;
      } else if (activeFilter === 'bisnis_expired') {
        if (!isBusinessAccountExpired(u, now)) return false;
      }

      if (!q) return true;
      const last6 = getKodeAkun(u.uid).toLowerCase();
      return (
        last6.includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.activationNote.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, activeFilter, currentUser, isAuthorizedAdmin]);

  const handleExportCsv = () => {
    const now = Date.now();
    const headers = [
      'Kode Akun',
      'Nama',
      'Email',
      'Paket',
      'Status',
      'Staff Terdaftar',
      'Tanggal Daftar',
      'Batas Trial / Bisnis',
      'Catatan',
    ];
    const rows = filteredUsers.map((u) => {
      const isDevRow = Boolean(currentUser && u.uid === currentUser.uid && isAuthorizedAdmin);
      const bisnisActive = !isDevRow && isBusinessAccountActive(u, now);
      const bisnisExpired = !isDevRow && isBusinessAccountExpired(u, now);
      const status = isDevRow
        ? 'Akses Penuh'
        : u.accountTier === 'bisnis'
          ? bisnisActive
            ? 'Aktif'
            : 'Expired'
          : u.accountTier === 'reguler' || u.isLifetimeLicensed
            ? 'Aktif'
            : u.trialEndsAtMs > now
              ? 'Trial Aktif'
              : 'Trial Habis';
      const limitDate = isDevRow
        ? 'Tanpa Batas'
        : u.accountTier === 'bisnis' && u.businessExpiresAtMs
          ? formatDateTimeId(u.businessExpiresAtMs)
          : u.accountTier === 'reguler' || u.isLifetimeLicensed
            ? 'Selamanya'
            : formatDateTimeId(u.trialEndsAtMs);
      return [
        getKodeAkun(u.uid),
        u.displayName,
        u.email,
        isDevRow ? DEVELOPER_LABEL : TIER_LABELS[u.accountTier],
        status,
        isDevRow || u.accountTier === 'bisnis' ? `${u.staffCount}/${MAX_BUSINESS_STAFF}` : '-',
        formatDateTimeId(u.createdAtMs),
        bisnisExpired ? `Expired (${limitDate})` : limitDate,
        u.activationNote,
      ]
        .map(csvEscape)
        .join(',');
    });
    const csv = [headers.map(csvEscape).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pelanggan-kasir-esefha-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady || isCheckingAdmin) {
    return (
      <div className="font-kasir min-h-[70dvh] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <RefreshCw className="w-6 h-6 animate-spin text-accent" />
          <p className="text-sm font-semibold text-muted">Memuat halaman...</p>
        </div>
      </div>
    );
  }

  if (!currentUser || !isAuthorizedAdmin) {
    return (
      <div className="font-kasir min-h-[70dvh] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-surface border border-line p-6 text-center space-y-4 shadow-[0_1px_3px_rgba(23,43,77,0.05)]">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-subtle text-muted flex items-center justify-center">
            <FileQuestion className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted">404</p>
            <h1 className="text-base font-bold text-ink">Halaman Tidak Ditemukan</h1>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Halaman yang kamu cari tidak tersedia atau telah dipindahkan.
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[44px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg text-xs sm:text-sm font-bold hover:bg-accent-hover cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-kasir space-y-4 max-w-6xl mx-auto px-3.5 sm:px-5 py-4 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke aplikasi"
            className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer border border-line bg-surface shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-ink truncate flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
              <span>Dashboard Admin MejaNota</span>
            </h1>
            <p className="text-xs text-muted">
              Monitoring akun pelanggan, aktivasi paket, masa aktif Bisnis, dan catatan pembayaran.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredUsers.length === 0}
            className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-surface text-ink border border-line text-xs font-bold hover:border-ink/40 transition-colors cursor-pointer disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAllUsers()}
            disabled={isLoading}
            className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Total Akun</p>
          <p className="mt-1 text-xl font-bold text-ink font-kasir-num">{stats.total}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Trial Aktif</p>
          <p className="mt-1 text-xl font-bold text-ink font-kasir-num">{stats.trialAktif}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Trial Habis</p>
          <p className="mt-1 text-xl font-bold text-danger-fg font-kasir-num">{stats.trialHabis}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Akun Reguler</p>
          <p className="mt-1 text-xl font-bold text-ok-fg font-kasir-num">{stats.reguler}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Bisnis Aktif</p>
          <p className="mt-1 text-xl font-bold text-accent font-kasir-num">{stats.bisnisAktif}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Jatuh Tempo H-7</p>
          <p
            className={`mt-1 text-xl font-bold font-kasir-num ${
              stats.bisnisExpiringSoon > 0 ? 'text-warn-fg' : 'text-ink'
            }`}
          >
            {stats.bisnisExpiringSoon}
          </p>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium border flex items-center justify-between gap-2 ${
            statusNotice.type === 'ok'
              ? 'bg-ok-bg text-ok-fg border-ok-line'
              : 'bg-danger-bg text-danger-fg border-danger-line'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode akun (6 huruf), nama, email, atau catatan..."
              aria-label="Cari pelanggan"
              className="w-full min-h-[44px] rounded-xl bg-surface border border-line pl-9 pr-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
            />
          </div>
          <p className="text-xs text-muted shrink-0 text-right font-kasir-num">
            Menampilkan {filteredUsers.length} dari {users.length} akun
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const isSelected = activeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setActiveFilter(opt.key)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-surface text-ink border-line hover:border-ink/40'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-muted">Memuat data pelanggan...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="py-14 text-center rounded-2xl bg-surface border border-line text-muted text-sm space-y-1">
          <p className="font-bold text-ink">Tidak ada akun ditemukan</p>
          <p className="text-xs">Ubah kata kunci pencarian atau filter status.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          {filteredUsers.map((userItem) => {
            const now = Date.now();
            const isDevSelf = Boolean(
              currentUser && userItem.uid === currentUser.uid && isAuthorizedAdmin,
            );
            const isBusiness = !isDevSelf && userItem.accountTier === 'bisnis';
            const isBusinessActive = !isDevSelf && isBusinessAccountActive(userItem, now);
            const isBusinessExpired = !isDevSelf && isBusinessAccountExpired(userItem, now);
            const isRegular =
              !isDevSelf &&
              (userItem.accountTier === 'reguler' ||
                (!isBusiness && userItem.isLifetimeLicensed));
            const isTrialActive =
              !isDevSelf && !isBusiness && !isRegular && userItem.trialEndsAtMs > now;
            const daysLeft = isBusinessActive && userItem.businessExpiresAtMs
              ? Math.ceil((userItem.businessExpiresAtMs - now) / (1000 * 60 * 60 * 24))
              : isTrialActive
                ? Math.ceil((userItem.trialEndsAtMs - now) / (1000 * 60 * 60 * 24))
                : 0;

            const isBusy = updatingUid === userItem.uid;

            return (
              <div
                key={userItem.uid}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-surface-subtle/40 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink truncate">{userItem.displayName}</p>
                    <span className="text-xs text-muted truncate">{userItem.email}</span>

                    {isDevSelf ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{DEVELOPER_LABEL} · Akses Penuh</span>
                      </span>
                    ) : isBusinessActive ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Akun Bisnis ({daysLeft} hari)</span>
                      </span>
                    ) : isBusinessExpired ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-danger-fg">
                        <span>Akun Bisnis Expired</span>
                      </span>
                    ) : isRegular ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ok-fg">
                        <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Akun Reguler</span>
                      </span>
                    ) : isTrialActive ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-warn-fg">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Trial ({daysLeft} hari)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-danger-fg">
                        <span>Trial Habis</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted font-kasir-num">
                    <span>
                      Kode: <strong className="font-mono text-ink">{getKodeAkun(userItem.uid)}</strong>
                    </span>
                    <span>Daftar: {formatDateTimeId(userItem.createdAtMs)}</span>
                    {isDevSelf && (
                      <span className="font-semibold text-accent">
                        Di luar kategori berbayar
                      </span>
                    )}
                    {isBusiness && userItem.businessExpiresAtMs && (
                      <span>
                        Aktif s.d.:{' '}
                        <strong className="text-ink">
                          {formatDateTimeId(userItem.businessExpiresAtMs)}
                        </strong>
                      </span>
                    )}
                    {!isDevSelf && !isBusiness && !isRegular && (
                      <span>Batas Trial: {formatDateTimeId(userItem.trialEndsAtMs)}</span>
                    )}
                    {(isDevSelf || isBusiness) && (
                      <span className="inline-flex items-center gap-1 text-ink font-semibold">
                        <Users className="w-3 h-3 text-accent" aria-hidden="true" />
                        <span>
                          Staff {userItem.staffCount}/{MAX_BUSINESS_STAFF}
                        </span>
                      </span>
                    )}
                  </div>

                  {userItem.activationNote && (
                    <p className="text-xs text-ink/85 bg-surface-subtle rounded-lg px-2.5 py-1 inline-block border border-line">
                      Catatan: {userItem.activationNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setNoteTarget(userItem);
                      setNoteDraft(userItem.activationNote);
                    }}
                    className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-surface-subtle text-ink border border-line text-xs font-bold hover:border-ink/40 cursor-pointer disabled:opacity-50"
                  >
                    <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Catatan</span>
                  </button>

                  {!isDevSelf && (isRegular || isBusinessExpired) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleOpenDeviceModal(userItem)}
                      className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-surface-subtle text-ink border border-line text-xs font-bold hover:border-accent hover:text-accent cursor-pointer disabled:opacity-50"
                    >
                      <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Perangkat</span>
                    </button>
                  )}

                  {!isDevSelf && isBusiness && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setResetPinTarget(userItem);
                        setResetPinError(null);
                      }}
                      className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-surface-subtle text-ink border border-line text-xs font-bold hover:border-warn-line hover:text-warn-fg cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset PIN</span>
                    </button>
                  )}

                  {!isDevSelf && !isRegular && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSetRegular(userItem)}
                      className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-ok-bg text-ok-fg border border-ok-line text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Set Reguler</span>
                    </button>
                  )}

                  {!isDevSelf && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleActivateOrExtendBusiness(userItem)}
                      className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover cursor-pointer disabled:opacity-50"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isBusinessActive ? '+12 Bln Bisnis' : 'Aktifkan Bisnis'}</span>
                    </button>
                  )}

                  {!isDevSelf && (isRegular || isBusiness) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRevokeToTrial(userItem)}
                      className="min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-danger-bg text-danger-fg border border-danger-line text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cabut</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Activation Note Modal */}
      {noteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveNote}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-surface border border-line p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-ink">Catatan Aktivasi Pelanggan</h3>
                <p className="text-xs text-muted">{noteTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                aria-label="Tutup"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label htmlFor="admin-note-input" className="block text-xs font-bold text-ink mb-1">
                Catatan (internal admin, maks. 250 karakter)
              </label>
              <textarea
                id="admin-note-input"
                rows={3}
                maxLength={250}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Mis. Lunas transfer BCA 18 Des 2026 - WA dikonfirmasi"
                className="w-full rounded-xl bg-field border border-line px-3 py-2 text-sm text-ink focus:outline-2 focus:outline-accent resize-y"
              />
            </div>
            <div className="flex gap-2 pt-1 pb-safe">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                disabled={isSavingNote}
                className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingNote}
                className="flex-1 min-h-[44px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
              >
                {isSavingNote ? 'Menyimpan...' : 'Simpan Catatan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Regular Device Binding Modal */}
      {deviceTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-device-modal-title"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-surface border border-line p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 id="admin-device-modal-title" className="text-base font-bold text-ink">
                  Perangkat Aktif Akun Reguler
                </h3>
                <p className="text-xs text-muted truncate">{deviceTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeviceTarget(null);
                  setDeviceInfo(null);
                  setDeviceError(null);
                  setConfirmResetDevice(false);
                }}
                aria-label="Tutup"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isLoadingDevice ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted">
                <RefreshCw className="w-4 h-4 animate-spin text-accent" />
                <span>Memuat info perangkat...</span>
              </div>
            ) : deviceInfo && !deviceInfo.exists ? (
              <div className="rounded-xl bg-surface-subtle border border-line p-4 text-xs text-muted leading-relaxed">
                Akun ini belum terikat ke perangkat mana pun. Perangkat pertama yang login nanti akan otomatis terdaftar.
              </div>
            ) : deviceInfo ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-surface-subtle border border-line p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Perangkat terikat</span>
                    <span className="font-bold text-ink text-right">
                      {deviceInfo.activeDeviceLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Terdaftar sejak</span>
                    <span className="font-semibold text-ink font-kasir-num">
                      {deviceInfo.boundAtMs ? formatDateTimeId(deviceInfo.boundAtMs) : '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Pemindahan terakhir</span>
                    <span className="font-semibold text-ink font-kasir-num">
                      {deviceInfo.lastTransferAtMs
                        ? formatDateTimeId(deviceInfo.lastTransferAtMs)
                        : 'Belum pernah'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Total pindah perangkat</span>
                    <span className="font-semibold text-ink font-kasir-num">
                      {deviceInfo.transferCount} kali
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-line">
                    <span className="text-muted">Status kuota 30 hari</span>
                    <span
                      className={`font-bold text-right ${
                        deviceInfo.canTransfer ? 'text-ok-fg' : 'text-warn-fg'
                      }`}
                    >
                      {deviceInfo.canTransfer
                        ? 'Siap dipindahkan'
                        : `Tunggu s.d. ${
                            deviceInfo.nextTransferAtMs
                              ? formatDateTimeId(deviceInfo.nextTransferAtMs)
                              : '-'
                          } (${Math.max(
                            1,
                            Math.ceil(
                              ((deviceInfo.nextTransferAtMs ?? Date.now()) - Date.now()) /
                                (24 * 60 * 60 * 1000),
                            ),
                          )} hari)`}
                    </span>
                  </div>
                </div>

                {confirmResetDevice && (
                  <div className="rounded-xl bg-danger-bg border border-danger-line p-3 text-xs text-danger-fg leading-relaxed">
                    Yakin ingin mereset kunci perangkat ini? Masa tunggu 30 hari akan langsung terbuka dan perangkat pertama yang login berikutnya menjadi perangkat aktif baru. Data usaha lokal di perangkat lama tidak ikut terhapus.
                  </div>
                )}
              </div>
            ) : null}

            {deviceError && (
              <p role="alert" className="text-xs font-semibold text-danger-fg">
                {deviceError}
              </p>
            )}

            <div className="flex gap-2 pt-1 pb-safe">
              <button
                type="button"
                disabled={isResettingDevice}
                onClick={() => {
                  if (confirmResetDevice) {
                    setConfirmResetDevice(false);
                  } else {
                    setDeviceTarget(null);
                    setDeviceInfo(null);
                    setDeviceError(null);
                  }
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer disabled:opacity-50"
              >
                {confirmResetDevice ? 'Batal' : 'Tutup'}
              </button>
              {deviceInfo?.exists && !isLoadingDevice && (
                <button
                  type="button"
                  disabled={isResettingDevice}
                  onClick={() => {
                    if (!confirmResetDevice) {
                      setConfirmResetDevice(true);
                      return;
                    }
                    void handleResetDeviceBinding();
                  }}
                  className="flex-1 min-h-[44px] rounded-xl inline-flex items-center justify-center gap-1.5 bg-danger-bg text-danger-fg border border-danger-line text-xs sm:text-sm font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isResettingDevice
                      ? 'Mereset...'
                      : confirmResetDevice
                        ? 'Ya, Reset Sekarang'
                        : 'Reset Kunci'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Emergency Owner PIN Reset Modal (Akun Bisnis) */}
      {resetPinTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-reset-pin-title"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-surface border border-line p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 id="admin-reset-pin-title" className="text-base font-bold text-ink">
                  Reset Darurat PIN Owner
                </h3>
                <p className="text-xs text-muted truncate">{resetPinTarget.email}</p>
              </div>
              <button
                type="button"
                disabled={isResettingPin}
                onClick={() => {
                  setResetPinTarget(null);
                  setResetPinError(null);
                }}
                aria-label="Tutup"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-muted hover:text-ink cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-warn-bg border border-warn-line p-3.5 text-xs text-warn-fg leading-relaxed space-y-1.5">
              <p className="font-bold">Pastikan identitas pemilik toko sudah diverifikasi.</p>
              <p>
                Tindakan ini akan mengosongkan PIN Owner dan Kode Pemulihan lama untuk akun ini (admin tetap tidak dapat melihat PIN asli). Saat pemilik toko membuka aplikasi dalam kondisi online, form pembuatan PIN 6 digit baru akan muncul otomatis.
              </p>
            </div>

            {resetPinError && (
              <p role="alert" className="text-xs font-semibold text-danger-fg">
                {resetPinError}
              </p>
            )}

            <div className="flex gap-2 pt-1 pb-safe">
              <button
                type="button"
                disabled={isResettingPin}
                onClick={() => {
                  setResetPinTarget(null);
                  setResetPinError(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isResettingPin}
                onClick={() => void handleConfirmResetOwnerPin()}
                className="flex-1 min-h-[44px] rounded-xl inline-flex items-center justify-center gap-1.5 bg-danger-bg text-danger-fg border border-danger-line text-xs sm:text-sm font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isResettingPin ? 'Mereset...' : 'Ya, Reset PIN'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
