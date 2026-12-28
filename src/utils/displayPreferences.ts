import {DEFAULT_THEME_ID, getThemeById, THEMES, type ThemeId} from '../themes';

export type ColorModePreference = 'terang' | 'gelap' | 'ikut';
export type FontSizePreference = 'normal' | 'besar' | 'sangat_besar';
export type DisplayStylePreference = 'ringkas' | 'nyaman' | 'besar';
export type EffectiveColorMode = 'light' | 'dark';

export const DEFAULT_DISPLAY_STYLE: DisplayStylePreference = 'ringkas';
export const DEFAULT_COLOR_MODE: ColorModePreference = 'terang';

const COLOR_MODE_STORAGE_KEY = 'kasir_esefha_color_mode_v1';
const FONT_SIZE_STORAGE_KEY = 'kasir_esefha_font_size_v1';
const FONT_SIZE_OVERRIDE_KEY = 'kasir_esefha_font_size_manual_v1';
const DISPLAY_STYLE_STORAGE_KEY = 'kasir_esefha_display_style_v1';
const LAST_THEME_ID_STORAGE_KEY = 'kasir_esefha_last_theme_id_v1';

const VALID_THEME_IDS: readonly ThemeId[] = THEMES.map((t) => t.id);
const VALID_COLOR_MODES: readonly ColorModePreference[] = ['terang', 'gelap', 'ikut'];
const VALID_FONT_SIZES: readonly FontSizePreference[] = ['normal', 'besar', 'sangat_besar'];
const VALID_DISPLAY_STYLES: readonly DisplayStylePreference[] = ['ringkas', 'nyaman', 'besar'];

export function loadLastThemeId(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID;
  try {
    const raw = window.localStorage.getItem(LAST_THEME_ID_STORAGE_KEY);
    if (raw && (VALID_THEME_IDS as readonly string[]).includes(raw)) {
      return raw as ThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_THEME_ID;
}

export function saveLastThemeId(themeId: ThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_THEME_ID_STORAGE_KEY, getThemeById(themeId).id);
  } catch {
    // ignore storage errors
  }
}

export function normalizeDisplayStylePreference(raw: unknown): DisplayStylePreference {
  if (typeof raw === 'string' && (VALID_DISPLAY_STYLES as readonly string[]).includes(raw)) {
    return raw as DisplayStylePreference;
  }
  return DEFAULT_DISPLAY_STYLE;
}

export function loadDisplayStylePreference(): DisplayStylePreference {
  if (typeof window === 'undefined') return DEFAULT_DISPLAY_STYLE;
  try {
    const raw = window.localStorage.getItem(DISPLAY_STYLE_STORAGE_KEY);
    return normalizeDisplayStylePreference(raw);
  } catch {
    return DEFAULT_DISPLAY_STYLE;
  }
}

export function saveDisplayStylePreference(style: DisplayStylePreference): DisplayStylePreference {
  const normalized = normalizeDisplayStylePreference(style);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DISPLAY_STYLE_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function resetDisplayStylePreference(): DisplayStylePreference {
  return saveDisplayStylePreference(DEFAULT_DISPLAY_STYLE);
}

export function loadColorModePreference(): ColorModePreference {
  if (typeof window === 'undefined') return DEFAULT_COLOR_MODE;
  try {
    const raw = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (raw && (VALID_COLOR_MODES as readonly string[]).includes(raw)) {
      return raw as ColorModePreference;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COLOR_MODE;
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

export function hasManualFontSizeOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(FONT_SIZE_OVERRIDE_KEY) === '1') {
      return true;
    }
    const raw = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    return raw === 'besar' || raw === 'sangat_besar';
  } catch {
    return false;
  }
}

export function saveFontSizePreference(size: FontSizePreference, isManual = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, size);
    if (isManual) {
      window.localStorage.setItem(FONT_SIZE_OVERRIDE_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function clearManualFontSizeOverride(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FONT_SIZE_OVERRIDE_KEY);
    window.localStorage.removeItem(FONT_SIZE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getPresetBaseFontSizeLabel(style: DisplayStylePreference): string {
  if (style === 'ringkas') return 'Ringkas (15 px · Padat)';
  if (style === 'besar') return 'Besar (16,5 px · Lega)';
  return 'Nyaman (15,5 px · Sedang)';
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
  displayStyle: DisplayStylePreference = loadDisplayStylePreference(),
  options?: {
    persistLastTheme?: boolean;
    manualFontOverride?: boolean;
  },
): EffectiveColorMode {
  const theme = getThemeById(themeId);
  const effectiveMode = resolveEffectiveColorMode(colorMode, theme.id);
  const persistLastTheme = options?.persistLastTheme ?? true;
  const manualFontOverride =
    options?.manualFontOverride !== undefined
      ? options.manualFontOverride
      : persistLastTheme
        ? hasManualFontSizeOverride()
        : fontSize !== 'normal';
  if (persistLastTheme) {
    saveLastThemeId(theme.id);
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.setAttribute('data-color-mode', effectiveMode);
    root.setAttribute('data-display-style', displayStyle);
    root.setAttribute('data-font-size', fontSize);
    if (manualFontOverride) {
      root.setAttribute('data-font-size-override', fontSize);
    } else {
      root.removeAttribute('data-font-size-override');
    }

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
