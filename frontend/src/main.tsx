import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyAppearanceSettings, getCachedAppearanceSettings, THEME_CACHE_KEY, type AppearanceSettings } from './lib/appearance'
import './lib/i18n'
import { bootstrapLanguage } from './lib/language'

const cachedAppearance = getCachedAppearanceSettings();
if (cachedAppearance?.primaryColor || cachedAppearance?.fontSize || typeof cachedAppearance?.darkMode === 'boolean') {
  applyAppearanceSettings({
    darkMode: cachedAppearance.darkMode ?? localStorage.getItem(THEME_CACHE_KEY) === 'dark',
    primaryColor: cachedAppearance.primaryColor ?? '#3b82f6',
    fontSize: cachedAppearance.fontSize ?? 'Medium',
  } satisfies AppearanceSettings);
} else if (localStorage.getItem(THEME_CACHE_KEY) === 'dark') {
  document.documentElement.classList.add('dark');
} else {
  document.documentElement.classList.remove('dark');
}

bootstrapLanguage();

const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
const isLowPerformanceDevice =
  navigator.hardwareConcurrency <= 4 ||
  (typeof deviceMemory === 'number' && deviceMemory <= 4);

if (isLowPerformanceDevice) {
  document.documentElement.classList.add('low-performance');
}

createRoot(document.getElementById('root')!).render(
  <App />,
)
