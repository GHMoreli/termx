import { useEffect, useState, type DragEvent } from 'react';
import {
  ArrowUp,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Upload
} from 'lucide-react';
import type { FtpEntry } from '../../../shared/types';
import { useAppStore, type FtpTab } from '../../store/useAppStore';

function isImageFile(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(name);
}

type InlineAction = { kind: 'mkdir' } | { kind: 'newfile' } | { kind: 'rename'; entry: FtpEntry } | null;

export function FtpBrowserTab({ tab }: { tab: FtpTab }) {
  const { openRemoteEditor, openRemoteImage, addToast } = useAppStore();
  const [currentPath, setCurrentPath] = useState('/');
  const [entries, setEntries] = useState<FtpEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [inlineAction, setInlineAction] = useState<InlineAction>(null);
  const [inlineValue, setInlineValue] = useState('');
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const loadDir = async (path: string) => {
    setLoading(true);
    try {
      const res = await window.termx.ftpList(tab.id, path);
      setCurrentPath(res.path);
      setEntries(res.entries);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Erro ao listar FTP');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDir('.');
  }, [tab.id]);

  const parentPath = currentPath === '/' ? '/' : currentPath.replace(/\/[^/]+\/?$/, '') || '/';
  const joinPath = (name: string) => (currentPath === '/' ? `/${name}` : `${currentPath}/${name}`);

  const commitInline = async () => {
    if (!inlineAction) return;
    const val = inlineValue.trim();
    if (!val) {
      setInlineAction(null);
      return;
    }
    try {
      if (inlineAction.kind === 'mkdir') {
        await window.termx.ftpMkdir(tab.id, joinPath(val));
      } else if (inlineAction.kind === 'newfile') {
        await window.termx.ftpCreateFile(tab.id, joinPath(val));
      } else if (inlineAction.kind === 'rename') {
        const dir = inlineAction.entry.path.replace(/\/[^/]+$/, '') || '/';
        await window.termx.ftpRename(tab.id, inlineAction.entry.path, dir === '/' ? `/${val}` : `${dir}/${val}`);
      }
      setInlineAction(null);
      setInlineValue('');
      await loadDir(currentPath);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Operação FTP falhou');
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    for (const file of Array.from(e.dataTransfer.files)) {
      const lp = window.termx.getPathForFile(file);
      if (!lp) continue;
      await window.termx.ftpUpload(tab.id, lp, joinPath(file.name));
    }
    await loadDir(currentPath);
    addToast('success', 'Upload FTP concluído');
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDrop(e)}
      className="flex h-full flex-col bg-canvas"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-2 text-[12px]">
        <div className="flex items-center gap-2">
          <span className="font-medium text-fg-primary">
            {tab.session.ftpSecure ? 'FTPS' : 'FTP'} {tab.session.host}:{tab.session.port || 21}
          </span>
          <input
            value={currentPath}
            onChange={(e) => setCurrentPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadDir(currentPath);
            }}
            className="surface-input w-72 py-1 font-mono text-[11px]"
          />
        </div>

        <div className="flex items-center gap-1">
          <button onClick={() => void loadDir(parentPath)} className="btn-secondary p-1.5" title="Acima">
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => void loadDir(currentPath)} className="btn-secondary p-1.5" title="Atualizar">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => {
              setInlineAction({ kind: 'newfile' });
              setInlineValue('');
            }}
            className="btn-secondary p-1.5"
            title="Novo arquivo"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setInlineAction({ kind: 'mkdir' });
              setInlineValue('');
            }}
            className="btn-secondary p-1.5"
            title="Nova pasta"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={async () => {
              const res = await window.termx.ftpPickAndUpload(tab.id, currentPath);
              if (res.uploaded > 0) await loadDir(currentPath);
            }}
            className="btn-primary py-1 text-[11px]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Enviar</span>
          </button>
        </div>
      </div>

      {inlineAction && (
        <div className="flex items-center gap-2 border-b border-border-subtle bg-surface px-3 py-1.5">
          <input
            autoFocus
            value={inlineValue}
            onChange={(e) => setInlineValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void commitInline();
              if (e.key === 'Escape') setInlineAction(null);
            }}
            placeholder={
              inlineAction.kind === 'mkdir'
                ? 'Nome da pasta...'
                : inlineAction.kind === 'newfile'
                  ? 'Nome do arquivo...'
                  : 'Novo nome...'
            }
            className="surface-input max-w-xs py-1 text-[11px]"
          />
          <button onClick={() => void commitInline()} className="btn-primary py-1 text-[11px]">
            Confirmar
          </button>
          <button onClick={() => setInlineAction(null)} className="btn-secondary py-1 text-[11px]">
            Cancelar
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3" onClick={() => setConfirmDeletePath(null)}>
        <table className="w-full text-left text-[12px]">
          <thead className="border-b border-border-subtle text-[11px] text-fg-muted">
            <tr>
              <th className="py-1.5 font-medium">Nome</th>
              <th className="py-1.5 font-medium">Tamanho</th>
              <th className="py-1.5 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const confirming = confirmDeletePath === entry.path;
              return (
                <tr
                  key={entry.path}
                  onDoubleClick={() => {
                    if (entry.isDir) void loadDir(entry.path);
                    else if (isImageFile(entry.name)) void openRemoteImage(tab.id, entry.path, entry.name, 'ftp');
                    else void openRemoteEditor(tab.id, entry.path, entry.name, 'ftp');
                  }}
                  className="cursor-pointer border-b border-border-subtle hover:bg-elevated"
                >
                  <td className="flex items-center gap-2 py-2 text-fg-primary">
                    {entry.isDir ? (
                      <Folder className="h-4 w-4 text-status-warn" />
                    ) : isImageFile(entry.name) ? (
                      <ImageIcon className="h-4 w-4 text-fg-secondary" />
                    ) : (
                      <FileText className="h-4 w-4 text-fg-secondary" />
                    )}
                    <span>{entry.name}</span>
                  </td>
                  <td className="py-2 text-fg-secondary tabular-nums">{entry.isDir ? 'Pasta' : `${entry.size} B`}</td>
                  <td className="py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      {confirming ? (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await window.termx.ftpRemove(tab.id, entry.path, entry.isDir);
                            setConfirmDeletePath(null);
                            await loadDir(currentPath);
                          }}
                          className="rounded bg-danger-bg px-2 py-0.5 text-[11px] font-medium text-danger-text"
                        >
                          Confirmar exclusão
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
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {!entry.isDir && (
                            <button
                              onClick={() => void window.termx.ftpPickAndDownload(tab.id, entry.path, entry.name)}
                              title="Baixar"
                              className="rounded p-1 text-fg-secondary hover:bg-active hover:text-fg-primary"
                            >
                              <Download className="h-3.5 w-3.5" />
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
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
