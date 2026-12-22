import { useState } from 'react';
import { Activity, Globe, Network, Plus, Power, Radar, RefreshCw, ShieldAlert, Trash2, X } from 'lucide-react';
import type { LanHostResult, LocalPortEntry, ScanResult, WolHost } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function NetworkToolsModal() {
  const { networkToolsModalOpen, setNetworkToolsModalOpen, openQuickConnect, addToast } = useAppStore();
  const [tab, setTab] = useState<'lan' | 'scanner' | 'ports' | 'wol' | 'diag'>('lan');

  // LAN Scanner
  const [subnetSpec, setSubnetSpec] = useState('192.168.1.0/24');
  const [lanResults, setLanResults] = useState<LanHostResult[]>([]);
  const [lanScanning, setLanScanning] = useState(false);

  // Port Scanner
  const [scanHost, setScanHost] = useState('127.0.0.1');
  const [scanPortsStr, setScanPortsStr] = useState('21,22,23,80,443,3306,3389,5432,5900,8080');
  const [scanResults, setScanResults] = useState<ScanResult[]>([]);
  const [scanning, setScanning] = useState(false);

  // Local Ports
  const [localPorts, setLocalPorts] = useState<LocalPortEntry[]>([]);
  const [portFilter, setPortFilter] = useState('');
  const [confirmKillPid, setConfirmKillPid] = useState<number | null>(null);

  // WoL
  const [wolHosts, setWolHosts] = useState<WolHost[]>([]);
  const [wolName, setWolName] = useState('');
  const [mac, setMac] = useState('');
  const [broadcast, setBroadcast] = useState('255.255.255.255');

  // Diag & Capture
  const [diagHost, setDiagHost] = useState('1.1.1.1');
  const [diagOutput, setDiagOutput] = useState('');
  const [captureTool, setCaptureTool] = useState<{ tool: string; path: string } | null>(null);
  const [captureRunning, setCaptureRunning] = useState(false);

  if (!networkToolsModalOpen) return null;

  const parsePortsInput = (raw: string): number[] => {
    const out: number[] = [];
    for (const part of raw.split(',')) {
      const p = part.trim();
      if (p.includes('-')) {
        const [a, b] = p.split('-').map((n) => Number.parseInt(n, 10));
        if (!Number.isNaN(a) && !Number.isNaN(b) && b >= a) {
          for (let i = a; i <= Math.min(b, a + 200); i++) out.push(i);
        }
      } else {
        const n = Number.parseInt(p, 10);
        if (!Number.isNaN(n)) out.push(n);
      }
    }
    return out;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="flex max-h-[86vh] w-full max-w-4xl flex-col rounded-[8px] border border-border-default bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <Network className="h-4 w-4 text-fg-secondary" />
            <span>Utilitários de Rede</span>
          </div>
          <button onClick={() => setNetworkToolsModalOpen(false)} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {[
            { id: 'lan', label: 'Scanner de Rede (LAN)', icon: Globe },
            { id: 'scanner', label: 'Scanner de Portas', icon: Radar },
            { id: 'ports', label: 'Portas Locais', icon: Activity },
            { id: 'wol', label: 'Wake-on-LAN', icon: Power },
            { id: 'diag', label: 'Ping / Traceroute / Captura', icon: ShieldAlert }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={async () => {
                  setTab(item.id as typeof tab);
                  if (item.id === 'ports' && localPorts.length === 0) {
                    setLocalPorts(await window.termx.toolsLocalPorts());
                  }
                  if (item.id === 'wol') {
                    setWolHosts(await window.termx.toolsWolList());
                  }
                  if (item.id === 'diag') {
                    setCaptureTool(await window.termx.toolsCaptureDetect());
                  }
                }}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 font-medium ${
                  tab === item.id ? 'border-accent text-fg-primary' : 'border-transparent text-fg-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-[12px]">
          {tab === 'lan' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={subnetSpec}
                  onChange={(e) => setSubnetSpec(e.target.value)}
                  placeholder="192.168.1.0/24 ou 192.168.1.1-50"
                  className="surface-input font-mono"
                />
                <button
                  disabled={lanScanning}
                  onClick={async () => {
                    setLanScanning(true);
                    try {
                      setLanResults(await window.termx.toolsScanLan(subnetSpec));
                    } finally {
                      setLanScanning(false);
                    }
                  }}
                  className="btn-primary shrink-0"
                >
                  {lanScanning ? 'Varrendo...' : 'Varrer rede'}
                </button>
              </div>
              <table className="w-full text-left">
                <thead className="border-b border-border-subtle text-[11px] text-fg-muted">
                  <tr>
                    <th className="py-1.5 font-medium">IP</th>
                    <th className="py-1.5 font-medium">Hostname</th>
                    <th className="py-1.5 font-medium">MAC</th>
                    <th className="py-1.5 font-medium">Latência</th>
                    <th className="py-1.5 text-right font-medium">Conectar</th>
                  </tr>
                </thead>
                <tbody>
                  {lanResults.length === 0 && !lanScanning && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[12px] text-fg-muted">
                        Informe uma sub-rede e clique em Varrer rede.
                      </td>
                    </tr>
                  )}
                  {lanResults.map((h) => (
                    <tr key={h.ip} className="border-b border-border-subtle">
                      <td className="py-1.5 font-mono text-fg-primary">{h.ip}</td>
                      <td className="py-1.5 text-fg-secondary">{h.hostname || '—'}</td>
                      <td className="py-1.5 font-mono text-[11px] text-fg-secondary">{h.mac || '—'}</td>
                      <td className="py-1.5 text-status-ok tabular-nums">{h.latencyMs} ms</td>
                      <td className="py-1.5 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            onClick={() => {
                              setNetworkToolsModalOpen(false);
                              void openQuickConnect(`ssh://${h.ip}:22`);
                            }}
                            className="btn-secondary py-0.5 text-[10px]"
                          >
                            SSH
                          </button>
                          <button
                            onClick={() => {
                              setNetworkToolsModalOpen(false);
                              void openQuickConnect(`http://${h.ip}`);
                            }}
                            className="btn-secondary py-0.5 text-[10px]"
                          >
                            Web
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'scanner' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input value={scanHost} onChange={(e) => setScanHost(e.target.value)} placeholder="Host / IP" className="surface-input w-48" />
                <input value={scanPortsStr} onChange={(e) => setScanPortsStr(e.target.value)} placeholder="22,80,443 ou 8000-8020" className="surface-input font-mono" />
                <button
                  disabled={scanning}
                  onClick={async () => {
                    setScanning(true);
                    try {
                      setScanResults(await window.termx.toolsScanPorts(scanHost.trim(), parsePortsInput(scanPortsStr)));
                    } finally {
                      setScanning(false);
                    }
                  }}
                  className="btn-primary shrink-0"
                >
                  {scanning ? 'Escaneando...' : 'Escanear'}
                </button>
              </div>
              <div className="space-y-1">
                {scanResults.length === 0 && !scanning && (
                  <div className="py-8 text-center text-[12px] text-fg-muted">
                    Informe o host e as portas para iniciar a varredura.
                  </div>
                )}
                {scanResults.map((r) => (
                  <div
                    key={r.port}
                    className="flex items-center justify-between gap-2 rounded-[5px] border border-border-subtle bg-canvas px-3 py-1.5"
                  >
                    <span className="font-mono text-fg-primary tabular-nums">Porta {r.port}</span>
                    <span className="flex-1 truncate px-2 text-[11px] text-fg-muted">{r.banner || ''}</span>
                    <div className="flex items-center gap-2">
                      <span className={r.open ? 'font-medium text-status-ok tabular-nums' : 'text-fg-muted'}>
                        {r.open ? `Aberta (${r.latencyMs}ms)` : 'Fechada'}
                      </span>
                      {r.open && (r.port === 22 || r.port === 2222) && (
                        <button
                          onClick={() => {
                            setNetworkToolsModalOpen(false);
                            void openQuickConnect(`ssh://${scanHost.trim()}:${r.port}`);
                          }}
                          className="btn-secondary py-0.5 text-[10px]"
                        >
                          SSH
                        </button>
                      )}
                      {r.open && (r.port === 80 || r.port === 443 || r.port === 8080 || r.port === 8443) && (
                        <button
                          onClick={() => {
                            const scheme = r.port === 443 || r.port === 8443 ? 'https' : 'http';
                            setNetworkToolsModalOpen(false);
                            void openQuickConnect(`${scheme}://${scanHost.trim()}:${r.port}`);
                          }}
                          className="btn-secondary py-0.5 text-[10px]"
                        >
                          Web
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'ports' && (
            <div className="space-y-2" onClick={() => setConfirmKillPid(null)}>
              <div className="flex gap-2">
                <input value={portFilter} onChange={(e) => setPortFilter(e.target.value)} placeholder="Filtrar porta, processo ou estado..." className="surface-input" />
                <button onClick={async () => setLocalPorts(await window.termx.toolsLocalPorts())} className="btn-secondary shrink-0">
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Atualizar</span>
                </button>
              </div>
              <table className="w-full text-left tabular-nums">
                <thead className="border-b border-border-subtle text-[11px] text-fg-muted">
                  <tr>
                    <th className="py-1 font-medium">Proto</th>
                    <th className="py-1 font-medium">Local</th>
                    <th className="py-1 font-medium">Estado</th>
                    <th className="py-1 font-medium">PID</th>
                    <th className="py-1 font-medium">Processo</th>
                    <th className="py-1 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {localPorts
                    .filter(
                      (p) =>
                        !portFilter ||
                        String(p.localPort).includes(portFilter) ||
                        p.processName.toLowerCase().includes(portFilter.toLowerCase()) ||
                        p.state.toLowerCase().includes(portFilter.toLowerCase())
                    )
                    .slice(0, 140)
                    .map((p, i) => (
                      <tr key={i} className="border-b border-border-subtle">
                        <td className="py-1.5 text-fg-secondary">{p.protocol}</td>
                        <td className="py-1.5 font-mono text-fg-primary">
                          {p.localAddress}:{p.localPort}
                        </td>
                        <td className="py-1.5 text-fg-muted">{p.state}</td>
                        <td className="py-1.5 text-fg-muted">{p.pid}</td>
                        <td className="py-1.5 text-fg-secondary">{p.processName}</td>
                        <td className="py-1.5 text-right">
                          {p.pid > 0 && (
                            confirmKillPid === p.pid ? (
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    await window.termx.toolsKillPid(p.pid);
                                    setConfirmKillPid(null);
                                    setLocalPorts(await window.termx.toolsLocalPorts());
                                    addToast('info', `Processo ${p.pid} encerrado`);
                                  } catch (err) {
                                    addToast('error', err instanceof Error ? err.message : 'Falha ao encerrar');
                                  }
                                }}
                                className="rounded bg-danger-bg px-2 py-0.5 text-[10px] font-medium text-danger-text"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmKillPid(p.pid);
                                }}
                                className="text-[11px] text-fg-muted hover:text-danger-text"
                              >
                                Encerrar
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'wol' && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <input value={wolName} onChange={(e) => setWolName(e.target.value)} placeholder="Nome (ex.: Servidor Lab)" className="surface-input" />
                <input value={mac} onChange={(e) => setMac(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" className="surface-input font-mono" />
                <input value={broadcast} onChange={(e) => setBroadcast(e.target.value)} className="surface-input font-mono" />
                <div className="flex gap-1.5">
                  <button
                    onClick={async () => {
                      if (!mac.trim()) return;
                      await window.termx.toolsWolSave({ name: wolName.trim() || mac.trim(), mac: mac.trim(), broadcastIp: broadcast.trim() || '255.255.255.255' });
                      setWolName('');
                      setWolHosts(await window.termx.toolsWolList());
                    }}
                    className="btn-secondary flex-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Salvar</span>
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await window.termx.toolsWol(mac, broadcast, 9);
                        addToast('success', `Pacote WoL enviado para ${mac}`);
                      } catch (err) {
                        addToast('error', err instanceof Error ? err.message : 'MAC inválido');
                      }
                    }}
                    className="btn-primary flex-1"
                  >
                    Acordar
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {wolHosts.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2">
                    <div>
                      <span className="font-medium text-fg-primary">{h.name}</span>
                      <span className="ml-2 font-mono text-[11px] text-fg-muted">{h.mac} · {h.broadcastIp}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          await window.termx.toolsWol(h.mac, h.broadcastIp, 9);
                          addToast('success', `Magic Packet enviado para ${h.name}`);
                        }}
                        className="btn-secondary py-1 text-[11px]"
                      >
                        <Power className="h-3 w-3" />
                        <span>Acordar</span>
                      </button>
                      <button
                        onClick={async () => {
                          await window.termx.toolsWolDelete(h.id);
                          setWolHosts(await window.termx.toolsWolList());
                        }}
                        className="rounded p-1 text-fg-muted hover:text-danger-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'diag' && (
            <div className="space-y-3">
              {captureTool && (
                <div className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2 text-fg-secondary">
                  <span>
                    Ferramenta detectada: <strong className="text-fg-primary">{captureTool.tool}</strong>
                  </span>
                  <button
                    disabled={captureRunning}
                    onClick={async () => {
                      setCaptureRunning(true);
                      try {
                        setDiagOutput(await window.termx.toolsCaptureRun('1'));
                      } finally {
                        setCaptureRunning(false);
                      }
                    }}
                    className="btn-secondary py-1 text-[11px]"
                  >
                    {captureRunning ? 'Capturando...' : 'Capturar amostra'}
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input value={diagHost} onChange={(e) => setDiagHost(e.target.value)} className="surface-input font-mono" />
                <button onClick={async () => setDiagOutput(await window.termx.toolsPing(diagHost))} className="btn-primary shrink-0">
                  Ping
                </button>
                <button onClick={async () => setDiagOutput(await window.termx.toolsTraceroute(diagHost))} className="btn-secondary shrink-0">
                  Traceroute
                </button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-[5px] border border-border-subtle bg-canvas p-3 font-mono text-[11px] text-fg-secondary">
                {diagOutput || 'Execute Ping, Traceroute ou Captura de amostra acima.'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
