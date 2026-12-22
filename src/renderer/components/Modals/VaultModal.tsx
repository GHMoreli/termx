import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  Search,
  ShieldCheck,
  StickyNote,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { CredentialMeta, CredentialRole, KnownHostEntry, SshKeyInfo } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { inferCredentialRole, ROLE_META, ROLE_ORDER } from '../../utils/credential-meta';

export function VaultModal() {
  const {
    vaultModalOpen,
    setVaultModalOpen,
    vaultStatus,
    credentials,
    refreshVault,
    refreshCollections,
    addToast
  } = useAppStore();
  const [section, setSection] = useState<'creds' | 'keys' | 'hosts'>('creds');

  const [masterInput, setMasterInput] = useState('');
  const [showMasterSetup, setShowMasterSetup] = useState(false);
  const [newMasterPw, setNewMasterPw] = useState('');
  const [disableMasterPw, setDisableMasterPw] = useState('');
  const [showDisableMaster, setShowDisableMaster] = useState(false);

  const [label, setLabel] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [role, setRole] = useState<CredentialRole>('user');
  const [roleTouched, setRoleTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [editingCredId, setEditingCredId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<CredentialRole | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [keys, setKeys] = useState<SshKeyInfo[]>([]);
  const [keyName, setKeyName] = useState('id_termx_ed25519');
  const [keyType, setKeyType] = useState<'ed25519' | 'rsa'>('ed25519');
  const [knownHosts, setKnownHosts] = useState<KnownHostEntry[]>([]);

  useEffect(() => {
    if (!vaultModalOpen) return;
    void window.termx.keysList().then(setKeys);
    void window.termx.knownHostsList().then(setKnownHosts);
  }, [vaultModalOpen]);

  const roleCounts = useMemo(() => {
    const counts: Record<CredentialRole, number> = {
      root: 0,
      admin: 0,
      user: 0,
      readonly: 0,
      service: 0
    };
    for (const c of credentials) {
      counts[c.role ?? inferCredentialRole(c.username)]++;
    }
    return counts;
  }, [credentials]);

  const filteredCredentials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return credentials.filter((c) => {
      const effectiveRole = c.role ?? inferCredentialRole(c.username);
      if (roleFilter !== 'all' && effectiveRole !== roleFilter) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.notes && c.notes.toLowerCase().includes(q)) ||
        ROLE_META[effectiveRole].label.toLowerCase().includes(q)
      );
    });
  }, [credentials, searchQuery, roleFilter]);

  if (!vaultModalOpen) return null;

  const resetCredForm = () => {
    setEditingCredId(null);
    setLabel('');
    setUsername('');
    setSecret('');
    setRole('user');
    setRoleTouched(false);
    setNotes('');
    setShowSecret(false);
  };

  const handleSetupOrUnlock = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!vaultStatus.initialized) {
        await window.termx.vaultSetup(masterInput);
        addToast('success', 'Cofre criado e desbloqueado');
      } else {
        await window.termx.vaultUnlock(masterInput);
        addToast('success', 'Cofre desbloqueado');
      }
      setMasterInput('');
      await refreshVault();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Senha mestra inválida');
    }
  };

  const handleEnableMaster = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await window.termx.vaultSetup(newMasterPw);
      setNewMasterPw('');
      setShowMasterSetup(false);
      await refreshVault();
      addToast('success', 'Senha mestra ativada e credenciais migradas');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao ativar senha mestra');
    }
  };

  const handleDisableMaster = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await window.termx.vaultDisableMaster(disableMasterPw);
      setDisableMasterPw('');
      setShowDisableMaster(false);
      await refreshVault();
      addToast('success', 'Proteção automática do Windows (DPAPI) reativada');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Senha mestra inválida');
    }
  };

  const handleSaveCred = async (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      addToast('error', 'Informe o rótulo do usuário');
      return;
    }
    if (!editingCredId && !secret) {
      addToast('error', 'Informe a senha para o novo usuário');
      return;
    }
    try {
      await window.termx.vaultSaveCredential(
        editingCredId ?? undefined,
        label.trim(),
        username.trim(),
        secret,
        role,
        notes.trim() || undefined
      );
      resetCredForm();
      await refreshVault();
      addToast('success', editingCredId ? 'Usuário atualizado' : 'Usuário salvo no cofre');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao salvar usuário');
    }
  };

  const handleConfirmDeleteCred = async (credId: string) => {
    try {
      await window.termx.vaultDeleteCredential(credId);
      setConfirmDeleteId(null);
      if (editingCredId === credId) resetCredForm();
      await Promise.all([refreshVault(), refreshCollections()]);
      addToast('info', 'Usuário removido do cofre');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao excluir usuário');
    }
  };

  const startEditCred = (cred: CredentialMeta) => {
    setEditingCredId(cred.id);
    setConfirmDeleteId(null);
    setLabel(cred.label);
    setUsername(cred.username);
    setRole(cred.role ?? inferCredentialRole(cred.username));
    setRoleTouched(true);
    setNotes(cred.notes ?? '');
    setSecret('');
  };

  const handleGenerateKey = async () => {
    const info = await window.termx.keysGenerate(keyName.trim() || 'id_termx_ed25519', keyType);
    setKeys(await window.termx.keysList());
    addToast('success', `Chave gerada: ${info.name}`);
  };

  const handleImportPpk = async () => {
    try {
      const info = await window.termx.keysImportPpk();
      if (info) {
        setKeys(await window.termx.keysList());
        addToast('success', `Chave PuTTY importada: ${info.name}`);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao importar .ppk');
    }
  };

  const modeBadge =
    vaultStatus.mode === 'dpapi'
      ? { text: 'Automático (Windows DPAPI)', cls: 'bg-status-ok-bg text-status-ok-text border-status-ok-border' }
      : vaultStatus.mode === 'master'
        ? { text: 'Senha Mestra (AES-256-GCM)', cls: 'bg-accent-subtle text-accent-text border-accent' }
        : { text: 'Não inicializado', cls: 'bg-elevated text-fg-secondary border-border-default' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="popover-surface flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[8px]">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {vaultStatus.unlocked ? (
              <LockOpen className="h-4 w-4 text-status-ok" />
            ) : (
              <Lock className="h-4 w-4 text-fg-secondary" />
            )}
            <h3 className="text-[13px] font-semibold text-fg-primary">Cofre, Usuários e Chaves SSH</h3>
            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${modeBadge.cls}`}>
              {modeBadge.text}
            </span>
            {vaultStatus.portableMode && (
              <span className="rounded bg-hover px-1.5 py-0.5 text-[10px] text-fg-secondary">Portátil</span>
            )}
          </div>
          <button
            onClick={() => setVaultModalOpen(false)}
            aria-label="Fechar cofre"
            className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {[
            { id: 'creds', label: 'Usuários e Senhas', icon: Lock },
            { id: 'keys', label: 'Chaves SSH / PPK', icon: KeyRound },
            { id: 'hosts', label: 'Hosts Conhecidos', icon: ShieldCheck }
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSection(t.id as typeof section)}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 font-medium ${
                  section === t.id ? 'border-accent text-fg-primary' : 'border-transparent text-fg-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
          {section === 'creds' && (
            <>
              <div className="rounded-[5px] border border-border-subtle bg-canvas px-3 py-2 text-[11px] text-fg-muted">
                Diretório de dados: <code className="text-fg-secondary">{vaultStatus.dataDir}</code>
              </div>

              {!vaultStatus.unlocked ? (
                <form
                  onSubmit={(e) => void handleSetupOrUnlock(e)}
                  className="space-y-3 rounded-[6px] border border-border-subtle bg-canvas p-4"
                >
                  <div className="font-medium text-fg-primary">
                    {vaultStatus.initialized
                      ? 'Informe sua senha mestra para desbloquear o cofre'
                      : 'Crie uma senha mestra para proteger suas credenciais'}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      autoFocus
                      value={masterInput}
                      onChange={(e) => setMasterInput(e.target.value)}
                      placeholder="Senha mestra (mínimo 4 caracteres)"
                      className="surface-input"
                    />
                    <button type="submit" className="btn-primary shrink-0">
                      {vaultStatus.initialized ? 'Desbloquear' : 'Criar cofre'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-fg-primary">
                      Credenciais salvas ({credentials.length})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {vaultStatus.mode === 'dpapi' && (
                        <button
                          onClick={() => setShowMasterSetup((v) => !v)}
                          className="btn-secondary py-1 text-[11px]"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Ativar Senha Mestra (opcional)</span>
                        </button>
                      )}
                      {vaultStatus.mode === 'master' && (
                        <>
                          {vaultStatus.dpapiAvailable && (
                            <button
                              onClick={() => setShowDisableMaster((v) => !v)}
                              className="btn-secondary py-1 text-[11px]"
                            >
                              Usar DPAPI automático
                            </button>
                          )}
                          <button
                            onClick={async () => {
                              await window.termx.vaultLock();
                              await refreshVault();
                            }}
                            className="btn-secondary py-1 text-[11px]"
                          >
                            <Lock className="h-3 w-3" />
                            <span>Bloquear</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {showMasterSetup && vaultStatus.mode === 'dpapi' && (
                    <form
                      onSubmit={(e) => void handleEnableMaster(e)}
                      className="flex items-center gap-2 rounded-[6px] border border-accent bg-accent-subtle p-2.5"
                    >
                      <input
                        type="password"
                        value={newMasterPw}
                        onChange={(e) => setNewMasterPw(e.target.value)}
                        placeholder="Nova senha mestra (migra todas as credenciais)"
                        className="surface-input"
                      />
                      <button type="submit" className="btn-primary shrink-0 py-1 text-[11px]">
                        Ativar
                      </button>
                    </form>
                  )}

                  {showDisableMaster && vaultStatus.mode === 'master' && (
                    <form
                      onSubmit={(e) => void handleDisableMaster(e)}
                      className="flex items-center gap-2 rounded-[6px] border border-border-default bg-canvas p-2.5"
                    >
                      <input
                        type="password"
                        value={disableMasterPw}
                        onChange={(e) => setDisableMasterPw(e.target.value)}
                        placeholder="Confirme sua senha mestra atual"
                        className="surface-input"
                      />
                      <button type="submit" className="btn-primary shrink-0 py-1 text-[11px]">
                        Confirmar
                      </button>
                    </form>
                  )}

                  <form
                    onSubmit={(e) => void handleSaveCred(e)}
                    className="space-y-2.5 rounded-[6px] border border-border-subtle bg-canvas p-3"
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium text-fg-secondary">
                      <span>{editingCredId ? 'Editar usuário salvo' : 'Novo usuário no cofre'}</span>
                      {editingCredId && (
                        <span className="text-[10px] font-normal text-fg-muted">
                          Deixe a senha em branco para manter a atual
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        placeholder="Rótulo (ex.: OLT NOC)"
                        className="surface-input"
                      />
                      <input
                        value={username}
                        onChange={(e) => {
                          const next = e.target.value;
                          setUsername(next);
                          if (!editingCredId && !roleTouched) {
                            setRole(inferCredentialRole(next));
                          }
                        }}
                        placeholder="Login (ex.: root, ro)"
                        className="surface-input font-mono"
                      />
                      <div className="relative">
                        <input
                          type={showSecret ? 'text' : 'password'}
                          value={secret}
                          onChange={(e) => setSecret(e.target.value)}
                          placeholder={editingCredId ? 'Nova senha (opcional)' : 'Senha'}
                          className="surface-input pr-8"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret((v) => !v)}
                          aria-label={showSecret ? 'Ocultar senha' : 'Mostrar senha'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary"
                        >
                          {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-fg-muted">
                        Nível de acesso
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ROLE_ORDER.map((r) => {
                          const rm = ROLE_META[r];
                          const Icon = rm.icon;
                          const active = role === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              data-role-pill={r}
                              onClick={() => {
                                setRole(r);
                                setRoleTouched(true);
                              }}
                              title={rm.description}
                              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                                active
                                  ? `border-accent ${rm.badgeClass}`
                                  : 'border-border-subtle bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary'
                              }`}
                            >
                              <Icon className="h-3 w-3 shrink-0" />
                              <span>{rm.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Notas (ex.: somente leitura NOC, uso emergência)"
                        className="surface-input flex-1"
                      />
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button type="submit" className="btn-primary">
                          {editingCredId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          <span>{editingCredId ? 'Atualizar' : 'Salvar'}</span>
                        </button>
                        {editingCredId && (
                          <button type="button" onClick={resetCredForm} className="btn-secondary">
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                  </form>

                  {credentials.length > 0 && (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted" />
                        <input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar usuário por rótulo, login, nível ou nota..."
                          className="surface-input pl-8"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setRoleFilter('all')}
                          className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                            roleFilter === 'all'
                              ? 'border-accent bg-accent-subtle text-accent-text'
                              : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
                          }`}
                        >
                          Todos ({credentials.length})
                        </button>
                        {ROLE_ORDER.map((r) => {
                          const rm = ROLE_META[r];
                          const count = roleCounts[r];
                          const active = roleFilter === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setRoleFilter(r)}
                              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                                active
                                  ? `border-accent ${rm.badgeClass}`
                                  : 'border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary'
                              }`}
                            >
                              <span>{rm.label}</span>
                              <span className="tabular-nums opacity-75">({count})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {credentials.length === 0 ? (
                    <div className="rounded-[5px] border border-border-subtle bg-canvas px-4 py-6 text-center text-fg-muted">
                      Nenhuma credencial salva. Adicione acima ou marque &ldquo;Salvar senha no cofre&rdquo; ao conectar.
                    </div>
                  ) : filteredCredentials.length === 0 ? (
                    <div className="rounded-[5px] border border-border-subtle bg-canvas px-4 py-5 text-center text-fg-muted">
                      Nenhum usuário corresponde ao filtro atual.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredCredentials.map((cred) => {
                        const effectiveRole = cred.role ?? inferCredentialRole(cred.username);
                        const rm = ROLE_META[effectiveRole];
                        const RoleIcon = rm.icon;
                        const confirming = confirmDeleteId === cred.id;
                        return (
                          <div
                            key={cred.id}
                            data-cred-card={cred.id}
                            className={`flex flex-wrap items-start justify-between gap-2 rounded-[6px] border px-3 py-2.5 transition-colors ${
                              confirming
                                ? 'border-danger-border bg-danger-bg'
                                : 'border-border-subtle bg-canvas hover:border-border-default'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] ${rm.badgeClass}`}
                                title={rm.description}
                              >
                                <RoleIcon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-medium text-fg-primary">{cred.label}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${rm.badgeClass}`}
                                  >
                                    <RoleIcon className="h-2.5 w-2.5 shrink-0" />
                                    <span>{rm.label}</span>
                                  </span>
                                  <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
                                    {cred.username || 'sem usuário'}
                                  </code>
                                </div>
                                {cred.notes && (
                                  <div className="flex items-start gap-1.5 rounded bg-elevated/70 px-2 py-1 text-[11px] text-fg-secondary">
                                    <StickyNote className="mt-0.5 h-3 w-3 shrink-0 text-fg-muted" />
                                    <span className="break-words">{cred.notes}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {confirming ? (
                                <>
                                  <button
                                    type="button"
                                    data-testid="confirm-delete-cred"
                                    onClick={() => void handleConfirmDeleteCred(cred.id)}
                                    className="btn-danger px-2 py-1 text-[11px]"
                                  >
                                    Confirmar exclusão
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="btn-ghost px-1.5 py-1 text-[11px]"
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditCred(cred)}
                                    title="Editar usuário"
                                    aria-label={`Editar ${cred.label}`}
                                    className="rounded p-1.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="delete-cred-btn"
                                    onClick={() => setConfirmDeleteId(cred.id)}
                                    title="Excluir usuário"
                                    aria-label={`Excluir ${cred.label}`}
                                    className="rounded p-1.5 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {section === 'keys' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Nome" className="surface-input" />
                <select value={keyType} onChange={(e) => setKeyType(e.target.value as 'ed25519' | 'rsa')} className="surface-input w-28">
                  <option value="ed25519">Ed25519</option>
                  <option value="rsa">RSA 4096</option>
                </select>
                <button type="button" onClick={() => void handleGenerateKey()} className="btn-primary shrink-0">
                  Gerar par
                </button>
                <button type="button" onClick={() => void handleImportPpk()} className="btn-secondary shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importar .ppk</span>
                </button>
              </div>
              <div className="space-y-1.5">
                {keys.length === 0 ? (
                  <div className="py-6 text-center text-fg-muted">Nenhuma chave SSH encontrada.</div>
                ) : (
                  keys.map((k) => (
                    <div key={k.privatePath} className="rounded-[5px] border border-border-subtle bg-canvas p-2.5">
                      <div className="font-medium text-fg-primary">{k.name}</div>
                      <div className="truncate font-mono text-[10px] text-fg-muted">{k.privatePath}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'hosts' && (
            <div className="space-y-1.5">
              {knownHosts.length === 0 ? (
                <div className="py-8 text-center text-fg-muted">Nenhum host registrado em ~/.ssh/known_hosts.</div>
              ) : (
                knownHosts.map((h, i) => (
                  <div
                    key={`${h.host}-${i}`}
                    className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-fg-primary">{h.host}</div>
                      <div className="text-[10px] text-fg-muted">
                        {h.keyType} · {h.fingerprint}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await window.termx.knownHostsRemove(h.host);
                        setKnownHosts(await window.termx.knownHostsList());
                      }}
                      className="rounded p-1 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
