import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  Eraser,
  Palette,
  RotateCcw,
  Search,
  StickyNote,
  UserCog,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebglAddon } from '@xterm/addon-webgl';
import { WebLinksAddon } from '@xterm/addon-web-links';
import type { RemoteMetrics } from '../../../shared/types';
import { useAppStore, type TerminalTab } from '../../store/useAppStore';
import {
  detectVendorFromCliText,
  resolveTabTerminalThemeId,
  VENDOR_META
} from '../../utils/cli-detector';
import {
  DEVICE_TYPE_META,
  ENV_META,
  inferCredentialRole,
  ROLE_META
} from '../../utils/credential-meta';
import { SYNTAX_PROFILE_META, SYNTAX_PROFILE_ORDER } from '../../utils/syntax-dictionary';
import { highlightTerminalOutput } from '../../utils/syntax-highlighter';
import { resolveTerminalTheme } from '../../utils/terminal-themes';
import { RemoteMetricsStrip } from './RemoteMetricsStrip';

interface Props {
  tab: TerminalTab;
  isActive: boolean;
}

const OSC7_RE = /\x1b\]7;file:\/\/[^/]*(\/[^\x07\x1b]*)(?:\x07|\x1b\\)/;
const EMPTY_METRICS_HISTORY: RemoteMetrics[] = [];
const MAX_RAW_BUFFER = 262_144;

