import { useEffect, useRef, useState } from 'react';
import {
  FileCode2,
  FileDiff,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Minimize2,
  Monitor,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  Send,
  StickyNote,
  Terminal,
  X
} from 'lucide-react';
import type { SessionProtocol } from '../../../shared/types';
import { useAppStore, type EditorTab, type TerminalTab, type WorkspaceTab } from '../../store/useAppStore';
import {
  DEVICE_TYPE_META,
  ENV_META,
  inferCredentialRole,
  ROLE_META
} from '../../utils/credential-meta';
import { PROTOCOL_META } from '../../utils/protocol-meta';
import { ErrorBoundary } from '../ErrorBoundary';
import { DiffToolTab } from './DiffToolTab';
import { FtpBrowserTab } from './FtpBrowserTab';
import { ImageViewerTab } from './ImageViewerTab';
import { RemoteEditorTab } from './RemoteEditorTab';
import { TerminalPane } from './TerminalPane';
import { VncTab } from './VncTab';
import { WebBrowserTab } from './WebBrowserTab';

function TabIcon({ tab }: { tab: WorkspaceTab }) {
  const cls = 'h-3.5 w-3.5 shrink-0 text-fg-muted';
  switch (tab.kind) {
    case 'editor':
      return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-proto-ssh-fg" />;
    case 'vnc': {
      const VncIcon = PROTOCOL_META.vnc.icon;
      return <VncIcon className={`h-3.5 w-3.5 shrink-0 ${PROTOCOL_META.vnc.iconClass}`} />;
    }
    case 'ftp': {
      const FtpIcon = PROTOCOL_META.ftp.icon;
      return <FtpIcon className={`h-3.5 w-3.5 shrink-0 ${PROTOCOL_META.ftp.iconClass}`} />;
    }
    case 'web': {
      const WebIcon = PROTOCOL_META.web.icon;
      return <WebIcon className={`h-3.5 w-3.5 shrink-0 ${PROTOCOL_META.web.iconClass}`} />;
    }
    case 'diff':
      return <FileDiff className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    default: {
      const meta = PROTOCOL_META[tab.protocol] ?? PROTOCOL_META.ssh;
      const Icon = meta.icon;
      return <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.iconClass}`} />;
    }
  }
}

function TabContent({ tab, active }: { tab: WorkspaceTab; active: boolean }) {
  switch (tab.kind) {
    case 'terminal':
      return <TerminalPane tab={tab} isActive={active} />;
    case 'editor':
      return <RemoteEditorTab tab={tab} />;
    case 'vnc':
      return <VncTab tab={tab} />;
    case 'ftp':
      return <FtpBrowserTab tab={tab} />;
    case 'web':
      return <WebBrowserTab tab={tab} />;
    case 'diff':
      return <DiffToolTab />;
    case 'image':
      return <ImageViewerTab tab={tab} />;
  }
}

const PROTOCOL_QUICK_ACTIONS: SessionProtocol[] = ['ssh', 'rdp', 'vnc', 'scp', 'ftp', 'serial', 'telnet', 'web'];

function StartView({ paneIndex }: { paneIndex: number }) {
  const {
    detectedShells,
    sessions,
    credentials,
    openLocalShell,
    openSession,
    openQuickConnect,
    openSessionModal,
    openLocalEditor,
    openToolTab,
    runAutoImport,
    setNetworkToolsModalOpen
  } = useAppStore();

  const [quickInput, setQuickInput] = useState('');
  const recent = sessions.slice(0, 8);

  return (
    <div className="flex h-full items-start justify-center overflow-y-auto bg-canvas termx-canvas-pattern px-6 py-8 md:px-10">
      <div className="w-full max-w-3xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <h1 className="text-[19px] font-semibold tracking-tight text-fg-primary">
              Estação de conexões
            </h1>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              Acesso remoto, shells locais, transferência de arquivos e diagnóstico de rede.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void runAutoImport(true)} className="btn-secondary">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Importar</span>
            </button>
            <button onClick={() => openSessionModal(null)} className="btn-primary">
              <Plus className="h-3.5 w-3.5" />
              <span>Nova sessão</span>
            </button>
          </div>
        </div>

        {/* Multi-protocol Quick Connect */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickInput.trim()) return;
            void openQuickConnect(quickInput);
            setQuickInput('');
          }}
          className="flex gap-2"
        >
          <input
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="ssh user@host:22 · telnet://host · ftp://host · vnc://host · rdp://host · COM3:115200 · https://..."
            className="surface-input py-2 font-mono text-[12px]"
          />
          <button type="submit" className="btn-primary shrink-0 px-4">
            Conectar
          </button>
        </form>

        {/* Protocol quick-launch strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PROTOCOL_QUICK_ACTIONS.map((protocol) => {
            const meta = PROTOCOL_META[protocol];
            const Icon = meta.icon;
            return (
              <button
                key={protocol}
                onClick={() => openSessionModal(null, null, protocol)}
                className={`flex items-center gap-1.5 rounded-[5px] border border-border-subtle px-2.5 py-1.5 text-[11px] font-medium transition-opacity hover:opacity-90 ${meta.badgeClass}`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Asymmetric 2-column content */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
          {/* Left (wider): Saved sessions */}
          <section className="space-y-2 md:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              Sessões salvas
            </h2>
            {recent.length === 0 ? (
              <div className="rounded-[6px] border border-border-subtle bg-surface px-4 py-6 text-center">
                <p className="text-[12px] text-fg-secondary">Nenhuma sessão salva ainda.</p>
                <p className="mt-1 text-[11px] text-fg-muted">
                  Crie uma conexão ou importe automaticamente de MobaXterm, PuTTY ou ~/.ssh/config.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button onClick={() => openSessionModal(null)} className="btn-primary py-1 text-[11px]">
                    Criar sessão
                  </button>
                  <button onClick={() => void runAutoImport(true)} className="btn-secondary py-1 text-[11px]">
                    Importar do MobaXterm
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border-subtle overflow-hidden rounded-[6px] border border-border-subtle bg-surface">
                {recent.map((s) => {
                  const meta = PROTOCOL_META[s.protocol];
                  const deviceMeta = s.deviceType ? DEVICE_TYPE_META[s.deviceType] : undefined;
                  const envMeta = s.environment ? ENV_META[s.environment] : undefined;
                  const boundCred = s.credentialId ? credentials.find((c) => c.id === s.credentialId) : undefined;
                  const roleMeta = boundCred ? ROLE_META[boundCred.role ?? inferCredentialRole(boundCred.username)] : undefined;
                  const Icon = deviceMeta ? deviceMeta.icon : meta.icon;
                  const iconBadgeClass = deviceMeta ? deviceMeta.badgeClass : meta.badgeClass;
                  return (
                    <button
                      key={s.id}
                      onClick={() => void openSession(s, paneIndex)}
                      className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-[12px] transition-colors hover:bg-hover"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${iconBadgeClass}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium text-fg-primary">{s.name}</span>
                            {envMeta && (
                              <span className={`rounded px-1 py-0.2 text-[9px] font-semibold ${envMeta.badgeClass}`}>
                                {envMeta.shortLabel}
                              </span>
                            )}
                            {deviceMeta && (
                              <span className={`rounded px-1 py-0.2 text-[9px] font-medium ${deviceMeta.badgeClass}`}>
                                {deviceMeta.shortLabel}
                              </span>
                            )}
                            {roleMeta && (
                              <span className={`rounded px-1 py-0.2 text-[9px] font-semibold ${roleMeta.badgeClass}`}>
                                {roleMeta.shortLabel}
                              </span>
                            )}
                          </div>
                          {(s.host || s.serialPort || s.webUrl) && (
                            <div className="truncate font-mono text-[10px] text-fg-muted">
                              {s.host ? `${s.username ? `${s.username}@` : ''}${s.host}${s.port ? `:${s.port}` : ''}` : s.serialPort || s.webUrl}
                            </div>
                          )}
                          {s.notes && (
                            <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[10px] text-fg-muted/90">
                              <StickyNote className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{s.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Local shells + embedded tools */}
          <div className="space-y-5 md:col-span-2">
            <section className="space-y-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                Shells locais
              </h2>
              <div className="divide-y divide-border-subtle overflow-hidden rounded-[6px] border border-border-subtle bg-surface">
                {detectedShells
                  .filter((s) => s.available)
                  .map((sh) => (
                    <button
                      key={sh.id}
                      onClick={() => openLocalShell(sh.id, paneIndex)}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12px] text-fg-primary transition-colors hover:bg-hover"
                    >
                      <Terminal className="h-3.5 w-3.5 text-fg-muted" />
                      <span>{sh.label}</span>
                    </button>
                  ))}
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                Ferramentas
              </h2>
              <div className="divide-y divide-border-subtle overflow-hidden rounded-[6px] border border-border-subtle bg-surface">
                {[
                  { label: 'Editor de texto', icon: FileCode2, action: () => void openLocalEditor() },
                  { label: 'Comparador Diff', icon: FileDiff, action: () => openToolTab('diff') },
                  { label: 'Visualizador de imagens', icon: ImageIcon, action: () => openToolTab('image') },
                  { label: 'Utilitários de rede', icon: Radar, action: () => setNetworkToolsModalOpen(true) }
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.label}
                      onClick={t.action}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12px] text-fg-primary transition-colors hover:bg-hover"
                    >
                      <Icon className="h-3.5 w-3.5 text-fg-muted" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-border-subtle pt-3 text-[11px] text-fg-muted">
          <span>
            <kbd className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">Ctrl+P</kbd>{' '}
            Busca rápida
          </span>
          <span>
            <kbd className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">Ctrl+Shift+T</kbd>{' '}
            Novo terminal
          </span>
          <span>
            <kbd className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">Ctrl+B</kbd>{' '}
            Painel lateral
          </span>
          <span>
            <kbd className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">F11</kbd>{' '}
            Modo foco
          </span>
        </div>
      </div>
    </div>
  );
}

interface TabContextMenuState {
  tabId: string;
  x: number;
  y: number;
}

export function WorkspaceGrid() {
  const {
    tabs,
    activeTabByPane,
    layoutMode,
    splitRatioX,
    splitRatioY,
    setSplitRatioX,
    setSplitRatioY,
    activePane,
    setActivePane,
    selectTab,
    closeTab,
    moveTabToPane,
    duplicateTab,
    reconnectTab,
    closeOtherTabs,
    openLocalShell,
    multiExecEnabled,
    multiExecPanes,
    toggleMultiExecPane,
    setMultiExecPanes,
    broadcastMultiExecLine,
    detectedShells,
    settings,
    focusMode,
    toggleFocusMode
  } = useAppStore();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextMenu, setContextMenu] = useState<TabContextMenuState | null>(null);
  const [multiExecInput, setMultiExecInput] = useState('');

  const paneCount = layoutMode === 'single' ? 1 : layoutMode === 'grid-4' ? 4 : 2;
  const topRightPane = layoutMode === 'split-v' || layoutMode === 'grid-4' ? 1 : 0;
  const preferredShell = settings.defaultShell ?? detectedShells.find((s) => s.available)?.id ?? 'powershell';

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const startSplitDrag = (axis: 'x' | 'y') => {
    const onMove = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (axis === 'x') setSplitRatioX((e.clientX - rect.left) / Math.max(1, rect.width));
      else setSplitRatioY((e.clientY - rect.top) / Math.max(1, rect.height));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderPane = (paneIndex: number) => {
    const paneTabs = tabs.filter((t) => t.paneIndex === paneIndex);
    const activeId = activeTabByPane[paneIndex];
    const activeTab = paneTabs.find((t) => t.id === activeId) ?? paneTabs[0];
    const isFocused = activePane === paneIndex;

    return (
      <div
        key={paneIndex}
        onMouseDown={() => setActivePane(paneIndex)}
        className={`flex h-full min-h-0 min-w-0 flex-1 flex-col bg-canvas ${
          paneCount > 1 && isFocused ? 'ring-1 ring-inset ring-accent' : ''
        }`}
      >
        {/* Tab Bar */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-border-subtle bg-surface">
          <div className="flex h-full min-w-0 flex-1 items-center overflow-x-auto">
            {paneTabs.map((tab) => {
              const selected = activeTab?.id === tab.id;
              const isTerminal = tab.kind === 'terminal';
              const term = isTerminal ? (tab as TerminalTab) : undefined;
              const isDirty = tab.kind === 'editor' && (tab as EditorTab).content !== (tab as EditorTab).savedContent;
              const dotClass =
                term?.status === 'connected'
                  ? 'bg-status-ok'
                  : term?.status === 'connecting'
                    ? 'bg-status-warn'
                    : term?.status === 'error'
                      ? 'bg-status-err'
                      : 'bg-fg-muted';

              return (
                <div
                  key={tab.id}
                  onClick={() => selectTab(paneIndex, tab.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({ tabId: tab.id, x: e.clientX, y: e.clientY });
                  }}
                  className={`group flex h-full max-w-[210px] cursor-pointer items-center gap-1.5 border-r border-border-subtle px-3 text-[12px] transition-colors ${
                    selected
                      ? 'border-t-2 border-t-accent bg-canvas text-fg-primary'
                      : 'border-t-2 border-t-transparent bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary'
                  }`}
                >
                  <TabIcon tab={tab} />
                  {isTerminal && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />}
                  <span className="truncate">{tab.title}</span>
                  {isDirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-status-warn" title="Alterações não salvas" />}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void closeTab(tab.id);
                    }}
                    aria-label={`Fechar ${tab.title}`}
                    className="ml-1 rounded p-0.5 text-fg-muted hover:bg-active hover:text-fg-primary"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1 pr-1.5">
            <button
              onClick={() => openLocalShell(preferredShell, paneIndex)}
              title="Novo shell local neste painel"
              aria-label="Novo shell local neste painel"
              className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            {focusMode && paneIndex === topRightPane && (
              <button
                data-testid="exit-focus-btn"
                onClick={toggleFocusMode}
                title="Sair do modo foco (F11)"
                className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border border-border-default bg-elevated px-2 text-[11px] font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg-primary"
              >
                <Minimize2 className="h-3 w-3 shrink-0" />
                <span>Sair do foco (F11)</span>
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="relative min-h-0 flex-1">
          {paneTabs.length === 0 ? (
            <StartView paneIndex={paneIndex} />
          ) : (
            paneTabs.map((tab) => {
              const visible = activeTab?.id === tab.id;
              return (
                <div key={tab.id} className={visible ? 'h-full w-full' : 'hidden'}>
                  <ErrorBoundary scope={tab.title}>
                    <TabContent tab={tab} active={visible && isFocused} />
                  </ErrorBoundary>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const contextTab = contextMenu ? tabs.find((t) => t.id === contextMenu.tabId) : undefined;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-canvas">
      {multiExecEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent bg-accent-subtle px-3 py-1.5 text-[11px] text-fg-primary">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 font-medium text-accent-text">
              <Radio className="h-3.5 w-3.5" />
              <span>MultiExec</span>
            </div>
            <div className="flex items-center gap-2">
              {Array.from({ length: paneCount }).map((_, idx) => (
                <label key={idx} className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={multiExecPanes.includes(idx)}
                    onChange={() => toggleMultiExecPane(idx)}
                    className="accent-accent"
                  />
                  <span>P{idx + 1}</span>
                </label>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMultiExecPanes([0, 1, 2, 3])}
                className="rounded px-1.5 py-0.5 text-[10px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
              >
                Todos
              </button>
              <button
                onClick={() => setMultiExecPanes([])}
                className="rounded px-1.5 py-0.5 text-[10px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
              >
                Nenhum
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!multiExecInput.trim()) return;
              broadcastMultiExecLine(multiExecInput);
              setMultiExecInput('');
            }}
            className="flex flex-1 items-center justify-end gap-1.5"
          >
            <input
              value={multiExecInput}
              onChange={(e) => setMultiExecInput(e.target.value)}
              placeholder="Comando para todos os painéis marcados..."
              className="surface-input max-w-sm py-1 font-mono text-[11px]"
            />
            <button type="submit" className="btn-primary py-1 text-[11px]">
              <Send className="h-3 w-3" />
              <span>Enviar</span>
            </button>
          </form>
        </div>
      )}

      <div ref={containerRef} className="relative flex min-h-0 flex-1 flex-col">
        {layoutMode === 'single' && renderPane(0)}

        {layoutMode === 'split-v' && (
          <div className="flex h-full w-full">
            <div style={{ width: `${splitRatioX * 100}%` }} className="h-full min-w-0">
              {renderPane(0)}
            </div>
            <div
              onMouseDown={() => startSplitDrag('x')}
              className="w-[3px] shrink-0 cursor-col-resize bg-border-subtle hover:bg-accent"
            />
            <div className="h-full min-w-0 flex-1">{renderPane(1)}</div>
          </div>
        )}

        {layoutMode === 'split-h' && (
          <div className="flex h-full w-full flex-col">
            <div style={{ height: `${splitRatioY * 100}%` }} className="min-h-0 w-full">
              {renderPane(0)}
            </div>
            <div
              onMouseDown={() => startSplitDrag('y')}
              className="h-[3px] shrink-0 cursor-row-resize bg-border-subtle hover:bg-accent"
            />
            <div className="min-h-0 w-full flex-1">{renderPane(1)}</div>
          </div>
        )}

        {layoutMode === 'grid-4' && (
          <div className="flex h-full w-full flex-col">
            <div style={{ height: `${splitRatioY * 100}%` }} className="flex min-h-0 w-full">
              <div style={{ width: `${splitRatioX * 100}%` }} className="h-full min-w-0">
                {renderPane(0)}
              </div>
              <div
                onMouseDown={() => startSplitDrag('x')}
                className="w-[3px] shrink-0 cursor-col-resize bg-border-subtle hover:bg-accent"
              />
              <div className="h-full min-w-0 flex-1">{renderPane(1)}</div>
            </div>
            <div
              onMouseDown={() => startSplitDrag('y')}
              className="h-[3px] shrink-0 cursor-row-resize bg-border-subtle hover:bg-accent"
            />
            <div className="flex min-h-0 w-full flex-1">
              <div style={{ width: `${splitRatioX * 100}%` }} className="h-full min-w-0">
                {renderPane(2)}
              </div>
              <div
                onMouseDown={() => startSplitDrag('x')}
                className="w-[3px] shrink-0 cursor-col-resize bg-border-subtle hover:bg-accent"
              />
              <div className="h-full min-w-0 flex-1">{renderPane(3)}</div>
            </div>
          </div>
        )}
      </div>

      {/* Tab Context Menu */}
      {contextMenu && contextTab && (
        <div
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 200), top: Math.min(contextMenu.y, window.innerHeight - 240) }}
          className="popover-surface fixed z-50 w-48 rounded-[6px] py-1 text-[12px]"
          onClick={(e) => e.stopPropagation()}
        >
          {contextTab.kind === 'terminal' && (
            <button
              onClick={() => {
                setContextMenu(null);
                void reconnectTab(contextTab.id);
              }}
              className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
            >
              Reconectar
            </button>
          )}
          <button
            onClick={() => {
              setContextMenu(null);
              void duplicateTab(contextTab.id);
            }}
            className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
          >
            Duplicar aba
          </button>
          {paneCount > 1 && (
            <>
              <div className="my-1 border-t border-border-subtle" />
              {Array.from({ length: paneCount }).map((_, idx) =>
                idx === contextTab.paneIndex ? null : (
                  <button
                    key={idx}
                    onClick={() => {
                      setContextMenu(null);
                      moveTabToPane(contextTab.id, idx);
                    }}
                    className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
                  >
                    Mover para Painel {idx + 1}
                  </button>
                )
              )}
            </>
          )}
          <div className="my-1 border-t border-border-subtle" />
          <button
            onClick={() => {
              setContextMenu(null);
              void closeOtherTabs(contextTab.id);
            }}
            className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
          >
            Fechar outras neste painel
          </button>
          <button
            onClick={() => {
              setContextMenu(null);
              void closeTab(contextTab.id);
            }}
            className="flex w-full px-3 py-1.5 text-left text-danger-text hover:bg-danger-bg"
          >
            Fechar aba
          </button>
        </div>
      )}
    </div>
  );
}
