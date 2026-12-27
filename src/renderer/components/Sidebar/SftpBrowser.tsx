import { useEffect, useState, type DragEvent } from 'react';
import {
  ArrowUp,
  ChevronRight,
  Download,
  Edit3,
  File,
  FileArchive,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  PencilLine,
  RefreshCw,
  Shield,
  Trash2,
  Upload
} from 'lucide-react';
import type { SftpEntry } from '../../../shared/types';
import { useAppStore, type TerminalTab } from '../../store/useAppStore';
import { VENDOR_META } from '../../utils/cli-detector';

const EXISTS_PREFIX = 'SFTP_TARGET_EXISTS:';
const DISCONNECTED_MSG = 'Conexão SSH não está ativa';

function cleanIpcError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const stripped = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '').trim();
  return stripped || fallback;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageFile(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(name);
}

function EntryIcon({ entry }: { entry: SftpEntry }) {
  if (entry.isDir) return <Folder className="h-3.5 w-3.5 shrink-0 text-status-warn" />;
  const lower = entry.name.toLowerCase();
  if (isImageFile(lower)) return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-proto-desktop-fg" />;
  if (/\.(ts|tsx|js|jsx|mjs|py|sh|bash|zsh|json|yml|yaml|toml|ini|conf|xml|html|css|sql|go|rs)$/.test(lower)) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-proto-ssh-fg" />;
  }
  if (/\.(zip|tar|gz|tgz|bz2|xz|7z|rar)$/.test(lower)) {
    return <FileArchive className="h-3.5 w-3.5 shrink-0 text-proto-file-fg" />;
  }
  if (/\.(log|txt|md|csv)$/.test(lower)) {
    return <FileText className="h-3.5 w-3.5 shrink-0 text-fg-secondary" />;
  }
  return <File className="h-3.5 w-3.5 shrink-0 text-fg-muted" />;
}

type InlineAction =
  | { kind: 'mkdir' }
  | { kind: 'newfile' }
  | { kind: 'rename'; entry: SftpEntry }
  | { kind: 'chmod'; entry: SftpEntry }
  | null;

interface OverwriteConfirm {
  oldPath: string;
  newPath: string;
  targetName: string;
}

