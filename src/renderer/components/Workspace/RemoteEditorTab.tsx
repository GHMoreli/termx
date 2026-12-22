import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { Save } from 'lucide-react';
import { useEffect } from 'react';
import { useAppStore, type EditorTab } from '../../store/useAppStore';

loader.config({ monaco });

function detectLanguage(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.sh') || lower.endsWith('.bash') || lower.endsWith('.zsh')) return 'shell';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.xml') || lower.endsWith('.html')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.ini') || lower.endsWith('.conf') || lower.endsWith('.env')) return 'ini';
  return 'plaintext';
}

export function RemoteEditorTab({ tab }: { tab: EditorTab }) {
  const updateEditorContent = useAppStore((s) => s.updateEditorContent);
  const saveEditorTab = useAppStore((s) => s.saveEditorTab);
  const resolvedUiTheme = useAppStore((s) => s.resolvedUiTheme);
  const isDirty = tab.content !== tab.savedContent;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveEditorTab(tab.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab.id, saveEditorTab]);

  const sourceLabel = tab.source === 'local' ? 'Local' : tab.source.toUpperCase();

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-3 py-1.5 text-[12px]">
        <div className="flex items-center gap-2 truncate">
          <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-fg-secondary">
            {sourceLabel}
          </span>
          <span className="truncate font-mono text-[11px] text-fg-primary">
            {tab.remotePath || tab.title}
          </span>
          {isDirty && (
            <span className="rounded border border-status-warn-border bg-status-warn-bg px-1.5 py-0.5 text-[10px] text-status-warn-text">
              Não salvo
            </span>
          )}
        </div>
        <button
          disabled={(!isDirty && Boolean(tab.remotePath)) || tab.saving}
          onClick={() => void saveEditorTab(tab.id)}
          className="btn-primary py-1 text-[11px]"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{tab.saving ? 'Salvando...' : tab.remotePath ? 'Salvar (Ctrl+S)' : 'Salvar como...'}</span>
        </button>
      </div>

      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          theme={resolvedUiTheme === 'light' ? 'vs' : 'vs-dark'}
          language={detectLanguage(tab.title)}
          value={tab.content}
          onChange={(val) => updateEditorContent(tab.id, val ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            wordWrap: 'off',
            automaticLayout: true,
            scrollBeyondLastLine: false
          }}
        />
      </div>
    </div>
  );
}
