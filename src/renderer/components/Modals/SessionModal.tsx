import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, FolderOpen, RefreshCw, X } from 'lucide-react';
import type {
  CredentialRole,
  DeviceType,
  LocalShellType,
  SerialPortInfo,
  SessionEnvironment,
  SessionProtocol,
  SshAuthType,
  SshBackend,
  SyntaxProfile,
  XdmcpMode
} from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import {
  DEVICE_TYPE_META,
  DEVICE_TYPE_ORDER,
  ENV_META,
  ENV_ORDER,
  inferCredentialRole,
  ROLE_META,
  ROLE_ORDER
} from '../../utils/credential-meta';
import { PROTOCOL_META, PROTOCOL_ORDER } from '../../utils/protocol-meta';
import { SYNTAX_PROFILE_META, SYNTAX_PROFILE_ORDER } from '../../utils/syntax-dictionary';

const DEFAULT_PORTS: Partial<Record<SessionProtocol, number>> = {
  ssh: 22,
  scp: 22,
  mosh: 22,
  telnet: 23,
  rlogin: 513,
  rsh: 514,
  rdp: 3389,
  vnc: 5900,
  ftp: 21
};

const PROTOCOL_LABELS: Record<SessionProtocol, string> = {
  ssh: 'SSH (Terminal, SFTP, Túneis, X11)',
  scp: 'SCP (Terminal + Arquivos via shell)',
  mosh: 'Mosh (Roaming SSH/UDP)',
  telnet: 'Telnet',
  rlogin: 'Rlogin',
  rsh: 'Rsh (Remote Shell)',
  rdp: 'RDP (Área de Trabalho Windows)',
  vnc: 'VNC (Área de Trabalho Remota)',
  xdmcp: 'XDMCP (Sessão gráfica Unix/X11)',
  ftp: 'FTP / FTPS',
  serial: 'Serial (COM/UART)',
  web: 'Navegador Web (HTTP/HTTPS)',
  local: 'Shell Local'
};

function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[11px] text-fg-secondary">{label}</label>
      {children}
    </div>
  );
}

export function SessionModal() {
  const sessionModalOpen = useAppStore((s) => s.sessionModalOpen);
  const editingSession = useAppStore((s) => s.editingSession);
  const newSessionProtocol = useAppStore((s) => s.newSessionProtocol);
  if (!sessionModalOpen) return null;
  return <SessionModalForm key={`${editingSession?.id ?? 'new'}-${newSessionProtocol ?? 'ssh'}`} />;
}

