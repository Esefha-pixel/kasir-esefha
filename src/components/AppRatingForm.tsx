import {CheckCircle2, ExternalLink, MessageCircle, RefreshCw, Star} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  type AccountTier,
  buildWhatsAppSupportUrl,
} from '../config/lisensi';
import {getUserFriendlyErrorMessage} from '../firebase';
import {
  APP_RATING_MAX_COMMENT_LENGTH,
  getAppVersionLabel,
  loadMyAppRating,
  submitAppRating,
} from '../utils/appRatings';

export interface AppRatingFormProps {
  userUid: string;
  namaUsaha: string;
  tier: AccountTier;
  paketLabel: string;
  isOnline: boolean;
  lastSyncLabel?: string;
  hideHeader?: boolean;
  onSubmitted?: (rating: number) => void;
  onClose?: () => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

const STAR_LABELS: Record<number, string> = {
  1: '1 dari 5 bintang - Kurang puas',
  2: '2 dari 5 bintang - Perlu perbaikan',
  3: '3 dari 5 bintang - Cukup',
  4: '4 dari 5 bintang - Puas',
  5: '5 dari 5 bintang - Sangat puas',
};

export const AppRatingForm: React.FC<AppRatingFormProps> = ({
  userUid,
  namaUsaha,
  tier,
  paketLabel,
  isOnline,
  lastSyncLabel,
  hideHeader = false,
  onSubmitted,
  onClose,
}) => {
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [hasExistingRating, setHasExistingRating] = useState(false);
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedRating, setSubmittedRating] = useState<number | null>(null);
  const [submittedComment, setSubmittedComment] = useState('');

