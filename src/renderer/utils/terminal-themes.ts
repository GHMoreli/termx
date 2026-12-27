import type { ITheme } from '@xterm/xterm';
import type { TerminalThemeId } from '../../shared/types';
import { APP_THEMES, findAppTheme } from './theme-catalog';

export interface TerminalThemePreset {
  id: string;
  label: string;
  mode: 'dark' | 'light';
  swatches: string[];
  theme: ITheme;
}

export const TERMINAL_THEMES: TerminalThemePreset[] = APP_THEMES.map((t) => ({
  id: t.id,
  label: t.label,
  mode: t.mode,
  swatches: t.swatches,
  theme: t.terminal
}));

export function resolveTerminalTheme(
  id: TerminalThemeId,
  resolvedUiTheme: 'dark' | 'light',
  uiThemeId?: string
): ITheme {
  if (id === 'auto') {
    if (uiThemeId) {
      const uiPreset = findAppTheme(uiThemeId);
      if (uiPreset) return uiPreset.terminal;
    }
    const fallback = findAppTheme(resolvedUiTheme === 'light' ? 'termx-light' : 'termx-dark');
    return fallback ? fallback.terminal : APP_THEMES[0].terminal;
  }
  const preset = findAppTheme(id);
  if (preset) return preset.terminal;
  const fallback = findAppTheme(resolvedUiTheme === 'light' ? 'termx-light' : 'termx-dark');
  return fallback ? fallback.terminal : APP_THEMES[0].terminal;
}
