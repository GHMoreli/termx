import { useState, type FormEvent } from 'react';
import { Key, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function PasswordPromptModal() {
  const { passwordPrompt, closePasswordPrompt, openSession } = useAppStore();
  const [password, setPassword] = useState('');

  if (!passwordPrompt) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const { session, paneIndex } = passwordPrompt;
    const pw = password;
    setPassword('');
    await openSession(session, paneIndex, pw);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm rounded-[8px] border border-border-default bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <Key className="h-4 w-4 text-fg-secondary" />
            <span>
              Senha {passwordPrompt.session.protocol.toUpperCase()} — {passwordPrompt.session.name}
            </span>
          </div>
          <button type="button" onClick={closePasswordPrompt} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-[12px]">
          <div className="text-fg-secondary">
            Conectando como{' '}
            <strong className="text-fg-primary">
              {passwordPrompt.session.username}@{passwordPrompt.session.host}
            </strong>
          </div>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Digite a senha..."
            className="surface-input"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-4 py-3">
          <button type="button" onClick={closePasswordPrompt} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" className="btn-primary">
            Conectar
          </button>
        </div>
      </form>
    </div>
  );
}
