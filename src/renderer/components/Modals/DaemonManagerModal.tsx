import { useEffect, useState } from 'react';
import { Clock, FolderOpen, Play, Plus, ServerCog, Square, Trash2, X } from 'lucide-react';
import type { CronJobConfig, DaemonStatus, DaemonType } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function DaemonManagerModal() {
  const { daemonModalOpen, setDaemonModalOpen, openQuickConnect, addToast } = useAppStore();
  const [view, setView] = useState<'daemons' | 'cron'>('daemons');
  const [statuses, setStatuses] = useState<DaemonStatus[]>([]);
  const [ports, setPorts] = useState<Record<string, string>>({
    http: '8080',
    webdav: '8088',
    ftp: '2121',
    tftp: '6969',
    ssh: '2222',
    telnet: '2323',
    'tcp-proxy': '9000'
  });
  const [dirs, setDirs] = useState<Record<string, string>>({});
  const [proxyTargetHost, setProxyTargetHost] = useState('127.0.0.1');
  const [proxyTargetPort, setProxyTargetPort] = useState('80');

  const [cronJobs, setCronJobs] = useState<CronJobConfig[]>([]);
  const [cronName, setCronName] = useState('');
  const [cronSchedule, setCronSchedule] = useState('*/5 * * * *');
  const [cronCommand, setCronCommand] = useState('');

  const refresh = async () => {
    const [st, jobs] = await Promise.all([window.termx.daemonListStatus(), window.termx.cronList()]);
    setStatuses(st);
    setCronJobs(jobs);
  };

  useEffect(() => {
    if (!daemonModalOpen) return;
    void refresh();
    return window.termx.onDaemonStatus((updated) => {
      setStatuses((prev) => prev.map((s) => (s.type === updated.type ? updated : s)));
    });
  }, [daemonModalOpen]);

  if (!daemonModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-[8px] border border-border-default bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <ServerCog className="h-4 w-4 text-fg-secondary" />
            <span>Servidores Locais e Cron</span>
          </div>
          <button onClick={() => setDaemonModalOpen(false)} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          <button
            onClick={() => setView('daemons')}
            className={`border-b-2 px-3 py-2 font-medium ${
              view === 'daemons' ? 'border-accent text-fg-primary' : 'border-transparent text-fg-muted'
            }`}
          >
            HTTP / WebDAV / FTP / TFTP / SSH / Telnet / TCP Proxy
          </button>
          <button
            onClick={() => setView('cron')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 font-medium ${
              view === 'cron' ? 'border-accent text-fg-primary' : 'border-transparent text-fg-muted'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Agendador Cron</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-[12px]">
          {view === 'daemons' ? (
            <div className="space-y-2.5">
              {statuses.map((d) => {
                const portVal = ports[d.type] ?? String(d.port);
                const dirVal = dirs[d.type] ?? d.rootDir;
                const isProxy = d.type === 'tcp-proxy';
                return (
                  <div key={d.type} className="rounded-[6px] border border-border-subtle bg-canvas p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${d.running ? 'bg-status-ok' : 'bg-fg-muted'}`} />
                        <span className="w-24 font-semibold uppercase text-fg-primary">{d.type}</span>
                        <input
                          value={portVal}
                          disabled={d.running}
                          onChange={(e) => setPorts({ ...ports, [d.type]: e.target.value })}
                          className="surface-input w-20 py-1 tabular-nums disabled:opacity-50"
                        />
                        {isProxy ? (
                          <>
                            <span className="text-fg-muted">→</span>
                            <input
                              value={proxyTargetHost}
                              disabled={d.running}
                              onChange={(e) => setProxyTargetHost(e.target.value)}
                              className="surface-input w-36 py-1 font-mono text-[11px] disabled:opacity-50"
                            />
                            <input
                              value={proxyTargetPort}
                              disabled={d.running}
                              onChange={(e) => setProxyTargetPort(e.target.value)}
                              className="surface-input w-20 py-1 tabular-nums disabled:opacity-50"
                            />
                          </>
                        ) : (
                          <>
                            <input
                              value={dirVal}
                              disabled={d.running}
                              onChange={(e) => setDirs({ ...dirs, [d.type]: e.target.value })}
                              className="surface-input w-64 py-1 font-mono text-[11px] disabled:opacity-50"
                            />
                            <button
                              disabled={d.running}
                              onClick={async () => {
                                const picked = await window.termx.toolsPickDir(`Pasta raiz ${d.type.toUpperCase()}`);
                                if (picked) setDirs({ ...dirs, [d.type]: picked });
                              }}
                              className="btn-secondary p-1.5 disabled:opacity-40"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>

                      {d.running ? (
                        <div className="flex items-center gap-1.5">
                          {(d.type === 'http' || d.type === 'webdav') && (
                            <button
                              onClick={() => {
                                setDaemonModalOpen(false);
                                void openQuickConnect(`http://127.0.0.1:${d.port}`);
                              }}
                              className="btn-secondary py-1 text-[11px]"
                            >
                              Abrir no navegador
                            </button>
                          )}
                          <button
                            onClick={async () => {
                              await window.termx.daemonStop(d.type as DaemonType);
                              await refresh();
                            }}
                            className="btn-danger py-1 text-[11px]"
                          >
                            <Square className="h-3 w-3" />
                            <span>Parar</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={async () => {
                            try {
                              await window.termx.daemonStart({
                                type: d.type,
                                port: Number.parseInt(portVal, 10) || d.port,
                                rootDir: dirVal,
                                ...(isProxy
                                  ? {
                                      targetHost: proxyTargetHost.trim() || '127.0.0.1',
                                      targetPort: Number.parseInt(proxyTargetPort, 10) || 80
                                    }
                                  : {})
                              });
                              await refresh();
                            } catch (err) {
                              addToast('error', err instanceof Error ? err.message : 'Erro ao iniciar servidor');
                            }
                          }}
                          className="btn-primary py-1 text-[11px]"
                        >
                          <Play className="h-3 w-3" />
                          <span>Iniciar</span>
                        </button>
                      )}
                    </div>

                    {d.logs.length > 0 && (
                      <div className="mt-2 max-h-20 overflow-y-auto rounded bg-surface p-2 font-mono text-[10px] text-fg-secondary">
                        {d.logs.slice(-5).map((l, idx) => (
                          <div key={idx}>{l}</div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <input value={cronName} onChange={(e) => setCronName(e.target.value)} placeholder="Nome da tarefa" className="surface-input" />
                <input value={cronSchedule} onChange={(e) => setCronSchedule(e.target.value)} placeholder="*/5 * * * *" className="surface-input font-mono" />
                <input value={cronCommand} onChange={(e) => setCronCommand(e.target.value)} placeholder="Comando" className="surface-input" />
                <button
                  onClick={async () => {
                    if (!cronCommand.trim()) return;
                    await window.termx.cronSave({
                      name: cronName.trim() || 'Tarefa Cron',
                      schedule: cronSchedule.trim(),
                      command: cronCommand.trim(),
                      enabled: true
                    });
                    setCronName('');
                    setCronCommand('');
                    await refresh();
                  }}
                  className="btn-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agendar</span>
                </button>
              </div>

              {cronJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2"
                >
                  <div>
                    <div className="font-medium text-fg-primary">
                      {job.name} <code className="ml-2 text-accent-text">{job.schedule}</code>
                    </div>
                    <div className="font-mono text-[11px] text-fg-muted">{job.command}</div>
                  </div>
                  <button
                    onClick={async () => {
                      await window.termx.cronDelete(job.id);
                      await refresh();
                    }}
                    className="rounded p-1 text-fg-muted hover:text-danger-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
