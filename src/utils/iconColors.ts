import type {CSSProperties} from 'react';
import type {EsefhaIconName} from '../components/icons/EsefhaIconRegistry';

export type IconColorRole =
  | 'azure'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'teal'
  | 'cyan'
  | 'indigo';

export const ICON_TONE_CSS_VARS: Record<
  IconColorRole,
  {fg: string; sec: string; bg: string}
> = {
  azure: {
    fg: 'var(--icon-azure-fg)',
    sec: 'var(--icon-azure-sec)',
    bg: 'var(--icon-azure-bg)',
  },
  emerald: {
    fg: 'var(--icon-emerald-fg)',
    sec: 'var(--icon-emerald-sec)',
    bg: 'var(--icon-emerald-bg)',
  },
  amber: {
    fg: 'var(--icon-amber-fg)',
    sec: 'var(--icon-amber-sec)',
    bg: 'var(--icon-amber-bg)',
  },
  rose: {
    fg: 'var(--icon-rose-fg)',
    sec: 'var(--icon-rose-sec)',
    bg: 'var(--icon-rose-bg)',
  },
  violet: {
    fg: 'var(--icon-violet-fg)',
    sec: 'var(--icon-violet-sec)',
    bg: 'var(--icon-violet-bg)',
  },
  teal: {
    fg: 'var(--icon-teal-fg)',
    sec: 'var(--icon-teal-sec)',
    bg: 'var(--icon-teal-bg)',
  },
  cyan: {
    fg: 'var(--icon-cyan-fg)',
    sec: 'var(--icon-cyan-sec)',
    bg: 'var(--icon-cyan-bg)',
  },
  indigo: {
    fg: 'var(--icon-indigo-fg)',
    sec: 'var(--icon-indigo-sec)',
    bg: 'var(--icon-indigo-bg)',
  },
};

export const ESEFHA_ICON_ROLE_MAP: Record<EsefhaIconName, IconColorRole> = {
  beranda: 'azure',
  produk: 'amber',
  kasir: 'emerald',
  laporan: 'violet',
  pengaturan: 'indigo',
  shift: 'emerald',
  pelanggan: 'cyan',
  tambah_produk: 'emerald',
  barang_masuk: 'teal',
  barang_keluar: 'rose',
  opname: 'amber',
  mutasi: 'cyan',
  supplier: 'violet',
  lisensi: 'amber',
  monitoring: 'violet',
  akun: 'azure',
  profil: 'azure',
  tema: 'amber',
  gaya: 'teal',
  tampilan_kasir: 'emerald',
  struk: 'cyan',
  cadangan: 'cyan',
  keamanan: 'indigo',
  kebijakan: 'indigo',
  bantuan: 'emerald',
  branding: 'violet',
  riwayat: 'cyan',
};

export function getIconRoleVars(role: IconColorRole) {
  return ICON_TONE_CSS_VARS[role];
}

export function getIconChipStyle(role: IconColorRole): CSSProperties {
  const vars = ICON_TONE_CSS_VARS[role];
  return {
    backgroundColor: vars.bg,
    color: vars.fg,
  };
}

export function getIconFgStyle(role: IconColorRole): CSSProperties {
  return {
    color: ICON_TONE_CSS_VARS[role].fg,
  };
}

export function getEsefhaIconChipStyle(name: EsefhaIconName): CSSProperties {
  return getIconChipStyle(ESEFHA_ICON_ROLE_MAP[name]);
}