export function TerminalPane({ tab, isActive }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);

  const settings = useAppStore((s) => s.settings);
  const resolvedUiTheme = useAppStore((s) => s.resolvedUiTheme);
  const credentials = useAppStore((s) => s.credentials);
  const sendTerminalInput = useAppStore((s) => s.sendTerminalInput);
  const notifyTerminalCwd = useAppStore((s) => s.notifyTerminalCwd);
  const reconnectTab = useAppStore((s) => s.reconnectTab);
  const openConnectAsPrompt = useAppStore((s) => s.openConnectAsPrompt);
  const setTabSyntaxProfile = useAppStore((s) => s.setTabSyntaxProfile);
  const setTabDetectedVendor = useAppStore((s) => s.setTabDetectedVendor);
  const metrics = useAppStore((s) => s.metricsByConnection[tab.id]);
  const metricsHistory = useAppStore((s) => s.metricsHistoryByConnection[tab.id]) ?? EMPTY_METRICS_HISTORY;
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addToast = useAppStore((s) => s.addToast);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [showMetrics, setShowMetrics] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);
  const notesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notesOpen) return;
    const onDown = (e: MouseEvent) => {
      if (notesRef.current && !notesRef.current.contains(e.target as Node)) {
        setNotesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotesOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [notesOpen]);

  const profileRef = useRef(tab.syntaxProfile);
  profileRef.current = tab.syntaxProfile;
  const effectiveTermThemeId = resolveTabTerminalThemeId(settings, tab.detectedVendor);
  const activeTermTheme = resolveTerminalTheme(effectiveTermThemeId, resolvedUiTheme, settings.uiThemeId);
  const termThemeRef = useRef(activeTermTheme);
  termThemeRef.current = activeTermTheme;
  const detectedVendorRef = useRef(tab.detectedVendor);
  detectedVendorRef.current = tab.detectedVendor;
  const autoDetectRef = useRef(settings.autoDetectProfile !== false);
  autoDetectRef.current = settings.autoDetectProfile !== false;
  const customRulesRef = useRef(settings.customSyntaxRules);
  customRulesRef.current = settings.customSyntaxRules;
  const disabledCategoriesRef = useRef(settings.disabledSyntaxCategories);
  disabledCategoriesRef.current = settings.disabledSyntaxCategories;
  const copyOnSelectRef = useRef(settings.copyOnSelect);
  copyOnSelectRef.current = settings.copyOnSelect;
  const rawBufferRef = useRef('');
  const tailFragRef = useRef('');
  const tailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recolorMountedRef = useRef(false);
  const usesPty = Boolean(tab.usesPty || tab.protocol === 'local' || tab.protocol === 'mosh');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      allowProposedApi: true,
      cursorBlink: settings.cursorBlink,
      cursorStyle: settings.cursorStyle,
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      scrollback: settings.scrollback,
      theme: activeTermTheme
    });

    const fitAddon = new FitAddon();
    const searchAddon = new SearchAddon();
    const webLinksAddon = new WebLinksAddon();
    const unicode11Addon = new Unicode11Addon();

    term.loadAddon(fitAddon);
    term.loadAddon(searchAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(unicode11Addon);
    term.unicode.activeVersion = '11';
    term.open(el);

    let webglAddon: WebglAddon | null = null;
    try {
      webglAddon = new WebglAddon();
      webglAddon.onContextLoss(() => {
        try {
          webglAddon?.dispose();
        } catch {
          // Fallback silently to DOM renderer on WebGL context loss
        }
        webglAddon = null;
      });
      term.loadAddon(webglAddon);
    } catch {
      // Headless or unsupported GPU: fall back cleanly to DOM renderer
      webglAddon = null;
    }

    terminalRef.current = term;
    fitAddonRef.current = fitAddon;
    searchAddonRef.current = searchAddon;

    const doFit = () => {
      try {
        fitAddon.fit();
        if (usesPty) {
          window.termx.resizePty(tab.id, term.cols, term.rows);
        } else if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
          window.termx.resizeSsh(tab.id, term.cols, term.rows);
        } else if (tab.protocol === 'telnet') {
          window.termx.resizeTelnet(tab.id, term.cols, term.rows);
        }
      } catch {
        // Ignore fit while unmounted
      }
    };

    requestAnimationFrame(doFit);

    const observer = new ResizeObserver(() => requestAnimationFrame(doFit));
    observer.observe(el);

    const selDispose = term.onSelectionChange(() => {
      if (!copyOnSelectRef.current) return;
      const sel = term.getSelection();
      if (sel) {
        void navigator.clipboard.writeText(sel).catch(() => {
          // Clipboard may be unavailable when unfocused
        });
      }
    });

    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type === 'keydown' && ev.ctrlKey && ev.shiftKey && ev.code === 'KeyF') {
        setSearchOpen((v) => !v);
        return false;
      }
      if (ev.type === 'keydown' && ev.ctrlKey && ev.shiftKey && ev.code === 'KeyC') {
        const sel = term.getSelection();
        if (sel) void navigator.clipboard.writeText(sel);
        return false;
      }
      if (ev.type === 'keydown' && ev.ctrlKey && ev.shiftKey && ev.code === 'KeyV') {
        void navigator.clipboard.readText().then((txt) => {
          if (txt) sendTerminalInput(tab.id, txt, true);
        });
        return false;
      }
      return true;
    });

    const dataDispose = term.onData((rawData) => {
      let data = rawData;
      if (tab.protocol === 'serial') {
        if (tab.session?.serialLocalEcho) term.write(rawData);
        if (rawData === '\r' && tab.session?.serialLineEnding === 'lf') data = '\n';
        else if (rawData === '\r' && tab.session?.serialLineEnding === 'crlf') data = '\r\n';
      }
      sendTerminalInput(tab.id, data, true);
      if ((tab.protocol === 'ssh' || tab.protocol === 'scp') && !usesPty && rawData.includes('\r')) {
        notifyTerminalCwd(tab.id);
      }
    });

    const writeHighlighted = (text: string) => {
      if (!text) return;
      rawBufferRef.current += text;
      if (rawBufferRef.current.length > MAX_RAW_BUFFER) {
        rawBufferRef.current = rawBufferRef.current.slice(-MAX_RAW_BUFFER);
      }
      term.write(
        highlightTerminalOutput(text, profileRef.current, {
          theme: termThemeRef.current,
          customRules: customRulesRef.current,
          disabledCategories: disabledCategoriesRef.current
        })
      );
    };

    const onData = (payload: { id: string; data: string }) => {
      if (payload.id !== tab.id) return;
      if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
        const oscMatch = payload.data.match(OSC7_RE);
        if (oscMatch?.[1]) {
          notifyTerminalCwd(tab.id, decodeURIComponent(oscMatch[1]));
        }
      }
      if (autoDetectRef.current) {
        const detected = detectVendorFromCliText(payload.data);
        if (detected && detected !== detectedVendorRef.current) {
          detectedVendorRef.current = detected;
          setTabDetectedVendor(tab.id, detected);
        }
      }
      if (tailTimerRef.current) {
        clearTimeout(tailTimerRef.current);
        tailTimerRef.current = null;
      }
      const combined = tailFragRef.current + payload.data;
      tailFragRef.current = '';

      if (
        !usesPty &&
        combined.length > 2 &&
        !combined.includes('\x1b') &&
        /[A-Za-z0-9_.*#/-]$/.test(combined)
      ) {
        const splitIdx =
          Math.max(
            combined.lastIndexOf('\n'),
            combined.lastIndexOf('\r'),
            combined.lastIndexOf(' '),
            combined.lastIndexOf('\t')
          ) + 1;
        if (splitIdx > 0 && combined.length - splitIdx <= 32) {
          writeHighlighted(combined.slice(0, splitIdx));
          tailFragRef.current = combined.slice(splitIdx);
          tailTimerRef.current = setTimeout(() => {
            const frag = tailFragRef.current;
            tailFragRef.current = '';
            tailTimerRef.current = null;
            writeHighlighted(frag);
          }, 16);
          return;
        }
      }
      writeHighlighted(combined);
    };

    const onClosed = (label: string) => (payload: { id: string; exitCode?: number }) => {
      if (payload.id !== tab.id) return;
      const code = payload.exitCode !== undefined ? ` (código ${payload.exitCode})` : '';
      term.writeln(`\r\n\x1b[90m[${label} encerrado${code}]\x1b[0m`);
    };

    let unsubOutput: () => void;
    let unsubExit: () => void;
    if (usesPty) {
      unsubOutput = window.termx.onPtyData(onData);
      unsubExit = window.termx.onPtyExit(onClosed('Processo'));
    } else if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
      unsubOutput = window.termx.onSshData(onData);
      unsubExit = window.termx.onSshExit(onClosed(tab.protocol.toUpperCase()));
    } else if (tab.protocol === 'serial') {
      unsubOutput = window.termx.onSerialData(onData);
      unsubExit = window.termx.onSerialExit(onClosed('Serial'));
    } else {
      unsubOutput = window.termx.onTelnetData(onData);
      unsubExit = window.termx.onTelnetExit(onClosed(tab.protocol.toUpperCase()));
    }

    return () => {
      observer.disconnect();
      selDispose.dispose();
      dataDispose.dispose();
      if (tailTimerRef.current) {
        clearTimeout(tailTimerRef.current);
        tailTimerRef.current = null;
      }
      tailFragRef.current = '';
      unsubOutput();
      unsubExit();
      try {
        webglAddon?.dispose();
      } catch {
        // Ignore dispose errors
      }
      term.dispose();
      terminalRef.current = null;
    };
  }, [tab.id]);

  // Live instant re-coloring of existing output when syntax profile, theme, or custom dictionary changes
  useEffect(() => {
    if (!recolorMountedRef.current) {
      recolorMountedRef.current = true;
      return;
    }
    const term = terminalRef.current;
    if (!term || !rawBufferRef.current) return;
    if (term.buffer.active.type !== 'normal') return;
    const nextTheme = resolveTerminalTheme(effectiveTermThemeId, resolvedUiTheme, settings.uiThemeId);
    const highlighted = highlightTerminalOutput(rawBufferRef.current, tab.syntaxProfile, {
      theme: nextTheme,
      customRules: settings.customSyntaxRules,
      disabledCategories: settings.disabledSyntaxCategories
    });
    // Use VT erase sequences instead of term.reset() so @xterm/addon-webgl never
    // reads undefined lines during a queued RenderDebouncer frame.
    term.write(`\x1b[2J\x1b[3J\x1b[H${highlighted}`, () => {
      try {
        term.refresh(0, Math.max(0, term.rows - 1));
      } catch {
        // Ignore refresh if disposed mid-frame
      }
    });
  }, [
    tab.syntaxProfile,
    tab.detectedVendor,
    effectiveTermThemeId,
    settings.terminalTheme,
    settings.uiThemeId,
    settings.autoThemeByDevice,
    settings.vendorThemes,
    resolvedUiTheme,
    settings.customSyntaxRules,
    settings.disabledSyntaxCategories
  ]);

  // Reactively apply terminal settings & theme changes to open terminals
  useEffect(() => {
    const term = terminalRef.current;
    if (!term) return;
    term.options.fontSize = settings.fontSize;
    term.options.fontFamily = settings.fontFamily;
    term.options.scrollback = settings.scrollback;
    term.options.cursorStyle = settings.cursorStyle;
    term.options.cursorBlink = settings.cursorBlink;
    term.options.theme = resolveTerminalTheme(effectiveTermThemeId, resolvedUiTheme, settings.uiThemeId);
    requestAnimationFrame(() => {
      try {
        fitAddonRef.current?.fit();
      } catch {
        // Ignore fit during teardown
      }
    });
  }, [
    settings.fontSize,
    settings.fontFamily,
    settings.scrollback,
    settings.cursorStyle,
    settings.cursorBlink,
    effectiveTermThemeId,
    settings.terminalTheme,
    settings.uiThemeId,
    settings.autoThemeByDevice,
    settings.vendorThemes,
    resolvedUiTheme
  ]);

  useEffect(() => {
    if (isActive) {
      requestAnimationFrame(() => {
        try {
          fitAddonRef.current?.fit();
        } catch {
          // Ignore fit during teardown
        }
        terminalRef.current?.focus();
      });
    }
  }, [isActive]);

  const handleSaveLog = async () => {
    const term = terminalRef.current;
    if (!term) return;
    const buffer = term.buffer.active;
    const lines: string[] = [];
    for (let i = 0; i < buffer.length; i++) {
      const line = buffer.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    const safeName = tab.title.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'terminal';
    try {
      const saved = await window.termx.toolsSaveTextDialog(
        lines.join('\n'),
        `${safeName}.log`,
        'Salvar saída do terminal'
      );
      if (saved) addToast('success', `Saída salva em ${saved.split(/[\\/]/).pop()}`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Erro ao salvar saída');
    }
  };

  const runSearch = (direction: 'next' | 'prev', query = searchQuery) => {
    if (!query) return;
    const opts = { caseSensitive, regex: useRegex };
    if (direction === 'prev') searchAddonRef.current?.findPrevious(query, opts);
    else searchAddonRef.current?.findNext(query, opts);
  };

  const termTheme = activeTermTheme;
  const endpointLabel = tab.session?.host
    ? `${tab.session.username ? `${tab.session.username}@` : ''}${tab.session.host}:${tab.session.port ?? ''}`
    : tab.session?.serialPort
      ? `${tab.session.serialPort} @ ${tab.session.serialBaudRate ?? 115200}`
      : tab.shellType?.toUpperCase() || tab.protocol.toUpperCase();

  const activeCred = tab.session?.credentialId
    ? credentials.find((c) => c.id === tab.session?.credentialId)
    : undefined;
  const activeRole =
    tab.protocol !== 'local' && (activeCred || tab.session?.username)
      ? activeCred?.role ?? inferCredentialRole(tab.session?.username)
      : undefined;
  const activeRoleMeta = activeRole ? ROLE_META[activeRole] : undefined;
  const envMeta = tab.session?.environment ? ENV_META[tab.session.environment] : undefined;
  const deviceMeta = tab.session?.deviceType ? DEVICE_TYPE_META[tab.session.deviceType] : undefined;
  const hasNotes = Boolean(tab.session?.notes || activeCred?.notes);

  const cycleSyntax = () => {
    const idx = SYNTAX_PROFILE_ORDER.indexOf(tab.syntaxProfile);
    const next = SYNTAX_PROFILE_ORDER[(idx + 1) % SYNTAX_PROFILE_ORDER.length];
    setTabSyntaxProfile(tab.id, next);
  };

  const statusDot =
    tab.status === 'connected'
      ? 'bg-status-ok'
      : tab.status === 'connecting'
        ? 'bg-status-warn'
        : tab.status === 'error'
          ? 'bg-status-err'
          : 'bg-fg-muted';

  return (
    <div className="relative flex h-full w-full flex-col bg-canvas">
      {/* Compact Terminal Toolbar */}
      <div className="flex h-[28px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-elevated px-2 text-[11px] text-fg-secondary select-none">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} />
          <span className="truncate font-mono text-[10px] text-fg-secondary">{endpointLabel}</span>
          {activeRoleMeta && (
            <span
              data-testid="terminal-role-badge"
              title={`Nível de acesso: ${activeRoleMeta.label}${activeCred ? ` (${activeCred.label})` : ''}`}
              className={`hidden shrink-0 rounded px-1.5 py-0.2 text-[9px] font-semibold leading-tight sm:inline-flex ${activeRoleMeta.badgeClass}`}
            >
              {activeRoleMeta.shortLabel}
            </span>
          )}
          {envMeta && (
            <span className={`hidden shrink-0 rounded px-1.5 py-0.2 text-[9px] font-semibold leading-tight md:inline-flex ${envMeta.badgeClass}`}>
              {envMeta.shortLabel}
            </span>
          )}
          {deviceMeta && (
            <span className={`hidden shrink-0 rounded px-1.5 py-0.2 text-[9px] font-medium leading-tight lg:inline-flex ${deviceMeta.badgeClass}`}>
              {deviceMeta.shortLabel}
            </span>
          )}
          {(tab.status === 'closed' || tab.status === 'error') && (
            <button
              onClick={() => void reconnectTab(tab.id)}
              className="shrink-0 whitespace-nowrap rounded bg-accent-subtle px-1.5 py-0.2 text-[10px] font-medium text-accent-text hover:underline"
            >
              Reconectar
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {hasNotes && (
            <div ref={notesRef} className="relative">
              <button
                onClick={() => setNotesOpen((v) => !v)}
                title="Notas da VM e do usuário"
                aria-label="Ver notas"
                className={`flex h-5 items-center gap-1 rounded px-1.5 text-[10px] font-medium whitespace-nowrap hover:bg-hover hover:text-fg-primary ${
                  notesOpen ? 'bg-accent-subtle text-accent-text' : 'text-status-warn-text'
                }`}
              >
                <StickyNote className="h-3 w-3 shrink-0" />
                <span className="hidden md:inline">Notas</span>
              </button>
              {notesOpen && (
                <div className="popover-surface absolute right-0 top-full z-30 mt-1 w-72 space-y-2 rounded-[6px] p-3 text-[11px] text-fg-primary">
                  {tab.session?.notes && (
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                        Notas da VM / Equipamento
                      </div>
                      <p className="whitespace-pre-wrap break-words text-fg-secondary">{tab.session.notes}</p>
                    </div>
                  )}
                  {activeCred?.notes && (
                    <div className="space-y-0.5 border-t border-border-subtle pt-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                        Notas do usuário ({activeCred.label})
                      </div>
                      <p className="whitespace-pre-wrap break-words text-fg-secondary">{activeCred.notes}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab.detectedVendor && (
            <span
              data-testid="terminal-vendor-badge"
              title={`Perfil detectado automaticamente: ${VENDOR_META[tab.detectedVendor].label}`}
              className={`mr-0.5 hidden h-5 items-center rounded px-1.5 text-[10px] font-medium whitespace-nowrap sm:inline-flex ${VENDOR_META[tab.detectedVendor].badgeClass}`}
            >
              Auto · {VENDOR_META[tab.detectedVendor].shortLabel}
            </span>
          )}

          <button
            data-testid="terminal-syntax-btn"
            onClick={cycleSyntax}
            title={`Dicionário de cores: ${SYNTAX_PROFILE_META[tab.syntaxProfile].label} (clique para alternar)`}
            aria-label="Alternar destaque de sintaxe"
            className={`mr-0.5 flex h-5 items-center gap-1 rounded border px-1.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
              tab.syntaxProfile === 'universal' || tab.syntaxProfile === 'network' || tab.syntaxProfile === 'mikrotik'
                ? 'border-accent/40 bg-accent-subtle text-accent-text'
                : tab.syntaxProfile === 'off'
                  ? 'border-transparent text-fg-muted hover:bg-hover hover:text-fg-primary'
                  : 'border-border-subtle bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
            }`}
          >
            <Palette className="h-3 w-3 shrink-0" />
            <span>{SYNTAX_PROFILE_META[tab.syntaxProfile].shortLabel}</span>
          </button>
          {metrics && (
            <button
              onClick={() => setShowMetrics((v) => !v)}
              title={showMetrics ? 'Ocultar métricas remotas' : 'Exibir métricas remotas'}
              aria-label="Alternar métricas remotas"
              className={`rounded p-1 hover:bg-hover hover:text-fg-primary ${showMetrics ? 'text-accent-text' : ''}`}
            >
              <Activity className="h-3 w-3" />
            </button>
          )}
          {tab.session && ['ssh', 'scp', 'telnet', 'rlogin', 'rsh'].includes(tab.protocol) && (
            <button
              onClick={() => openConnectAsPrompt(tab.session!, tab.paneIndex)}
              title="Trocar usuário / conectar como..."
              aria-label="Trocar usuário"
              className="rounded p-1 hover:bg-hover hover:text-fg-primary"
            >
              <UserCog className="h-3 w-3" />
            </button>
          )}
          <button
            onClick={() => setSearchOpen((v) => !v)}
            title="Buscar no terminal (Ctrl+Shift+F)"
            aria-label="Buscar no terminal"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <Search className="h-3 w-3" />
          </button>
          <button
            onClick={() => void handleSaveLog()}
            title="Salvar saída (.log)"
            aria-label="Salvar saída"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            onClick={() => {
              rawBufferRef.current = '';
              tailFragRef.current = '';
              terminalRef.current?.clear();
            }}
            title="Limpar terminal"
            aria-label="Limpar terminal"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <Eraser className="h-3 w-3" />
          </button>
          <button
            onClick={() => void updateSettings({ fontSize: Math.max(10, settings.fontSize - 1) })}
            title="Diminuir fonte (Ctrl+-)"
            aria-label="Diminuir fonte"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <button
            onClick={() => void updateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })}
            title="Aumentar fonte (Ctrl+=)"
            aria-label="Aumentar fonte"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
          <button
            onClick={() => void reconnectTab(tab.id)}
            title="Reconectar sessão"
            aria-label="Reconectar sessão"
            className="rounded p-1 hover:bg-hover hover:text-fg-primary"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {showMetrics && metrics && (
        <RemoteMetricsStrip metrics={metrics} history={metricsHistory} />
      )}

      {tab.errorMessage && (
        <div className="flex items-center justify-between border-b border-danger-border bg-danger-bg px-3 py-1 text-[11px] text-danger-text">
          <span className="truncate">{tab.errorMessage}</span>
          <button
            onClick={() => void reconnectTab(tab.id)}
            className="ml-2 shrink-0 rounded border border-danger-border px-2 py-0.5 text-[10px] font-medium hover:brightness-110"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {searchOpen && (
        <div className="popover-surface absolute right-3 top-8 z-20 flex items-center gap-1 rounded-[5px] p-1">
          <Search className="ml-1 h-3.5 w-3.5 text-fg-muted" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              runSearch('next', e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runSearch(e.shiftKey ? 'prev' : 'next');
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            placeholder="Buscar no terminal..."
            className="w-40 bg-transparent px-1.5 py-0.5 text-[12px] text-fg-primary outline-none"
          />
          <button
            onClick={() => setCaseSensitive((v) => !v)}
            title="Diferenciar maiúsculas/minúsculas"
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              caseSensitive ? 'bg-accent-subtle text-accent-text' : 'text-fg-muted hover:bg-hover'
            }`}
          >
            Aa
          </button>
          <button
            onClick={() => setUseRegex((v) => !v)}
            title="Expressão regular"
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              useRegex ? 'bg-accent-subtle text-accent-text' : 'text-fg-muted hover:bg-hover'
            }`}
          >
            .*
          </button>
          <button
            onClick={() => runSearch('prev')}
            title="Anterior (Shift+Enter)"
            className="rounded p-0.5 text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => runSearch('next')}
            title="Próximo (Enter)"
            className="rounded p-0.5 text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setSearchOpen(false)}
            aria-label="Fechar busca"
            className="rounded p-0.5 text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        style={{ backgroundColor: termTheme.background }}
        onContextMenu={(e) => {
          if (!settings.rightClickPaste) return;
          e.preventDefault();
          void navigator.clipboard.readText().then((txt) => {
            if (txt) sendTerminalInput(tab.id, txt, true);
          });
        }}
        className="min-h-0 flex-1 overflow-hidden p-1.5"
      />
    </div>
  );
}
