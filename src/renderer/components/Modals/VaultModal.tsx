import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { CredentialMeta, KnownHostEntry, SshKeyInfo } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function VaultModal() {
  const { vaultModalOpen, setVaultModalOpen, vaultStatus, credentials, refreshVault, addToast } = useAppStore();
  const [section, setSection] = useState<'creds' | 'keys' | 'hosts'>('creds');

  const [masterInput, setMasterInput] = useState('');
  const [showMasterSetup, setShowMasterSetup] = useState(false);
  const [newMasterPw, setNewMasterPw] = useState('');
  const [disableMasterPw, setDisableMasterPw] = useState('');
  const [showDisableMaster, setShowDisableMaster] = useState(false);

  const [label, setLabel] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [editingCredId, setEditingCredId] = useState<string | null>(null);

  const [keys, setKeys] = useState<SshKeyInfo[]>([]);
  const [keyName, setKeyName] = useState('id_termx_ed25519');
  const [keyType, setKeyType] = useState<'ed25519' | 'rsa'>('ed25519');
  const [knownHosts, setKnownHosts] = useState<KnownHostEntry[]>([]);

  useEffect(() => {
    if (!vaultModalOpen) return;
    void window.termx.keysList().then(setKeys);
    void window.termx.knownHostsList().then(setKnownHosts);
  }, [vaultModalOpen]);

  if (!vaultModalOpen) return null;

  const resetCredForm = () => {
    setEditingCredId(null);
    setLabel('');
    setUsername('');
    setSecret('');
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
    if (!label.trim() || !secret) {
      addToast('error', 'Informe rótulo e senha');
      return;
    }
    try {
      await window.termx.vaultSaveCredential(editingCredId ?? undefined, label.trim(), username.trim(), secret);
      resetCredForm();
      await refreshVault();
      addToast('success', editingCredId ? 'Credencial atualizada' : 'Credencial salva');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao salvar credencial');
    }
  };

  const startEditCred = (cred: CredentialMeta) => {
    setEditingCredId(cred.id);
    setLabel(cred.label);
    setUsername(cred.username);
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

                  <form onSubmit={(e) => void handleSaveCred(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Rótulo (ex.: VM Moreli)"
                      className="surface-input"
                    />
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Usuário"
                      className="surface-input font-mono"
                    />
                    <div className="relative">
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={secret}
                        onChange={(e) => setSecret(e.target.value)}
                        placeholder={editingCredId ? 'Nova senha' : 'Senha'}
                        className="surface-input pr-8"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret((v) => !v)}
                        aria-label="Mostrar senha"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary"
                      >
                        {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <button type="submit" className="btn-primary flex-1">
                        {editingCredId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        <span>{editingCredId ? 'Atualizar' : 'Salvar'}</span>
                      </button>
                      {editingCredId && (
                        <button type="button" onClick={resetCredForm} className="btn-secondary px-2">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </form>

                  {credentials.length === 0 ? (
                    <div className="rounded-[5px] border border-border-subtle bg-canvas px-4 py-6 text-center text-fg-muted">
                      Nenhuma credencial salva. Adicione acima ou marque &ldquo;Salvar senha no cofre&rdquo; ao conectar.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {credentials.map((cred) => (
                        <div
                          key={cred.id}
                          className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-fg-primary">{cred.label}</span>
                            <span className="ml-2 font-mono text-[11px] text-fg-muted">
                              {cred.username || 'sem usuário'}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => startEditCred(cred)}
                              title="Editar credencial"
                              className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                await window.termx.vaultDeleteCredential(cred.id);
                                if (editingCredId === cred.id) resetCredForm();
                                await refreshVault();
                              }}
                              title="Excluir credencial"
                              className="rounded p-1 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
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
