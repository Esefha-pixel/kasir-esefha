import {
  ArrowLeft,
  CheckCircle,
  Clock,
  KeyRound,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType, signInWithGoogle} from '../firebase';
import {formatDateTimeId} from '../utils/format';

export const ADMIN_EMAIL = 'ringgozsfh@gmail.com';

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
}

export const AdminPage: React.FC<AdminPageProps> = ({onBack}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [users, setUsers] = useState<AdminUserData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{type: 'ok' | 'error'; text: string} | null>(
    null,
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isAuthorizedAdmin =
    Boolean(currentUser?.email) && currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const handleLoginAdmin = async () => {
    setIsLoggingIn(true);
    setStatusNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal login Google.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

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
            : (d.trial_ends_at?.toMillis ? d.trial_ends_at.toMillis() - 14 * 86400000 : createdMs);
        const trialEndsMs = trialStartedMs + 14 * 24 * 60 * 60 * 1000;

        return {
          uid: docSnap.id,
          email: typeof d.email === 'string' ? d.email : '-',
          displayName: typeof d.displayName === 'string' && d.displayName.trim() ? d.displayName : 'Tanpa Nama',
          createdAtMs: createdMs,
          trialStartedAtMs: trialStartedMs,
          trialEndsAtMs: trialEndsMs,
          isLifetimeLicensed: Boolean(d.is_lifetime_licensed),
        };
      });

      // Sort by newest registered first
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setUsers(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.';
      setStatusNotice({type: 'error', text: msg});
      if (err && typeof err === 'object' && 'code' in err && (err as {code?: string}).code === 'permission-denied') {
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    } finally {
      setIsLoading(false);
    }
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    void loadAllUsers();
  }, [loadAllUsers]);

  const handleToggleLifetime = async (targetUid: string, nextStatus: boolean, userEmail: string) => {
    if (updatingUid) return;
    setUpdatingUid(targetUid);
    setStatusNotice(null);

    try {
      await updateDoc(doc(db, 'users', targetUid), {
        is_lifetime_licensed: nextStatus,
        updatedAt: serverTimestamp(),
      });

      setUsers((prev) =>
        prev.map((u) => (u.uid === targetUid ? {...u, isLifetimeLicensed: nextStatus} : u)),
      );

      setStatusNotice({
        type: 'ok',
        text: nextStatus
          ? `Lisensi Lifetime berhasil diaktifkan untuk ${userEmail}.`
          : `Lisensi Lifetime berhasil dicabut untuk ${userEmail}.`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memperbarui status lisensi di Firebase Firestore.',
      });
    } finally {
      setUpdatingUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q),
    );
  }, [users, searchQuery]);

  if (!authReady) {
    return (
      <div className="font-kasir min-h-[70dvh] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <RefreshCw className="w-6 h-6 animate-spin text-accent" />
          <p className="text-sm font-semibold text-muted">Memeriksa hak akses admin...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="font-kasir min-h-[70dvh] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-surface border border-line p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto bg-surface-subtle text-ink flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-ink">Login Admin Diperlukan</h1>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Halaman ini dikhususkan untuk akun <strong className="text-ink">{ADMIN_EMAIL}</strong>. Silakan masuk dengan akun Google admin Anda.
            </p>
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleLoginAdmin}
              disabled={isLoggingIn}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-accent text-accent-fg text-xs sm:text-sm font-bold hover:bg-accent-hover cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoggingIn ? 'Menghubungkan...' : 'Masuk dengan Google (Admin)'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line text-xs sm:text-sm font-bold hover:border-ink/50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Aplikasi Utama</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="font-kasir min-h-[70dvh] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-surface border border-danger-line p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto bg-danger-bg text-danger-fg flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-ink">Akses Ditolak</h1>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Anda sedang masuk sebagai <strong className="text-ink">{currentUser.email || 'user biasa'}</strong>. Halaman ini hanya dapat diakses oleh administrator (<strong className="text-ink">{ADMIN_EMAIL}</strong>).
            </p>
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleLoginAdmin}
              disabled={isLoggingIn}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line text-xs sm:text-sm font-bold hover:border-ink/50 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoggingIn ? 'Menghubungkan...' : 'Ganti Akun ke Admin'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-surface-subtle text-ink border border-line text-xs sm:text-sm font-bold hover:border-ink/50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Aplikasi Utama</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-kasir space-y-4 max-w-5xl mx-auto px-3 sm:px-4 py-4 pb-20">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke kasir"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-muted hover:text-ink cursor-pointer border border-line bg-surface"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-ink truncate flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
              <span>Dashboard Admin Lisensi</span>
            </h1>
            <p className="text-xs text-muted">Admin: {currentUser?.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAllUsers()}
          disabled={isLoading}
          aria-label="Muat ulang data pengguna"
          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-surface text-ink border border-line text-xs font-semibold hover:border-ink/50 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Segarkan</span>
        </button>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`px-3.5 py-2.5 text-xs sm:text-sm font-medium border flex items-center justify-between gap-2 ${
            statusNotice.type === 'ok'
              ? 'bg-ok-bg text-ok-fg border-ok-line'
              : 'bg-danger-bg text-danger-fg border-danger-line'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari user berdasarkan email atau nama..."
            className="w-full min-h-[44px] bg-surface border border-line pl-9 pr-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-ink"
          />
        </div>
        <p className="text-xs text-muted shrink-0 text-right font-kasir-num">
          Total: {filteredUsers.length} dari {users.length} user
        </p>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-muted">Memuat data pengguna dari Firestore...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="py-14 text-center bg-surface border border-line text-muted text-sm space-y-1">
          <p className="font-bold text-ink">Tidak ada pengguna ditemukan</p>
          <p className="text-xs">Belum ada akun yang terdaftar atau hasil pencarian tidak cocok.</p>
        </div>
      ) : (
        <div className="bg-surface border border-line divide-y divide-line overflow-hidden">
          {filteredUsers.map((userItem) => {
            const now = Date.now();
            const isLifetime = userItem.isLifetimeLicensed;
            const isTrialActive = !isLifetime && userItem.trialEndsAtMs > now;
            const daysLeft = isTrialActive
              ? Math.ceil((userItem.trialEndsAtMs - now) / (1000 * 60 * 60 * 24))
              : 0;

            const isBusy = updatingUid === userItem.uid;

            return (
              <div
                key={userItem.uid}
                className="p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink truncate">{userItem.displayName}</p>
                    <span className="text-xs text-muted truncate">({userItem.email})</span>

                    {isLifetime ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 bg-ok-bg text-ok-fg border border-ok-line">
                        <CheckCircle className="w-3 h-3" />
                        <span>Lifetime</span>
                      </span>
                    ) : isTrialActive ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 bg-accent-soft text-accent-soft-fg border border-accent">
                        <Clock className="w-3 h-3" />
                        <span>Trial ({daysLeft} hari)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 bg-danger-bg text-danger-fg border border-danger-line">
                        <span>Trial Habis</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted font-kasir-num">
                    <span>Terdaftar: {formatDateTimeId(userItem.createdAtMs)}</span>
                    {!isLifetime && userItem.trialEndsAtMs > 0 && (
                      <span>Batas Trial: {formatDateTimeId(userItem.trialEndsAtMs)}</span>
                    )}
                    <span className="text-[10px] opacity-70 font-mono">UID: {userItem.uid.slice(0, 10)}...</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pt-1 md:pt-0">
                  {isLifetime ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleLifetime(userItem.uid, false, userItem.email)}
                      className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 bg-danger-bg text-danger-fg border border-danger-line text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Memproses...' : 'Cabut Lifetime'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleLifetime(userItem.uid, true, userItem.email)}
                      className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Memproses...' : 'Aktifkan Lifetime'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
