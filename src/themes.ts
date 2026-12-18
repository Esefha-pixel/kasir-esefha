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
  swatchClass: string;
  metaColor: string;
}

export const THEMES: AppTheme[] = [
  {
    id: 'zamrud',
    name: 'Hijau Zamrud',
    swatchClass: 'bg-teal-700',
    metaColor: '#0F766E',
  },
  {
    id: 'biru',
    name: 'Biru Laut',
    swatchClass: 'bg-[#087DEB]',
    metaColor: '#087DEB',
  },
  {
    id: 'merah',
    name: 'Merah Bata',
    swatchClass: 'bg-red-700',
    metaColor: '#B91C1C',
  },
  {
    id: 'kopi',
    name: 'Cokelat Kopi',
    swatchClass: 'bg-amber-900',
    metaColor: '#78350F',
  },
  {
    id: 'nila',
    name: 'Ungu Nila',
    swatchClass: 'bg-indigo-700',
    metaColor: '#4338CA',
  },
  {
    id: 'oranye',
    name: 'Oranye Senja',
    swatchClass: 'bg-orange-700',
    metaColor: '#C2410C',
  },
  {
    id: 'grafit',
    name: 'Abu Grafit',
    swatchClass: 'bg-slate-700',
    metaColor: '#334155',
  },
  {
    id: 'malam',
    name: 'Mode Malam',
    swatchClass: 'bg-slate-900 border border-sky-400',
    metaColor: '#162033',
  },
];

export function getThemeById(themeId: ThemeId): AppTheme {
  return THEMES.find((t) => t.id === themeId) ?? THEMES[0];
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
