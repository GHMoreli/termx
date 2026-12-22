import { useState } from 'react';
import { Circle, Copy, Edit3, Play, Plus, Square, Trash2 } from 'lucide-react';
import type { MacroConfig, MacroStep } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function MacroPanel() {
  const {
    macros,
    isRecordingMacro,
    startMacroRecording,
    stopMacroRecordingAndSave,
    runMacro,
    refreshCollections,
    addToast
  } = useAppStore();

  const [macroName, setMacroName] = useState('');
  const [editing, setEditing] = useState<MacroConfig | null>(null);
  const [editName, setEditName] = useState('');
  const [editSteps, setEditSteps] = useState<MacroStep[]>([]);

  const handleStopAndSave = async () => {
    const name = macroName.trim() || `Macro ${macros.length + 1}`;
    setMacroName('');
    await stopMacroRecordingAndSave(name);
  };

  const openEditor = (m: MacroConfig) => {
    setEditing(m);
    setEditName(m.name);
    setEditSteps(m.steps.map((s) => ({ ...s })));
  };

  const saveEdit = async () => {
    if (!editing) return;
    await window.termx.saveMacro({
      id: editing.id,
      name: editName.trim() || editing.name,
      steps: editSteps
    });
    setEditing(null);
    await refreshCollections();
    addToast('success', 'Macro atualizada');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 border-b border-border-subtle p-2.5">
        {!isRecordingMacro ? (
          <button onClick={startMacroRecording} className="btn-danger w-full py-1.5">
            <Circle className="h-3 w-3 fill-current" />
            <span>Gravar macro</span>
          </button>
        ) : (
          <div className="flex flex-col gap-1.5">
            <input
              value={macroName}
              onChange={(e) => setMacroName(e.target.value)}
              placeholder="Nome da macro..."
              className="surface-input"
            />
            <button onClick={() => void handleStopAndSave()} className="btn-primary w-full py-1.5">
              <Square className="h-3 w-3 fill-current" />
              <span>Parar e salvar</span>
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2.5 text-[12px]">
          <input value={editName} onChange={(e) => setEditName(e.target.value)} className="surface-input font-medium" />
          <div className="space-y-1.5">
            {editSteps.map((step, i) => (
              <div key={i} className="flex items-center gap-1 rounded-[4px] border border-border-subtle bg-canvas p-1">
                <select
                  value={step.type}
                  onChange={(e) => {
                    const next = [...editSteps];
                    next[i] =
                      e.target.value === 'delay'
                        ? { type: 'delay', ms: 300 }
                        : { type: 'input', data: '' };
                    setEditSteps(next);
                  }}
                  className="rounded bg-elevated px-1 py-0.5 text-[11px] text-fg-primary outline-none"
                >
                  <option value="input">texto</option>
                  <option value="delay">delay</option>
                </select>
                {step.type === 'input' ? (
                  <input
                    value={(step.data ?? '').replace(/\r/g, '\\r').replace(/\n/g, '\\n')}
                    onChange={(e) => {
                      const next = [...editSteps];
                      next[i] = {
                        type: 'input',
                        data: e.target.value.replace(/\\r/g, '\r').replace(/\\n/g, '\n')
                      };
                      setEditSteps(next);
                    }}
                    className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-fg-primary outline-none"
                  />
                ) : (
                  <input
                    type="number"
                    value={step.ms ?? 250}
                    onChange={(e) => {
                      const next = [...editSteps];
                      next[i] = { type: 'delay', ms: Number.parseInt(e.target.value, 10) || 0 };
                      setEditSteps(next);
                    }}
                    className="w-20 bg-transparent font-mono text-[11px] text-fg-primary outline-none tabular-nums"
                  />
                )}
                <button
                  onClick={() => setEditSteps(editSteps.filter((_, idx) => idx !== i))}
                  className="p-0.5 text-fg-muted hover:text-danger-text"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => setEditSteps([...editSteps, { type: 'input', data: '\r' }])}
            className="btn-secondary py-1 text-[11px]"
          >
            <Plus className="h-3 w-3" />
            <span>Adicionar passo</span>
          </button>
          <div className="mt-auto flex justify-end gap-1.5 pt-2">
            <button onClick={() => setEditing(null)} className="btn-secondary px-2.5 py-1 text-[11px]">
              Cancelar
            </button>
            <button onClick={() => void saveEdit()} className="btn-primary px-2.5 py-1 text-[11px]">
              Salvar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-1.5">
          {macros.map((macro) => (
            <div
              key={macro.id}
              className="group mb-0.5 flex items-center justify-between rounded-[4px] px-2 py-1.5 text-[12px] hover:bg-hover"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-fg-primary">{macro.name}</div>
                <div className="text-[10px] text-fg-muted tabular-nums">{macro.steps.length} passos</div>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => void runMacro(macro)}
                  title="Executar"
                  className="rounded p-1 text-accent-text hover:bg-accent-subtle"
                >
                  <Play className="h-3 w-3 fill-current" />
                </button>
                <button
                  onClick={() => openEditor(macro)}
                  title="Editar passos"
                  className="hidden rounded p-1 text-fg-secondary hover:text-fg-primary group-hover:inline-flex"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
                <button
                  onClick={async () => {
                    await window.termx.saveMacro({
                      name: `${macro.name} (cópia)`,
                      steps: macro.steps
                    });
                    await refreshCollections();
                  }}
                  title="Duplicar"
                  className="hidden rounded p-1 text-fg-secondary hover:text-fg-primary group-hover:inline-flex"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  onClick={async () => {
                    await window.termx.deleteMacro(macro.id);
                    await refreshCollections();
                  }}
                  title="Excluir"
                  className="hidden rounded p-1 text-fg-secondary hover:text-danger-text group-hover:inline-flex"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}

          {macros.length === 0 && (
            <div className="mt-8 px-4 text-center text-[12px] text-fg-muted">
              Grave sequências de comandos e reproduza no terminal ativo ou em MultiExec.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
