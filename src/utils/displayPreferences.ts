import {getThemeById, type ThemeId} from '../themes';

export type ColorModePreference = 'terang' | 'gelap' | 'ikut';
export type FontSizePreference = 'normal' | 'besar' | 'sangat_besar';
export type EffectiveColorMode = 'light' | 'dark';

const COLOR_MODE_STORAGE_KEY = 'kasir_esefha_color_mode_v1';
const FONT_SIZE_STORAGE_KEY = 'kasir_esefha_font_size_v1';

const VALID_COLOR_MODES: readonly ColorModePreference[] = ['terang', 'gelap', 'ikut'];
const VALID_FONT_SIZES: readonly FontSizePreference[] = ['normal', 'besar', 'sangat_besar'];

export function loadColorModePreference(): ColorModePreference {
  if (typeof window === 'undefined') return 'ikut';
  try {
    const raw = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (raw && (VALID_COLOR_MODES as readonly string[]).includes(raw)) {
      return raw as ColorModePreference;
    }
  } catch {
    // ignore storage errors
  }
  return 'ikut';
}

export function saveColorModePreference(mode: ColorModePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function loadFontSizePreference(): FontSizePreference {
  if (typeof window === 'undefined') return 'normal';
  try {
    const raw = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (raw && (VALID_FONT_SIZES as readonly string[]).includes(raw)) {
      return raw as FontSizePreference;
    }
  } catch {
    // ignore storage errors
  }
  return 'normal';
}

export function saveFontSizePreference(size: FontSizePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, size);
  } catch {
    // ignore storage errors
  }
}

export function resolveEffectiveColorMode(
  mode: ColorModePreference,
  themeId: ThemeId,
): EffectiveColorMode {
  if (mode === 'terang') return 'light';
  if (mode === 'gelap') return 'dark';
  if (themeId === 'malam') return 'dark';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

const DARK_META_COLOR_BY_THEME: Record<ThemeId, string> = {
  zamrud: '#12211f',
  biru: '#131d31',
  merah: '#221416',
  kopi: '#211912',
  nila: '#171931',
  oranye: '#241810',
  grafit: '#1e293b',
  malam: '#162033',
};

export function applyDisplayPreferencesToDocument(
  themeId: ThemeId,
  colorMode: ColorModePreference,
  fontSize: FontSizePreference,
): EffectiveColorMode {
  const theme = getThemeById(themeId);
  const effectiveMode = resolveEffectiveColorMode(colorMode, theme.id);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.setAttribute('data-color-mode', effectiveMode);
    root.setAttribute('data-font-size', fontSize);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        effectiveMode === 'dark' ? DARK_META_COLOR_BY_THEME[theme.id] : theme.metaColor,
      );
    }
  }

  return effectiveMode;
}

export function subscribeSystemColorMode(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = () => onChange();
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', listener);
    return () => mql.removeEventListener('change', listener);
  }
  mql.addListener(listener);
  return () => mql.removeListener(listener);
}
