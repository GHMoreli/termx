import { useState, type FormEvent } from 'react';
import { ArrowRight, Play, Plus, Square, Trash2, X } from 'lucide-react';
import type { TunnelType } from '../../../shared/types';
import { useAppStore, type TerminalTab } from '../../store/useAppStore';

export function TunnelManagerModal() {
  const {
    tunnelModalOpen,
    setTunnelModalOpen,
    sessions,
    tunnels,
    tunnelStatuses,
    tabs,
    refreshCollections,
    refreshTunnelStatuses,
    addToast
  } = useAppStore();

  const sshSessions = sessions.filter((s) => s.protocol === 'ssh' || s.protocol === 'scp');
  const activeSshTabs = tabs.filter(
    (t): t is TerminalTab =>
      t.kind === 'terminal' && (t.protocol === 'ssh' || t.protocol === 'scp') && t.status === 'connected'
  );

  const [name, setName] = useState('');
  const [sessionId, setSessionId] = useState(sshSessions[0]?.id ?? '');
  const [type, setType] = useState<TunnelType>('local');
  const [bindHost, setBindHost] = useState('127.0.0.1');
  const [bindPort, setBindPort] = useState('8080');
  const [destHost, setDestHost] = useState('127.0.0.1');
  const [destPort, setDestPort] = useState('80');
  const [autoStart, setAutoStart] = useState(false);

  if (!tunnelModalOpen) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const chosenSession = sessionId || sshSessions[0]?.id;
    if (!chosenSession) {
      addToast('error', 'Crie ao menos uma sessão SSH antes de adicionar um túnel');
      return;
    }

    await window.termx.tunnelSave({
      name: name.trim() || `Túnel ${type.toUpperCase()} :${bindPort}`,
      sessionId: chosenSession,
      type,
      bindHost: bindHost.trim() || '127.0.0.1',
      bindPort: Number.parseInt(bindPort, 10) || 8080,
      destHost: type === 'dynamic' ? '0.0.0.0' : destHost.trim() || '127.0.0.1',
      destPort: type === 'dynamic' ? 0 : Number.parseInt(destPort, 10) || 80,
      autoStart
    });

    setName('');
    await refreshCollections();
    await refreshTunnelStatuses();
    addToast('success', 'Túnel SSH salvo');
  };

  const handleToggleTunnel = async (tunnelId: string, targetSessionId: string, running: boolean) => {
    if (running) {
      await window.termx.tunnelStop(tunnelId);
      await refreshTunnelStatuses();
      return;
    }
    const activeConn = activeSshTabs.find((t) => t.sessionId === targetSessionId) ?? activeSshTabs[0];
    if (!activeConn) {
      addToast('error', 'Conecte-se à sessão SSH correspondente antes de iniciar o túnel');
      return;
    }
    try {
      await window.termx.tunnelStart(tunnelId, activeConn.id);
      await refreshTunnelStatuses();
      addToast('success', 'Túnel iniciado');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Erro ao iniciar túnel');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[8px] border border-border-default bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h3 className="text-[13px] font-semibold text-fg-primary">Túneis SSH (Port Forwarding)</h3>
          <button onClick={() => setTunnelModalOpen(false)} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="border-b border-border-subtle p-4 text-[12px]">
          <div className="grid grid-cols-3 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome (ex.: Banco Postgres)"
              className="surface-input"
            />
            <select
              value={sessionId || sshSessions[0]?.id || ''}
              onChange={(e) => setSessionId(e.target.value)}
              className="surface-input"
            >
              {sshSessions.length === 0 && <option value="">Sem sessões SSH</option>}
              {sshSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  SSH: {s.name}
                </option>
              ))}
            </select>
            <select value={type} onChange={(e) => setType(e.target.value as TunnelType)} className="surface-input">
              <option value="local">Local (-L)</option>
              <option value="remote">Remoto (-R)</option>
              <option value="dynamic">SOCKS5 (-D)</option>
            </select>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input value={bindHost} onChange={(e) => setBindHost(e.target.value)} placeholder="Bind host" className="surface-input w-28" />
            <input value={bindPort} onChange={(e) => setBindPort(e.target.value)} placeholder="Porta" className="surface-input w-20 tabular-nums" />
            <ArrowRight className="h-4 w-4 text-fg-muted" />
            {type !== 'dynamic' ? (
              <>
                <input value={destHost} onChange={(e) => setDestHost(e.target.value)} placeholder="Destino" className="surface-input w-32" />
                <input value={destPort} onChange={(e) => setDestPort(e.target.value)} placeholder="Porta" className="surface-input w-20 tabular-nums" />
              </>
            ) : (
              <span className="rounded bg-hover px-2 py-1 text-[11px] text-fg-secondary">Proxy SOCKS5</span>
            )}

            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-fg-secondary">
              <input type="checkbox" checked={autoStart} onChange={(e) => setAutoStart(e.target.checked)} className="accent-accent" />
              <span>Auto</span>
            </label>

            <button type="submit" className="btn-primary py-1 text-[11px]">
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 text-[12px]">
          {tunnels.length === 0 ? (
            <div className="py-8 text-center text-fg-muted">Nenhum túnel configurado.</div>
          ) : (
            <div className="space-y-2">
              {tunnels.map((t) => {
                const st = tunnelStatuses[t.id];
                const running = st?.running ?? false;
                const sess = sshSessions.find((s) => s.id === t.sessionId);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-[6px] border border-border-subtle bg-canvas p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${running ? 'bg-status-ok' : 'bg-fg-muted'}`} />
                        <span className="font-medium text-fg-primary">{t.name}</span>
                        <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] uppercase text-fg-secondary">
                          {t.type}
                        </span>
                        <span className="text-[11px] text-fg-muted">via {sess?.name ?? 'SSH'}</span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-fg-secondary tabular-nums">
                        {t.bindHost}:{t.bindPort} → {t.type === 'dynamic' ? 'SOCKS5' : `${t.destHost}:${t.destPort}`}
                        {running && st && (
                          <span className="ml-3 text-status-ok">
                            {st.activeConnections} ativas · ↓{Math.round(st.bytesIn / 1024)}KB ↑{Math.round(st.bytesOut / 1024)}KB
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void handleToggleTunnel(t.id, t.sessionId, running)}
                        className={running ? 'btn-danger py-1 text-[11px]' : 'btn-secondary py-1 text-[11px]'}
                      >
                        {running ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        <span>{running ? 'Parar' : 'Iniciar'}</span>
                      </button>
                      <button
                        onClick={async () => {
                          await window.termx.tunnelDelete(t.id);
                          await refreshCollections();
                          await refreshTunnelStatuses();
                        }}
                        className="rounded p-1.5 text-fg-muted hover:bg-danger-bg hover:text-danger-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
