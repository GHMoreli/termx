import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Lock, LockOpen, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import type { KnownHostEntry, SshKeyInfo } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function VaultModal() {
  const { vaultModalOpen, setVaultModalOpen, vaultStatus, credentials, refreshVault, addToast } = useAppStore();
  const [section, setSection] = useState<'creds' | 'keys' | 'hosts'>('creds');

  const [masterInput, setMasterInput] = useState('');
  const [label, setLabel] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');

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

  const handleSaveCred = async (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !secret) return;
    await window.termx.vaultSaveCredential(undefined, label.trim(), username.trim(), secret);
    setLabel('');
    setUsername('');
    setSecret('');
    await refreshVault();
    addToast('success', 'Credencial salva');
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[8px] border border-border-default bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2">
            {vaultStatus.unlocked ? (
              <LockOpen className="h-4 w-4 text-status-ok" />
            ) : (
              <Lock className="h-4 w-4 text-fg-secondary" />
            )}
            <h3 className="text-[13px] font-semibold text-fg-primary">Cofre e Chaves SSH</h3>
            {vaultStatus.portableMode && (
              <span className="rounded bg-hover px-1.5 py-0.5 text-[10px] text-fg-secondary">Portátil</span>
            )}
          </div>
          <button onClick={() => setVaultModalOpen(false)} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {[
            { id: 'creds', label: 'Credenciais (AES-256-GCM)', icon: Lock },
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
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-fg-primary">Credenciais ({credentials.length})</span>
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
                  </div>

                  <form onSubmit={(e) => void handleSaveCred(e)} className="grid grid-cols-4 gap-2">
                    <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Rótulo" className="surface-input" />
                    <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Usuário" className="surface-input" />
                    <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Senha" className="surface-input" />
                    <button type="submit" className="btn-primary">
                      <Plus className="h-3.5 w-3.5" />
                      <span>Salvar</span>
                    </button>
                  </form>

                  <div className="space-y-1.5">
                    {credentials.map((cred) => (
                      <div
                        key={cred.id}
                        className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2"
                      >
                        <div>
                          <span className="font-medium text-fg-primary">{cred.label}</span>
                          <span className="ml-2 text-fg-muted">{cred.username || 'sem usuário'}</span>
                        </div>
                        <button
                          onClick={async () => {
                            await window.termx.vaultDeleteCredential(cred.id);
                            await refreshVault();
                          }}
                          className="rounded p-1 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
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
                {keys.map((k) => (
                  <div key={k.privatePath} className="rounded-[5px] border border-border-subtle bg-canvas p-2.5">
                    <div className="font-medium text-fg-primary">{k.name}</div>
                    <div className="truncate font-mono text-[10px] text-fg-muted">{k.privatePath}</div>
                  </div>
                ))}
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
