import {ArrowLeft} from 'lucide-react';
import React, {useState} from 'react';
import {EsefhaIcon} from './EsefhaIcon';
import {
  ESEFHA_ICON_COLORS,
  ESEFHA_NAV_ICON_LIST,
  type EsefhaIconName,
} from './EsefhaIconRegistry';

interface EsefhaIconPreviewProps {
  onBack?: () => void;
}

const PREVIEW_SIZES = [16, 20, 24] as const;

const PALETTE_SWATCHES = [
  {name: 'Primary', hex: ESEFHA_ICON_COLORS.primary, role: 'Ikon aktif & fokus'},
  {name: 'Secondary', hex: ESEFHA_ICON_COLORS.secondary, role: 'Aksen kedalaman fintech'},
  {name: 'Inactive', hex: ESEFHA_ICON_COLORS.inactive, role: 'Keadaan nonaktif'},
  {name: 'Success', hex: ESEFHA_ICON_COLORS.success, role: 'Status berhasil / aktif'},
] as const;

export const EsefhaIconPreview: React.FC<EsefhaIconPreviewProps> = ({onBack}) => {
  const [simulatedActiveTab, setSimulatedActiveTab] = useState<EsefhaIconName>('kasir');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 pb-1">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Pengaturan"
            className="min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink">Esefha Icon System</h2>
          <p className="text-xs text-muted">
            Pratinjau lima ikon navigasi utama · viewBox 24×24 · ukuran 16px, 20px, dan 24px.
          </p>
        </div>
      </div>

      {/* Palet Resmi Esefha Icon System */}
      <section className="bg-surface border border-line rounded-3xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-ink">Palet Warna Resmi</h3>
          <p className="mt-0.5 text-xs text-muted">
            Identitas visual modern fintech untuk state aktif, aksen sekunder, nonaktif, dan sukses.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PALETTE_SWATCHES.map((swatch) => (
            <div
              key={swatch.name}
              className="flex items-center gap-3 border border-line bg-surface-subtle rounded-2xl p-3"
            >
              <span
                className="w-8 h-8 rounded-xl shrink-0 border border-black/10"
                style={{backgroundColor: swatch.hex}}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">{swatch.name}</p>
                <p className="font-mono text-[11px] text-muted">{swatch.hex}</p>
                <p className="text-[11px] text-muted truncate">{swatch.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Perbandingan Latar Putih & Latar Gelap (Active & Inactive di 16px, 20px, 24px) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {(
          [
            {
              key: 'light',
              title: 'Latar Putih',
              subtitle: 'Kontras siang hari (#FFFFFF)',
              panelClass: 'bg-white text-slate-900 border-slate-200',
              subPanelClass: 'bg-slate-50 border-slate-200',
              labelClass: 'text-slate-900',
              mutedClass: 'text-slate-500',
              dividerClass: 'border-slate-200',
              navBgClass: 'bg-slate-50 border-slate-200',
              activeLabelColor: ESEFHA_ICON_COLORS.primary,
            },
            {
              key: 'dark',
              title: 'Latar Gelap',
              subtitle: 'Kontras malam / layar redup (#0B1120)',
              panelClass: 'bg-[#0B1120] text-slate-100 border-slate-800',
              subPanelClass: 'bg-[#131E33] border-slate-800',
              labelClass: 'text-slate-100',
              mutedClass: 'text-slate-400',
              dividerClass: 'border-slate-800',
              navBgClass: 'bg-[#111C30] border-slate-800',
              activeLabelColor: ESEFHA_ICON_COLORS.secondary,
            },
          ] as const
        ).map((surface) => (
          <section
            key={surface.key}
            className={`rounded-3xl border p-5 space-y-5 ${surface.panelClass}`}
          >
            <div className={`pb-3 border-b ${surface.dividerClass}`}>
              <h3 className={`text-sm font-bold uppercase tracking-wide ${surface.labelClass}`}>
                {surface.title}
              </h3>
              <p className={`mt-0.5 text-xs ${surface.mutedClass}`}>{surface.subtitle}</p>
            </div>

            <div className="space-y-3">
              {ESEFHA_NAV_ICON_LIST.map((iconDef) => (
                <div
                  key={iconDef.name}
                  className={`rounded-2xl border p-3.5 space-y-3 ${surface.subPanelClass}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`text-sm font-bold ${surface.labelClass}`}>{iconDef.label}</p>
                    <p className={`font-mono text-[11px] ${surface.mutedClass}`}>{iconDef.name}</p>
                  </div>
                  <p className={`text-xs leading-relaxed ${surface.mutedClass}`}>
                    {iconDef.concept}
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {/* Keadaan Nonaktif */}
                    <div className={`rounded-xl border p-2.5 space-y-2 ${surface.panelClass}`}>
                      <p className={`text-[11px] font-semibold ${surface.mutedClass}`}>Nonaktif</p>
                      <div className="flex items-end justify-between gap-2">
                        {PREVIEW_SIZES.map((px) => (
                          <div key={px} className="flex flex-col items-center gap-1">
                            <EsefhaIcon
                              name={iconDef.name}
                              variant="inactive"
                              size={px}
                              color={ESEFHA_ICON_COLORS.inactive}
                              aria-label={`${iconDef.label} nonaktif ${px}px`}
                            />
                            <span className={`font-mono text-[10px] ${surface.mutedClass}`}>
                              {px}px
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Keadaan Aktif */}
                    <div className={`rounded-xl border p-2.5 space-y-2 ${surface.panelClass}`}>
                      <p className="text-[11px] font-semibold" style={{color: surface.activeLabelColor}}>
                        Aktif
                      </p>
                      <div className="flex items-end justify-between gap-2">
                        {PREVIEW_SIZES.map((px) => (
                          <div key={px} className="flex flex-col items-center gap-1">
                            <EsefhaIcon
                              name={iconDef.name}
                              variant="active"
                              size={px}
                              color={ESEFHA_ICON_COLORS.primary}
                              secondaryColor={ESEFHA_ICON_COLORS.secondary}
                              aria-label={`${iconDef.label} aktif ${px}px`}
                            />
                            <span className={`font-mono text-[10px] ${surface.mutedClass}`}>
                              {px}px
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Simulasi Bilah Navigasi Bawah 20x20 px */}
            <div className="space-y-2">
              <p className={`text-xs font-semibold ${surface.mutedClass}`}>
                Simulasi Navigasi Bawah 20×20 px (ketuk untuk uji status aktif)
              </p>
              <div className={`rounded-2xl border grid grid-cols-5 h-16 ${surface.navBgClass}`}>
                {ESEFHA_NAV_ICON_LIST.map((iconDef) => {
                  const isActive = simulatedActiveTab === iconDef.name;
                  return (
                    <button
                      key={iconDef.name}
                      type="button"
                      onClick={() => setSimulatedActiveTab(iconDef.name)}
                      className="min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 cursor-pointer"
                    >
                      <EsefhaIcon
                        name={iconDef.name}
                        variant={isActive ? 'active' : 'inactive'}
                        size={20}
                        color={isActive ? ESEFHA_ICON_COLORS.primary : ESEFHA_ICON_COLORS.inactive}
                        secondaryColor={isActive ? ESEFHA_ICON_COLORS.secondary : undefined}
                        aria-hidden={true}
                      />
                      <span
                        className="text-[11px] leading-none whitespace-nowrap font-semibold"
                        style={{
                          color: isActive ? surface.activeLabelColor : ESEFHA_ICON_COLORS.inactive,
                        }}
                      >
                        {iconDef.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Contoh Pengujian Aksen Sukses (#0F9F83) dengan currentColor */}
      <section className="bg-surface border border-line rounded-3xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-ink">
            Dukungan currentColor &amp; Aksen Sukses
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Komponen otomatis mengikuti warna teks induk (currentColor) agar selaras dengan 8 tema
            Kasir Esefha.
          </p>
        </div>
        <div
          className="flex flex-wrap items-center gap-5 border border-line bg-surface-subtle rounded-2xl p-4"
          style={{color: ESEFHA_ICON_COLORS.success}}
        >
          {ESEFHA_NAV_ICON_LIST.map((iconDef) => (
            <div key={iconDef.name} className="flex items-center gap-2">
              <EsefhaIcon name={iconDef.name} variant="active" size={20} aria-hidden={true} />
              <span className="text-xs font-bold">{iconDef.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
