export type AppearanceSettings = {
  darkMode: boolean;
  primaryColor: string;
  fontSize: 'Small' | 'Medium' | 'Large';
};

export const THEME_CACHE_KEY = 'alrajput-theme';
export const APPEARANCE_CACHE_KEY = 'alrajput-appearance';

const DEFAULT_PRIMARY = '#3b82f6';

const FONT_SIZE_MAP: Record<AppearanceSettings['fontSize'], string> = {
  Small: '14px',
  Medium: '16px',
  Large: '18px',
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeHex(hex: string) {
  const trimmed = hex.trim();
  const expanded = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;

  if (/^[0-9a-fA-F]{3}$/.test(expanded)) {
    return `#${expanded
      .split('')
      .map((char) => `${char}${char}`)
      .join('')
      .toLowerCase()}`;
  }

  if (/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return `#${expanded.toLowerCase()}`;
  }

  return DEFAULT_PRIMARY;
}

function hexToRgb(hex: string) {
  const normalized = normalizeHex(hex).slice(1);
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function rgbToHsl(red: number, green: number, blue: number) {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: lightness * 100 };
  }

  const delta = max - min;
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

  let hue = 0;

  switch (max) {
    case r:
      hue = (g - b) / delta + (g < b ? 6 : 0);
      break;
    case g:
      hue = (b - r) / delta + 2;
      break;
    default:
      hue = (r - g) / delta + 4;
      break;
  }

  return {
    h: hue * 60,
    s: saturation * 100,
    l: lightness * 100,
  };
}

function setHslVariable(variableName: string, h: number, s: number, l: number) {
  document.documentElement.style.setProperty(
    variableName,
    `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`,
  );
}

function getContrastForeground(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.64 ? '222 45% 12%' : '0 0% 100%';
}

export function getCachedAppearanceSettings(): Partial<AppearanceSettings> | null {
  try {
    const raw = localStorage.getItem(APPEARANCE_CACHE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return parsed;
  } catch {
    return null;
  }
}

export function cacheAppearanceSettings(appearance: AppearanceSettings) {
  localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(appearance));
  localStorage.setItem(THEME_CACHE_KEY, appearance.darkMode ? 'dark' : 'light');
}

export function applyAppearanceSettings(appearance: AppearanceSettings) {
  const normalizedPrimary = normalizeHex(appearance.primaryColor);
  const primary = rgbToHsl(...Object.values(hexToRgb(normalizedPrimary)) as [number, number, number]);
  const accentHue = (primary.h + 22) % 360;
  const accentSaturation = clamp(primary.s - 10, 48, 92);
  const accentLightness = clamp(primary.l - 6, 28, 62);
  const cyanHue = (primary.h + 12) % 360;
  const cyanSaturation = clamp(primary.s - 4, 52, 96);
  const cyanLightness = clamp(primary.l - 2, 32, 60);

  document.documentElement.classList.toggle('dark', appearance.darkMode);
  document.documentElement.style.fontSize = FONT_SIZE_MAP[appearance.fontSize] ?? FONT_SIZE_MAP.Medium;

  setHslVariable('--primary', primary.h, primary.s, primary.l);
  setHslVariable('--ring', primary.h, primary.s, primary.l);
  setHslVariable('--accent', accentHue, accentSaturation, accentLightness);
  setHslVariable('--cyan', cyanHue, cyanSaturation, cyanLightness);
  setHslVariable('--steel-blue', primary.h, primary.s, primary.l);
  document.documentElement.style.setProperty('--primary-foreground', getContrastForeground(normalizedPrimary));

  cacheAppearanceSettings({
    ...appearance,
    primaryColor: normalizedPrimary,
  });
}