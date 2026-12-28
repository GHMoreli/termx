import type { ITheme } from '@xterm/xterm';
import type { UiDensity, UiThemeMode } from '../../shared/types';
import {
  THEME_CATALOG_TUPLES,
  type ThemeCanvas,
  type ThemeCategory,
  type ThemeChrome,
  type ThemeMode,
  type ThemeRadius,
  type ThemeSource,
  type ThemeTuple
} from './theme-catalog-data';

export type { ThemeCanvas, ThemeCategory, ThemeChrome, ThemeMode, ThemeRadius, ThemeSource };

export const THEME_CATEGORY_ORDER: ThemeCategory[] = [
  'signature',
  'termx',
  'classic_dark',
  'classic_light',
  'conceptual_dark',
  'conceptual_light',
  'instrument'
];

export const THEME_CATEGORY_LABELS: Record<ThemeCategory, string> = {
  signature: 'Assinatura & TurboX',
  termx: 'TermX & Extras',
  classic_dark: 'Clássicos Dark',
  classic_light: 'Clássicos & Editoriais Light',
  conceptual_dark: 'Conceituais Dark',
  conceptual_light: 'Conceituais Light',
  instrument: 'Instrumentos & Retrô'
};

export const RADIUS_SCALE: Record<ThemeRadius, { sm: string; md: string; lg: string; xl: string }> = {
  sharp: { sm: '1px', md: '2px', lg: '3px', xl: '4px' },
  crisp: { sm: '2px', md: '4px', lg: '5px', xl: '6px' },
  balanced: { sm: '4px', md: '6px', lg: '8px', xl: '10px' },
  soft: { sm: '6px', md: '10px', lg: '12px', xl: '14px' }
};

export const ACCENT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Azul', hex: '#0ea5e9' },
  { label: 'Cobre Parks', hex: '#e8833a' },
  { label: 'TurboX', hex: '#ff6a00' },
  { label: 'Ciano', hex: '#0891b2' },
  { label: 'Verde', hex: '#16a34a' },
  { label: 'Âmbar', hex: '#d97706' },
  { label: 'Coral', hex: '#e11d48' },
  { label: 'Ardósia', hex: '#475569' }
];

export const DEFAULT_CUSTOM_ACCENT = '#0ea5e9';

export interface ThemeUiTokens {
  '--bg-canvas': string;
  '--bg-surface': string;
  '--bg-elevated': string;
  '--bg-hover': string;
  '--bg-active': string;
  '--border-subtle': string;
  '--border-default': string;
  '--border-focus': string;
  '--text-primary': string;
  '--text-secondary': string;
  '--text-muted': string;
  '--accent': string;
  '--accent-2': string;
  '--accent-hover': string;
  '--accent-text': string;
  '--accent-contrast': string;
  '--accent-subtle': string;
  '--grid-color': string;
  '--grid-major-color': string;
  '--radius-sm': string;
  '--radius-md': string;
  '--radius-lg': string;
  '--radius-xl': string;
  '--radius-base': string;
  '--status-ok': string;
  '--status-warn': string;
  '--status-err': string;
  '--status-ok-bg': string;
  '--status-ok-border': string;
  '--status-ok-text': string;
  '--status-warn-bg': string;
  '--status-warn-border': string;
  '--status-warn-text': string;
  '--danger-bg': string;
  '--danger-border': string;
  '--danger-text': string;
}

export interface AppThemePreset {
  id: string;
  label: string;
  tagline: string;
  category: ThemeCategory;
  source: ThemeSource;
  mode: ThemeMode;
  chrome: ThemeChrome;
  radius: ThemeRadius;
  canvas: ThemeCanvas;
  accent2: string;
  badge?: string;
  swatches: [string, string, string, string, string, string];
  ui: ThemeUiTokens;
  terminal: ITheme;
}

