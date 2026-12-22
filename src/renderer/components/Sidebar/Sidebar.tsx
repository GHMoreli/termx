import { useRef } from 'react';
import {
  FolderTree,
  FolderUp,
  Lock,
  Network,
  PlaySquare,
  Puzzle,
  Radar,
  ServerCog,
  Settings
} from 'lucide-react';
import { useAppStore, type SidebarView } from '../../store/useAppStore';
import { MacroPanel } from './MacroPanel';
import { SessionTree } from './SessionTree';
import { SftpBrowser } from './SftpBrowser';

export function Sidebar() {
  const {
    sidebarOpen,
    sidebarWidth,
    sidebarView,
    setSidebarOpen,
    setSidebarWidth,
    setSidebarView,
    setTunnelModalOpen,
    setPluginModalOpen,
    setNetworkToolsModalOpen,
    setDaemonModalOpen,
    setVaultModalOpen,
    setCustomizerModalOpen
  } = useAppStore();

  const dragging = useRef(false);

  const startResize = () => {
    dragging.current = true;
    const onMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      setSidebarWidth(e.clientX - 40);
    };
    const onUp = () => {
      dragging.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleRailClick = (view: SidebarView) => {
    if (sidebarOpen && sidebarView === view) {
      setSidebarOpen(false);
    } else {
      setSidebarView(view);
    }
  };

  const railTop: Array<{ id: SidebarView; label: string; icon: typeof FolderTree }> = [
    { id: 'sessions', label: 'Sessões', icon: FolderTree },
    { id: 'sftp', label: 'Arquivos SFTP', icon: FolderUp },
    { id: 'macros', label: 'Macros', icon: PlaySquare }
  ];

  const railBottom = [
    { label: 'Túneis SSH', icon: Network, action: () => setTunnelModalOpen(true) },
    { label: 'Utilitários de rede', icon: Radar, action: () => setNetworkToolsModalOpen(true) },
    { label: 'Servidores locais', icon: ServerCog, action: () => setDaemonModalOpen(true) },
    { label: 'Pacotes e Unix', icon: Puzzle, action: () => setPluginModalOpen(true) },
    { label: 'Cofre', icon: Lock, action: () => setVaultModalOpen(true) },
    { label: 'Configurações', icon: Settings, action: () => setCustomizerModalOpen(true) }
  ];

  return (
    <div className="flex h-full shrink-0 select-none">
      {/* 40px Activity Rail */}
      <nav
        aria-label="Navegação principal"
        className="flex w-10 shrink-0 flex-col items-center justify-between border-r border-border-subtle bg-canvas py-1.5"
      >
        <div className="flex flex-col items-center gap-1">
          {railTop.map((item) => {
            const Icon = item.icon;
            const active = sidebarOpen && sidebarView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleRailClick(item.id)}
                title={item.label}
                aria-label={item.label}
                aria-pressed={active}
                className={`relative flex h-8 w-8 items-center justify-center rounded-[5px] transition-colors ${
                  active
                    ? 'bg-elevated text-fg-primary'
                    : 'text-fg-muted hover:bg-hover hover:text-fg-secondary'
                }`}
              >
                {active && <span className="absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-r bg-accent" />}
                <Icon className="h-[17px] w-[17px]" />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-1">
          {railBottom.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={item.action}
                title={item.label}
                aria-label={item.label}
                className="flex h-8 w-8 items-center justify-center rounded-[5px] text-fg-muted transition-colors hover:bg-hover hover:text-fg-secondary"
              >
                <Icon className="h-[16px] w-[16px]" />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Resizable Drawer */}
      {sidebarOpen && (
        <aside
          style={{ width: sidebarWidth }}
          className="relative flex h-full shrink-0 flex-col border-r border-border-subtle bg-surface"
        >
          <div className="flex h-9 shrink-0 items-center border-b border-border-subtle px-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {sidebarView === 'sessions' ? 'Sessões' : sidebarView === 'sftp' ? 'Arquivos SFTP' : 'Macros'}
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {sidebarView === 'sessions' && <SessionTree />}
            {sidebarView === 'sftp' && <SftpBrowser />}
            {sidebarView === 'macros' && <MacroPanel />}
          </div>

          <div
            onMouseDown={startResize}
            role="separator"
            aria-orientation="vertical"
            className="absolute bottom-0 right-[-2px] top-0 z-10 w-[5px] cursor-col-resize transition-colors hover:bg-accent"
          />
        </aside>
      )}
    </div>
  );
}
