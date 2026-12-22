import { useEffect, useState } from 'react';
import { Download, PackagePlus, Puzzle, Trash2, X } from 'lucide-react';
import type { CatalogPackage, PluginInfo } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function PluginManagerModal() {
  const { pluginModalOpen, setPluginModalOpen, addToast } = useAppStore();
  const [tab, setTab] = useState<'tpkg' | 'unix' | 'plugins'>('tpkg');
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [unixEnabled, setUnixEnabled] = useState(true);
  const [binDir, setBinDir] = useState('');
  const [binCommands, setBinCommands] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<CatalogPackage[]>([]);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const load = async () => {
    const [res, cat] = await Promise.all([window.termx.pluginList(), window.termx.tpkgCatalog()]);
    setPlugins(res.plugins);
    setUnixEnabled(res.unixEnabled);
    setBinDir(res.binDir);
    setBinCommands(res.binCommands);
    setCatalog(cat);
  };

  useEffect(() => {
    if (pluginModalOpen) void load();
  }, [pluginModalOpen]);

  if (!pluginModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[8px] border border-border-default bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <Puzzle className="h-4 w-4 text-fg-secondary" />
            <span>Pacotes (tpkg), Comandos Unix e Plugins</span>
          </div>
          <button onClick={() => setPluginModalOpen(false)} className="text-fg-muted hover:text-fg-primary">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {[
            { id: 'tpkg', label: 'Gerenciador tpkg (winget)' },
            { id: 'unix', label: 'Comandos Unix' },
            { id: 'plugins', label: 'Plugins (.txpkg)' }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`border-b-2 px-3 py-2 font-medium ${
                tab === t.id ? 'border-accent text-fg-primary' : 'border-transparent text-fg-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[12px]">
          {tab === 'tpkg' && (
            <div className="space-y-2">
              <div className="text-[11px] text-fg-muted">
                Também disponível via terminal em qualquer shell local: <code className="text-fg-secondary">tpkg list | search | install</code>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {catalog.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas p-2.5"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-fg-primary">{pkg.name}</span>
                        <span className="rounded bg-elevated px-1 text-[10px] text-fg-muted">{pkg.category}</span>
                      </div>
                      <div className="truncate text-[11px] text-fg-muted">{pkg.description}</div>
                    </div>
                    <button
                      disabled={installingId === pkg.id}
                      onClick={async () => {
                        setInstallingId(pkg.id);
                        try {
                          const res = await window.termx.tpkgInstall(pkg.wingetId);
                          addToast(
                            res.ok ? 'success' : 'error',
                            res.ok ? `${pkg.name} instalado` : `Falha ao instalar ${pkg.name}`
                          );
                        } finally {
                          setInstallingId(null);
                        }
                      }}
                      className="btn-secondary shrink-0 py-1 text-[11px]"
                    >
                      <Download className="h-3 w-3" />
                      <span>{installingId === pkg.id ? 'Instalando...' : 'Instalar'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'unix' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-[6px] border border-border-subtle bg-canvas p-3">
                <div>
                  <div className="font-medium text-fg-primary">Shims Unix no PATH do Windows</div>
                  <div className="text-[11px] text-fg-muted">
                    Diretório injetado: <code>{binDir}</code>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={unixEnabled}
                  onChange={async (e) => {
                    const next = await window.termx.pluginToggleUnix(e.target.checked);
                    setUnixEnabled(next);
                    await load();
                  }}
                  className="h-4 w-4 accent-accent"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {binCommands.map((cmd) => (
                  <span key={cmd} className="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-fg-secondary">
                    {cmd.replace(/\.cmd$/i, '')}
                  </span>
                ))}
              </div>
            </div>
          )}

          {tab === 'plugins' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-fg-primary">Instalados ({plugins.length})</span>
                <button
                  onClick={async () => {
                    const installed = await window.termx.pluginInstallDialog();
                    if (installed) {
                      addToast('success', `Plugin "${installed.name}" instalado`);
                      await load();
                    }
                  }}
                  className="btn-primary py-1 text-[11px]"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Instalar .txpkg</span>
                </button>
              </div>
              <div className="space-y-1.5">
                {plugins.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-[5px] border border-border-subtle bg-canvas px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-fg-primary">
                        {p.name} <span className="text-fg-muted">v{p.version}</span>
                      </div>
                      <div className="text-[11px] text-fg-muted">{p.description}</div>
                    </div>
                    <button
                      onClick={async () => {
                        await window.termx.pluginDelete(p.id);
                        await load();
                      }}
                      className="rounded p-1 text-fg-muted hover:text-danger-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
