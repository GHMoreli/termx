import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, StickyNote, Trash2, User, X } from 'lucide-react';
import type { CredentialRole } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import {
  DEVICE_TYPE_META,
  ENV_META,
  inferCredentialRole,
  ROLE_META,
  ROLE_ORDER
} from '../../utils/credential-meta';
import { PROTOCOL_META } from '../../utils/protocol-meta';

export function PasswordPromptModal() {
  const {
    passwordPrompt,
    closePasswordPrompt,
    openSession,
    credentials,
    vaultStatus,
    setVaultModalOpen,
    refreshVault,
    refreshCollections,
    addToast
  } = useAppStore();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedCredId, setSelectedCredId] = useState<string>('');
  const [saveToVault, setSaveToVault] = useState(true);
  const [credLabel, setCredLabel] = useState('');
  const [credRole, setCredRole] = useState<CredentialRole>('user');
  const [credRoleTouched, setCredRoleTouched] = useState(false);
  const [credNotes, setCredNotes] = useState('');
  const [confirmDeleteCredId, setConfirmDeleteCredId] = useState<string | null>(null);
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!passwordPrompt) return;
    const { session } = passwordPrompt;
    const initialUser = session.username || 'root';
    setUsername(initialUser);
    setPassword('');
    setShowPassword(false);
    setSelectedCredId('');
    setCredLabel(session.name ? `${session.name} (${initialUser})` : '');
    setCredRole(inferCredentialRole(initialUser));
    setCredRoleTouched(false);
    setCredNotes('');
    setConfirmDeleteCredId(null);
    setSaveToVault(vaultStatus.unlocked);
    setSetAsDefault(false);
  }, [passwordPrompt, vaultStatus.unlocked]);

  if (!passwordPrompt) return null;

  const { session, paneIndex } = passwordPrompt;
  const meta = PROTOCOL_META[session.protocol];
  const isPersistedSession = !session.id.startsWith('quick-');
  const effectiveUser = username.trim() || session.username || 'root';

  const handleUseSavedCred = async (credId: string, credUser: string) => {
    setSubmitting(true);
    try {
      if (setAsDefault && isPersistedSession) {
        await window.termx.saveSession({
          ...session,
          username: credUser || effectiveUser,
          credentialId: credId
        });
        await refreshCollections();
      }
      await openSession(session, paneIndex, undefined, credUser || effectiveUser, credId);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteCred = async (credId: string) => {
    try {
      await window.termx.vaultDeleteCredential(credId);
      setConfirmDeleteCredId(null);
      if (selectedCredId === credId) setSelectedCredId('');
      await Promise.all([refreshVault(), refreshCollections()]);
      addToast('info', 'Usuário removido do cofre');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao excluir usuário');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedCredId && !password) {
      const cred = credentials.find((c) => c.id === selectedCredId);
      await handleUseSavedCred(selectedCredId, cred?.username || effectiveUser);
      return;
    }

    setSubmitting(true);
    try {
      let boundCredId: string | undefined;
      if (saveToVault && password && vaultStatus.unlocked) {
        const finalLabel = credLabel.trim() || `${session.name} (${effectiveUser})`;
        const saved = await window.termx.vaultSaveCredential(
          undefined,
          finalLabel,
          effectiveUser,
          password,
          credRole,
          credNotes.trim() || undefined
        );
        boundCredId = saved.id;
        await refreshVault();
        addToast('success', `Credencial "${saved.label}" salva no cofre`);
      }

      if (setAsDefault && isPersistedSession) {
        await window.termx.saveSession({
          ...session,
          username: effectiveUser,
          ...(boundCredId ? { credentialId: boundCredId } : {})
        });
        await refreshCollections();
      }

      const pw = password;
      setPassword('');
      await openSession(session, paneIndex, pw, effectiveUser, boundCredId ?? null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao autenticar');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="popover-surface flex max-h-[90vh] w-full max-w-lg flex-col rounded-[8px]"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${meta.badgeClass}`}>
              {meta.shortLabel}
            </span>
            <span className="truncate">
              {passwordPrompt.forcePrompt ? 'Conectar como...' : session.name}
            </span>
          </div>
          <button
            type="button"
            onClick={closePasswordPrompt}
            aria-label="Fechar"
            className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-border-subtle bg-canvas px-3 py-2 font-mono text-[11px] text-fg-secondary">
            <span>
              {session.host}:{session.port ?? ''}
            </span>
            <div className="flex items-center gap-1.5 font-sans">
              {session.deviceType && (() => {
                const dm = DEVICE_TYPE_META[session.deviceType];
                const DmIcon = dm.icon;
                return (
                  <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${dm.badgeClass}`}>
                    <DmIcon className="h-2.5 w-2.5" />
                    <span>{dm.label}</span>
                  </span>
                );
              })()}
              {session.environment && (
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${ENV_META[session.environment].badgeClass}`}>
                  {ENV_META[session.environment].shortLabel}
                </span>
              )}
            </div>
          </div>

          {session.notes && (
            <div className="flex items-start gap-2 rounded-[5px] border border-status-warn-border bg-status-warn-bg px-3 py-2 text-[11px] text-status-warn-text">
              <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{session.notes}</span>
            </div>
          )}

          {/* Saved credentials quick picker */}
          {vaultStatus.unlocked && credentials.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-fg-secondary">
                <span className="flex items-center gap-1.5 font-medium">
                  <KeyRound className="h-3.5 w-3.5 text-fg-muted" />
                  Usuários e senhas salvas
                </span>
                <span className="text-[10px] text-fg-muted">1 clique para conectar</span>
              </div>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-[5px] border border-border-subtle bg-canvas p-1.5">
                {credentials.map((cred) => {
                  const active = selectedCredId === cred.id;
                  const confirming = confirmDeleteCredId === cred.id;
                  const rm = ROLE_META[cred.role ?? inferCredentialRole(cred.username)];
                  const RoleIcon = rm.icon;
                  const hostMatch =
                    cred.label.toLowerCase().includes(session.name.toLowerCase()) ||
                    (session.host && cred.label.toLowerCase().includes(session.host.toLowerCase()));
                  return (
                    <div
                      key={cred.id}
                      onClick={() => {
                        if (confirming) return;
                        setSelectedCredId(cred.id);
                        if (cred.username) setUsername(cred.username);
                        setPassword('');
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-[4px] border px-2.5 py-1.5 transition-colors ${
                        confirming
                          ? 'border-danger-border bg-danger-bg'
                          : active
                            ? 'border-accent bg-accent-subtle text-fg-primary'
                            : 'border-transparent hover:bg-hover'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-fg-primary">{cred.label}</span>
                          <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-semibold whitespace-nowrap ${rm.badgeClass}`}>
                            <RoleIcon className="h-2.5 w-2.5 shrink-0" />
                            <span>{rm.label}</span>
                          </span>
                          {hostMatch && (
                            <span className="rounded bg-status-ok-bg px-1 py-0.5 text-[9px] font-medium text-status-ok-text">
                              sugerida
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[10px] text-fg-muted">
                          <span className="shrink-0">{cred.username || 'sem usuário'}</span>
                          {cred.notes && <span className="truncate font-sans opacity-80">· {cred.notes}</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleConfirmDeleteCred(cred.id);
                              }}
                              className="btn-danger px-1.5 py-0.5 text-[10px]"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteCredId(null);
                              }}
                              className="btn-ghost px-1.5 py-0.5 text-[10px]"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleUseSavedCred(cred.id, cred.username);
                              }}
                              className="btn-secondary px-2 py-0.5 text-[10px]"
                            >
                              Usar
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteCredId(cred.id);
                              }}
                              title="Excluir usuário"
                              aria-label={`Excluir ${cred.label}`}
                              className="rounded p-1 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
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
            </div>
          )}

          {vaultStatus.mode === 'master' && !vaultStatus.unlocked && (
            <div className="flex items-center justify-between rounded-[5px] border border-status-warn-border bg-status-warn-bg px-3 py-2 text-[11px] text-status-warn-text">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Cofre bloqueado (Senha Mestra)
              </span>
              <button
                type="button"
                onClick={() => setVaultModalOpen(true)}
                className="font-medium underline"
              >
                Desbloquear
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] text-fg-secondary">
                <User className="h-3 w-3 text-fg-muted" />
                <span>Usuário</span>
              </label>
              <input
                value={username}
                onChange={(e) => {
                  const next = e.target.value;
                  setUsername(next);
                  setSelectedCredId('');
                  if (!credRoleTouched) setCredRole(inferCredentialRole(next));
                }}
                placeholder="root, moreli, admin..."
                className="surface-input font-mono"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] text-fg-secondary">
                <KeyRound className="h-3 w-3 text-fg-muted" />
                <span>Senha</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (e.target.value) setSelectedCredId('');
                  }}
                  placeholder={selectedCredId ? '(usando senha salva)' : 'Digite a senha...'}
                  className="surface-input pr-8"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {vaultStatus.unlocked && !selectedCredId && (
            <div className="space-y-2 rounded-[5px] border border-border-subtle bg-canvas p-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-fg-primary">
                <input
                  type="checkbox"
                  checked={saveToVault}
                  onChange={(e) => setSaveToVault(e.target.checked)}
                  className="accent-accent"
                />
                <span>
                  Salvar senha no cofre{' '}
                  <span className="text-fg-muted">
                    ({vaultStatus.mode === 'dpapi' ? 'Windows DPAPI' : 'AES-256-GCM'})
                  </span>
                </span>
              </label>
              {saveToVault && (
                <div className="space-y-2 pt-0.5">
                  <input
                    value={credLabel}
                    onChange={(e) => setCredLabel(e.target.value)}
                    placeholder="Rótulo opcional (ex.: VM-ParkNm moreli)"
                    className="surface-input py-1 text-[11px]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {ROLE_ORDER.map((r) => {
                      const rm = ROLE_META[r];
                      const Icon = rm.icon;
                      const active = credRole === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setCredRole(r);
                            setCredRoleTouched(true);
                          }}
                          className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                            active
                              ? `border-accent ${rm.badgeClass}`
                              : 'border-border-subtle bg-surface text-fg-secondary hover:bg-hover'
                          }`}
                        >
                          <Icon className="h-2.5 w-2.5 shrink-0" />
                          <span>{rm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={credNotes}
                    onChange={(e) => setCredNotes(e.target.value)}
                    placeholder="Nota opcional do usuário (ex.: acesso NOC somente leitura)"
                    className="surface-input py-1 text-[11px]"
                  />
                </div>
              )}
              {isPersistedSession && (
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-fg-secondary">
                  <input
                    type="checkbox"
                    checked={setAsDefault}
                    onChange={(e) => setSetAsDefault(e.target.checked)}
                    className="accent-accent"
                  />
                  <span>Definir como usuário/credencial padrão desta sessão</span>
                </label>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-4 py-3">
          <button type="button" onClick={closePasswordPrompt} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? 'Conectando...' : 'Conectar'}
          </button>
        </div>
      </form>
    </div>
  );
}
