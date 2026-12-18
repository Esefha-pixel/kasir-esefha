export type ThemeId =
  | 'zamrud'
  | 'biru'
  | 'merah'
  | 'kopi'
  | 'nila'
  | 'oranye'
  | 'grafit'
  | 'malam';

export interface AppTheme {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  swatchClass: string;
  metaColor: string;
  secondaryColor: string;
}

export const DEFAULT_THEME_ID: ThemeId = 'biru';

export const THEMES: AppTheme[] = [
  {
    id: 'biru',
    name: 'Biru Laut',
    shortName: 'Biru',
    description: 'Jernih & profesional',
    swatchClass: 'bg-linear-to-br from-[#087DEB] to-[#42B5F5]',
    metaColor: '#087DEB',
    secondaryColor: '#42B5F5',
  },
  {
    id: 'zamrud',
    name: 'Hijau Zamrud',
    shortName: 'Zamrud',
    description: 'Segar & menenangkan',
    swatchClass: 'bg-linear-to-br from-[#0F766E] to-[#14B8A6]',
    metaColor: '#0F766E',
    secondaryColor: '#14B8A6',
  },
  {
    id: 'merah',
    name: 'Merah Bata',
    shortName: 'Merah',
    description: 'Hangat & berani',
    swatchClass: 'bg-linear-to-br from-[#B91C1C] to-[#EF4444]',
    metaColor: '#B91C1C',
    secondaryColor: '#EF4444',
  },
  {
    id: 'kopi',
    name: 'Cokelat Kopi',
    shortName: 'Kopi',
    description: 'Klasik kedai & kafe',
    swatchClass: 'bg-linear-to-br from-[#78350F] to-[#B45309]',
    metaColor: '#78350F',
    secondaryColor: '#B45309',
  },
  {
    id: 'nila',
    name: 'Ungu Nila',
    shortName: 'Nila',
    description: 'Elegan & modern',
    swatchClass: 'bg-linear-to-br from-[#4338CA] to-[#6366F1]',
    metaColor: '#4338CA',
    secondaryColor: '#6366F1',
  },
  {
    id: 'oranye',
    name: 'Oranye Senja',
    shortName: 'Oranye',
    description: 'Ceria & menggugah',
    swatchClass: 'bg-linear-to-br from-[#C2410C] to-[#F97316]',
    metaColor: '#C2410C',
    secondaryColor: '#F97316',
  },
  {
    id: 'grafit',
    name: 'Abu Grafit',
    shortName: 'Grafit',
    description: 'Minimalis & tegas',
    swatchClass: 'bg-linear-to-br from-[#334155] to-[#64748B]',
    metaColor: '#334155',
    secondaryColor: '#64748B',
  },
  {
    id: 'malam',
    name: 'Mode Malam',
    shortName: 'Malam',
    description: 'Teduh untuk shift malam',
    swatchClass: 'bg-linear-to-br from-[#0F172A] to-[#0284C7] ring-1 ring-inset ring-sky-400/50',
    metaColor: '#162033',
    secondaryColor: '#38BDF8',
  },
];

export function getThemeById(themeId: ThemeId): AppTheme {
  return (
    THEMES.find((t) => t.id === themeId) ??
    THEMES.find((t) => t.id === DEFAULT_THEME_ID) ??
    THEMES[0]
  );
}

export function applyThemeToDocument(themeId: ThemeId): AppTheme {
  const theme = getThemeById(themeId);
  document.documentElement.setAttribute('data-theme', theme.id);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.metaColor);
  }
  return theme;
}
