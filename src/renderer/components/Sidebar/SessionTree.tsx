import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Folder,
  FolderPlus,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  Upload,
  UserCog,
  X
} from 'lucide-react';
import type { SessionConfig, SessionFolder } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import {
  DEVICE_TYPE_META,
  ENV_META,
  inferCredentialRole,
  ROLE_META
} from '../../utils/credential-meta';
import { PROTOCOL_META } from '../../utils/protocol-meta';

type ProtocolFilter = 'all' | 'ssh' | 'network' | 'vms' | 'desktop' | 'serial' | 'webftp' | 'local';

const PROTOCOL_CHIPS: Array<{ id: ProtocolFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'ssh', label: 'SSH' },
  { id: 'network', label: 'OLT/Rede' },
  { id: 'vms', label: 'VMs' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'serial', label: 'Serial' },
  { id: 'webftp', label: 'Web/FTP' },
  { id: 'local', label: 'Local' }
];

function matchesProtocolFilter(session: SessionConfig, filter: ProtocolFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ssh') return ['ssh', 'scp', 'mosh', 'telnet', 'rlogin', 'rsh'].includes(session.protocol);
  if (filter === 'network') {
    return (
      (session.deviceType ? DEVICE_TYPE_META[session.deviceType].isNetworkEquipment : false) ||
      session.protocol === 'telnet'
    );
  }
  if (filter === 'vms') return session.deviceType === 'vm' || session.deviceType === 'server';
  if (filter === 'desktop') return ['rdp', 'vnc', 'xdmcp'].includes(session.protocol);
  if (filter === 'serial') return session.protocol === 'serial';
  if (filter === 'webftp') return session.protocol === 'web' || session.protocol === 'ftp';
  return session.protocol === 'local';
}

interface ContextMenuState {
  session: SessionConfig;
  x: number;
  y: number;
}

