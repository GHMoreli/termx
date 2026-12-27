import type { ITheme } from '@xterm/xterm';
import type { CustomSyntaxRule, SyntaxCategoryId, SyntaxProfile } from '../../shared/types';
import {
  BUILTIN_SYNTAX_RULES,
  buildThemeSyntaxPalette,
  SYNTAX_CATEGORY_META,
  type ThemeSyntaxPalette
} from './syntax-dictionary';

const ANSI_ESCAPE_RE = /(\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_])/g;
const RESET = '\x1b[0m';

interface CompiledRule {
  pattern: RegExp;
  open: string;
}

export interface SyntaxHighlightOptions {
  theme?: ITheme;
  customRules?: CustomSyntaxRule[];
  disabledCategories?: SyntaxCategoryId[];
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function openAnsiFor(
  category: SyntaxCategoryId,
  palette: ThemeSyntaxPalette | null,
  underline?: boolean,
  legacyAnsi?: string
): string {
  if (palette) {
    return underline ? palette[category].underlineAnsi : palette[category].ansi;
  }
  return legacyAnsi ?? SYNTAX_CATEGORY_META[category].fallbackAnsi;
}

function compileCustomRules(
  customRules: CustomSyntaxRule[] | undefined,
  disabledSet: Set<SyntaxCategoryId>,
  palette: ThemeSyntaxPalette | null
): CompiledRule[] {
  if (!customRules || customRules.length === 0) return [];
  const compiled: CompiledRule[] = [];
  for (const rule of customRules) {
    if (!rule.enabled || !rule.term.trim() || disabledSet.has(rule.category)) continue;
    try {
      const source = rule.isRegex ? rule.term : `(?<![A-Za-z0-9_-])${escapeRegExp(rule.term.trim())}(?![A-Za-z0-9_-])`;
      compiled.push({
        pattern: new RegExp(source, 'gi'),
        open: openAnsiFor(rule.category, palette)
      });
    } catch {
      // Ignore malformed user regex so terminal output never crashes
    }
  }
  return compiled;
}

function buildRules(
  profile: SyntaxProfile,
  options?: SyntaxHighlightOptions
): CompiledRule[] {
  if (profile === 'off') return [];
  const disabledSet = new Set<SyntaxCategoryId>(options?.disabledCategories ?? []);
  const palette = options?.theme ? buildThemeSyntaxPalette(options.theme) : null;

  const rules: CompiledRule[] = [
    // User dictionary terms take priority over built-ins
    ...compileCustomRules(options?.customRules, disabledSet, palette)
  ];

  for (const entry of BUILTIN_SYNTAX_RULES) {
    if (disabledSet.has(entry.category)) continue;
    if (!entry.profiles.includes(profile)) continue;
    rules.push({
      pattern: entry.pattern,
      open: openAnsiFor(entry.category, palette, entry.underline, entry.legacyAnsi)
    });
  }
  return rules;
}

function highlightPlainSegment(segment: string, rules: CompiledRule[]): string {
  if (!segment || rules.length === 0) return segment;

  const matches: Array<{ start: number; end: number; open: string }> = [];

  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(segment)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (end === start) {
        rule.pattern.lastIndex++;
        continue;
      }
      const overlaps = matches.some((existing) => start < existing.end && end > existing.start);
      if (!overlaps) {
        matches.push({ start, end, open: rule.open });
      }
    }
  }

  if (matches.length === 0) return segment;
  matches.sort((a, b) => a.start - b.start);

  let out = '';
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      out += segment.slice(cursor, m.start);
    }
    out += `${m.open}${segment.slice(m.start, m.end)}${RESET}`;
    cursor = m.end;
  }
  if (cursor < segment.length) {
    out += segment.slice(cursor);
  }
  return out;
}

export function highlightTerminalOutput(
  chunk: string,
  profile: SyntaxProfile = 'syslog',
  options?: SyntaxHighlightOptions
): string {
  if (!chunk || profile === 'off') return chunk;
  const rules = buildRules(profile, options);
  if (rules.length === 0) return chunk;
  const parts = chunk.split(ANSI_ESCAPE_RE);
  if (parts.length === 1) {
    return highlightPlainSegment(chunk, rules);
  }

  let sgrActive = false;
  let result = '';

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('\x1b')) {
      result += part;
      if (part.startsWith('\x1b[') && part.endsWith('m')) {
        const params = part.slice(2, -1);
        sgrActive = params !== '' && params !== '0' && params !== '00';
      }
    } else {
      result += sgrActive ? part : highlightPlainSegment(part, rules);
    }
  }
  return result;
}