const LEGACY_THEME_ALIASES: Record<string, string> = {
  'one-dark': 'One_Dark',
  nord: 'Nord',
  dracula: 'Dracula',
  'solarized-dark': 'Solarized_Dark',
  'solarized-light': 'Solarized_Light',
  'synthwave-84': 'SynthWave_84',
  palenight: 'Palenight',
  'horizon-dark': 'Horizon_Dark'
};

export function normalizeThemeId(id?: string): string | undefined {
  if (!id) return undefined;
  return LEGACY_THEME_ALIASES[id] ?? LEGACY_THEME_ALIASES[id.toLowerCase()] ?? id;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let raw = m[1];
  if (raw.length === 3) raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16)
  ];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function normalizeHex(hex: string, fallback = '#0ea5e9'): string {
  const rgb = parseHexRgb(hex);
  return rgb ? rgbToHex(rgb[0], rgb[1], rgb[2]) : fallback;
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return normalizeHex(hexA);
  const w = Math.max(0, Math.min(1, weightB));
  const wa = 1 - w;
  return rgbToHex(a[0] * wa + b[0] * w, a[1] * wa + b[1] * w, a[2] * wa + b[2] * w);
}

function rgbaOf(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(14, 165, 233, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function linearChannel(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  return 0.2126 * linearChannel(rgb[0]) + 0.7152 * linearChannel(rgb[1]) + 0.0722 * linearChannel(rgb[2]);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

function pickContrastFg(hex: string): string {
  return relativeLuminance(hex) > 0.45 ? '#0b0e14' : '#ffffff';
}

function ensureContrastHex(fgHex: string, bgHex: string, minRatio: number): string {
  const fg = normalizeHex(fgHex, '#eef1f6');
  const bg = normalizeHex(bgHex, '#0f1115');
  if (contrastRatio(fg, bg) >= minRatio) return fg;
  const target = relativeLuminance(bg) > 0.4 ? '#0a0d12' : '#f8fafc';
  for (let i = 1; i <= 14; i++) {
    const candidate = mixHex(fg, target, i / 14);
    if (contrastRatio(candidate, bg) >= minRatio) return candidate;
  }
  return target;
}

function isCyanLike(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  return g > r + 40 && b > r + 40 && Math.abs(g - b) < 70;
}

function badgeFor(id: string, category: ThemeCategory, source: ThemeSource, mode: ThemeMode): string {
  if (id === 'Parks_Atelier') return 'Padrão';
  if (id === 'TurboX_Dark' || id === 'TurboX_Light') return 'TurboX';
  if (source === 'termx') return 'TermX';
  if (category === 'signature') return 'Oficial';
  if (category === 'instrument') return 'Lab';
  if (category === 'conceptual_dark' || category === 'conceptual_light') return 'Raro';
  return mode === 'dark' ? 'Dark' : 'Light';
}

interface IconicAnsiOverrides {
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
}

const ICONIC_ANSI: Record<string, IconicAnsiOverrides> = {
  Dracula: {
    red: '#ff5555',
    green: '#50fa7b',
    yellow: '#f1fa8c',
    blue: '#bd93f9',
    magenta: '#ff79c6',
    cyan: '#8be9fd'
  },
  Nord: {
    red: '#bf616a',
    green: '#a3be8c',
    yellow: '#ebcb8b',
    blue: '#81a1c1',
    magenta: '#b48ead',
    cyan: '#88c0d0'
  },
  Tokyo_Night: {
    red: '#f7768e',
    green: '#9ece6a',
    yellow: '#e0af68',
    blue: '#7aa2f7',
    magenta: '#bb9af7',
    cyan: '#7dcfff'
  },
  Catppuccin_Mocha: {
    red: '#f38ba8',
    green: '#a6e3a1',
    yellow: '#f9e2af',
    blue: '#89b4fa',
    magenta: '#cba6f7',
    cyan: '#94e2d5'
  },
  Monokai: {
    red: '#f92672',
    green: '#a6e22e',
    yellow: '#e6db74',
    blue: '#66d9ef',
    magenta: '#ae81ff',
    cyan: '#a1efe4'
  },
  One_Dark: {
    red: '#e06c75',
    green: '#98c379',
    yellow: '#e5c07b',
    blue: '#61afef',
    magenta: '#c678dd',
    cyan: '#56b6c2'
  },
  Gruvbox_Dark: {
    red: '#fb4934',
    green: '#b8bb26',
    yellow: '#fabd2f',
    blue: '#83a598',
    magenta: '#d3869b',
    cyan: '#8ec07c'
  },
  Gruvbox_Forge: {
    red: '#fb4934',
    green: '#b8bb26',
    yellow: '#fabd2f',
    blue: '#83a598',
    magenta: '#d3869b',
    cyan: '#8ec07c'
  },
  Solarized_Dark: {
    red: '#dc322f',
    green: '#859900',
    yellow: '#b58900',
    blue: '#268bd2',
    magenta: '#d33682',
    cyan: '#2aa198'
  },
  Solarized_Light: {
    red: '#dc322f',
    green: '#859900',
    yellow: '#b58900',
    blue: '#268bd2',
    magenta: '#d33682',
    cyan: '#2aa198'
  },
  SynthWave_84: {
    red: '#fe4450',
    green: '#72f1b8',
    yellow: '#fede5d',
    blue: '#03edf9',
    magenta: '#ff7edb',
    cyan: '#36f9f6'
  },
  Rose_Pine: {
    red: '#eb6f92',
    green: '#9ccfd8',
    yellow: '#f6c177',
    blue: '#31748f',
    magenta: '#c4a7e7',
    cyan: '#ebbcba'
  }
};

function buildTerminalTheme(
  id: string,
  mode: ThemeMode,
  bgCanvas: string,
  bgSurface: string,
  textPrimary: string,
  accent: string,
  accent2: string
): ITheme {
  const isLight = mode === 'light';
  const termBg = id === 'termx-light' ? bgSurface : bgCanvas;
  const termFg = ensureContrastHex(textPrimary, termBg, 5.5);
  const cursor = id === 'moba-classic' ? '#4ade80' : ensureContrastHex(accent, termBg, 3.0);

  const iconic = ICONIC_ANSI[id];
  const baseBlue = iconic?.blue ?? (isCyanLike(accent) ? (isLight ? '#0369a1' : '#60a5fa') : accent);
  const baseCyan = iconic?.cyan ?? (isCyanLike(accent) ? accent : accent2);

  if (isLight) {
    const red = ensureContrastHex(iconic?.red ?? mixHex('#dc2626', textPrimary, 0.12), termBg, 4.5);
    const green = ensureContrastHex(iconic?.green ?? mixHex('#15803d', textPrimary, 0.12), termBg, 4.5);
    const yellow = ensureContrastHex(iconic?.yellow ?? mixHex('#a16207', textPrimary, 0.12), termBg, 4.5);
    const blue = ensureContrastHex(baseBlue, termBg, 4.5);
    const magenta = ensureContrastHex(iconic?.magenta ?? mixHex('#7e22ce', accent, 0.14), termBg, 4.5);
    const cyan = ensureContrastHex(baseCyan, termBg, 4.5);
    return {
      background: termBg,
      foreground: termFg,
      cursor,
      cursorAccent: termBg,
      selectionBackground: rgbaOf(accent, 0.24),
      black: '#1e293b',
      red,
      green,
      yellow,
      blue,
      magenta,
      cyan,
      white: ensureContrastHex('#475569', termBg, 4.5),
      brightBlack: ensureContrastHex(mixHex('#526071', textPrimary, 0.15), termBg, 4.0),
      brightRed: ensureContrastHex(mixHex(red, '#0b0e14', 0.14), termBg, 4.5),
      brightGreen: ensureContrastHex(mixHex(green, '#0b0e14', 0.14), termBg, 4.5),
      brightYellow: ensureContrastHex(mixHex(yellow, '#0b0e14', 0.14), termBg, 4.5),
      brightBlue: ensureContrastHex(mixHex(blue, '#0b0e14', 0.14), termBg, 4.5),
      brightMagenta: ensureContrastHex(mixHex(magenta, '#0b0e14', 0.14), termBg, 4.5),
      brightCyan: ensureContrastHex(mixHex(cyan, '#0b0e14', 0.14), termBg, 4.5),
      brightWhite: ensureContrastHex('#0f172a', termBg, 7.0)
    };
  }

  const red = ensureContrastHex(iconic?.red ?? mixHex('#f87171', textPrimary, 0.14), termBg, 4.5);
  const green = ensureContrastHex(iconic?.green ?? mixHex('#4ade80', textPrimary, 0.14), termBg, 4.5);
  const yellow = ensureContrastHex(iconic?.yellow ?? mixHex('#facc15', textPrimary, 0.14), termBg, 4.5);
  const blue = ensureContrastHex(baseBlue, termBg, 4.5);
  const magenta = ensureContrastHex(iconic?.magenta ?? mixHex('#c084fc', accent, 0.16), termBg, 4.5);
  const cyan = ensureContrastHex(baseCyan, termBg, 4.5);

  return {
    background: termBg,
    foreground: termFg,
    cursor,
    cursorAccent: termBg,
    selectionBackground: rgbaOf(accent, 0.3),
    black: mixHex(termBg, '#1e293b', 0.72),
    red,
    green,
    yellow,
    blue,
    magenta,
    cyan,
    white: ensureContrastHex(mixHex('#cbd5e1', textPrimary, 0.25), termBg, 4.5),
    brightBlack: ensureContrastHex(mixHex('#94a3b8', textPrimary, 0.18), termBg, 4.0),
    brightRed: ensureContrastHex(mixHex(red, '#ffffff', 0.18), termBg, 4.5),
    brightGreen: ensureContrastHex(mixHex(green, '#ffffff', 0.18), termBg, 4.5),
    brightYellow: ensureContrastHex(mixHex(yellow, '#ffffff', 0.18), termBg, 4.5),
    brightBlue: ensureContrastHex(mixHex(blue, '#ffffff', 0.18), termBg, 4.5),
    brightMagenta: ensureContrastHex(mixHex(magenta, '#ffffff', 0.18), termBg, 4.5),
    brightCyan: ensureContrastHex(mixHex(cyan, '#ffffff', 0.18), termBg, 4.5),
    brightWhite: ensureContrastHex('#f8fafc', termBg, 7.0)
  };
}

function hydrateTheme(tuple: ThemeTuple): AppThemePreset {
  const [
    id,
    label,
    category,
    mode,
    bgRaw,
    surfaceRaw,
    textRaw,
    accent1Raw,
    accent2Raw,
    chrome,
    radius,
    canvas,
    tagline,
    source
  ] = tuple;

  const isLight = mode === 'light';
  const bgCanvas = normalizeHex(bgRaw, isLight ? '#f7f8fa' : '#0f1115');
  const bgSurface = normalizeHex(surfaceRaw, isLight ? '#ffffff' : '#15181e');
  const textPrimary = normalizeHex(textRaw, isLight ? '#14181f' : '#eef1f6');
  const accent = normalizeHex(accent1Raw, isLight ? '#0284c7' : '#0ea5e9');
  const accent2 = normalizeHex(accent2Raw || accent1Raw, isLight ? '#0284c7' : '#38bdf8');

  const bgElevated = mixHex(bgSurface, textPrimary, isLight ? 0.05 : 0.055);
  const bgHover = mixHex(bgSurface, textPrimary, isLight ? 0.095 : 0.09);
  const bgActive = mixHex(bgSurface, accent, isLight ? 0.14 : 0.16);
  const borderDefault = mixHex(bgSurface, textPrimary, isLight ? 0.17 : 0.13);
  const borderSubtle = rgbaOf(borderDefault, isLight ? 0.55 : 0.48);
  const borderFocus = rgbaOf(accent, isLight ? 0.46 : 0.5);

  const textSecondary = ensureContrastHex(
    mixHex(textPrimary, bgSurface, isLight ? 0.3 : 0.32),
    bgSurface,
    4.5
  );
  const textMuted = ensureContrastHex(
    mixHex(textPrimary, bgSurface, isLight ? 0.45 : 0.48),
    bgSurface,
    3.2
  );

  const accentHover = mixHex(accent, isLight ? '#000000' : '#ffffff', 0.14);
  const accentText = ensureContrastHex(accent, bgSurface, 4.5);
  const accentContrast = pickContrastFg(accent);
  const accentSubtle = rgbaOf(accent, isLight ? 0.12 : 0.15);

  const statusOk = isLight ? '#15803d' : '#22c55e';
  const statusWarn = isLight ? '#a16207' : '#f59e0b';
  const statusErr = isLight ? '#dc2626' : '#f43f5e';

  const statusOkText = ensureContrastHex(statusOk, bgSurface, 4.5);
  const statusWarnText = ensureContrastHex(statusWarn, bgSurface, 4.5);
  const dangerText = ensureContrastHex(statusErr, bgSurface, 4.5);

  const gridBase = mixHex(borderDefault, textPrimary, 0.22);
  const gridColor = rgbaOf(gridBase, isLight ? 0.28 : 0.22);
  const gridMajorColor = rgbaOf(accent, isLight ? 0.16 : 0.14);

  const radii = RADIUS_SCALE[radius];

  const ui: ThemeUiTokens = {
    '--bg-canvas': bgCanvas,
    '--bg-surface': bgSurface,
    '--bg-elevated': bgElevated,
    '--bg-hover': bgHover,
    '--bg-active': bgActive,
    '--border-subtle': borderSubtle,
    '--border-default': borderDefault,
    '--border-focus': borderFocus,
    '--text-primary': textPrimary,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,
    '--accent': accent,
    '--accent-2': accent2,
    '--accent-hover': accentHover,
    '--accent-text': accentText,
    '--accent-contrast': accentContrast,
    '--accent-subtle': accentSubtle,
    '--grid-color': gridColor,
    '--grid-major-color': gridMajorColor,
    '--radius-sm': radii.sm,
    '--radius-md': radii.md,
    '--radius-lg': radii.lg,
    '--radius-xl': radii.xl,
    '--radius-base': radii.md,
    '--status-ok': statusOk,
    '--status-warn': statusWarn,
    '--status-err': statusErr,
    '--status-ok-bg': rgbaOf(statusOk, isLight ? 0.1 : 0.14),
    '--status-ok-border': rgbaOf(statusOk, isLight ? 0.28 : 0.34),
    '--status-ok-text': statusOkText,
    '--status-warn-bg': rgbaOf(statusWarn, isLight ? 0.1 : 0.14),
    '--status-warn-border': rgbaOf(statusWarn, isLight ? 0.28 : 0.34),
    '--status-warn-text': statusWarnText,
    '--danger-bg': rgbaOf(statusErr, isLight ? 0.09 : 0.14),
    '--danger-border': rgbaOf(statusErr, isLight ? 0.28 : 0.34),
    '--danger-text': dangerText
  };

  return {
    id,
    label,
    tagline,
    category,
    source,
    mode,
    chrome,
    radius,
    canvas,
    accent2,
    badge: badgeFor(id, category, source, mode),
    swatches: [bgCanvas, textPrimary, accent, accent2, statusOk, statusErr],
    ui,
    terminal: buildTerminalTheme(id, mode, bgCanvas, bgSurface, textPrimary, accent, accent2)
  };
}

export const APP_THEMES: AppThemePreset[] = THEME_CATALOG_TUPLES.map(hydrateTheme);

const THEME_INDEX = new Map<string, AppThemePreset>(
  APP_THEMES.map((t) => [t.id.toLowerCase(), t])
);

export function findAppTheme(id?: string): AppThemePreset | undefined {
  const norm = normalizeThemeId(id);
  if (!norm) return undefined;
  return THEME_INDEX.get(norm.toLowerCase());
}

export function resolveUiThemePreset(
  uiThemeId: string | undefined,
  uiThemeMode: UiThemeMode,
  systemPrefersLight: boolean
): AppThemePreset {
  const isDefaultPair = !uiThemeId || uiThemeId === 'termx-dark' || uiThemeId === 'termx-light';
  if (uiThemeMode === 'system' && isDefaultPair) {
    return findAppTheme(systemPrefersLight ? 'termx-light' : 'termx-dark') ?? APP_THEMES[0];
  }
  const exact = findAppTheme(uiThemeId);
  if (exact) return exact;
  const fallbackId =
    uiThemeMode === 'light' || (uiThemeMode === 'system' && systemPrefersLight)
      ? 'termx-light'
      : 'termx-dark';
  return findAppTheme(fallbackId) ?? APP_THEMES[0];
}

export function exportThemeCssSnippet(preset: AppThemePreset): string {
  return [
    `:root[data-theme="${preset.id}"] {`,
    `  --bg-canvas: ${preset.ui['--bg-canvas']};`,
    `  --bg-surface: ${preset.ui['--bg-surface']};`,
    `  --bg-elevated: ${preset.ui['--bg-elevated']};`,
    `  --border: ${preset.ui['--border-default']};`,
    `  --text-main: ${preset.ui['--text-primary']};`,
    `  --text-muted: ${preset.ui['--text-secondary']};`,
    `  --accent-1: ${preset.ui['--accent']};`,
    `  --accent-2: ${preset.ui['--accent-2']};`,
    `  --radius-md: ${preset.ui['--radius-md']};`,
    `}`
  ].join('\n');
}

let themeSwitchRaf1 = 0;
let themeSwitchRaf2 = 0;

export function applyAppThemeToDocument(
  preset: AppThemePreset,
  density: UiDensity,
  accentOverride?: string
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (typeof window !== 'undefined') {
    if (themeSwitchRaf1) cancelAnimationFrame(themeSwitchRaf1);
    if (themeSwitchRaf2) cancelAnimationFrame(themeSwitchRaf2);
    root.classList.add('termx-theme-switching');
  }

  root.dataset.theme = preset.mode;
  root.dataset.themeId = preset.id;
  root.dataset.themeMode = preset.mode;
  root.dataset.chrome = preset.chrome;
  root.dataset.radius = preset.radius;
  root.dataset.canvas = preset.canvas;
  root.dataset.density = density;
  root.style.colorScheme = preset.mode;

  for (const [key, value] of Object.entries(preset.ui)) {
    root.style.setProperty(key, value);
  }

  const bodyFont =
    preset.chrome === 'bevel'
      ? '"Segoe UI", Tahoma, sans-serif'
      : '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif';
  root.style.setProperty('--font-body', bodyFont);

  if (accentOverride && /^#[0-9a-fA-F]{6}$/.test(accentOverride)) {
    const clean = accentOverride.toLowerCase();
    const isLight = preset.mode === 'light';
    root.style.setProperty('--accent', clean);
    root.style.setProperty('--accent-hover', mixHex(clean, isLight ? '#000000' : '#ffffff', 0.14));
    root.style.setProperty('--accent-text', ensureContrastHex(clean, preset.ui['--bg-surface'], 4.5));
    root.style.setProperty('--accent-contrast', pickContrastFg(clean));
    root.style.setProperty('--accent-subtle', rgbaOf(clean, isLight ? 0.12 : 0.15));
    root.style.setProperty('--border-focus', rgbaOf(clean, isLight ? 0.46 : 0.5));
  }

  if (typeof window !== 'undefined') {
    themeSwitchRaf1 = requestAnimationFrame(() => {
      themeSwitchRaf2 = requestAnimationFrame(() => {
        root.classList.remove('termx-theme-switching');
      });
    });
  }
}