  useEffect(() => {
    let active = true;
    if (!userUid || !isOnline) return;

    setIsLoadingExisting(true);
    void loadMyAppRating(userUid)
      .then((existing) => {
        if (!active || !existing) return;
        setHasExistingRating(true);
        setSelectedRating((prev) => (prev === 0 ? existing.rating : prev));
        setComment((prev) => (prev === '' ? existing.comment : prev));
      })
      .catch(() => {
        // Jika gagal memuat nilai sebelumnya (misal koneksi lambat), form tetap bisa dipakai.
      })
      .finally(() => {
        if (active) setIsLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [isOnline, userUid]);

  const activeStarValue = hoveredRating || selectedRating;

  const waSupportUrl = useMemo(() => {
    const trimmedComment = submittedComment.trim();
    const detailText = trimmedComment
      ? `Penilaian ${submittedRating ?? selectedRating}/5 bintang: ${trimmedComment}`
      : `Saya memberi penilaian ${submittedRating ?? selectedRating}/5 bintang dan ingin menceritakan kendala yang dialami.`;
    return buildWhatsAppSupportUrl('kendala', {
      namaUsaha,
      uid: userUid,
      paketLabel,
      peran: 'Owner',
      isOnline,
      lastSyncLabel,
      appVersion: getAppVersionLabel(),
      detail: detailText,
    });
  }, [isOnline, lastSyncLabel, namaUsaha, paketLabel, selectedRating, submittedComment, submittedRating, userUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    if (!isOnline) {
      setErrorMessage(
        'Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk mengirim penilaian.',
      );
      return;
    }
    if (selectedRating < 1 || selectedRating > 5) {
      setErrorMessage('Pilih 1 sampai 5 bintang terlebih dahulu sebelum mengirim.');
      return;
    }

    setIsSubmitting(true);
    try {
      const saved = await submitAppRating({
        ownerId: userUid,
        namaUsaha,
        tier,
        rating: selectedRating,
        comment,
      });
      setHasExistingRating(true);
      setSubmittedRating(saved.rating);
      setSubmittedComment(saved.comment);
      onSubmitted?.(saved.rating);
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(
        err,
        'Gagal mengirim penilaian. Periksa koneksi internet lalu coba lagi.',
      );
      setErrorMessage(msg || 'Gagal mengirim penilaian. Periksa koneksi internet lalu coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRating !== null) {
    const isHighRating = submittedRating >= 4;
    return (
      <div className="space-y-4">
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 space-y-2.5 ${
            isHighRating
              ? 'bg-ok-bg/60 border-ok-line text-ok-fg'
              : 'bg-surface-subtle border-line text-ink'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className={`w-5 h-5 shrink-0 mt-0.5 ${isHighRating ? 'text-ok-fg' : 'text-accent'}`}
              aria-hidden="true"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-0.5" aria-label={`Nilai ${submittedRating} dari 5 bintang`}>
                {STAR_VALUES.map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= submittedRating
                        ? 'fill-warn-fg text-warn-fg'
                        : 'text-muted/40'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <p className="text-sm font-medium leading-relaxed text-ink">
                {isHighRating
                  ? 'Terima kasih atas penilaian Anda. Dukungan dan masukan Anda sangat berarti bagi pengembangan MejaNota.'
                  : 'Terima kasih atas masukan jujurnya. Maaf jika masih ada yang kurang nyaman. Jika berkenan, ceritakan kendalanya ke WhatsApp Admin agar bisa kami bantu lebih cepat.'}
              </p>
            </div>
          </div>
        </div>

        {!isHighRating && (
          <a
            href={waSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-xl bg-ok-bg border border-ok-line text-ok-fg hover:bg-ok-fg hover:text-surface transition-colors px-4 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Hubungi WhatsApp Admin</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
          </a>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubmittedRating(null)}
            className="flex-1 min-h-[42px] rounded-xl bg-surface border border-line text-xs sm:text-sm font-semibold text-ink hover:border-ink/40 transition-colors cursor-pointer"
          >
            Ubah Penilaian
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[42px] rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Selesai
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {!hideHeader && (
        <div className="flex items-start gap-3">
          <span
            className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Star className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-ink">Penilaian Aplikasi</h3>
            <p className="text-xs text-muted leading-relaxed">
              Pilih 1 sampai 5 bintang sesuai pengalaman Anda menggunakan MejaNota.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div
          role="radiogroup"
          aria-label="Pilih nilai bintang"
          className="flex items-center justify-center gap-2 py-2 rounded-xl bg-surface-subtle border border-line"
          onMouseLeave={() => setHoveredRating(0)}
        >
          {STAR_VALUES.map((star) => {
            const isActive = star <= activeStarValue;
            const isChecked = star === selectedRating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={isChecked}
                aria-label={STAR_LABELS[star]}
                onMouseEnter={() => setHoveredRating(star)}
                onClick={() => {
                  setSelectedRating(star);
                  setErrorMessage(null);
                }}
                disabled={isSubmitting}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
              >
                <Star
                  className={`w-7 h-7 transition-colors ${
                    isActive
                      ? 'fill-warn-fg text-warn-fg'
                      : 'text-muted/45'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted px-0.5 min-h-[16px]">
          <span>
            {selectedRating > 0
              ? STAR_LABELS[selectedRating]
              : hasExistingRating
                ? 'Nilai sebelumnya dimuat.'
                : 'Belum ada bintang dipilih'}
          </span>
          {isLoadingExisting && (
            <span className="inline-flex items-center gap-1">
              <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
              <span>Memuat...</span>
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`app-rating-comment-${hideHeader ? 'dialog' : 'help'}`} className="block text-xs font-semibold text-ink">
            Komentar atau saran (opsional)
          </label>
          <span className="text-[11px] text-muted font-kasir-num">
            {comment.length}/{APP_RATING_MAX_COMMENT_LENGTH}
          </span>
        </div>
        <textarea
          id={`app-rating-comment-${hideHeader ? 'dialog' : 'help'}`}
          rows={3}
          maxLength={APP_RATING_MAX_COMMENT_LENGTH}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          disabled={isSubmitting}
          placeholder="Contoh: Kasir cepat dan mudah dipakai. Saran: tambah pengaturan ukuran cetak label."
          className="w-full rounded-xl bg-field border border-line px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent resize-none disabled:opacity-60"
        />
        <p className="text-[11px] text-muted leading-relaxed">
          Penilaian ini hanya terlihat oleh pengembang untuk bahan perbaikan. Tidak ada data rahasia, PIN, atau kata sandi yang dikirim.
        </p>
      </div>

      {!isOnline && (
        <p className="rounded-xl bg-warn-bg text-warn-fg px-3 py-2 text-xs font-medium">
          Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk mengirim penilaian.
        </p>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl bg-danger-bg border border-danger-line text-danger-fg px-3 py-2 text-xs font-medium"
        >
          {errorMessage}
        </p>
      )}

      <div className="flex items-center gap-2">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[46px] px-4 rounded-xl bg-surface-subtle border border-line text-sm font-semibold text-ink hover:border-ink/40 transition-colors cursor-pointer disabled:opacity-50"
          >
            Nanti
          </button>
        )}
        <button
          type="submit"
          disabled={!isOnline || isSubmitting || selectedRating < 1}
          className="flex-1 min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting && <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>
            {isSubmitting
              ? 'Mengirim...'
              : hasExistingRating
                ? 'Perbarui Penilaian'
                : 'Kirim Penilaian'}
          </span>
        </button>
      </div>
    </form>
  );
};
