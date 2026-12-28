import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  HardDriveDownload,
  Link2,
  MonitorUp,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
  Unlink2,
  X
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  CursorStyle,
  CustomSyntaxRule,
  DetectedVendor,
  LocalShellType,
  SyntaxCategoryId,
  SyntaxProfile,
  UiDensity
} from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { VENDOR_META, VENDOR_ORDER } from '../../utils/cli-detector';
import {
  buildThemeSyntaxPalette,
  SYNTAX_CATEGORY_META,
  SYNTAX_CATEGORY_ORDER,
  SYNTAX_PROFILE_META,
  SYNTAX_PROFILE_ORDER
} from '../../utils/syntax-dictionary';
import {
  ACCENT_PRESETS,
  APP_THEMES,
  DEFAULT_CUSTOM_ACCENT,
  exportThemeCssSnippet,
  findAppTheme,
  resolveUiThemePreset,
  THEME_CATEGORY_LABELS,
  THEME_CATEGORY_ORDER,
  type ThemeCategory
} from '../../utils/theme-catalog';

type SettingsTab = 'appearance' | 'terminal' | 'x11' | 'profile';

const FONT_PRESETS = [
  '"CaskaydiaMono NF", "Cascadia Code", "JetBrains Mono", Consolas, monospace',
  '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  '"JetBrains Mono", Consolas, monospace',
  '"Fira Code", Consolas, monospace',
  'Consolas, "Courier New", monospace'
];

