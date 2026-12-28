import {
  Check,
  ImagePlus,
  MapPin,
  MessageCircle,
  Move,
  Package,
  Plus,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {
  BUSINESS_TYPE_LABELS,
  BUSINESS_TYPE_OPTIONS,
  type BusinessType,
  normalizeBusinessType,
} from '../config/jenisUsaha';
import {type StoreSettings} from '../db/indexedDb';
import {THEMES, type ThemeId} from '../themes';
import {readLogoFileAsDataUrl} from '../utils/image';
import {BrandLogo} from './BrandLogo';
import {LogoCropModal} from './LogoCropModal';
import {FocusedStageDialog} from './SurfaceLayer';

interface OnboardingModalProps {
  settings: StoreSettings;
  isFreeTier?: boolean;
  onSaveProfile: (profile: {
    namaUsaha: string;
    logoDataUrl: string | null;
    alamat: string;
    whatsapp: string;
    jenisUsaha: BusinessType;
  }) => Promise<void>;
  onSelectTheme: (themeId: ThemeId) => Promise<void>;
  onSkip: () => void;
  onAddFirstProduct: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  settings,
  isFreeTier = false,
  onSaveProfile,
  onSelectTheme,
  onSkip,
  onAddFirstProduct,
}) => {
  const [step, setStep] = useState<'profil' | 'ajakan'>('profil');
  const [namaUsaha, setNamaUsaha] = useState(
    settings.namaUsaha === 'Kasir Esefha' || settings.namaUsaha === 'MejaNota'
      ? ''
      : settings.namaUsaha,
  );
  const [jenisUsaha, setJenisUsaha] = useState<BusinessType>(
    normalizeBusinessType(settings.jenisUsaha),
  );
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp || '');
  const [alamat, setAlamat] = useState(settings.alamat || '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(settings.logoDataUrl);
  const [pendingLogoSrc, setPendingLogoSrc] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLogoError(null);
    try {
      const dataUrl = await readLogoFileAsDataUrl(file);
      setPendingLogoSrc(dataUrl);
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
        namaUsaha: namaUsaha.trim() || 'MejaNota',
        logoDataUrl,
        alamat: alamat.trim(),
        whatsapp: whatsapp.trim(),
        jenisUsaha,
      });
      setStep('ajakan');
    } catch {
      setLogoError('Gagal menyimpan profil usaha. Anda bisa melanjutkannya nanti di Pengaturan.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <FocusedStageDialog
      isOpen={true}
      onClose={onSkip}
      busy={isSaving}
      zIndexClass="z-50"
      maxWidthClass="sm:max-w-xl"
      labelledBy="onboarding-title"
    >
      <div className="w-full ui-stack">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <BrandLogo
              alt="Logo MejaNota"
              className="h-7 w-auto object-contain mb-1.5"
            />
            <h2 id="onboarding-title" className="text-lg font-bold tracking-tight text-ink">
              {step === 'profil' ? 'Selamat Datang di MejaNota' : 'Siap Mulai Berjualan'}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {step === 'profil'
                ? 'Langkah 1 dari 2 · Lengkapi profil singkat usaha Anda'
                : 'Langkah 2 dari 2 · Tambah produk atau langsung ke Kasir'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={isSaving}
            aria-label="Lewati pengaturan awal"
            className="min-h-[44px] px-3 rounded-xl bg-surface border border-line inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink hover:border-ink/40 cursor-pointer shrink-0"
          >
            <span>Lewati</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_3px_rgba(23,43,77,0.04)] overflow-hidden">
          {step === 'profil' ? (
            <form onSubmit={handleNextStep} className="p-5 space-y-4">
              {/* Nama Usaha */}
              <div>
                <label htmlFor="onb-nama-usaha" className="block text-sm font-semibold text-ink mb-1.5">
                  Nama Usaha <span className="font-normal text-muted">(opsional)</span>
                </label>
                <input
                  id="onb-nama-usaha"
                  type="text"
                  value={namaUsaha}
                  onChange={(e) => setNamaUsaha(e.target.value)}
                  placeholder="Contoh: Warung Mba Sari / Bengkel Jaya"
                  maxLength={80}
                  autoFocus
                  className="w-full min-h-[44px] rounded-xl bg-field border border-line px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent"
                />
              </div>

              {/* Jenis Usaha */}
              <div>
                <span className="block text-sm font-semibold text-ink mb-1.5">
                  Jenis Usaha
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Pilih jenis usaha">
                  {BUSINESS_TYPE_OPTIONS.map((opt) => {
                    const isSelected = jenisUsaha === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setJenisUsaha(opt.id)}
                        className={`min-h-[44px] rounded-xl px-3 py-2.5 text-left border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                          isSelected
                            ? 'bg-accent-soft/60 border-accent text-ink'
                            : 'bg-surface-subtle border-line text-ink hover:border-ink/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-xs leading-snug ${isSelected ? 'font-bold text-accent-soft-fg' : 'font-semibold text-ink'}`}>
                            {opt.label}
                          </p>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border shrink-0 mt-0.5 flex items-center justify-center ${
                            isSelected ? 'bg-accent border-accent' : 'bg-surface border-line'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
                  Membantu kami menyiapkan fitur yang paling pas untuk jenis usaha Anda (bisa diubah kapan saja di Pengaturan).
                </p>
              </div>

              {/* WhatsApp Toko */}
              <div>
                <label htmlFor="onb-whatsapp" className="block text-sm font-semibold text-ink mb-1.5">
                  Nomor WhatsApp Toko <span className="font-normal text-muted">(opsional)</span>
                </label>
                <div className="relative">
                  <MessageCircle
                    className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="onb-whatsapp"
                    type="tel"
                    inputMode="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    maxLength={30}
                    className="w-full min-h-[44px] rounded-xl bg-field border border-line pl-10 pr-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent font-kasir-num"
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  Tercetak di struk dan nota WhatsApp pelanggan.
                </p>
              </div>

              {/* Alamat Toko */}
              <div>
                <label htmlFor="onb-alamat" className="block text-sm font-semibold text-ink mb-1.5">
                  Alamat Singkat Toko <span className="font-normal text-muted">(opsional)</span>
                </label>
                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-muted absolute left-3.5 top-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <textarea
                    id="onb-alamat"
                    rows={2}
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    placeholder="Contoh: Jl. Merdeka No. 12, Bandung"
                    maxLength={240}
                    className="w-full rounded-xl bg-field border border-line pl-10 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-2 focus:outline-accent resize-none"
                  />
                </div>
              </div>

              {/* Logo Usaha */}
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
                      <>
                        <button
                          type="button"
                          onClick={() => setPendingLogoSrc(logoDataUrl)}
                          className="min-h-[42px] rounded-xl inline-flex items-center gap-1 bg-surface-subtle border border-line text-ink px-3 py-2 text-xs font-semibold hover:border-accent/50 cursor-pointer"
                        >
                          <Move className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Atur</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLogoDataUrl(null)}
                          className="min-h-[42px] rounded-xl inline-flex items-center gap-1 bg-danger-bg border border-danger-line text-danger-fg px-3 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {isFreeTier && (
                  <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
                    Catatan: pada Akun Gratis, struk tetap menampilkan watermark &ldquo;Dicetak dengan MejaNota&rdquo;. Upgrade ke Akun Reguler/Bisnis untuk menghapus watermark dan menampilkan logo sendiri di struk.
                  </p>
                )}
                {logoError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-danger-fg">
                    {logoError}
                  </p>
                )}
              </div>

              {/* Warna Tema */}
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
                    alt={namaUsaha.trim() || 'MejaNota'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1.5"
                  />
                ) : (
                  <Package className="w-7 h-7 text-accent" aria-hidden="true" />
                )}
              </div>

              <div className="space-y-1.5 max-w-sm mx-auto">
                <h3 className="text-base font-bold text-ink">
                  {namaUsaha.trim() ? `${namaUsaha.trim()} Siap Digunakan` : 'Usaha Anda Siap Digunakan'}
                </h3>
                <p className="text-xs text-muted">
                  Kategori: <strong className="text-ink">{BUSINESS_TYPE_LABELS[jenisUsaha]}</strong>
                </p>
                <p className="text-sm leading-relaxed text-muted pt-1">
                  Tambahkan barang dagangan atau jasa pertama Anda agar langsung siap dipilih di menu Kasir. Semua data profil dapat diubah kapan saja di Pengaturan.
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
                  Masuk ke Kasir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LogoCropModal
        isOpen={Boolean(pendingLogoSrc)}
        imageSrc={pendingLogoSrc}
        onCancel={() => setPendingLogoSrc(null)}
        onConfirm={(croppedDataUrl) => {
          setLogoDataUrl(croppedDataUrl);
          setPendingLogoSrc(null);
        }}
      />
    </FocusedStageDialog>
  );
};