export function SessionTree() {
  const {
    folders,
    sessions,
    credentials,
    openSessionModal,
    openSession,
    openConnectAsPrompt,
    openQuickConnect,
    runAutoImport,
    refreshCollections,
    addToast
  } = useAppStore();

  const [filter, setFilter] = useState('');
  const [protoFilter, setProtoFilter] = useState<ProtocolFilter>('all');
  const [quickHost, setQuickHost] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [newFolderParent, setNewFolderParent] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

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

  const normalized = filter.trim().toLowerCase();

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (!matchesProtocolFilter(s, protoFilter)) return false;
      if (!normalized) return true;
      return (
        s.name.toLowerCase().includes(normalized) ||
        (s.host && s.host.toLowerCase().includes(normalized)) ||
        (s.username && s.username.toLowerCase().includes(normalized)) ||
        (s.notes && s.notes.toLowerCase().includes(normalized)) ||
        (s.environment && s.environment.toLowerCase().includes(normalized)) ||
        (s.environment && ENV_META[s.environment].label.toLowerCase().includes(normalized)) ||
        (s.deviceType && s.deviceType.toLowerCase().includes(normalized)) ||
        (s.deviceType && DEVICE_TYPE_META[s.deviceType].label.toLowerCase().includes(normalized))
      );
    });
  }, [sessions, normalized, protoFilter]);

  const handleDuplicate = async (session: SessionConfig) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = session;
    await window.termx.saveSession({ ...rest, name: `${session.name} (cópia)` });
    await refreshCollections();
  };

  const handleDeleteSession = async (session: SessionConfig) => {
    await window.termx.deleteSession(session.id);
    setConfirmDeleteId(null);
    await refreshCollections();
    addToast('info', `Sessão "${session.name}" removida`);
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    await window.termx.saveFolder({ name, parentId: newFolderParent ?? null });
    setNewFolderName('');
    setNewFolderParent(undefined);
    await refreshCollections();
  };

  const handleImport = async () => {
    try {
      const res = await window.termx.importSessionsDialog();
      await refreshCollections();
      if (res.importedSessions > 0 || res.importedFolders > 0) {
        addToast('success', `Importado: ${res.importedSessions} sessões, ${res.importedFolders} pastas`);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao importar arquivo');
    }
  };

  const handleExport = async () => {
    const res = await window.termx.exportSessions();
    if (res.exported) addToast('success', 'Sessões exportadas');
  };

  const canSwitchUser = (session: SessionConfig) =>
    ['ssh', 'scp', 'ftp', 'telnet', 'rlogin', 'rsh'].includes(session.protocol);

  const renderSessionRow = (session: SessionConfig) => {
    const confirming = confirmDeleteId === session.id;
    const meta = PROTOCOL_META[session.protocol];
    const deviceMeta = session.deviceType ? DEVICE_TYPE_META[session.deviceType] : undefined;
    const envMeta = session.environment ? ENV_META[session.environment] : undefined;
    const boundCred = session.credentialId ? credentials.find((c) => c.id === session.credentialId) : undefined;
    const roleMeta = boundCred ? ROLE_META[boundCred.role ?? inferCredentialRole(boundCred.username)] : undefined;
    const Icon = deviceMeta ? deviceMeta.icon : meta.icon;
    const iconBadgeClass = deviceMeta ? deviceMeta.badgeClass : meta.badgeClass;

    return (
      <div
        key={session.id}
        onDoubleClick={() => void openSession(session)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ session, x: e.clientX, y: e.clientY });
        }}
        title={session.notes ? `${session.name} — ${session.notes}` : session.name}
        className="density-row group flex cursor-pointer items-center justify-between gap-1 rounded-[4px] px-2 text-[12px] hover:bg-hover"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${iconBadgeClass}`}
            title={deviceMeta ? `${deviceMeta.label} · ${meta.shortLabel}` : meta.shortLabel}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-medium text-fg-primary">{session.name}</span>
              {envMeta && (
                <span className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-semibold leading-tight ${envMeta.badgeClass}`}>
                  {envMeta.shortLabel}
                </span>
              )}
              {deviceMeta && (
                <span className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-medium leading-tight ${deviceMeta.badgeClass}`}>
                  {deviceMeta.shortLabel}
                </span>
              )}
              {roleMeta && (
                <span
                  title={`Usuário vinculado: ${boundCred?.label} (${roleMeta.label})`}
                  className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-semibold leading-tight ${roleMeta.badgeClass}`}
                >
                  {roleMeta.shortLabel}
                </span>
              )}
              {session.credentialId && !roleMeta && (
                <KeyRound className="h-2.5 w-2.5 shrink-0 text-status-ok" aria-label="Credencial salva" />
              )}
            </div>
            <div className="truncate text-[10px] text-fg-muted tabular-nums">
              {session.protocol === 'local'
                ? session.localShell || 'pwsh'
                : session.protocol === 'serial'
                  ? `${session.serialPort} · ${session.serialBaudRate || 115200}`
                  : session.protocol === 'web'
                    ? session.webUrl
                    : `${meta.shortLabel} · ${session.username ? `${session.username}@` : ''}${session.host}:${session.port ?? ''}`}
            </div>
            {session.notes && (
              <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[10px] text-fg-muted/90">
                <StickyNote className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{session.notes}</span>
              </div>
            )}
          </div>
        </div>

        <div className={`${confirming ? 'flex' : 'hidden group-hover:flex'} shrink-0 items-center gap-0.5`}>
          {confirming ? (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeleteSession(session);
                }}
                className="rounded bg-danger-bg px-1.5 py-0.5 text-[10px] font-medium text-danger-text whitespace-nowrap"
              >
                Confirmar
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDeleteId(null);
                }}
                title="Cancelar"
                className="rounded p-0.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          ) : (
            <>
              {canSwitchUser(session) && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openConnectAsPrompt(session);
                  }}
                  title="Conectar como outro usuário..."
                  className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
                >
                  <UserCog className="h-3 w-3" />
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openSessionModal(session);
                }}
                title="Editar"
                className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDuplicate(session);
                }}
                title="Duplicar"
                className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
              >
                <Copy className="h-3 w-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDeleteId(session.id);
                }}
                title="Excluir"
                className="rounded p-1 text-fg-secondary hover:bg-danger-bg hover:text-danger-text"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderFolder = (folder: SessionFolder) => {
    const childFolders = folders.filter((f) => f.parentId === folder.id);
    const childSessions = filteredSessions.filter((s) => s.folderId === folder.id);
    if ((normalized || protoFilter !== 'all') && childSessions.length === 0 && childFolders.length === 0) {
      return null;
    }
    const isCollapsed = collapsed[folder.id] ?? false;

    return (
      <div key={folder.id} className="mb-0.5">
        <div
          onClick={() => setCollapsed((c) => ({ ...c, [folder.id]: !isCollapsed }))}
          className="group flex cursor-pointer items-center justify-between rounded-[4px] px-1.5 py-1 text-[12px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <div className="flex items-center gap-1.5 truncate">
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5 text-fg-muted" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-fg-muted" />
            )}
            <Folder className="h-3.5 w-3.5 text-status-warn" />
            <span className="truncate font-medium">{folder.name}</span>
          </div>
          <div className="hidden items-center gap-0.5 group-hover:flex">
            <button
              onClick={(e) => {
                e.stopPropagation();
                openSessionModal(null, folder.id);
              }}
              title="Nova sessão nesta pasta"
              className="rounded p-0.5 text-fg-secondary hover:text-fg-primary"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setNewFolderParent(folder.id);
                setNewFolderName('');
              }}
              title="Nova subpasta"
              className="rounded p-0.5 text-fg-secondary hover:text-fg-primary"
            >
              <FolderPlus className="h-3 w-3" />
            </button>
            <button
              onClick={async (e) => {
                e.stopPropagation();
                await window.termx.deleteFolder(folder.id);
                await refreshCollections();
              }}
              title="Excluir pasta"
              className="rounded p-0.5 text-fg-secondary hover:text-danger-text"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
        {!isCollapsed && (
          <div className="ml-3 border-l border-border-subtle pl-1.5">
            {childFolders.map(renderFolder)}
            {childSessions.map(renderSessionRow)}
          </div>
        )}
      </div>
    );
  };

  const rootFolders = folders.filter((f) => !f.parentId);
  const rootSessions = filteredSessions.filter((s) => !s.folderId);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 border-b border-border-subtle p-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickHost.trim()) return;
            void openQuickConnect(quickHost);
            setQuickHost('');
          }}
        >
          <input
            value={quickHost}
            onChange={(e) => setQuickHost(e.target.value)}
            placeholder="ssh user@host · telnet:// · COM3"
            className="surface-input font-mono text-[11px]"
          />
        </form>

        <div className="flex items-center gap-1">
          <button
            data-testid="sidebar-new-session"
            onClick={() => openSessionModal(null)}
            className="btn-primary h-7 min-w-0 flex-1 px-2 py-0 text-[11px]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Nova sessão</span>
          </button>
          <button
            onClick={() => {
              setNewFolderParent(null);
              setNewFolderName('');
            }}
            title="Nova pasta"
            aria-label="Nova pasta"
            className="btn-secondary h-7 w-7 shrink-0 p-0"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => void handleImport()}
            title="Importar arquivo (.json, .mxtsessions, .ini)"
            aria-label="Importar arquivo"
            className="btn-secondary h-7 w-7 shrink-0 p-0"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => void runAutoImport(true)}
            title="Sincronizar automaticamente MobaXterm / PuTTY / ~/.ssh/config"
            aria-label="Sincronizar sessões"
            className="btn-secondary h-7 w-7 shrink-0 p-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => void handleExport()}
            title="Exportar sessões (.json)"
            aria-label="Exportar sessões"
            className="btn-secondary h-7 w-7 shrink-0 p-0"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>

        {newFolderParent !== undefined && (
          <div className="flex items-center gap-1">
            <input
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreateFolder();
                if (e.key === 'Escape') setNewFolderParent(undefined);
              }}
              placeholder={newFolderParent ? 'Nome da subpasta...' : 'Nome da pasta...'}
              className="surface-input"
            />
            <button onClick={() => void handleCreateFolder()} className="btn-primary h-7 px-2 py-0 text-[11px]">
              OK
            </button>
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted" />
          <input
            data-testid="sidebar-filter-input"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar nome, IP, usuário, nota..."
            className="surface-input pl-8"
          />
        </div>

        <div className="flex flex-wrap gap-1" data-testid="sidebar-filter-chips">
          {PROTOCOL_CHIPS.map((chip) => (
            <button
              key={chip.id}
              onClick={() => setProtoFilter(chip.id)}
              className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                protoFilter === chip.id
                  ? 'border-accent bg-accent-subtle text-accent-text'
                  : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5" onClick={() => setConfirmDeleteId(null)}>
        {rootFolders.map(renderFolder)}
        {rootSessions.map(renderSessionRow)}

        {sessions.length === 0 && folders.length === 0 && (
          <div className="mt-8 space-y-3 px-4 text-center text-[12px] text-fg-muted">
            <p>Nenhuma sessão cadastrada ainda.</p>
            <div className="flex flex-col gap-1.5">
              <button onClick={() => openSessionModal(null)} className="btn-primary py-1 text-[11px]">
                Nova sessão
              </button>
              <button onClick={() => void runAutoImport(true)} className="btn-secondary py-1 text-[11px]">
                Importar do MobaXterm
              </button>
            </div>
          </div>
        )}

        {sessions.length > 0 && filteredSessions.length === 0 && (
          <div className="mt-8 px-4 text-center text-[12px] text-fg-muted">
            Nenhuma sessão corresponde ao filtro atual.
          </div>
        )}
      </div>

      <div className="border-t border-border-subtle px-3 py-1.5 text-[11px] text-fg-muted tabular-nums">
        {filteredSessions.length} de {sessions.length} {sessions.length === 1 ? 'sessão' : 'sessões'}
      </div>

      {/* Session Context Menu */}
      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 252),
            top: Math.min(contextMenu.y, window.innerHeight - 300)
          }}
          onClick={(e) => e.stopPropagation()}
          className="popover-surface fixed z-50 w-60 rounded-[6px] py-1 text-[12px]"
        >
          <button
            onClick={() => {
              const s = contextMenu.session;
              setContextMenu(null);
              void openSession(s);
            }}
            className="flex w-full px-3 py-1.5 text-left font-medium text-fg-primary hover:bg-hover"
          >
            Conectar
          </button>

          {canSwitchUser(contextMenu.session) && (
            <>
              <button
                onClick={() => {
                  const s = contextMenu.session;
                  setContextMenu(null);
                  openConnectAsPrompt(s);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
              >
                <UserCog className="h-3.5 w-3.5 text-fg-muted" />
                <span>Conectar como...</span>
              </button>

              {credentials.length > 0 && (
                <>
                  <div className="my-1 border-t border-border-subtle" />
                  <div className="px-3 py-0.5 text-[10px] font-medium uppercase tracking-wider text-fg-muted">
                    Usuários salvos
                  </div>
                  {credentials.slice(0, 8).map((c) => {
                    const rm = ROLE_META[c.role ?? inferCredentialRole(c.username)];
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          const s = contextMenu.session;
                          setContextMenu(null);
                          void openSession(s, undefined, undefined, c.username || s.username, c.id);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-1 text-left text-[11px] text-fg-secondary hover:bg-hover hover:text-fg-primary"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-semibold ${rm.badgeClass}`}>
                            {rm.shortLabel}
                          </span>
                          <span className="truncate">{c.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-fg-muted">{c.username}</span>
                      </button>
                    );
                  })}
                </>
              )}
            </>
          )}

          <div className="my-1 border-t border-border-subtle" />
          <button
            onClick={() => {
              const s = contextMenu.session;
              setContextMenu(null);
              openSessionModal(s);
            }}
            className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
          >
            Editar sessão
          </button>
          <button
            onClick={() => {
              const s = contextMenu.session;
              setContextMenu(null);
              void handleDuplicate(s);
            }}
            className="flex w-full px-3 py-1.5 text-left text-fg-primary hover:bg-hover"
          >
            Duplicar
          </button>
          <button
            onClick={() => {
              const s = contextMenu.session;
              setContextMenu(null);
              void handleDeleteSession(s);
            }}
            className="flex w-full px-3 py-1.5 text-left text-danger-text hover:bg-danger-bg"
          >
            Excluir
          </button>
        </div>
      )}
    </div>
  );
}
