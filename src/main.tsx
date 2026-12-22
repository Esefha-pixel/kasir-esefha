import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-400.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';
import {DEFAULT_THEME_ID} from './themes';
import {
  applyDisplayPreferencesToDocument,
  DEFAULT_COLOR_MODE,
  DEFAULT_DISPLAY_STYLE,
  loadColorModePreference,
  loadDisplayStylePreference,
  loadFontSizePreference,
  loadLastThemeId,
} from './utils/displayPreferences';

const hasPreviousLogin = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('kasir_esefha_has_logged_in') === '1';
  } catch {
    return false;
  }
})();

if (hasPreviousLogin) {
  applyDisplayPreferencesToDocument(
    loadLastThemeId(),
    loadColorModePreference(),
    loadFontSizePreference(),
    loadDisplayStylePreference(),
  );
} else {
  applyDisplayPreferencesToDocument(
    DEFAULT_THEME_ID,
    DEFAULT_COLOR_MODE,
    'normal',
    DEFAULT_DISPLAY_STYLE,
    {persistLastTheme: false, manualFontOverride: false},
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
