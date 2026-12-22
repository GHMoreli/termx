import type { ITheme } from '@xterm/xterm';
import type { TerminalThemeId } from '../../shared/types';

export interface TerminalThemePreset {
  id: Exclude<TerminalThemeId, 'auto'>;
  label: string;
  mode: 'dark' | 'light';
  swatches: string[];
  theme: ITheme;
}

export const TERMINAL_THEMES: TerminalThemePreset[] = [
  {
    id: 'termx-dark',
    label: 'TermX Dark',
    mode: 'dark',
    swatches: ['#0f1115', '#eef1f6', '#0ea5e9', '#22c55e', '#eab308', '#ef4444'],
    theme: {
      background: '#0f1115',
      foreground: '#eef1f6',
      cursor: '#0ea5e9',
      cursorAccent: '#0f1115',
      selectionBackground: 'rgba(14, 165, 233, 0.3)',
      black: '#1c2028',
      red: '#ef4444',
      green: '#22c55e',
      yellow: '#eab308',
      blue: '#3b82f6',
      magenta: '#a855f7',
      cyan: '#06b6d4',
      white: '#e2e8f0',
      brightBlack: '#64748b',
      brightRed: '#f87171',
      brightGreen: '#4ade80',
      brightYellow: '#facc15',
      brightBlue: '#60a5fa',
      brightMagenta: '#c084fc',
      brightCyan: '#22d3ee',
      brightWhite: '#ffffff'
    }
  },
  {
    id: 'termx-light',
    label: 'TermX Light',
    mode: 'light',
    swatches: ['#ffffff', '#14181f', '#0284c7', '#15803d', '#a16207', '#dc2626'],
    theme: {
      background: '#ffffff',
      foreground: '#14181f',
      cursor: '#0284c7',
      cursorAccent: '#ffffff',
      selectionBackground: 'rgba(2, 132, 199, 0.22)',
      black: '#1e293b',
      red: '#dc2626',
      green: '#15803d',
      yellow: '#a16207',
      blue: '#1d4ed8',
      magenta: '#7e22ce',
      cyan: '#0e7490',
      white: '#cbd5e1',
      brightBlack: '#475569',
      brightRed: '#ef4444',
      brightGreen: '#16a34a',
      brightYellow: '#ca8a04',
      brightBlue: '#2563eb',
      brightMagenta: '#9333ea',
      brightCyan: '#0891b2',
      brightWhite: '#0f172a'
    }
  },
  {
    id: 'moba-classic',
    label: 'Moba Classic',
    mode: 'dark',
    swatches: ['#000000', '#e5e5e5', '#55ffff', '#55ff55', '#ffff55', '#ff5555'],
    theme: {
      background: '#000000',
      foreground: '#e5e5e5',
      cursor: '#00ff00',
      cursorAccent: '#000000',
      selectionBackground: 'rgba(85, 255, 255, 0.28)',
      black: '#000000',
      red: '#cd3131',
      green: '#0dbc79',
      yellow: '#e5e510',
      blue: '#2472c8',
      magenta: '#bc3fbc',
      cyan: '#11a8cd',
      white: '#e5e5e5',
      brightBlack: '#666666',
      brightRed: '#f14c4c',
      brightGreen: '#23d18b',
      brightYellow: '#f5f543',
      brightBlue: '#3b8eea',
      brightMagenta: '#d670d6',
      brightCyan: '#29b8db',
      brightWhite: '#ffffff'
    }
  },
  {
    id: 'one-dark',
    label: 'One Dark',
    mode: 'dark',
    swatches: ['#1e222a', '#abb2bf', '#61afef', '#98c379', '#e5c07b', '#e06c75'],
    theme: {
      background: '#1e222a',
      foreground: '#abb2bf',
      cursor: '#61afef',
      cursorAccent: '#1e222a',
      selectionBackground: 'rgba(97, 175, 239, 0.28)',
      black: '#282c34',
      red: '#e06c75',
      green: '#98c379',
      yellow: '#e5c07b',
      blue: '#61afef',
      magenta: '#c678dd',
      cyan: '#56b6c2',
      white: '#abb2bf',
      brightBlack: '#5c6370',
      brightRed: '#e06c75',
      brightGreen: '#98c379',
      brightYellow: '#e5c07b',
      brightBlue: '#61afef',
      brightMagenta: '#c678dd',
      brightCyan: '#56b6c2',
      brightWhite: '#ffffff'
    }
  },
  {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    mode: 'dark',
    swatches: ['#002b36', '#93a1a1', '#268bd2', '#859900', '#b58900', '#dc322f'],
    theme: {
      background: '#002b36',
      foreground: '#93a1a1',
      cursor: '#93a1a1',
      cursorAccent: '#002b36',
      selectionBackground: 'rgba(38, 139, 210, 0.3)',
      black: '#073642',
      red: '#dc322f',
      green: '#859900',
      yellow: '#b58900',
      blue: '#268bd2',
      magenta: '#d33682',
      cyan: '#2aa198',
      white: '#eee8d5',
      brightBlack: '#586e75',
      brightRed: '#cb4b16',
      brightGreen: '#586e75',
      brightYellow: '#657b83',
      brightBlue: '#839496',
      brightMagenta: '#6c71c4',
      brightCyan: '#93a1a1',
      brightWhite: '#fdf6e3'
    }
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    mode: 'light',
    swatches: ['#fdf6e3', '#586e75', '#268bd2', '#859900', '#b58900', '#dc322f'],
    theme: {
      background: '#fdf6e3',
      foreground: '#586e75',
      cursor: '#586e75',
      cursorAccent: '#fdf6e3',
      selectionBackground: 'rgba(38, 139, 210, 0.22)',
      black: '#073642',
      red: '#dc322f',
      green: '#859900',
      yellow: '#b58900',
      blue: '#268bd2',
      magenta: '#d33682',
      cyan: '#2aa198',
      white: '#eee8d5',
      brightBlack: '#002b36',
      brightRed: '#cb4b16',
      brightGreen: '#586e75',
      brightYellow: '#657b83',
      brightBlue: '#839496',
      brightMagenta: '#6c71c4',
      brightCyan: '#93a1a1',
      brightWhite: '#fdf6e3'
    }
  },
  {
    id: 'nord',
    label: 'Nord',
    mode: 'dark',
    swatches: ['#2e3440', '#d8dee9', '#88c0d0', '#a3be8c', '#ebcb8b', '#bf616a'],
    theme: {
      background: '#2e3440',
      foreground: '#d8dee9',
      cursor: '#88c0d0',
      cursorAccent: '#2e3440',
      selectionBackground: 'rgba(136, 192, 208, 0.28)',
      black: '#3b4252',
      red: '#bf616a',
      green: '#a3be8c',
      yellow: '#ebcb8b',
      blue: '#81a1c1',
      magenta: '#b48ead',
      cyan: '#88c0d0',
      white: '#e5e9f0',
      brightBlack: '#616e88',
      brightRed: '#bf616a',
      brightGreen: '#a3be8c',
      brightYellow: '#ebcb8b',
      brightBlue: '#81a1c1',
      brightMagenta: '#b48ead',
      brightCyan: '#8fbcbb',
      brightWhite: '#eceff4'
    }
  },
  {
    id: 'dracula',
    label: 'Dracula',
    mode: 'dark',
    swatches: ['#21222c', '#f8f8f2', '#8be9fd', '#50fa7b', '#f1fa8c', '#ff5555'],
    theme: {
      background: '#21222c',
      foreground: '#f8f8f2',
      cursor: '#f8f8f2',
      cursorAccent: '#21222c',
      selectionBackground: 'rgba(139, 233, 253, 0.25)',
      black: '#21222c',
      red: '#ff5555',
      green: '#50fa7b',
      yellow: '#f1fa8c',
      blue: '#bd93f9',
      magenta: '#ff79c6',
      cyan: '#8be9fd',
      white: '#f8f8f2',
      brightBlack: '#6272a4',
      brightRed: '#ff6e6e',
      brightGreen: '#69ff94',
      brightYellow: '#ffffa5',
      brightBlue: '#d6acff',
      brightMagenta: '#ff92df',
      brightCyan: '#a4ffff',
      brightWhite: '#ffffff'
    }
  }
];

export function resolveTerminalTheme(
  id: TerminalThemeId,
  resolvedUiTheme: 'dark' | 'light'
): ITheme {
  const effectiveId = id === 'auto' ? (resolvedUiTheme === 'light' ? 'termx-light' : 'termx-dark') : id;
  const preset = TERMINAL_THEMES.find((t) => t.id === effectiveId);
  return preset ? preset.theme : TERMINAL_THEMES[0].theme;
}