export function CustomizerModal() {
  const {
    customizerModalOpen,
    setCustomizerModalOpen,
    settings,
    resolvedUiTheme,
    updateSettings,
    selectTheme,
    setThemeLinkMode,
    detectedShells,
    x11Status,
    refreshX11Status,
    applyCustomProfile,
    runAutoImport,
    addToast
  } = useAppStore();

  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [appTitle, setAppTitle] = useState('TermX');
  const [accentColor, setAccentColor] = useState(DEFAULT_CUSTOM_ACCENT);
  const [startupScript, setStartupScript] = useState('');

  const [themeQuery, setThemeQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ThemeCategory | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [separateTarget, setSeparateTarget] = useState<'ui' | 'terminal'>('ui');
  const [newRuleTerm, setNewRuleTerm] = useState('');
  const [newRuleCategory, setNewRuleCategory] = useState<SyntaxCategoryId>('interface');
  const [newRuleRegex, setNewRuleRegex] = useState(false);

  useEffect(() => {
    if (!customizerModalOpen) return;
    void window.termx.customizerGet().then((p) => {
      setAppTitle(p.appTitle);
      setAccentColor(p.accentColor || DEFAULT_CUSTOM_ACCENT);
      setStartupScript(p.startupScript ?? '');
    });
    void refreshX11Status();
  }, [customizerModalOpen]);

  const filteredThemes = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    return APP_THEMES.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (modeFilter !== 'all' && t.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q) ||
        t.chrome.toLowerCase().includes(q) ||
        t.radius.toLowerCase().includes(q) ||
        t.canvas.toLowerCase().includes(q) ||
        THEME_CATEGORY_LABELS[t.category].toLowerCase().includes(q)
      );
    });
  }, [themeQuery, categoryFilter, modeFilter]);

  const categoryCounts = useMemo(() => {
    const map = Object.fromEntries(
      THEME_CATEGORY_ORDER.map((cat) => [cat, 0])
    ) as Record<ThemeCategory, number>;
    for (const t of APP_THEMES) map[t.category]++;
    return map;
  }, []);

  if (!customizerModalOpen) return null;

  const linkMode = settings.themeLinkMode ?? 'unified';
  const prefersLight =
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
  const activeUiPreset = resolveUiThemePreset(settings.uiThemeId, settings.uiTheme, prefersLight);
  const activeTermPreset =
    settings.terminalTheme === 'auto'
      ? activeUiPreset
      : findAppTheme(settings.terminalTheme) ??
        findAppTheme(resolvedUiTheme === 'light' ? 'termx-light' : 'termx-dark') ??
        APP_THEMES[0];

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'appearance', label: `Temas e Modos (${APP_THEMES.length})` },
    { id: 'terminal', label: 'Terminal' },
    { id: 'x11', label: 'SSH e X11' },
    { id: 'profile', label: 'Perfil e Migração' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="popover-surface flex max-h-[88vh] w-full max-w-3xl flex-col rounded-[8px]">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <Sliders className="h-4 w-4 text-fg-muted" />
            <span>Configurações, Modos e Perfil</span>
          </div>
          <button
            onClick={() => setCustomizerModalOpen(false)}
            aria-label="Fechar configurações"
            className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                tab === t.id
                  ? 'border-accent text-fg-primary'
                  : 'border-transparent text-fg-muted hover:text-fg-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
          {tab === 'appearance' && (
            <>
              {/* Unified vs Separated Theme Link Mode */}
              <div
                data-testid="theme-link-mode"
                className="flex flex-col gap-2.5 rounded-[6px] border border-border-subtle bg-canvas p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                    <Palette className="h-3.5 w-3.5" />
                    <span>Modo de aplicação dos temas</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="mode-unified"
                      onClick={() => void setThemeLinkMode('unified')}
                      className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        linkMode === 'unified'
                          ? 'border-accent bg-accent-subtle text-accent-text'
                          : 'border-border-default bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Unificado</span>
                    </button>
                    <button
                      type="button"
                      data-testid="mode-separate"
                      onClick={() => void setThemeLinkMode('separate')}
                      className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        linkMode === 'separate'
                          ? 'border-accent bg-accent-subtle text-accent-text'
                          : 'border-border-default bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary'
                      }`}
                    >
                      <Unlink2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Separado</span>
                    </button>
                  </div>
                </div>

                {/* Live Dual Preview */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div
                    onClick={() => {
                      if (linkMode === 'separate') setSeparateTarget('ui');
                    }}
                    className={`flex cursor-pointer flex-col justify-between gap-1.5 rounded-[5px] border px-2.5 py-2 text-left transition-colors ${
                      linkMode === 'separate' && separateTarget === 'ui'
                        ? 'border-accent bg-accent-subtle'
                        : 'border-border-subtle bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                        Interface (UI)
                      </span>
                      <button
                        type="button"
                        data-testid="copy-theme-css"
                        title="Copiar snippet CSS do contrato universal"
                        onClick={(e) => {
                          e.stopPropagation();
                          void navigator.clipboard
                            .writeText(exportThemeCssSnippet(activeUiPreset))
                            .then(() => addToast('success', 'Tokens CSS copiados'))
                            .catch(() => addToast('error', 'Não foi possível copiar os tokens CSS'));
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-border-default bg-elevated px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-fg-secondary hover:bg-hover hover:text-fg-primary"
                      >
                        <Copy className="h-2.5 w-2.5" />
                        <span>Copiar CSS</span>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[12px] font-medium text-fg-primary">
                          {activeUiPreset.label}
                        </div>
                        <div className="truncate font-mono text-[9px] text-fg-muted">
                          {activeUiPreset.chrome} · {activeUiPreset.radius} · {activeUiPreset.canvas}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {activeUiPreset.swatches.slice(0, 4).map((hex, i) => (
                          <span
                            key={i}
                            className="h-3.5 w-3.5 rounded-[3px] border border-border-default"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={() => {
                      if (linkMode === 'separate') setSeparateTarget('terminal');
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-[5px] border px-2.5 py-1.5 transition-colors ${
                      linkMode === 'separate' && separateTarget === 'terminal'
                        ? 'border-accent bg-accent-subtle'
                        : 'border-border-subtle bg-surface'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                        Terminal {settings.terminalTheme === 'auto' ? '(segue UI)' : ''}
                      </div>
                      <div className="truncate text-[12px] font-medium text-fg-primary">
                        {activeTermPreset.label}
                      </div>
                    </div>
                    <div
                      className="shrink-0 rounded-[4px] border border-border-default px-2 py-1 font-mono text-[10px]"
                      style={{
                        backgroundColor: activeTermPreset.terminal.background,
                        color: activeTermPreset.terminal.foreground
                      }}
                    >
                      <span>XGE0/0/1 </span>
                      <span style={{ color: activeTermPreset.terminal.brightGreen ?? activeTermPreset.terminal.green }}>
                        up
                      </span>{' '}
                      <span style={{ color: activeTermPreset.terminal.brightRed ?? activeTermPreset.terminal.red }}>
                        *down
                      </span>
                    </div>
                  </div>
                </div>

                {linkMode === 'separate' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-fg-muted">Aplicar clique em:</span>
                      <button
                        type="button"
                        data-testid="target-ui"
                        onClick={() => setSeparateTarget('ui')}
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                          separateTarget === 'ui'
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-surface text-fg-secondary hover:bg-hover'
                        }`}
                      >
                        Interface (UI)
                      </button>
                      <button
                        type="button"
                        data-testid="target-terminal"
                        onClick={() => setSeparateTarget('terminal')}
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                          separateTarget === 'terminal'
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-surface text-fg-secondary hover:bg-hover'
                        }`}
                      >
                        Terminal
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {separateTarget === 'terminal' && (
                        <button
                          type="button"
                          onClick={() => void updateSettings({ terminalTheme: 'auto' })}
                          className="btn-ghost px-2 py-0.5 text-[10px]"
                        >
                          Seguir UI (Auto)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void setThemeLinkMode('unified')}
                        className="btn-ghost px-2 py-0.5 text-[10px]"
                      >
                        Igualar ambos
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Search & Category / Mode Filters */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted" />
                    <input
                      data-testid="theme-search"
                      value={themeQuery}
                      onChange={(e) => setThemeQuery(e.target.value)}
                      placeholder={`Buscar entre ${APP_THEMES.length} temas (TurboX, ParksNM, Nord, Dracula, blueprint...)`}
                      className="surface-input pl-8"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'dark', label: 'Escuros' },
                        { id: 'light', label: 'Claros' }
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModeFilter(m.id)}
                        className={`rounded-[4px] border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          modeFilter === m.id
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                      categoryFilter === 'all'
                        ? 'border-accent bg-accent-subtle text-accent-text'
                        : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
                    }`}
                  >
                    Todos ({APP_THEMES.length})
                  </button>
                  {THEME_CATEGORY_ORDER.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                        categoryFilter === cat
                          ? 'border-accent bg-accent-subtle text-accent-text'
                          : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
                      }`}
                    >
                      {THEME_CATEGORY_LABELS[cat]} ({categoryCounts[cat]})
                    </button>
                  ))}
                </div>
              </div>

              {/* 65-Theme Visual Gallery */}
              {filteredThemes.length === 0 ? (
                <div className="rounded-[6px] border border-border-subtle bg-canvas px-4 py-8 text-center text-fg-muted">
                  Nenhum tema encontrado para &ldquo;{themeQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid max-h-[310px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                  {filteredThemes.map((preset) => {
                    const isUi = activeUiPreset.id === preset.id;
                    const isTerm = activeTermPreset.id === preset.id;
                    const active = linkMode === 'unified' ? isUi : separateTarget === 'ui' ? isUi : isTerm;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-theme-card={preset.id}
                        onClick={() =>
                          void selectTheme(preset.id, linkMode === 'unified' ? 'both' : separateTarget)
                        }
                        title={preset.tagline}
                        className={`flex flex-col gap-1.5 rounded-[6px] border p-2 text-left transition-colors ${
                          active
                            ? 'border-accent bg-accent-subtle'
                            : isUi || isTerm
                              ? 'border-border-default bg-elevated hover:bg-hover'
                              : 'border-border-subtle bg-canvas hover:border-border-default hover:bg-hover'
                        }`}
                      >
                        {/* Mini Chrome + Terminal Preview */}
                        <div className="overflow-hidden rounded-[4px] border border-border-default">
                          <div
                            className="flex h-3 items-center gap-1 px-1.5"
                            style={{ backgroundColor: preset.ui['--bg-surface'] }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: preset.ui['--accent'] }}
                            />
                            <span
                              className="h-1 w-6 rounded-full opacity-50"
                              style={{ backgroundColor: preset.ui['--text-secondary'] }}
                            />
                          </div>
                          <div
                            className="flex h-6 items-center gap-1 px-1.5 font-mono text-[9px]"
                            style={{
                              backgroundColor: preset.terminal.background,
                              color: preset.terminal.foreground
                            }}
                          >
                            <span>$</span>
                            <span style={{ color: preset.terminal.brightGreen ?? preset.terminal.green }}>
                              up
                            </span>
                            <span style={{ color: preset.terminal.brightRed ?? preset.terminal.red }}>
                              down
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-medium text-fg-primary">
                            {preset.label}
                          </span>
                          {(isUi || isTerm) && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-accent-subtle px-1 py-0.2 text-[9px] font-semibold text-accent-text">
                              <Check className="h-2.5 w-2.5" />
                              {isUi && isTerm ? 'Ativo' : isUi ? 'UI' : 'Term'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <div className="flex flex-1 gap-0.5">
                            {preset.swatches.map((hex, idx) => (
                              <span
                                key={idx}
                                className="h-2 flex-1 rounded-[1px]"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <span className="shrink-0 text-[9px] text-fg-muted">
                            {preset.badge || (preset.source === 'parksnm' ? 'ParksNM' : 'TermX')}
                          </span>
                        </div>
                        <div className="truncate font-mono text-[9px] text-fg-muted">
                          {preset.chrome}/{preset.radius}/{preset.canvas}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Density & Optional Accent Override */}
              <div className="grid grid-cols-1 gap-3 border-t border-border-subtle pt-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-fg-secondary">
                    Densidade visual
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'comfortable', label: 'Confortável' },
                        { id: 'compact', label: 'Compacta' }
                      ] as Array<{ id: UiDensity; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void updateSettings({ density: opt.id })}
                        className={`rounded-[5px] border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          settings.density === opt.id
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-fg-secondary">
                      Sobrescrever cor de destaque
                    </label>
                    <button
                      type="button"
                      onClick={() => setAccentColor(DEFAULT_CUSTOM_ACCENT)}
                      title="Voltar para a cor nativa do tema"
                      className="inline-flex items-center gap-1 text-[10px] text-fg-muted hover:text-fg-primary"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Cor do tema</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ACCENT_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        onClick={() => setAccentColor(p.hex)}
                        title={p.label}
                        className={`flex h-6 w-6 items-center justify-center rounded-[4px] border ${
                          accentColor.toLowerCase() === p.hex.toLowerCase()
                            ? 'border-fg-primary ring-1 ring-accent'
                            : 'border-border-default'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      aria-label="Escolher cor personalizada"
                      className="h-6 w-8 cursor-pointer rounded border border-border-default bg-canvas p-0.5"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'terminal' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">Fonte</label>
                <div className="flex flex-wrap gap-1.5 pb-1.5">
                  {FONT_PRESETS.map((f) => {
                    const label = f.split(',')[0].replace(/"/g, '');
                    return (
                      <button
                        key={f}
                        onClick={() => void updateSettings({ fontFamily: f })}
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] ${
                          settings.fontFamily === f
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <input
                  value={settings.fontFamily}
                  onChange={(e) => void updateSettings({ fontFamily: e.target.value })}
                  className="surface-input font-mono"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Tamanho da fonte ({settings.fontSize}px)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={10}
                      max={24}
                      value={settings.fontSize}
                      onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                      className="flex-1 accent-accent"
                    />
                    <input
                      type="number"
                      min={10}
                      max={24}
                      value={settings.fontSize}
                      onChange={(e) => {
                        const v = Math.max(10, Math.min(24, Number(e.target.value) || 13));
                        void updateSettings({ fontSize: v });
                      }}
                      className="surface-input w-14 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Scrollback (linhas)
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={100000}
                    step={500}
                    value={settings.scrollback}
                    onChange={(e) =>
                      void updateSettings({
                        scrollback: Math.max(500, Math.min(100000, Number(e.target.value) || 10000))
                      })
                    }
                    className="surface-input tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Estilo do cursor
                  </label>
                  <select
                    value={settings.cursorStyle}
                    onChange={(e) => void updateSettings({ cursorStyle: e.target.value as CursorStyle })}
                    className="surface-input"
                  >
                    <option value="bar">Barra (|)</option>
                    <option value="block">Bloco (█)</option>
                    <option value="underline">Sublinhado (_)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Destaque de sintaxe padrão
                  </label>
                  <select
                    value={settings.defaultSyntaxProfile}
                    onChange={(e) => {
                      const p = e.target.value as SyntaxProfile;
                      void updateSettings({
                        defaultSyntaxProfile: p,
                        defaultSyntaxHighlight: p !== 'off'
                      });
                    }}
                    className="surface-input"
                  >
                    {SYNTAX_PROFILE_ORDER.map((id) => (
                      <option key={id} value={id}>
                        {SYNTAX_PROFILE_META[id].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Shell local padrão
                  </label>
                  <select
                    value={settings.defaultShell ?? ''}
                    onChange={(e) =>
                      void updateSettings({
                        defaultShell: (e.target.value || undefined) as LocalShellType | undefined
                      })
                    }
                    className="surface-input"
                  >
                    <option value="">Detectar automaticamente</option>
                    {detectedShells
                      .filter((s) => s.available)
                      .map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.label}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-fg-secondary">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.cursorBlink}
                    onChange={(e) => void updateSettings({ cursorBlink: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Cursor piscante</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.copyOnSelect}
                    onChange={(e) => void updateSettings({ copyOnSelect: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Copiar ao selecionar</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.rightClickPaste}
                    onChange={(e) => void updateSettings({ rightClickPaste: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Colar com botão direito</span>
                </label>
              </div>

              {/* Automatic CLI & Vendor Theme Detection */}
              <div className="space-y-2.5 rounded-[6px] border border-border-subtle bg-canvas p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[12px] font-semibold text-fg-primary">
                      Detecção Automática (CLI e Perfil)
                    </div>
                    <div className="text-[11px] text-fg-muted">
                      Identifica o equipamento no banner/prompt e aplica filtro de cor e tema automaticamente.
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-[11px] text-fg-secondary">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      data-testid="toggle-auto-detect"
                      type="checkbox"
                      checked={settings.autoDetectProfile !== false}
                      onChange={(e) => void updateSettings({ autoDetectProfile: e.target.checked })}
                      className="accent-accent"
                    />
                    <span>Detectar fabricante/perfil automaticamente</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      data-testid="toggle-auto-vendor-theme"
                      type="checkbox"
                      checked={settings.autoThemeByDevice !== false}
                      onChange={(e) => void updateSettings({ autoThemeByDevice: e.target.checked })}
                      className="accent-accent"
                    />
                    <span>Aplicar tema por fabricante automaticamente</span>
                  </label>
                </div>

                {settings.autoThemeByDevice !== false && (
                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    {VENDOR_ORDER.map((v: DetectedVendor) => {
                      const vm = VENDOR_META[v];
                      const currentVal = settings.vendorThemes?.[v] ?? vm.defaultThemeId;
                      return (
                        <div key={v} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${vm.badgeClass}`}>
                            {vm.label}
                          </span>
                          <select
                            value={currentVal}
                            onChange={(e) =>
                              void updateSettings({
                                vendorThemes: {
                                  ...(settings.vendorThemes ?? {}),
                                  [v]: e.target.value
                                }
                              })
                            }
                            className="surface-input w-40 py-0.5 text-[11px]"
                          >
                            <option value="auto">Seguir tema padrão</option>
                            {THEME_CATEGORY_ORDER.map((cat) => (
                              <optgroup key={cat} label={THEME_CATEGORY_LABELS[cat]}>
                                {APP_THEMES.filter((t) => t.category === cat).map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.label}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Theme-Coherent Color Dictionary */}
              {(() => {
                const palette = buildThemeSyntaxPalette(activeTermPreset.terminal);
                const disabledList = settings.disabledSyntaxCategories ?? [];
                const customRules = settings.customSyntaxRules ?? [];
                const toggleCategory = (catId: SyntaxCategoryId) => {
                  const next = disabledList.includes(catId)
                    ? disabledList.filter((id) => id !== catId)
                    : [...disabledList, catId];
                  void updateSettings({ disabledSyntaxCategories: next });
                };
                const addCustomRule = (ev: React.FormEvent) => {
                  ev.preventDefault();
                  const term = newRuleTerm.trim();
                  if (!term) return;
                  if (newRuleRegex) {
                    try {
                      new RegExp(term, 'gi');
                    } catch {
                      addToast('error', 'Expressão regular inválida');
                      return;
                    }
                  }
                  const rule: CustomSyntaxRule = {
                    id: uuidv4(),
                    term,
                    category: newRuleCategory,
                    isRegex: newRuleRegex,
                    enabled: true
                  };
                  void updateSettings({ customSyntaxRules: [...customRules, rule] });
                  setNewRuleTerm('');
                  setNewRuleRegex(false);
                };
                const removeRule = (id: string) => {
                  void updateSettings({ customSyntaxRules: customRules.filter((r) => r.id !== id) });
                };

                return (
                  <div className="space-y-3 border-t border-border-subtle pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-semibold text-fg-primary">
                          Dicionário de Cores (coerente com {activeTermPreset.label})
                        </div>
                        <div className="text-[11px] text-fg-muted">
                          Cores adaptadas em TrueColor automaticamente ao tema ativo do terminal.
                        </div>
                      </div>
                    </div>

                    {/* Live Preview (MikroTik + Huawei/OLT + Linux) */}
                    <div
                      className="space-y-0.5 rounded-[6px] border border-border-default p-2.5 font-mono text-[11px] leading-relaxed"
                      style={{
                        backgroundColor: activeTermPreset.terminal.background,
                        color: activeTermPreset.terminal.foreground
                      }}
                    >
                      <div>
                        <span style={{ color: palette.interface.hex }}>/ip/route/print</span>{' '}
                        <span style={{ color: palette.warning.hex }}>BGP</span>{' '}
                        <span style={{ color: palette.address.hex }}>AS262589</span>{' '}
                        <span style={{ color: palette.address.hex }}>10.255.0.1/30</span>{' '}
                        <span style={{ color: palette.interface.hex }}>sfp-sfpplus1</span>{' '}
                        <span style={{ color: palette.success.hex, fontWeight: 600 }}>established</span>
                      </div>
                      <div>
                        <span style={{ color: palette.interface.hex }}>XGE0/0/1</span>{' '}
                        <span style={{ color: palette.success.hex, fontWeight: 600 }}>up(s)</span>{' '}
                        <span style={{ color: palette.hardware.hex }}>prks00d06241</span>{' '}
                        <span style={{ color: palette.success.hex, fontWeight: 600 }}>-18.4 dBm</span>{' '}
                        <span style={{ color: palette.warning.hex, fontWeight: 600 }}>-25.2 dBm</span>{' '}
                        <span style={{ color: palette.critical.hex, fontWeight: 600 }}>-29.8 dBm</span>{' '}
                        <span style={{ color: palette.critical.hex, fontWeight: 600 }}>dying-gasp</span>
                      </div>
                      <div>
                        <span style={{ color: palette.muted.hex }}>2026-12-27 10:35:01</span>{' '}
                        <span style={{ color: palette.critical.hex, fontWeight: 600 }}>ERROR</span>{' '}
                        <span style={{ color: palette.hardware.hex }}>a4be-2b11-3c4d</span>{' '}
                        <span style={{ color: palette.interface.hex }}>Vlanif1210</span>{' '}
                        <span style={{ color: palette.critical.hex, fontWeight: 600 }}>*down</span>{' '}
                        <span style={{ color: palette.warning.hex }}>QinQ</span>
                      </div>
                    </div>

                    {/* 7 Category Toggle Cards */}
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {SYNTAX_CATEGORY_ORDER.map((catId) => {
                        const meta = SYNTAX_CATEGORY_META[catId];
                        const enabled = !disabledList.includes(catId);
                        const color = palette[catId].hex;
                        return (
                          <label
                            key={catId}
                            data-syntax-category={catId}
                            className={`flex cursor-pointer items-start gap-2 rounded-[5px] border px-2.5 py-2 transition-colors ${
                              enabled
                                ? 'border-border-default bg-canvas hover:bg-hover'
                                : 'border-border-subtle bg-canvas/50 opacity-55'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={() => toggleCategory(catId)}
                              className="mt-0.5 accent-accent"
                            />
                            <span
                              className="mt-0.5 h-3 w-3 shrink-0 rounded-[3px] border border-border-default"
                              style={{ backgroundColor: color }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[11px] font-medium text-fg-primary">
                                {meta.label}
                              </div>
                              <div className="truncate font-mono text-[10px] text-fg-muted">
                                {meta.examples}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {/* Custom User Dictionary Rules */}
                    <div className="space-y-2 rounded-[6px] border border-border-subtle bg-canvas p-2.5">
                      <div className="text-[11px] font-medium text-fg-secondary">
                        Palavras personalizadas (prioridade máxima)
                      </div>
                      <form
                        data-testid="custom-syntax-form"
                        onSubmit={addCustomRule}
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        <input
                          value={newRuleTerm}
                          onChange={(e) => setNewRuleTerm(e.target.value)}
                          placeholder="Ex.: S6730, DM4360, OLT-PARAISO"
                          className="surface-input min-w-[160px] flex-1 font-mono"
                        />
                        <select
                          value={newRuleCategory}
                          onChange={(e) => setNewRuleCategory(e.target.value as SyntaxCategoryId)}
                          className="surface-input w-36"
                        >
                          {SYNTAX_CATEGORY_ORDER.map((id) => (
                            <option key={id} value={id}>
                              {SYNTAX_CATEGORY_META[id].shortLabel}
                            </option>
                          ))}
                        </select>
                        <label className="flex cursor-pointer items-center gap-1 px-1 text-[11px] text-fg-secondary">
                          <input
                            type="checkbox"
                            checked={newRuleRegex}
                            onChange={(e) => setNewRuleRegex(e.target.checked)}
                            className="accent-accent"
                          />
                          <span>Regex</span>
                        </label>
                        <button type="submit" className="btn-primary h-7 px-2.5 text-[11px]">
                          <Plus className="h-3.5 w-3.5" />
                          <span>Adicionar</span>
                        </button>
                      </form>

                      {customRules.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {customRules.map((rule) => (
                            <span
                              key={rule.id}
                              data-custom-rule={rule.term}
                              className="inline-flex items-center gap-1.5 rounded-[4px] border border-border-default bg-surface px-2 py-0.5 font-mono text-[10px] text-fg-primary"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: palette[rule.category].hex }}
                              />
                              <span>{rule.term}</span>
                              <span className="font-sans text-[9px] text-fg-muted">
                                ({SYNTAX_CATEGORY_META[rule.category].shortLabel}{rule.isRegex ? ' · regex' : ''})
                              </span>
                              <button
                                type="button"
                                onClick={() => removeRule(rule.id)}
                                aria-label={`Remover ${rule.term}`}
                                className="text-fg-muted hover:text-danger-text"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'x11' && (
            <div className="space-y-4">
              <div className="rounded-[6px] border border-border-subtle bg-canvas p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <MonitorUp className="h-4 w-4 text-fg-muted" />
                    <div>
                      <div className="font-medium text-fg-primary">Servidor X11 (VcXsrv / Xming)</div>
                      <div className="text-[11px] text-fg-muted">
                        {x11Status.available
                          ? `Display :${x11Status.display} · ${x11Status.running ? 'Ativo' : 'Parado'} (Composite/RANDR/GLX)`
                          : 'Coloque vcxsrv.exe em termx-data/xserver/ ou instale o VcXsrv'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const next = x11Status.running
                        ? await window.termx.x11Stop()
                        : await window.termx.x11Start(0);
                      await refreshX11Status();
                      if (next.error) addToast('info', next.error);
                    }}
                    className={x11Status.running ? 'btn-danger py-1 text-[11px]' : 'btn-primary py-1 text-[11px]'}
                  >
                    {x11Status.running ? 'Parar X11' : 'Iniciar X11'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Bloqueio automático do cofre por inatividade (minutos, 0 desativa)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={settings.autoLockMinutes}
                  onChange={(e) =>
                    void updateSettings({
                      autoLockMinutes: Math.max(0, Math.min(240, Number(e.target.value) || 0))
                    })
                  }
                  className="surface-input w-28 tabular-nums"
                />
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Título da janela
                </label>
                <input
                  value={appTitle}
                  onChange={(e) => setAppTitle(e.target.value)}
                  className="surface-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Script de inicialização de shells locais
                </label>
                <textarea
                  rows={4}
                  value={startupScript}
                  onChange={(e) => setStartupScript(e.target.value)}
                  placeholder="Variáveis de ambiente ou comandos executados ao abrir um shell local..."
                  className="surface-input font-mono"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  onClick={async () => {
                    const res = await window.termx.customizerExportPortable();
                    if (res) {
                      addToast('success', `Perfil portátil exportado (${res.filesCopied} arquivos)`);
                    }
                  }}
                  className="btn-secondary"
                >
                  <HardDriveDownload className="h-3.5 w-3.5" />
                  <span>Exportar perfil portátil</span>
                </button>
                <button onClick={() => void runAutoImport(true)} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sincronizar Moba/PuTTY/SSH</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-4 py-3">
          <button onClick={() => setCustomizerModalOpen(false)} className="btn-secondary">
            Fechar
          </button>
          <button
            onClick={async () => {
              const saved = await window.termx.customizerSave({ appTitle, accentColor, startupScript });
              applyCustomProfile(saved);
              addToast('success', 'Perfil salvo');
              setCustomizerModalOpen(false);
            }}
            className="btn-primary"
          >
            Salvar perfil
          </button>
        </div>
      </div>
    </div>
  );
}
