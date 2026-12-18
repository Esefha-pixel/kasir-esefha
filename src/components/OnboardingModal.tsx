import {Check, ImagePlus, Package, Plus, Store, Trash2, X} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {type StoreSettings} from '../db/indexedDb';
import {THEMES, type ThemeId} from '../themes';
import {resizeLogoFile} from '../utils/image';

interface OnboardingModalProps {
  settings: StoreSettings;
  onSaveProfile: (profile: {
    namaUsaha: string;
    logoDataUrl: string | null;
    alamat: string;
    whatsapp: string;
  }) => Promise<void>;
  onSelectTheme: (themeId: ThemeId) => Promise<void>;
  onSkip: () => void;
  onAddFirstProduct: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  settings,
  onSaveProfile,
  onSelectTheme,
  onSkip,
  onAddFirstProduct,
}) => {
  const [step, setStep] = useState<'profil' | 'ajakan'>('profil');
  const [namaUsaha, setNamaUsaha] = useState(
    settings.namaUsaha === 'Kasir Esefha' ? '' : settings.namaUsaha,
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(settings.logoDataUrl);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLogoError(null);
    try {
      const resized = await resizeLogoFile(file);
      setLogoDataUrl(resized);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memuat gambar logo.');
    }
  };

  const handleNextStep = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setLogoError(null);
    try {
      await onSaveProfile({
        namaUsaha: namaUsaha.trim() || 'Kasir Esefha',
        logoDataUrl,
        alamat: settings.alamat,
        whatsapp: settings.whatsapp,
      });
      setStep('ajakan');
    } catch {
      setLogoError('Gagal menyimpan profil usaha. Anda bisa melanjutkannya nanti di Pengaturan.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="font-kasir fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border border-line text-ink shadow-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <img
              src="/logo-kasir-esefha.png"
              alt="Logo Kasir Esefha"
              width={855}
              height={335}
              referrerPolicy="no-referrer"
              className="h-7 w-auto object-contain mb-1.5"
            />
            <h2 id="onboarding-title" className="text-base font-bold text-ink">
              {step === 'profil' ? 'Selamat Datang di Kasir Esefha' : 'Siap Mulai Berjualan'}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {step === 'profil'
                ? 'Langkah 1 dari 2 · Bisa diisi singkat atau dilewati'
                : 'Langkah 2 dari 2 · Tambah produk atau jasa pertama'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={isSaving}
            aria-label="Lewati pengaturan awal"
            className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink cursor-pointer shrink-0"
          >
            <span>Lewati</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'profil' ? (
          <form onSubmit={handleNextStep} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div>
              <label htmlFor="onb-nama-usaha" className="block text-sm font-semibold text-ink mb-1.5">
                Nama Usaha <span className="font-normal text-muted">(opsional)</span>
              </label>
              <input
                id="onb-nama-usaha"
                type="text"
                value={namaUsaha}
                onChange={(e) => setNamaUsaha(e.target.value)}
                placeholder="Contoh: Warung Mba Sari / Kopi Senja"
                maxLength={80}
                autoFocus
                className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-ink mb-1.5">
                Logo Usaha <span className="font-normal text-muted">(opsional)</span>
              </span>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle border border-line flex items-center justify-center overflow-hidden shrink-0">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt="Preview logo usaha"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <Store className="w-6 h-6 text-accent" aria-hidden="true" />
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoSelected}
                  className="sr-only"
                  aria-label="Pilih logo usaha"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] rounded-xl inline-flex items-center gap-1.5 bg-surface-subtle border border-line text-ink px-3.5 py-2 text-xs sm:text-sm font-semibold hover:border-accent/50 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{logoDataUrl ? 'Ganti Logo' : 'Pilih Logo'}</span>
                  </button>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl(null)}
                      className="min-h-[42px] rounded-xl inline-flex items-center gap-1 bg-danger-bg border border-danger-line text-danger-fg px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
              {logoError && (
                <p role="alert" className="mt-2 text-xs font-medium text-danger-fg">
                  {logoError}
                </p>
              )}
            </div>

            <div>
              <span className="block text-sm font-semibold text-ink mb-2">Warna Tema</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {THEMES.map((theme) => {
                  const isSelected = settings.themeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => void onSelectTheme(theme.id)}
                      aria-pressed={isSelected}
                      className={`min-h-[44px] rounded-xl flex items-center gap-2 px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-accent-soft border-accent text-accent-soft-fg font-bold'
                          : 'bg-surface-subtle border-line text-ink hover:border-ink/40 font-medium'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center ${theme.swatchClass}`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                      </span>
                      <span className="text-xs leading-tight truncate">{theme.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 pb-safe flex items-center gap-2.5">
              <button
                type="button"
                onClick={onSkip}
                disabled={isSaving}
                className="flex-1 min-h-[46px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold hover:border-ink/50 cursor-pointer"
              >
                Lewati
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 min-h-[46px] rounded-xl bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? 'Menyimpan...' : 'Lanjut'}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 sm:p-6 space-y-5 text-center">
            <div className="w-16 h-16 mx-auto rounded-xl bg-surface-subtle border border-line flex items-center justify-center overflow-hidden">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt={namaUsaha.trim() || 'Kasir Esefha'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <Package className="w-7 h-7 text-accent" aria-hidden="true" />
              )}
            </div>

            <div className="space-y-1.5 max-w-sm mx-auto">
              <h3 className="text-base font-bold text-ink">
                Tambahkan Produk atau Jasa Pertama
              </h3>
              <p className="text-sm leading-relaxed text-muted">
                Masukkan barang dagangan atau layanan usaha Anda agar langsung siap dipilih di menu
                Kasir. Anda bisa mengubah nama, logo, atau tema kapan saja di Pengaturan.
              </p>
            </div>

            <div className="pt-1 pb-safe space-y-2.5">
              <button
                type="button"
                onClick={onAddFirstProduct}
                className="w-full min-h-[48px] rounded-xl inline-flex items-center justify-center gap-2 bg-accent text-accent-fg text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tambah Produk Pertama</span>
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="w-full min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold hover:border-ink/50 cursor-pointer"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
