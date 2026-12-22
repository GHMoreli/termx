import { useEffect, useState } from 'react';
import { HardDriveDownload, MonitorUp, RefreshCw, Sliders, X } from 'lucide-react';
import type { CursorStyle, LocalShellType, SyntaxProfile, UiDensity, UiThemeMode } from '../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { TERMINAL_THEMES } from '../../utils/terminal-themes';

type SettingsTab = 'appearance' | 'terminal' | 'x11' | 'profile';

const ACCENT_PRESETS = [
  { label: 'Azul', hex: '#0ea5e9' },
  { label: 'Ciano', hex: '#0891b2' },
  { label: 'Verde', hex: '#16a34a' },
  { label: 'Âmbar', hex: '#d97706' },
  { label: 'Coral', hex: '#e11d48' },
  { label: 'Ardósia', hex: '#475569' }
];

const FONT_PRESETS = [
  '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  '"JetBrains Mono", Consolas, monospace',
  '"Fira Code", Consolas, monospace',
  'Consolas, "Courier New", monospace'
];

export function CustomizerModal() {
  const {
    customizerModalOpen,
    setCustomizerModalOpen,
    settings,
    updateSettings,
    detectedShells,
    x11Status,
    refreshX11Status,
    applyCustomProfile,
    runAutoImport,
    addToast
  } = useAppStore();

  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [appTitle, setAppTitle] = useState('TermX');
  const [accentColor, setAccentColor] = useState('#0ea5e9');
  const [startupScript, setStartupScript] = useState('');

  useEffect(() => {
    if (!customizerModalOpen) return;
    void window.termx.customizerGet().then((p) => {
      setAppTitle(p.appTitle);
      setAccentColor(p.accentColor);
      setStartupScript(p.startupScript ?? '');
    });
    void refreshX11Status();
  }, [customizerModalOpen]);

  if (!customizerModalOpen) return null;

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'appearance', label: 'Aparência e Modos' },
    { id: 'terminal', label: 'Terminal' },
    { id: 'x11', label: 'SSH e X11' },
    { id: 'profile', label: 'Perfil e Migração' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div className="popover-surface flex max-h-[86vh] w-full max-w-2xl flex-col rounded-[8px]">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-primary">
            <Sliders className="h-4 w-4 text-fg-muted" />
            <span>Configurações, Modos e Perfil</span>
          </div>
          <button
            onClick={() => setCustomizerModalOpen(false)}
            aria-label="Fechar configurações"
            className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-border-subtle bg-canvas px-4 text-[12px]">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                tab === t.id
                  ? 'border-accent text-fg-primary'
                  : 'border-transparent text-fg-muted hover:text-fg-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
          {tab === 'appearance' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-fg-secondary">
                    Tema da interface
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'dark', label: 'Escuro' },
                        { id: 'light', label: 'Claro' },
                        { id: 'system', label: 'Sistema' }
                      ] as Array<{ id: UiThemeMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => void updateSettings({ uiTheme: opt.id })}
                        className={`rounded-[5px] border px-2 py-1.5 text-[12px] font-medium transition-colors ${
                          settings.uiTheme === opt.id
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-fg-secondary">
                    Densidade visual
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'comfortable', label: 'Confortável' },
                        { id: 'compact', label: 'Compacta' }
                      ] as Array<{ id: UiDensity; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => void updateSettings({ density: opt.id })}
                        className={`rounded-[5px] border px-2 py-1.5 text-[12px] font-medium transition-colors ${
                          settings.density === opt.id
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover hover:text-fg-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-fg-secondary">
                  Cor de destaque
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      onClick={() => setAccentColor(p.hex)}
                      title={p.label}
                      className={`flex items-center gap-1.5 rounded-[5px] border px-2 py-1 text-[11px] ${
                        accentColor.toLowerCase() === p.hex.toLowerCase()
                          ? 'border-accent bg-accent-subtle text-fg-primary'
                          : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-border-default"
                        style={{ backgroundColor: p.hex }}
                      />
                      <span>{p.label}</span>
                    </button>
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    aria-label="Escolher cor personalizada"
                    className="h-7 w-10 cursor-pointer rounded border border-border-default bg-canvas p-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-fg-secondary">
                  Esquema de cores do terminal
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  <button
                    onClick={() => void updateSettings({ terminalTheme: 'auto' })}
                    className={`flex flex-col gap-1.5 rounded-[5px] border p-2 text-left transition-colors ${
                      settings.terminalTheme === 'auto'
                        ? 'border-accent bg-accent-subtle'
                        : 'border-border-default bg-canvas hover:bg-hover'
                    }`}
                  >
                    <span className="text-[11px] font-medium text-fg-primary">Automático (segue UI)</span>
                    <div className="flex gap-1">
                      <span className="h-2.5 flex-1 rounded-[2px] border border-border-subtle bg-canvas" />
                      <span className="h-2.5 flex-1 rounded-[2px] border border-border-subtle bg-surface" />
                      <span className="h-2.5 flex-1 rounded-[2px] bg-accent" />
                    </div>
                  </button>
                  {TERMINAL_THEMES.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => void updateSettings({ terminalTheme: preset.id })}
                      className={`flex flex-col gap-1.5 rounded-[5px] border p-2 text-left transition-colors ${
                        settings.terminalTheme === preset.id
                          ? 'border-accent bg-accent-subtle'
                          : 'border-border-default bg-canvas hover:bg-hover'
                      }`}
                    >
                      <span className="text-[11px] font-medium text-fg-primary">{preset.label}</span>
                      <div className="flex gap-1">
                        {preset.swatches.map((hex, idx) => (
                          <span
                            key={idx}
                            className="h-2.5 flex-1 rounded-[2px] border border-border-subtle"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'terminal' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">Fonte</label>
                <div className="flex flex-wrap gap-1.5 pb-1.5">
                  {FONT_PRESETS.map((f) => {
                    const label = f.split(',')[0].replace(/"/g, '');
                    return (
                      <button
                        key={f}
                        onClick={() => void updateSettings({ fontFamily: f })}
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] ${
                          settings.fontFamily === f
                            ? 'border-accent bg-accent-subtle text-accent-text'
                            : 'border-border-default bg-canvas text-fg-secondary hover:bg-hover'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <input
                  value={settings.fontFamily}
                  onChange={(e) => void updateSettings({ fontFamily: e.target.value })}
                  className="surface-input font-mono"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Tamanho da fonte ({settings.fontSize}px)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={10}
                      max={24}
                      value={settings.fontSize}
                      onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                      className="flex-1 accent-accent"
                    />
                    <input
                      type="number"
                      min={10}
                      max={24}
                      value={settings.fontSize}
                      onChange={(e) => {
                        const v = Math.max(10, Math.min(24, Number(e.target.value) || 13));
                        void updateSettings({ fontSize: v });
                      }}
                      className="surface-input w-14 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Scrollback (linhas)
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={100000}
                    step={500}
                    value={settings.scrollback}
                    onChange={(e) =>
                      void updateSettings({
                        scrollback: Math.max(500, Math.min(100000, Number(e.target.value) || 10000))
                      })
                    }
                    className="surface-input tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Estilo do cursor
                  </label>
                  <select
                    value={settings.cursorStyle}
                    onChange={(e) => void updateSettings({ cursorStyle: e.target.value as CursorStyle })}
                    className="surface-input"
                  >
                    <option value="bar">Barra (|)</option>
                    <option value="block">Bloco (█)</option>
                    <option value="underline">Sublinhado (_)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Destaque de sintaxe padrão
                  </label>
                  <select
                    value={settings.defaultSyntaxProfile}
                    onChange={(e) => {
                      const p = e.target.value as SyntaxProfile;
                      void updateSettings({
                        defaultSyntaxProfile: p,
                        defaultSyntaxHighlight: p !== 'off'
                      });
                    }}
                    className="surface-input"
                  >
                    <option value="syslog">Logs (Syslog)</option>
                    <option value="network">Rede (IP/MAC/Interfaces)</option>
                    <option value="unix">Unix (CLI/Paths)</option>
                    <option value="off">Desativado</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                    Shell local padrão
                  </label>
                  <select
                    value={settings.defaultShell ?? ''}
                    onChange={(e) =>
                      void updateSettings({
                        defaultShell: (e.target.value || undefined) as LocalShellType | undefined
                      })
                    }
                    className="surface-input"
                  >
                    <option value="">Detectar automaticamente</option>
                    {detectedShells
                      .filter((s) => s.available)
                      .map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.label}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-fg-secondary">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.cursorBlink}
                    onChange={(e) => void updateSettings({ cursorBlink: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Cursor piscante</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.copyOnSelect}
                    onChange={(e) => void updateSettings({ copyOnSelect: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Copiar ao selecionar</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.rightClickPaste}
                    onChange={(e) => void updateSettings({ rightClickPaste: e.target.checked })}
                    className="accent-accent"
                  />
                  <span>Colar com botão direito</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'x11' && (
            <div className="space-y-4">
              <div className="rounded-[6px] border border-border-subtle bg-canvas p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <MonitorUp className="h-4 w-4 text-fg-muted" />
                    <div>
                      <div className="font-medium text-fg-primary">Servidor X11 (VcXsrv / Xming)</div>
                      <div className="text-[11px] text-fg-muted">
                        {x11Status.available
                          ? `Display :${x11Status.display} · ${x11Status.running ? 'Ativo' : 'Parado'} (Composite/RANDR/GLX)`
                          : 'Coloque vcxsrv.exe em termx-data/xserver/ ou instale o VcXsrv'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const next = x11Status.running
                        ? await window.termx.x11Stop()
                        : await window.termx.x11Start(0);
                      await refreshX11Status();
                      if (next.error) addToast('info', next.error);
                    }}
                    className={x11Status.running ? 'btn-danger py-1 text-[11px]' : 'btn-primary py-1 text-[11px]'}
                  >
                    {x11Status.running ? 'Parar X11' : 'Iniciar X11'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Bloqueio automático do cofre por inatividade (minutos, 0 desativa)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={settings.autoLockMinutes}
                  onChange={(e) =>
                    void updateSettings({
                      autoLockMinutes: Math.max(0, Math.min(240, Number(e.target.value) || 0))
                    })
                  }
                  className="surface-input w-28 tabular-nums"
                />
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Título da janela
                </label>
                <input
                  value={appTitle}
                  onChange={(e) => setAppTitle(e.target.value)}
                  className="surface-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fg-secondary">
                  Script de inicialização de shells locais
                </label>
                <textarea
                  rows={4}
                  value={startupScript}
                  onChange={(e) => setStartupScript(e.target.value)}
                  placeholder="Variáveis de ambiente ou comandos executados ao abrir um shell local..."
                  className="surface-input font-mono"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  onClick={async () => {
                    const res = await window.termx.customizerExportPortable();
                    if (res) {
                      addToast('success', `Perfil portátil exportado (${res.filesCopied} arquivos)`);
                    }
                  }}
                  className="btn-secondary"
                >
                  <HardDriveDownload className="h-3.5 w-3.5" />
                  <span>Exportar perfil portátil</span>
                </button>
                <button onClick={() => void runAutoImport(true)} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sincronizar Moba/PuTTY/SSH</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-4 py-3">
          <button onClick={() => setCustomizerModalOpen(false)} className="btn-secondary">
            Fechar
          </button>
          <button
            onClick={async () => {
              const saved = await window.termx.customizerSave({ appTitle, accentColor, startupScript });
              applyCustomProfile(saved);
              addToast('success', 'Perfil salvo');
              setCustomizerModalOpen(false);
            }}
            className="btn-primary"
          >
            Salvar perfil
          </button>
        </div>
      </div>
    </div>
  );
}
