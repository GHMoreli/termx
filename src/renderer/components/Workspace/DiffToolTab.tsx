import { DiffEditor, loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useRef, useState } from 'react';
import { FileDiff, FolderGit2, Save } from 'lucide-react';
import type { DiffFolderEntry } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

loader.config({ monaco });

export function DiffToolTab() {
  const addToast = useAppStore((s) => s.addToast);
  const resolvedUiTheme = useAppStore((s) => s.resolvedUiTheme);
  const diffRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const [mode, setMode] = useState<'files' | 'folders'>('files');

  const [pathA, setPathA] = useState('');
  const [pathB, setPathB] = useState('');
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');

  const [dirA, setDirA] = useState('');
  const [dirB, setDirB] = useState('');
  const [folderDiffs, setFolderDiffs] = useState<DiffFolderEntry[]>([]);

  const loadFilesDiff = async (a: string, b: string) => {
    try {
      const [cA, cB] = await Promise.all([
        a ? window.termx.toolsReadLocalText(a) : Promise.resolve(''),
        b ? window.termx.toolsReadLocalText(b) : Promise.resolve('')
      ]);
      setTextA(cA);
      setTextB(cB);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Erro ao ler arquivos');
    }
  };

  const saveModified = async () => {
    if (!pathB) {
      addToast('info', 'Selecione o arquivo da direita antes de salvar');
      return;
    }
    const content = diffRef.current?.getModifiedEditor().getValue() ?? textB;
    try {
      await window.termx.toolsWriteLocalText(pathB, content);
      setTextB(content);
      addToast('success', 'Arquivo salvo');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Erro ao salvar');
    }
  };

  const handleCompareFolders = async () => {
    if (!dirA || !dirB) return;
    const res = await window.termx.toolsCompareFolders(dirA, dirB);
    setFolderDiffs(res);
  };

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-2 text-[12px]">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMode('files')}
            className={mode === 'files' ? 'btn-primary py-1 text-[11px]' : 'btn-secondary py-1 text-[11px]'}
          >
            <FileDiff className="h-3.5 w-3.5" />
            <span>Arquivos</span>
          </button>
          <button
            onClick={() => setMode('folders')}
            className={mode === 'folders' ? 'btn-primary py-1 text-[11px]' : 'btn-secondary py-1 text-[11px]'}
          >
            <FolderGit2 className="h-3.5 w-3.5" />
            <span>Pastas</span>
          </button>
        </div>

        {mode === 'files' ? (
          <div className="flex flex-1 items-center justify-end gap-2">
            <button
              onClick={async () => {
                const f = await window.termx.toolsPickFile('Arquivo original (esquerda)');
                if (f) {
                  setPathA(f);
                  await loadFilesDiff(f, pathB);
                }
              }}
              className="btn-secondary max-w-xs truncate py-1 text-[11px]"
            >
              {pathA || 'Arquivo A...'}
            </button>
            <span className="text-fg-muted">vs</span>
            <button
              onClick={async () => {
                const f = await window.termx.toolsPickFile('Arquivo modificado (direita)');
                if (f) {
                  setPathB(f);
                  await loadFilesDiff(pathA, f);
                }
              }}
              className="btn-secondary max-w-xs truncate py-1 text-[11px]"
            >
              {pathB || 'Arquivo B...'}
            </button>
            <button disabled={!pathB} onClick={() => void saveModified()} className="btn-primary py-1 text-[11px]">
              <Save className="h-3.5 w-3.5" />
              <span>Salvar B</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-end gap-2">
            <button
              onClick={async () => {
                const d = await window.termx.toolsPickDir('Pasta A');
                if (d) setDirA(d);
              }}
              className="btn-secondary max-w-xs truncate py-1 text-[11px]"
            >
              {dirA || 'Pasta A...'}
            </button>
            <button
              onClick={async () => {
                const d = await window.termx.toolsPickDir('Pasta B');
                if (d) setDirB(d);
              }}
              className="btn-secondary max-w-xs truncate py-1 text-[11px]"
            >
              {dirB || 'Pasta B...'}
            </button>
            <button onClick={() => void handleCompareFolders()} className="btn-primary py-1 text-[11px]">
              Comparar
            </button>
          </div>
        )}
      </div>

      {mode === 'files' ? (
        <div className="min-h-0 flex-1">
          <DiffEditor
            height="100%"
            theme={resolvedUiTheme === 'light' ? 'vs' : 'vs-dark'}
            original={textA}
            modified={textB}
            onMount={(editor) => {
              diffRef.current = editor;
            }}
            options={{ readOnly: false, automaticLayout: true, renderSideBySide: true }}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 text-[12px]">
          {folderDiffs.length === 0 ? (
            <div className="py-12 text-center text-fg-muted">Selecione duas pastas e clique em Comparar.</div>
          ) : (
            <table className="w-full text-left">
              <thead className="border-b border-border-subtle text-[11px] text-fg-muted">
                <tr>
                  <th className="py-1.5 font-medium">Caminho relativo</th>
                  <th className="py-1.5 font-medium">Status</th>
                  <th className="py-1.5 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody>
                {folderDiffs.map((item) => (
                  <tr key={item.relPath} className="border-b border-border-subtle hover:bg-elevated">
                    <td className="py-1.5 font-mono text-[11px] text-fg-primary">{item.relPath}</td>
                    <td className="py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                              item.status === 'modified'
                                ? 'bg-status-warn-bg text-status-warn-text'
                                : item.status === 'added'
                                  ? 'bg-status-ok-bg text-status-ok-text'
                                  : item.status === 'removed'
                                    ? 'bg-danger-bg text-danger-text'
                                    : 'bg-elevated text-fg-muted'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-1.5 text-right">
                      {item.pathA && item.pathB && item.status === 'modified' && (
                        <button
                          onClick={async () => {
                            setPathA(item.pathA!);
                            setPathB(item.pathB!);
                            await loadFilesDiff(item.pathA!, item.pathB!);
                            setMode('files');
                          }}
                          className="btn-secondary py-0.5 text-[11px]"
                        >
                          Ver Diff
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
