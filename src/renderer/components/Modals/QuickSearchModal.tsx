import { useMemo, useState } from 'react';
import {
  Columns2,
  FileCode2,
  FileDiff,
  Grid2x2,
  Maximize2,
  Moon,
  Network,
  Radar,
  Radio,
  Search,
  Server,
  ServerCog,
  Sun,
  Terminal
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function QuickSearchModal() {
  const {
    quickSearchOpen,
    setQuickSearchOpen,
    sessions,
    detectedShells,
    openLocalShell,
    openSession,
    openLocalEditor,
    openToolTab,
    setLayoutMode,
    toggleMultiExec,
    toggleFocusMode,
    updateSettings,
    setNetworkToolsModalOpen,
    setDaemonModalOpen,
    setTunnelModalOpen
  } = useAppStore();

  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sessMatches = sessions.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.host && s.host.toLowerCase().includes(q)) ||
        (s.username && s.username.toLowerCase().includes(q))
    );
    const shellMatches = detectedShells.filter(
      (sh) => sh.available && (!q || sh.label.toLowerCase().includes(q))
    );
    const commands = [
      { label: 'Tema: Claro', icon: Sun, action: () => void updateSettings({ uiTheme: 'light' }) },
      { label: 'Tema: Escuro', icon: Moon, action: () => void updateSettings({ uiTheme: 'dark' }) },
      { label: 'Layout: Dividir Vertical', icon: Columns2, action: () => setLayoutMode('split-v') },
      { label: 'Layout: Grade 2x2', icon: Grid2x2, action: () => setLayoutMode('grid-4') },
      { label: 'Alternar MultiExec', icon: Radio, action: () => toggleMultiExec() },
      { label: 'Alternar Modo Foco (F11)', icon: Maximize2, action: () => toggleFocusMode() },
      { label: 'Abrir Editor de Texto', icon: FileCode2, action: () => void openLocalEditor() },
      { label: 'Abrir Comparador Diff', icon: FileDiff, action: () => openToolTab('diff') },
      { label: 'Abrir Utilitários de Rede', icon: Radar, action: () => setNetworkToolsModalOpen(true) },
      { label: 'Abrir Servidores Locais e Cron', icon: ServerCog, action: () => setDaemonModalOpen(true) },
      { label: 'Abrir Túneis SSH', icon: Network, action: () => setTunnelModalOpen(true) }
    ].filter((c) => !q || c.label.toLowerCase().includes(q));
    return { sessMatches, shellMatches, commands };
  }, [query, sessions, detectedShells]);

  if (!quickSearchOpen) return null;

  const hasResults =
    matches.sessMatches.length > 0 || matches.shellMatches.length > 0 || matches.commands.length > 0;

  return (
    <div
      onClick={() => setQuickSearchOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-overlay pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="popover-surface w-full max-w-lg overflow-hidden rounded-[8px]"
      >
        <div className="flex items-center gap-2 border-b border-border-subtle px-3.5 py-2.5">
          <Search className="h-4 w-4 text-fg-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuickSearchOpen(false);
            }}
            placeholder="Buscar sessão, shell ou comando..."
            className="w-full bg-transparent text-[13px] text-fg-primary placeholder:text-fg-muted outline-none"
          />
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 text-[12px]">
          {!hasResults && (
            <div className="px-3 py-6 text-center text-[12px] text-fg-muted">
              Nenhum resultado para &ldquo;{query}&rdquo;.
            </div>
          )}

          {matches.sessMatches.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setQuickSearchOpen(false);
                void openSession(s);
              }}
              className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left hover:bg-hover"
            >
              <span className="flex items-center gap-2 font-medium text-fg-primary">
                {s.protocol === 'local' ? (
                  <Terminal className="h-3.5 w-3.5 text-fg-muted" />
                ) : (
                  <Server className="h-3.5 w-3.5 text-fg-muted" />
                )}
                {s.name}
              </span>
              <span className="font-mono text-[11px] text-fg-muted">
                {s.protocol === 'local'
                  ? s.localShell
                  : `${s.protocol.toUpperCase()} ${s.host ?? s.serialPort ?? s.webUrl ?? ''}`}
              </span>
            </button>
          ))}

          {matches.shellMatches.map((sh) => (
            <button
              key={sh.id}
              onClick={() => {
                setQuickSearchOpen(false);
                openLocalShell(sh.id);
              }}
              className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left hover:bg-hover"
            >
              <span className="flex items-center gap-2 text-fg-primary">
                <Terminal className="h-3.5 w-3.5 text-fg-muted" />
                {sh.label}
              </span>
              <span className="text-[11px] text-fg-muted">Shell local</span>
            </button>
          ))}

          {matches.commands.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                onClick={() => {
                  setQuickSearchOpen(false);
                  c.action();
                }}
                className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left hover:bg-hover"
              >
                <span className="flex items-center gap-2 text-fg-primary">
                  <Icon className="h-3.5 w-3.5 text-fg-muted" />
                  {c.label}
                </span>
                <span className="text-[11px] text-fg-muted">Comando</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