export function SftpBrowser() {
  const {
    tabs,
    activeTabByPane,
    activePane,
    openRemoteEditor,
    openRemoteImage,
    sftpTransfers,
    followTerminalCwd,
    setFollowTerminalCwd,
    setSidebarView,
    terminalCwdSignal,
    addToast
  } = useAppStore();

  const connectedSshTabs = tabs.filter(
    (t): t is TerminalTab =>
      t.kind === 'terminal' &&
      (t.protocol === 'ssh' || t.protocol === 'scp') &&
      !t.usesPty &&
      t.status === 'connected'
  );
  const hasOpenSshPtyTab = tabs.some(
    (t) =>
      t.kind === 'terminal' &&
      (t.protocol === 'ssh' || t.protocol === 'scp') &&
      t.usesPty &&
      t.status === 'connected'
  );

  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const activeTabId = activeTabByPane[activePane];
  const activeTab = connectedSshTabs.find((t) => t.id === activeTabId);
  const activeSsh =
    connectedSshTabs.find((t) => t.id === selectedConnId) ?? activeTab ?? connectedSshTabs[0];

  const [currentPath, setCurrentPath] = useState('.');
  const [editingPath, setEditingPath] = useState(false);
  const [entries, setEntries] = useState<SftpEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unsupportedIds, setUnsupportedIds] = useState<Record<string, boolean>>({});
  const [dragOver, setDragOver] = useState(false);
  const [inlineAction, setInlineAction] = useState<InlineAction>(null);
  const [inlineValue, setInlineValue] = useState('');
  const [overwriteConfirm, setOverwriteConfirm] = useState<OverwriteConfirm | null>(null);
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const loadDir = async (connId: string, path: string) => {
    const liveTab = useAppStore.getState().tabs.find((t) => t.id === connId);
    if (!liveTab || liveTab.kind !== 'terminal' || liveTab.usesPty || liveTab.status !== 'connected') {
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await window.termx.sftpList(connId, path);
      setCurrentPath(res.path);
      setEntries(res.entries);
    } catch (err) {
      const msg = cleanIpcError(err, 'Erro ao listar diretório');
      const tabAfter = useAppStore.getState().tabs.find((t) => t.id === connId);
      if (!tabAfter || tabAfter.kind !== 'terminal' || tabAfter.status !== 'connected') {
        setEntries([]);
        setLoadError(null);
        return;
      }
      if (msg.includes(DISCONNECTED_MSG)) {
        useAppStore.getState().setSshStatus(connId, 'closed');
        setEntries([]);
        setLoadError(null);
        return;
      }
      if (/SFTP indisponível|sem subsistema|Tempo esgotado/i.test(msg)) {
        setUnsupportedIds((prev) => ({ ...prev, [connId]: true }));
        setEntries([]);
        setLoadError(null);
        return;
      }
      setLoadError(msg);
      addToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeSsh) {
      if (
        unsupportedIds[activeSsh.id] &&
        activeSsh.detectedVendor &&
        VENDOR_META[activeSsh.detectedVendor].isNetworkAppliance
      ) {
        return;
      }
      void loadDir(activeSsh.id, '.');
    } else {
      setEntries([]);
      setLoadError(null);
    }
  }, [activeSsh?.id]);

  // Follow terminal folder via OSC 7 or Enter key signal
  useEffect(() => {
    if (!followTerminalCwd || !activeSsh || !terminalCwdSignal) return;
    if (terminalCwdSignal.connectionId !== activeSsh.id) return;
    if (terminalCwdSignal.path) {
      if (terminalCwdSignal.path !== currentPath) {
        void loadDir(activeSsh.id, terminalCwdSignal.path);
      }
      return;
    }
    const timer = setTimeout(() => {
      const liveTab = useAppStore.getState().tabs.find((t) => t.id === activeSsh.id);
      if (!liveTab || liveTab.kind !== 'terminal' || liveTab.usesPty || liveTab.status !== 'connected') {
        return;
      }
      void window.termx
        .sftpGetCwd(activeSsh.id)
        .then((cwd) => {
          if (cwd && cwd !== currentPath) void loadDir(activeSsh.id, cwd);
        })
        .catch(() => {
          // Shell may not expose cwd over SFTP channel
        });
    }, 280);
    return () => clearTimeout(timer);
  }, [terminalCwdSignal?.seq]);

  if (!activeSsh) {
    return (
      <div className="flex h-full items-center justify-center p-5 text-center text-[12px] text-fg-muted">
        {hasOpenSshPtyTab
          ? 'A sessão ativa usa OpenSSH nativo (PTY). Para navegar via SFTP integrado, use o backend SSH Integrado.'
          : 'Conecte-se via SSH ou SCP para navegar e editar arquivos remotos.'}
      </div>
    );
  }

  const parentPath = currentPath === '/' ? '/' : currentPath.replace(/\/[^/]+\/?$/, '') || '/';
  const joinPath = (name: string) => (currentPath === '/' ? `/${name}` : `${currentPath}/${name}`);
  const pathSegments = currentPath.startsWith('/')
    ? currentPath.split('/').filter(Boolean)
    : [];

  const commitInlineAction = async () => {
    if (!inlineAction) return;
    const val = inlineValue.trim();
    if (!val) {
      setInlineAction(null);
      return;
    }
    try {
      if (inlineAction.kind === 'mkdir') {
        await window.termx.sftpMkdir(activeSsh.id, joinPath(val));
      } else if (inlineAction.kind === 'newfile') {
        await window.termx.sftpCreateFile(activeSsh.id, joinPath(val));
      } else if (inlineAction.kind === 'rename') {
        const dir = inlineAction.entry.path.replace(/\/[^/]+$/, '') || '/';
        const nextPath = dir === '/' ? `/${val}` : `${dir}/${val}`;
        try {
          await window.termx.sftpRename(activeSsh.id, inlineAction.entry.path, nextPath, false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes(EXISTS_PREFIX)) {
            setOverwriteConfirm({
              oldPath: inlineAction.entry.path,
              newPath: nextPath,
              targetName: val
            });
            setInlineAction(null);
            return;
          }
          throw err;
        }
      } else if (inlineAction.kind === 'chmod') {
        await window.termx.sftpChmod(activeSsh.id, inlineAction.entry.path, val);
      }
      setInlineAction(null);
      setInlineValue('');
      await loadDir(activeSsh.id, currentPath);
    } catch (err) {
      addToast('error', cleanIpcError(err, 'Operação falhou'));
    }
  };

  const confirmOverwrite = async () => {
    if (!overwriteConfirm) return;
    try {
      await window.termx.sftpRename(
        activeSsh.id,
        overwriteConfirm.oldPath,
        overwriteConfirm.newPath,
        true
      );
      addToast('success', `Arquivo substituído: ${overwriteConfirm.targetName}`);
      setOverwriteConfirm(null);
      await loadDir(activeSsh.id, currentPath);
    } catch (err) {
      addToast('error', cleanIpcError(err, 'Falha ao sobrescrever destino'));
      setOverwriteConfirm(null);
    }
  };

  const handleUploadPick = async () => {
    const res = await window.termx.sftpPickAndUpload(activeSsh.id, currentPath);
    if (res.uploaded > 0) {
      addToast('success', `${res.uploaded} arquivo(s) enviado(s)`);
      await loadDir(activeSsh.id, currentPath);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    for (const file of files) {
      const localPath = window.termx.getPathForFile(file);
      if (!localPath) continue;
      try {
        await window.termx.sftpUpload(activeSsh.id, localPath, joinPath(file.name));
      } catch (err) {
        addToast('error', `Falha no envio de ${file.name}: ${cleanIpcError(err, 'erro')}`);
      }
    }
    await loadDir(activeSsh.id, currentPath);
  };

  const handleEntryDoubleClick = (entry: SftpEntry) => {
    if (entry.isDir) {
      void loadDir(activeSsh.id, entry.path);
    } else if (isImageFile(entry.name)) {
      void openRemoteImage(activeSsh.id, entry.path, entry.name, 'sftp');
    } else {
      void openRemoteEditor(activeSsh.id, entry.path, entry.name, 'sftp');
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => void handleDrop(e)}
      className={`flex h-full flex-col ${dragOver ? 'ring-1 ring-inset ring-accent' : ''}`}
    >
      <div className="flex flex-col gap-1.5 border-b border-border-subtle p-2">
        <div className="flex items-center justify-between gap-1 text-[11px]">
          {connectedSshTabs.length > 1 ? (
            <select
              value={activeSsh.id}
              onChange={(e) => setSelectedConnId(e.target.value)}
              className="surface-input min-w-0 flex-1 py-0.5 text-[11px]"
            >
              {connectedSshTabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate font-medium text-fg-primary">{activeSsh.title}</span>
          )}
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              onClick={() => void loadDir(activeSsh.id, parentPath)}
              title="Subir diretório"
              className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => void loadDir(activeSsh.id, currentPath)}
              title="Atualizar"
              className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => {
                setInlineAction({ kind: 'newfile' });
                setInlineValue('');
              }}
              title="Novo arquivo"
              className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                setInlineAction({ kind: 'mkdir' });
                setInlineValue('');
              }}
              title="Nova pasta"
              className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => void handleUploadPick()}
              title="Enviar arquivos"
              className="rounded p-1 text-accent-text hover:bg-hover"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Clickable Breadcrumbs or Raw Path Edit */}
        {editingPath || !currentPath.startsWith('/') ? (
          <input
            autoFocus={editingPath}
            value={currentPath}
            onChange={(e) => setCurrentPath(e.target.value)}
            onBlur={() => setEditingPath(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditingPath(false);
                void loadDir(activeSsh.id, currentPath);
              }
              if (e.key === 'Escape') setEditingPath(false);
            }}
            className="surface-input py-1 font-mono text-[11px]"
          />
        ) : (
          <div className="flex items-center justify-between gap-1 rounded-[5px] border border-border-default bg-canvas px-1.5 py-1 text-[11px]">
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto font-mono">
              <button
                onClick={() => void loadDir(activeSsh.id, '/')}
                className="shrink-0 rounded px-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
              >
                /
              </button>
              {pathSegments.map((seg, idx) => {
                const segPath = '/' + pathSegments.slice(0, idx + 1).join('/');
                return (
                  <span key={segPath} className="flex shrink-0 items-center">
                    <ChevronRight className="h-3 w-3 text-fg-muted" />
                    <button
                      onClick={() => void loadDir(activeSsh.id, segPath)}
                      className="rounded px-1 text-fg-primary hover:bg-hover"
                    >
                      {seg}
                    </button>
                  </span>
                );
              })}
            </div>
            <button
              onClick={() => setEditingPath(true)}
              title="Editar caminho manualmente"
              className="shrink-0 rounded p-0.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
            >
              <PencilLine className="h-3 w-3" />
            </button>
          </div>
        )}

        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-fg-secondary">
          <input
            type="checkbox"
            checked={followTerminalCwd}
            onChange={(e) => setFollowTerminalCwd(e.target.checked)}
            className="accent-accent"
          />
          <Link2 className="h-3 w-3" />
          <span>Acompanhar pasta do terminal</span>
        </label>

        {overwriteConfirm && (
          <div className="space-y-1.5 rounded-[5px] border border-status-warn-border bg-status-warn-bg p-2 text-[11px] text-status-warn-text">
            <div>
              <strong>{overwriteConfirm.targetName}</strong> já existe. Deseja sobrescrever?
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                onClick={() => setOverwriteConfirm(null)}
                className="btn-secondary py-0.5 text-[10px]"
              >
                Cancelar
              </button>
              <button
                onClick={() => void confirmOverwrite()}
                className="btn-danger py-0.5 text-[10px]"
              >
                Sobrescrever
              </button>
            </div>
          </div>
        )}

        {inlineAction && (
          <div className="flex items-center gap-1 pt-0.5">
            <input
              autoFocus
              value={inlineValue}
              onChange={(e) => setInlineValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitInlineAction();
                if (e.key === 'Escape') setInlineAction(null);
              }}
              placeholder={
                inlineAction.kind === 'mkdir'
                  ? 'Nome da pasta...'
                  : inlineAction.kind === 'newfile'
                    ? 'Nome do arquivo...'
                    : inlineAction.kind === 'chmod'
                      ? 'Permissão octal (ex: 755)'
                      : 'Novo nome...'
              }
              className="surface-input py-1 text-[11px]"
            />
            <button onClick={() => void commitInlineAction()} className="btn-primary px-2 py-1 text-[11px]">
              OK
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-1" onClick={() => setConfirmDeletePath(null)}>
        {loading && entries.length === 0 && (
          <div className="p-4 text-center text-[11px] text-fg-muted">Carregando diretório...</div>
        )}

        {unsupportedIds[activeSsh.id] && (
          <div className="m-2 space-y-2.5 rounded-[6px] border border-border-default bg-canvas p-3 text-[11px] text-fg-secondary">
            <div className="font-medium text-fg-primary">
              Equipamento CLI sem subsistema SFTP/POSIX
            </div>
            <p className="text-fg-muted">
              A sessão de terminal continua ativa normalmente. Switches, roteadores e OLTs não expõem sistema de arquivos POSIX.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSidebarView('sessions')}
                className="btn-primary py-1 text-[10px]"
              >
                Voltar para Sessões
              </button>
              <button
                onClick={() => {
                  setUnsupportedIds((prev) => {
                    const next = { ...prev };
                    delete next[activeSsh.id];
                    return next;
                  });
                  void loadDir(activeSsh.id, '.');
                }}
                className="btn-secondary py-1 text-[10px]"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        )}

        {loadError && !unsupportedIds[activeSsh.id] && (
          <div className="m-2 space-y-2 rounded-[5px] border border-danger-border bg-danger-bg p-2.5 text-[11px] text-danger-text">
            <div>{loadError}</div>
            <button
              onClick={() => void loadDir(activeSsh.id, currentPath)}
              className="btn-secondary py-0.5 text-[10px]"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {!loading && !loadError && entries.length === 0 && (
          <div className="p-4 text-center text-[11px] text-fg-muted">Diretório vazio.</div>
        )}

        {entries.map((entry) => {
          const confirming = confirmDeletePath === entry.path;
          return (
            <div
              key={entry.path}
              onDoubleClick={() => handleEntryDoubleClick(entry)}
              className="density-row group flex cursor-pointer items-center justify-between rounded-[4px] px-2 text-[12px] hover:bg-hover"
            >
              <div className="flex min-w-0 items-center gap-2">
                <EntryIcon entry={entry} />
                <div className="min-w-0">
                  <div className="truncate text-fg-primary">{entry.name}</div>
                  <div className="font-mono text-[10px] text-fg-muted tabular-nums">
                    {entry.permissions} · {entry.isDir ? 'dir' : formatBytes(entry.size)}
                  </div>
                </div>
              </div>

              <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                {confirming ? (
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        await window.termx.sftpRemove(activeSsh.id, entry.path, entry.isDir);
                        setConfirmDeletePath(null);
                        await loadDir(activeSsh.id, currentPath);
                      } catch (err) {
                        addToast('error', cleanIpcError(err, 'Erro ao excluir'));
                      }
                    }}
                    className="rounded bg-danger-bg px-1.5 py-0.5 text-[10px] font-medium text-danger-text"
                  >
                    Excluir
                  </button>
                ) : (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setInlineAction({ kind: 'rename', entry });
                        setInlineValue(entry.name);
                      }}
                      title="Renomear"
                      className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setInlineAction({ kind: 'chmod', entry });
                        setInlineValue('644');
                      }}
                      title="Permissões (chmod)"
                      className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
                    >
                      <Shield className="h-3 w-3" />
                    </button>
                    {!entry.isDir && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void window.termx.sftpPickAndDownload(activeSsh.id, entry.path, entry.name);
                        }}
                        title="Baixar"
                        className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeletePath(entry.path);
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
        })}
      </div>

      <div className="border-t border-border-subtle bg-canvas px-2.5 py-1.5 text-[10px] text-fg-muted">
        <div>Duplo clique abre texto/imagem · Arraste para enviar</div>
        {sftpTransfers.slice(-2).map((t) => {
          const pct = t.done ? 100 : Math.min(100, Math.round((t.transferred / Math.max(1, t.total)) * 100));
          return (
            <div key={t.transferId} className="mt-1.5 space-y-0.5 tabular-nums">
              <div className="flex items-center justify-between text-fg-secondary">
                <span className="truncate">
                  {t.direction === 'upload' ? '↑' : '↓'} {t.fileName}
                </span>
                <span className={t.error ? 'text-status-err' : 'text-status-ok'}>
                  {t.error ? 'Erro' : t.done ? 'OK' : `${pct}%`}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-active">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${t.error ? 'bg-status-err' : 'bg-accent'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
