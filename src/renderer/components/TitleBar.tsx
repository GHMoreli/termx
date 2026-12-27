import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Columns2,
  FileCode2,
  FileDiff,
  Grid2x2,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  Network,
  Palette,
  Plus,
  Puzzle,
  Radar,
  Radio,
  Rows2,
  Search,
  ServerCog,
  Sliders,
  Square,
  Sun,
  Terminal,
  X
} from 'lucide-react';
import logoUrl from '../assets/logo.jpg';
import type { LayoutMode } from '../../shared/types';
import { useAppStore } from '../store/useAppStore';

export function TitleBar() {
  const {
    layoutMode,
    setLayoutMode,
    multiExecEnabled,
    toggleMultiExec,
    toggleFocusMode,
    cycleUiTheme,
    settings,
    detectedShells,
    openLocalShell,
    openSessionModal,
    openLocalEditor,
    openToolTab,
    setTunnelModalOpen,
    setVaultModalOpen,
    setQuickSearchOpen,
    setNetworkToolsModalOpen,
    setDaemonModalOpen,
    setPluginModalOpen,
    setCustomizerModalOpen,
    vaultStatus,
    tunnelStatuses,
    customProfile
  } = useAppStore();

  const [openMenu, setOpenMenu] = useState<'shell' | 'tools' | null>(null);
  const [maximized, setMaximized] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void window.termx.isWindowMaximized().then(setMaximized);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const activeTunnels = Object.values(tunnelStatuses).filter((t) => t.running).length;

  const layouts: Array<{ mode: LayoutMode; icon: typeof Square; label: string }> = [
    { mode: 'single', icon: Square, label: '1 painel' },
    { mode: 'split-v', icon: Columns2, label: 'Dividir vertical' },
    { mode: 'split-h', icon: Rows2, label: 'Dividir horizontal' },
    { mode: 'grid-4', icon: Grid2x2, label: 'Grade 2x2' }
  ];

  const themeLabel =
    settings.uiTheme === 'dark' ? 'Tema: Escuro' : settings.uiTheme === 'light' ? 'Tema: Claro' : 'Tema: Sistema';
  const ThemeIcon = settings.uiTheme === 'dark' ? Moon : settings.uiTheme === 'light' ? Sun : Monitor;

  const toolEntries = [
    { label: 'Editor de texto', icon: FileCode2, action: () => void openLocalEditor() },
    { label: 'Comparador Diff', icon: FileDiff, action: () => openToolTab('diff') },
    { label: 'Visualizador de imagens', icon: ImageIcon, action: () => openToolTab('image') },
    { label: 'Utilitários de rede', icon: Radar, action: () => setNetworkToolsModalOpen(true) },
    { label: 'Servidores locais e Cron', icon: ServerCog, action: () => setDaemonModalOpen(true) },
    {
      label: activeTunnels > 0 ? `Túneis SSH (${activeTunnels})` : 'Túneis SSH',
      icon: Network,
      action: () => setTunnelModalOpen(true)
    },
    { label: 'Pacotes e Unix', icon: Puzzle, action: () => setPluginModalOpen(true) },
    { label: 'Cofre e Chaves SSH', icon: Lock, action: () => setVaultModalOpen(true) },
    { label: 'Configurações e X11', icon: Sliders, action: () => setCustomizerModalOpen(true) }
  ];

  return (
    <header className="termx-drag flex h-9 shrink-0 items-center justify-between border-b border-border-subtle bg-surface select-none">
      {/* Left: Brand & compact menu */}
      <div ref={menuContainerRef} className="termx-no-drag flex h-full shrink-0 items-center gap-0.5 pl-2.5">
        <div className="mr-2 flex shrink-0 items-center gap-2 whitespace-nowrap">
          <img src={logoUrl} alt="TermX" className="h-[18px] w-[18px] shrink-0 rounded-[4px] object-cover" />
          <span className="text-[13px] font-semibold tracking-tight text-fg-primary">
            {customProfile.appTitle || 'TermX'}
          </span>
        </div>

        <button
          onClick={() => openSessionModal(null)}
          className="btn-ghost h-7 px-2"
        >
          <Plus className="h-3.5 w-3.5 text-fg-muted" />
          <span>Sessão</span>
        </button>

        <div className="relative">
          <button
            aria-expanded={openMenu === 'shell'}
            onClick={() => setOpenMenu(openMenu === 'shell' ? null : 'shell')}
            className={`btn-ghost h-7 px-2 ${openMenu === 'shell' ? 'bg-hover text-fg-primary' : ''}`}
          >
            <Terminal className="h-3.5 w-3.5 text-fg-muted" />
            <span>Shell</span>
            <ChevronDown className="h-3 w-3 text-fg-muted" />
          </button>
          {openMenu === 'shell' && (
            <div className="popover-surface absolute left-0 top-full z-50 mt-1 w-56 rounded-[6px] py-1">
              {detectedShells.map((sh) => (
                <button
                  key={sh.id}
                  disabled={!sh.available}
                  onClick={() => {
                    openLocalShell(sh.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] text-fg-primary hover:bg-hover disabled:opacity-40"
                >
                  <span>{sh.label}</span>
                  {!sh.available && <span className="text-[10px] text-fg-muted">Indisponível</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            aria-expanded={openMenu === 'tools'}
            onClick={() => setOpenMenu(openMenu === 'tools' ? null : 'tools')}
            className={`btn-ghost h-7 px-2 ${openMenu === 'tools' ? 'bg-hover text-fg-primary' : ''}`}
          >
            <span>Ferramentas</span>
            <ChevronDown className="h-3 w-3 text-fg-muted" />
          </button>
          {openMenu === 'tools' && (
            <div className="popover-surface absolute left-0 top-full z-50 mt-1 w-60 rounded-[6px] py-1">
              {toolEntries.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      item.action();
                      setOpenMenu(null);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12px] text-fg-primary hover:bg-hover"
                  >
                    <Icon className="h-3.5 w-3.5 text-fg-muted" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Center: Quick search trigger */}
      <button
        data-testid="titlebar-search"
        onClick={() => setQuickSearchOpen(true)}
        className="termx-no-drag mx-2 flex h-7 min-w-[140px] max-w-[300px] flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap rounded-[5px] border border-border-default bg-canvas px-2.5 text-[11px] text-fg-muted transition-colors hover:border-fg-muted hover:text-fg-secondary"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Buscar sessão ou comando...</span>
        </span>
        <kbd className="shrink-0 rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] leading-none text-fg-secondary">Ctrl+P</kbd>
      </button>

      {/* Right: Layout, MultiExec, Theme, Focus, Vault, flush Windows caption controls */}
      <div className="termx-no-drag flex h-full shrink-0 items-center">
        <div className="mr-1.5 flex items-center rounded-[5px] border border-border-subtle bg-canvas p-0.5">
          {layouts.map(({ mode, icon: Icon, label }) => (
            <button
              key={mode}
              onClick={() => setLayoutMode(mode)}
              title={label}
              aria-label={label}
              data-layout-btn={mode}
              className={`rounded-[4px] p-1 transition-colors ${
                layoutMode === mode
                  ? 'bg-active text-fg-primary'
                  : 'text-fg-muted hover:bg-hover hover:text-fg-secondary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>

        <button
          onClick={toggleMultiExec}
          title="MultiExec: replicar entrada em múltiplos painéis"
          data-testid="toggle-multiexec"
          className={`mr-1 flex h-7 items-center gap-1 rounded-[4px] border px-2 text-[11px] font-medium transition-colors ${
            multiExecEnabled
              ? 'border-accent bg-accent-subtle text-accent-text'
              : 'border-transparent text-fg-secondary hover:bg-hover hover:text-fg-primary'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">MultiExec</span>
        </button>

        <button
          onClick={() => setCustomizerModalOpen(true)}
          title="Galeria de 65 temas (ParksNM & TermX)"
          aria-label="Abrir galeria de temas"
          data-testid="open-themes"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-[4px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <Palette className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={() => void cycleUiTheme()}
          title={`${themeLabel} (clique para alternar)`}
          aria-label={themeLabel}
          data-testid="toggle-theme"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-[4px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <ThemeIcon className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={toggleFocusMode}
          title="Modo foco (F11)"
          aria-label="Modo foco"
          data-testid="toggle-focus"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-[4px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={() => setVaultModalOpen(true)}
          title={vaultStatus.unlocked ? 'Cofre desbloqueado' : 'Cofre bloqueado'}
          aria-label={vaultStatus.unlocked ? 'Cofre desbloqueado' : 'Cofre bloqueado'}
          className={`mr-1.5 flex h-7 w-7 items-center justify-center rounded-[4px] hover:bg-hover ${
            vaultStatus.unlocked ? 'text-status-ok' : 'text-fg-secondary hover:text-fg-primary'
          }`}
        >
          {vaultStatus.unlocked ? <LockOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        </button>

        {/* Flush Windows 11 caption controls */}
        <div className="flex h-full items-center border-l border-border-subtle">
          <button
            onClick={() => void window.termx.minimizeWindow()}
            aria-label="Minimizar"
            className="flex h-full w-11 items-center justify-center text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={async () => setMaximized(await window.termx.maximizeWindow())}
            aria-label={maximized ? 'Restaurar' : 'Maximizar'}
            className="flex h-full w-11 items-center justify-center text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            onClick={() => void window.termx.closeWindow()}
            aria-label="Fechar"
            className="flex h-full w-11 items-center justify-center text-fg-secondary hover:bg-status-err hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
