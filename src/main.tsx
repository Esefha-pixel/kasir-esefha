import '@fontsource/archivo/latin-400.css';
import '@fontsource/archivo/latin-500.css';
import '@fontsource/archivo/latin-600.css';
import '@fontsource/archivo/latin-700.css';
import '@fontsource/space-grotesk/latin-400.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';
import {DEFAULT_THEME_ID} from './themes';
import {
  cleanupRecoveryUrlParam,
  performCleanAssetReload,
} from './utils/appRecovery';
import {
  applyDisplayPreferencesToDocument,
  DEFAULT_COLOR_MODE,
  DEFAULT_DISPLAY_STYLE,
  loadColorModePreference,
  loadDisplayStylePreference,
  loadFontSizePreference,
  loadLastThemeId,
} from './utils/displayPreferences';

declare global {
  interface Window {
    __MEJANOTA_BOOTED__?: boolean;
  }
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  if (navigator.onLine) {
    void performCleanAssetReload({force: false, bustUrlCache: true});
  }
});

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

window.__MEJANOTA_BOOTED__ = true;
cleanupRecoveryUrlParam();
