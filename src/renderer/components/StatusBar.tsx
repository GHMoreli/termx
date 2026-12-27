import type { SyntaxProfile } from '../../shared/types';
import { useAppStore, type TerminalTab } from '../store/useAppStore';
import { findAppTheme, resolveUiThemePreset } from '../utils/theme-catalog';

export function StatusBar() {
  const {
    tabs,
    activeTabByPane,
    activePane,
    metricsByConnection,
    tunnelStatuses,
    daemonStatuses,
    x11Status,
    multiExecEnabled,
    settings,
    updateSettings,
    setTabSyntaxProfile,
    setTunnelModalOpen,
    setDaemonModalOpen,
    setCustomizerModalOpen
  } = useAppStore();

  const activeId = activeTabByPane[activePane];
  const activeTab = tabs.find((t) => t.id === activeId);
  const terminal = activeTab?.kind === 'terminal' ? (activeTab as TerminalTab) : undefined;
  const metrics = terminal?.protocol === 'ssh' ? metricsByConnection[terminal.id] : undefined;
  const runningTunnels = Object.values(tunnelStatuses).filter((t) => t.running).length;
  const runningDaemons = daemonStatuses.filter((d) => d.running).length;

  const statusColor =
    terminal?.status === 'connected'
      ? 'bg-status-ok'
      : terminal?.status === 'connecting'
        ? 'bg-status-warn'
        : terminal?.status === 'error'
          ? 'bg-status-err'
          : 'bg-fg-muted';

  const statusText = terminal
    ? `${terminal.protocol.toUpperCase()} · ${
        terminal.status === 'connected'
          ? 'Conectado'
          : terminal.status === 'connecting'
            ? 'Conectando'
            : terminal.status === 'error'
              ? 'Erro'
              : 'Desconectado'
      }`
    : activeTab
      ? activeTab.kind.toUpperCase()
      : 'Pronto';

  const prefersLight =
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
  const uiPreset = resolveUiThemePreset(settings.uiThemeId, settings.uiTheme, prefersLight);
  const termPreset =
    settings.terminalTheme === 'auto' ? uiPreset : findAppTheme(settings.terminalTheme) ?? uiPreset;
  const themeLabel =
    (settings.themeLinkMode ?? 'unified') === 'separate' && uiPreset.id !== termPreset.id
      ? `UI: ${uiPreset.label} · Term: ${termPreset.label}`
      : uiPreset.label;

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t border-border-subtle bg-surface px-3 text-[11px] text-fg-secondary select-none tabular-nums">
      <div className="flex items-center gap-3.5">
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} />
          <span>{statusText}</span>
        </div>

        <button onClick={() => setTunnelModalOpen(true)} className="hover:text-fg-primary">
          Túneis: <span className={runningTunnels > 0 ? 'font-medium text-accent-text' : ''}>{runningTunnels}</span>
        </button>

        <button onClick={() => setDaemonModalOpen(true)} className="hover:text-fg-primary">
          Servidores:{' '}
          <span className={runningDaemons > 0 ? 'font-medium text-status-ok' : ''}>{runningDaemons}</span>
        </button>

        <button onClick={() => setCustomizerModalOpen(true)} className="hover:text-fg-primary">
          X11:{' '}
          <span className={x11Status.running ? 'font-medium text-status-ok' : 'text-fg-muted'}>
            {x11Status.running ? `:${x11Status.display}` : 'inativo'}
          </span>
        </button>

        {multiExecEnabled && (
          <span className="rounded bg-accent-subtle px-1.5 py-0.2 text-[10px] font-medium text-accent-text">
            MultiExec
          </span>
        )}
      </div>

      <div className="flex items-center gap-3.5">
        {metrics && (
          <div className="hidden items-center gap-2.5 text-fg-primary md:flex">
            <span className="text-fg-muted">{metrics.hostname}</span>
            <span>CPU {metrics.cpuPercent}%</span>
            <span>
              RAM {Math.round((metrics.memUsedMb / 1024) * 10) / 10}/{Math.round((metrics.memTotalMb / 1024) * 10) / 10} GB
            </span>
            <span>Disco {metrics.diskPercent}%</span>
            <span>
              ↓{metrics.netRxKbps} ↑{metrics.netTxKbps} KB/s
            </span>
          </div>
        )}

        {terminal && (
          <select
            value={terminal.syntaxProfile}
            onChange={(e) => setTabSyntaxProfile(terminal.id, e.target.value as SyntaxProfile)}
            title="Perfil de destaque de sintaxe"
            className="rounded border border-transparent bg-transparent px-1 text-[11px] text-fg-secondary outline-none hover:border-border-default hover:text-fg-primary"
          >
            <option value="syslog" className="bg-surface text-fg-primary">Syntax: Logs</option>
            <option value="network" className="bg-surface text-fg-primary">Syntax: Rede/ISP</option>
            <option value="unix" className="bg-surface text-fg-primary">Syntax: Unix</option>
            <option value="off" className="bg-surface text-fg-primary">Syntax: Off</option>
          </select>
        )}

        <button
          onClick={() => setCustomizerModalOpen(true)}
          title="Abrir galeria de temas (ParksNM & TermX)"
          className="max-w-[240px] truncate hover:text-fg-primary"
        >
          {themeLabel}
        </button>

        <button
          onClick={() =>
            void updateSettings({
              density: settings.density === 'comfortable' ? 'compact' : 'comfortable'
            })
          }
          title="Alternar densidade da interface"
          className="hover:text-fg-primary"
        >
          {settings.density === 'compact' ? 'Compacto' : 'Confortável'}
        </button>

        <span className="text-fg-muted">UTF-8</span>
      </div>
    </footer>
  );
}