function SessionModalForm() {
  const {
    editingSession: e,
    newSessionFolderId,
    newSessionProtocol,
    closeSessionModal,
    folders,
    sessions,
    credentials,
    detectedShells,
    vaultStatus,
    settings,
    refreshVault,
    refreshCollections,
    addToast
  } = useAppStore();

  const initialProto: SessionProtocol = e?.protocol ?? newSessionProtocol ?? 'ssh';
  const [name, setName] = useState(e?.name ?? '');
  const [protocol, setProtocol] = useState<SessionProtocol>(initialProto);
  const [folderId, setFolderId] = useState<string>(e?.folderId ?? newSessionFolderId ?? '');
  const [deviceType, setDeviceType] = useState<DeviceType | ''>(e?.deviceType ?? '');
  const [environment, setEnvironment] = useState<SessionEnvironment | ''>(e?.environment ?? '');
  const [notes, setNotes] = useState(e?.notes ?? '');
  const [localShell, setLocalShell] = useState<LocalShellType>(e?.localShell ?? 'pwsh');
  const [cwd, setCwd] = useState(e?.cwd ?? '');

  const initialUser = e?.username ?? (e ? '' : 'root');
  const [host, setHost] = useState(e?.host ?? '');
  const [port, setPort] = useState(String(e?.port ?? DEFAULT_PORTS[initialProto] ?? 22));
  const [username, setUsername] = useState(initialUser);
  const [authType, setAuthType] = useState<SshAuthType>(e?.authType ?? 'password');
  const [sshBackend, setSshBackend] = useState<SshBackend>(e?.sshBackend ?? 'builtin');
  const [credentialId, setCredentialId] = useState(e?.credentialId ?? '');
  const [inlinePassword, setInlinePassword] = useState('');
  const [inlineRole, setInlineRole] = useState<CredentialRole>(inferCredentialRole(initialUser));
  const [inlineRoleTouched, setInlineRoleTouched] = useState(false);
  const [inlineCredNotes, setInlineCredNotes] = useState('');
  const [showInlinePw, setShowInlinePw] = useState(false);
  const [privateKeyPath, setPrivateKeyPath] = useState(e?.privateKeyPath ?? '');
  const [jumpHostId, setJumpHostId] = useState(e?.jumpHostId ?? '');
  const [x11Forwarding, setX11Forwarding] = useState(e?.x11Forwarding ?? false);
  const [remoteCommand, setRemoteCommand] = useState(e?.remoteCommand ?? 'sh -i');
  const [xdmcpMode, setXdmcpMode] = useState<XdmcpMode>(e?.xdmcpMode ?? 'query');

  const [ftpSecure, setFtpSecure] = useState(e?.ftpSecure ?? false);
  const [rdpWidth, setRdpWidth] = useState(String(e?.rdpWidth ?? 1280));
  const [rdpHeight, setRdpHeight] = useState(String(e?.rdpHeight ?? 800));
  const [rdpFullscreen, setRdpFullscreen] = useState(e?.rdpFullscreen ?? false);

  const [serialPort, setSerialPort] = useState(e?.serialPort ?? '');
  const [serialBaudRate, setSerialBaudRate] = useState(String(e?.serialBaudRate ?? 115200));
  const [serialDataBits, setSerialDataBits] = useState<5 | 6 | 7 | 8>(e?.serialDataBits ?? 8);
  const [serialStopBits, setSerialStopBits] = useState<1 | 2>(e?.serialStopBits ?? 1);
  const [serialParity, setSerialParity] = useState<'none' | 'even' | 'odd'>(e?.serialParity ?? 'none');
  const [serialFlowControl, setSerialFlowControl] = useState<'none' | 'xonxoff' | 'rtscts'>(e?.serialFlowControl ?? 'none');
  const [serialLineEnding, setSerialLineEnding] = useState<'cr' | 'lf' | 'crlf'>(e?.serialLineEnding ?? 'cr');
  const [serialLocalEcho, setSerialLocalEcho] = useState(e?.serialLocalEcho ?? false);
  const [serialPorts, setSerialPorts] = useState<SerialPortInfo[]>([]);

  const [webUrl, setWebUrl] = useState(e?.webUrl ?? 'https://');
  const [syntaxProfile, setSyntaxProfile] = useState<SyntaxProfile>(
    e?.syntaxProfile ?? (e?.syntaxHighlight === false ? 'off' : settings.defaultSyntaxProfile || 'universal')
  );
  const [autoOpenSftp, setAutoOpenSftp] = useState(e?.autoOpenSftp ?? true);
  const [enableMonitor, setEnableMonitor] = useState(e?.enableMonitor ?? true);

  const loadSerialPorts = async () => {
    try {
      const list = await window.termx.listSerialPorts();
      setSerialPorts(list);
      if (!serialPort && list[0]) setSerialPort(list[0].path);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao listar portas COM');
    }
  };

  useEffect(() => {
    if (protocol === 'serial') void loadSerialPorts();
  }, [protocol]);

  const changeProtocol = (next: SessionProtocol) => {
    setProtocol(next);
    const def = DEFAULT_PORTS[next];
    if (def) setPort(String(def));
  };

  const sshSessions = sessions.filter((s) => (s.protocol === 'ssh' || s.protocol === 'scp') && s.id !== e?.id);
  const isSshFamily = protocol === 'ssh' || protocol === 'scp';
  const isNetwork = ['ssh', 'scp', 'mosh', 'telnet', 'rlogin', 'rsh', 'rdp', 'vnc', 'ftp', 'xdmcp'].includes(protocol);
  const isTerminal = ['ssh', 'scp', 'mosh', 'telnet', 'rlogin', 'rsh', 'serial', 'local'].includes(protocol);

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!name.trim()) return addToast('error', 'Informe o nome da sessão');
    if (isNetwork && protocol !== 'xdmcp' && !host.trim()) return addToast('error', 'Informe o host ou IP');
    if (protocol === 'serial' && !serialPort.trim()) return addToast('error', 'Selecione a porta COM');
    if (protocol === 'web' && !/^https?:\/\//i.test(webUrl.trim())) {
      return addToast('error', 'URL deve começar com http:// ou https://');
    }

    let resolvedCredId = credentialId;
    if (
      inlinePassword &&
      ((isSshFamily && authType === 'password') || protocol === 'ftp' || protocol === 'vnc')
    ) {
      if (!vaultStatus.unlocked) {
        addToast('error', 'Desbloqueie o cofre para salvar a nova senha');
        return;
      }
      const credLabel = `${name.trim()} (${username.trim() || protocol})`;
      const saved = await window.termx.vaultSaveCredential(
        undefined,
        credLabel,
        username.trim(),
        inlinePassword,
        inlineRole,
        inlineCredNotes.trim() || undefined
      );
      resolvedCredId = saved.id;
      await refreshVault();
    }

    await window.termx.saveSession({
      id: e?.id,
      name: name.trim(),
      folderId: folderId || null,
      protocol,
      deviceType: deviceType || undefined,
      environment: environment || undefined,
      notes: notes.trim() || undefined,
      localShell: protocol === 'local' ? localShell : undefined,
      cwd: protocol === 'local' && cwd.trim() ? cwd.trim() : undefined,
      host: isNetwork ? host.trim() : undefined,
      port: isNetwork && protocol !== 'xdmcp' ? Number.parseInt(port, 10) || DEFAULT_PORTS[protocol] : undefined,
      username: isNetwork && protocol !== 'vnc' && protocol !== 'xdmcp' ? username.trim() || undefined : undefined,
      authType: isSshFamily ? authType : undefined,
      sshBackend: isSshFamily ? sshBackend : undefined,
      credentialId: (isSshFamily || protocol === 'ftp' || protocol === 'vnc') && resolvedCredId ? resolvedCredId : undefined,
      privateKeyPath: isSshFamily && authType === 'key' ? privateKeyPath.trim() : undefined,
      jumpHostId: isSshFamily && jumpHostId ? jumpHostId : null,
      x11Forwarding: isSshFamily ? x11Forwarding : undefined,
      remoteCommand: protocol === 'rsh' ? remoteCommand.trim() || 'sh -i' : undefined,
      xdmcpMode: protocol === 'xdmcp' ? xdmcpMode : undefined,
      keepAliveSec: 30,
      ftpSecure: protocol === 'ftp' ? ftpSecure : undefined,
      rdpWidth: protocol === 'rdp' ? Number.parseInt(rdpWidth, 10) || 1280 : undefined,
      rdpHeight: protocol === 'rdp' ? Number.parseInt(rdpHeight, 10) || 800 : undefined,
      rdpFullscreen: protocol === 'rdp' ? rdpFullscreen : undefined,
      serialPort: protocol === 'serial' ? serialPort.trim() : undefined,
      serialBaudRate: protocol === 'serial' ? Number.parseInt(serialBaudRate, 10) || 115200 : undefined,
      serialDataBits: protocol === 'serial' ? serialDataBits : undefined,
      serialStopBits: protocol === 'serial' ? serialStopBits : undefined,
      serialParity: protocol === 'serial' ? serialParity : undefined,
      serialFlowControl: protocol === 'serial' ? serialFlowControl : undefined,
      serialLineEnding: protocol === 'serial' ? serialLineEnding : undefined,
      serialLocalEcho: protocol === 'serial' ? serialLocalEcho : undefined,
      webUrl: protocol === 'web' ? webUrl.trim() : undefined,
      syntaxHighlight: syntaxProfile !== 'off',
      syntaxProfile,
      autoOpenSftp: isSshFamily ? autoOpenSftp : false,
      enableMonitor: isSshFamily ? enableMonitor : false
    });

    await refreshCollections();
    addToast('success', e ? 'Sessão atualizada' : 'Sessão criada');
    closeSessionModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <form
        onSubmit={(ev) => void handleSubmit(ev)}
        className="w-full max-w-xl rounded-[8px] border border-border-default bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h3 className="text-[13px] font-semibold text-fg-primary">{e ? 'Editar sessão' : 'Nova sessão'}</h3>
          <button type="button" onClick={closeSessionModal} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[75vh] gap-3 overflow-y-auto p-4 text-[12px]">
          <Field label={`Protocolo — ${PROTOCOL_LABELS[protocol]}`}>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
              {PROTOCOL_ORDER.map((p) => {
                const meta = PROTOCOL_META[p];
                const Icon = meta.icon;
                const active = protocol === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => changeProtocol(p)}
                    title={meta.label}
                    className={`flex flex-col items-center justify-center gap-1 rounded-[5px] border px-1.5 py-1.5 text-[10px] font-medium transition-colors ${
                      active
                        ? `border-accent ${meta.badgeClass}`
                        : 'border-border-subtle bg-canvas text-fg-secondary hover:border-border-default hover:bg-hover hover:text-fg-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome">
              <input autoFocus value={name} onChange={(ev) => setName(ev.target.value)} className="surface-input" />
            </Field>
            <Field label="Pasta">
              <select value={folderId} onChange={(ev) => setFolderId(ev.target.value)} className="surface-input">
                <option value="">(Raiz)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Tipo de equipamento">
            <div className="flex flex-wrap gap-1.5">
              {DEVICE_TYPE_ORDER.map((dt) => {
                const dm = DEVICE_TYPE_META[dt];
                const Icon = dm.icon;
                const active = deviceType === dt;
                return (
                  <button
                    key={dt}
                    type="button"
                    data-device-pill={dt}
                    onClick={() => {
                      const next = active ? '' : dt;
                      setDeviceType(next);
                      if (!e && next && DEVICE_TYPE_META[next].isNetworkEquipment) {
                        setSyntaxProfile('network');
                        setAutoOpenSftp(false);
                        setEnableMonitor(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? `border-accent ${dm.badgeClass}`
                        : 'border-border-subtle bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{dm.label}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Ambiente">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setEnvironment('')}
                className={`rounded-[4px] border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  environment === ''
                    ? 'border-accent bg-accent-subtle text-accent-text'
                    : 'border-border-subtle bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                }`}
              >
                Nenhum
              </button>
              {ENV_ORDER.map((env) => {
                const em = ENV_META[env];
                const active = environment === env;
                return (
                  <button
                    key={env}
                    type="button"
                    data-env-pill={env}
                    onClick={() => setEnvironment(env)}
                    className={`rounded-[4px] border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? `border-accent ${em.badgeClass}`
                        : 'border-border-subtle bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                    }`}
                  >
                    {em.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Notas da VM / Equipamento">
            <textarea
              rows={2}
              value={notes}
              onChange={(ev) => setNotes(ev.target.value)}
              placeholder="Ex.: OLT GPON Paraíso, VLAN 1210 QinQ, uplink XGE0/0/1, janela de manutenção..."
              className="surface-input resize-y"
            />
          </Field>

          {protocol === 'local' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Shell">
                <select
                  value={localShell}
                  onChange={(ev) => setLocalShell(ev.target.value as LocalShellType)}
                  className="surface-input"
                >
                  {detectedShells.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} {s.available ? '' : '(indisponível)'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Diretório inicial">
                <input value={cwd} onChange={(ev) => setCwd(ev.target.value)} placeholder="C:\Projetos" className="surface-input" />
              </Field>
            </div>
          )}

          {isNetwork && (
            <>
              <div className="grid grid-cols-4 gap-3">
                <Field label={protocol === 'xdmcp' ? 'Host Unix (opcional em Broadcast)' : 'Host / IP'} className="col-span-3">
                  <input value={host} onChange={(ev) => setHost(ev.target.value)} placeholder="192.168.1.10" className="surface-input" />
                </Field>
                {protocol !== 'xdmcp' ? (
                  <Field label="Porta">
                    <input value={port} onChange={(ev) => setPort(ev.target.value)} className="surface-input tabular-nums" />
                  </Field>
                ) : (
                  <Field label="Modo">
                    <select value={xdmcpMode} onChange={(ev) => setXdmcpMode(ev.target.value as XdmcpMode)} className="surface-input">
                      <option value="query">Query</option>
                      <option value="broadcast">Broadcast</option>
                      <option value="indirect">Indirect</option>
                    </select>
                  </Field>
                )}
              </div>
              {protocol !== 'vnc' && protocol !== 'xdmcp' && (
                <Field label="Usuário">
                  <input
                    value={username}
                    onChange={(ev) => {
                      const next = ev.target.value;
                      setUsername(next);
                      if (!inlineRoleTouched) setInlineRole(inferCredentialRole(next));
                    }}
                    className="surface-input font-mono"
                  />
                </Field>
              )}
            </>
          )}

          {protocol === 'rsh' && (
            <Field label="Comando remoto">
              <input value={remoteCommand} onChange={(ev) => setRemoteCommand(ev.target.value)} className="surface-input font-mono" />
            </Field>
          )}

          {isSshFamily && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Autenticação">
                  <select value={authType} onChange={(ev) => setAuthType(ev.target.value as SshAuthType)} className="surface-input">
                    <option value="password">Senha (Cofre ou prompt)</option>
                    <option value="key">Chave privada (OpenSSH / PEM)</option>
                    <option value="agent">Windows SSH Agent / Pageant</option>
                  </select>
                </Field>
                <Field label="Backend SSH">
                  <select value={sshBackend} onChange={(ev) => setSshBackend(ev.target.value as SshBackend)} className="surface-input">
                    <option value="builtin">Integrado (SFTP, Túneis, Monitor)</option>
                    <option value="openssh">OpenSSH nativo (Pós-quântico)</option>
                  </select>
                </Field>
              </div>
              {authType === 'key' && (
                <Field label="Arquivo de chave privada">
                  <div className="flex gap-1.5">
                    <input
                      value={privateKeyPath}
                      onChange={(ev) => setPrivateKeyPath(ev.target.value)}
                      placeholder="C:\Users\...\.ssh\id_ed25519"
                      className="surface-input"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const picked = await window.termx.keysPickFile();
                        if (picked) setPrivateKeyPath(picked);
                      }}
                      className="btn-secondary px-2.5"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Field>
              )}
              <Field label="Jump Host (SSH Gateway)">
                <select value={jumpHostId} onChange={(ev) => setJumpHostId(ev.target.value)} className="surface-input">
                  <option value="">Conexão direta</option>
                  {sshSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.host})
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}

          {((isSshFamily && authType === 'password') || protocol === 'ftp' || protocol === 'vnc') && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Credencial salva no cofre">
                <select
                  value={credentialId}
                  onChange={(ev) => {
                    setCredentialId(ev.target.value);
                    if (ev.target.value) setInlinePassword('');
                  }}
                  className="surface-input"
                >
                  <option value="">Solicitar ao conectar</option>
                  {credentials.map((c) => {
                    const rm = ROLE_META[c.role ?? inferCredentialRole(c.username)];
                    return (
                      <option key={c.id} value={c.id}>
                        [{rm.shortLabel}] {c.label} ({c.username || 'sem usuário'})
                      </option>
                    );
                  })}
                </select>
              </Field>
              <Field
                label={
                  vaultStatus.unlocked
                    ? `Ou salvar nova senha (${vaultStatus.mode === 'dpapi' ? 'DPAPI' : 'Cofre'})`
                    : 'Nova senha (requer cofre desbloqueado)'
                }
              >
                <div className="relative">
                  <input
                    type={showInlinePw ? 'text' : 'password'}
                    disabled={!vaultStatus.unlocked}
                    value={inlinePassword}
                    onChange={(ev) => {
                      setInlinePassword(ev.target.value);
                      if (ev.target.value) setCredentialId('');
                    }}
                    placeholder="Opcional: digitar para salvar"
                    className="surface-input pr-8 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowInlinePw((v) => !v)}
                    aria-label="Mostrar senha"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary"
                  >
                    {showInlinePw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </Field>
              {inlinePassword && vaultStatus.unlocked && (
                <div className="space-y-2 rounded-[5px] border border-border-subtle bg-canvas p-2.5 sm:col-span-2">
                  <div className="flex flex-wrap gap-1">
                    {ROLE_ORDER.map((r) => {
                      const rm = ROLE_META[r];
                      const Icon = rm.icon;
                      const active = inlineRole === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setInlineRole(r);
                            setInlineRoleTouched(true);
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
                    value={inlineCredNotes}
                    onChange={(ev) => setInlineCredNotes(ev.target.value)}
                    placeholder="Nota opcional do usuário (ex.: conta de manutenção ou somente leitura)"
                    className="surface-input py-1 text-[11px]"
                  />
                </div>
              )}
            </div>
          )}

          {protocol === 'ftp' && (
            <label className="flex cursor-pointer items-center gap-2 text-fg-secondary">
              <input type="checkbox" checked={ftpSecure} onChange={(ev) => setFtpSecure(ev.target.checked)} className="accent-accent" />
              <span>Usar FTPS (TLS explícito)</span>
            </label>
          )}

          {protocol === 'rdp' && (
            <div className="grid grid-cols-3 gap-3">
              <Field label="Largura">
                <input value={rdpWidth} onChange={(ev) => setRdpWidth(ev.target.value)} className="surface-input tabular-nums" />
              </Field>
              <Field label="Altura">
                <input value={rdpHeight} onChange={(ev) => setRdpHeight(ev.target.value)} className="surface-input tabular-nums" />
              </Field>
              <label className="mt-5 flex cursor-pointer items-center gap-2 text-fg-secondary">
                <input type="checkbox" checked={rdpFullscreen} onChange={(ev) => setRdpFullscreen(ev.target.checked)} className="accent-accent" />
                <span>Tela cheia</span>
              </label>
            </div>
          )}

          {protocol === 'serial' && (
            <>
              <Field label="Porta COM">
                <div className="flex gap-1.5">
                  <input list="termx-serial-ports" value={serialPort} onChange={(ev) => setSerialPort(ev.target.value)} placeholder="COM3" className="surface-input" />
                  <datalist id="termx-serial-ports">
                    {serialPorts.map((p) => (
                      <option key={p.path} value={p.path}>
                        {p.friendlyName || p.manufacturer || p.path}
                      </option>
                    ))}
                  </datalist>
                  <button type="button" onClick={() => void loadSerialPorts()} className="btn-secondary px-2.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Field>
              <div className="grid grid-cols-5 gap-2">
                <Field label="Baud">
                  <select value={serialBaudRate} onChange={(ev) => setSerialBaudRate(ev.target.value)} className="surface-input tabular-nums">
                    {[1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Data">
                  <select value={serialDataBits} onChange={(ev) => setSerialDataBits(Number(ev.target.value) as 5 | 6 | 7 | 8)} className="surface-input">
                    {[8, 7, 6, 5].map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </Field>
                <Field label="Stop">
                  <select value={serialStopBits} onChange={(ev) => setSerialStopBits(Number(ev.target.value) as 1 | 2)} className="surface-input">
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                  </select>
                </Field>
                <Field label="Paridade">
                  <select value={serialParity} onChange={(ev) => setSerialParity(ev.target.value as 'none' | 'even' | 'odd')} className="surface-input">
                    <option value="none">Nenhuma</option>
                    <option value="even">Par</option>
                    <option value="odd">Ímpar</option>
                  </select>
                </Field>
                <Field label="Fim linha">
                  <select value={serialLineEnding} onChange={(ev) => setSerialLineEnding(ev.target.value as 'cr' | 'lf' | 'crlf')} className="surface-input">
                    <option value="cr">CR</option>
                    <option value="lf">LF</option>
                    <option value="crlf">CRLF</option>
                  </select>
                </Field>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-fg-secondary">Controle de fluxo:</span>
                  <select
                    value={serialFlowControl}
                    onChange={(ev) => setSerialFlowControl(ev.target.value as 'none' | 'xonxoff' | 'rtscts')}
                    className="surface-input w-28 py-1 text-[11px]"
                  >
                    <option value="none">Nenhum</option>
                    <option value="xonxoff">XON/XOFF</option>
                    <option value="rtscts">RTS/CTS</option>
                  </select>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-fg-secondary">
                  <input type="checkbox" checked={serialLocalEcho} onChange={(ev) => setSerialLocalEcho(ev.target.checked)} className="accent-accent" />
                  <span>Eco local</span>
                </label>
              </div>
            </>
          )}

          {protocol === 'web' && (
            <Field label="URL">
              <input value={webUrl} onChange={(ev) => setWebUrl(ev.target.value)} className="surface-input" />
            </Field>
          )}

          {isTerminal && (
            <div className="flex flex-wrap items-center gap-4 border-t border-border-subtle pt-3 text-fg-secondary">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-fg-secondary">Sintaxe:</span>
                <select
                  value={syntaxProfile}
                  onChange={(ev) => setSyntaxProfile(ev.target.value as SyntaxProfile)}
                  className="surface-input w-48 py-1 text-[11px]"
                >
                  {SYNTAX_PROFILE_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {SYNTAX_PROFILE_META[id].shortLabel} — {id === 'off' ? 'Apenas ANSI nativo' : id === 'universal' ? 'Tudo (NOC/MK/Unix)' : id === 'network' ? 'OLT/Switch/Router' : id === 'mikrotik' ? 'RouterOS' : id === 'syslog' ? 'Logs/HTTP' : 'Shell'}
                    </option>
                  ))}
                </select>
              </div>
              {isSshFamily && (
                <>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={autoOpenSftp} onChange={(ev) => setAutoOpenSftp(ev.target.checked)} className="accent-accent" />
                    <span>Abrir SFTP</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={enableMonitor} onChange={(ev) => setEnableMonitor(ev.target.checked)} className="accent-accent" />
                    <span>Monitor</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={x11Forwarding} onChange={(ev) => setX11Forwarding(ev.target.checked)} className="accent-accent" />
                    <span>X11-Forwarding</span>
                  </label>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-4 py-3">
          <button type="button" onClick={closeSessionModal} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" className="btn-primary">
            Salvar sessão
          </button>
        </div>
      </form>
    </div>
  );
}
