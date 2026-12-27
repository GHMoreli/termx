import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CustomizerModal } from './components/Modals/CustomizerModal';
import { DaemonManagerModal } from './components/Modals/DaemonManagerModal';
import { NetworkToolsModal } from './components/Modals/NetworkToolsModal';
import { PasswordPromptModal } from './components/Modals/PasswordPromptModal';
import { PluginManagerModal } from './components/Modals/PluginManagerModal';
import { QuickSearchModal } from './components/Modals/QuickSearchModal';
import { SessionModal } from './components/Modals/SessionModal';
import { TunnelManagerModal } from './components/Modals/TunnelManagerModal';
import { VaultModal } from './components/Modals/VaultModal';
import { Sidebar } from './components/Sidebar/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { WorkspaceGrid } from './components/Workspace/WorkspaceGrid';
import { useAppStore } from './store/useAppStore';
import {
  applyAppThemeToDocument,
  DEFAULT_CUSTOM_ACCENT,
  resolveUiThemePreset
} from './utils/theme-catalog';

export function App() {
  const {
    initialize,
    setQuickSearchOpen,
    openSessionModal,
    openLocalShell,
    setSshStatus,
    setMetrics,
    upsertTransfer,
    setTunnelStatus,
    setDaemonStatus,
    setResolvedUiTheme,
    toggleFocusMode,
    updateSettings,
    refreshVault,
    addToast,
    vaultStatus,
    settings,
    customProfile,
    focusMode,
    toasts,
    dismissToast
  } = useAppStore();

  useEffect(() => {
    void initialize();

    const unsubs = [
      window.termx.onSshStatus((payload) => {
        setSshStatus(
          payload.id,
          payload.status as 'connecting' | 'connected' | 'closed' | 'error',
          payload.message
        );
      }),
      window.termx.onMonitorMetrics((m) => setMetrics(m)),
      window.termx.onSftpProgress((p) => upsertTransfer(p)),
      window.termx.onTunnelStatus((st) => setTunnelStatus(st)),
      window.termx.onDaemonStatus((ds) => setDaemonStatus(ds))
    ];

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === 'F11') {
        e.preventDefault();
        toggleFocusMode();
        return;
      }
      if (mod && !e.shiftKey && key === 'p') {
        e.preventDefault();
        setQuickSearchOpen(true);
      } else if (mod && e.shiftKey && key === 'n') {
        e.preventDefault();
        openSessionModal(null);
      } else if (mod && e.shiftKey && key === 't') {
        e.preventDefault();
        const st = useAppStore.getState();
        const preferred =
          st.settings.defaultShell ?? st.detectedShells.find((s) => s.available)?.id ?? 'powershell';
        openLocalShell(preferred);
      } else if (mod && !e.shiftKey && key === 'b') {
        e.preventDefault();
        const st = useAppStore.getState();
        st.setSidebarOpen(!st.sidebarOpen);
      } else if (mod && !e.shiftKey && key === 'w') {
        const st = useAppStore.getState();
        const activeId = st.activeTabByPane[st.activePane];
        if (activeId) {
          e.preventDefault();
          void st.closeTab(activeId);
        }
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        const cur = useAppStore.getState().settings.fontSize;
        void updateSettings({ fontSize: Math.min(24, cur + 1) });
      } else if (mod && e.key === '-') {
        e.preventDefault();
        const cur = useAppStore.getState().settings.fontSize;
        void updateSettings({ fontSize: Math.max(10, cur - 1) });
      } else if (mod && e.key === '0') {
        e.preventDefault();
        void updateSettings({ fontSize: 13 });
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      for (const unsub of unsubs) unsub();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Sync UI theme preset, accent override and density tokens
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const preset = resolveUiThemePreset(settings.uiThemeId, settings.uiTheme, media.matches);
      const customAccent = customProfile.accentColor;
      const accentOverride =
        customAccent &&
        /^#[0-9a-fA-F]{6}$/.test(customAccent) &&
        customAccent.toLowerCase() !== DEFAULT_CUSTOM_ACCENT.toLowerCase()
          ? customAccent
          : undefined;
      applyAppThemeToDocument(preset, settings.density, accentOverride);
      setResolvedUiTheme(preset.mode);
    };
    apply();
    if (settings.uiTheme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [settings.uiTheme, settings.uiThemeId, settings.density, customProfile.accentColor, setResolvedUiTheme]);

  // Vault auto-lock timer
  useEffect(() => {
    if (!vaultStatus.unlocked || !settings.autoLockMinutes || settings.autoLockMinutes <= 0) return;
    const ms = settings.autoLockMinutes * 60 * 1000;
    const lockNow = () => {
      void window.termx.vaultLock().then(async () => {
        await refreshVault();
        addToast('info', 'Cofre bloqueado automaticamente por inatividade');
      });
    };
    let timer = setTimeout(lockNow, ms);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lockNow, ms);
    };

    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [vaultStatus.unlocked, settings.autoLockMinutes]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-fg-primary">
      {!focusMode && <TitleBar />}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && <Sidebar />}
        <WorkspaceGrid />
      </div>

      {!focusMode && <StatusBar />}

      <SessionModal />
      <TunnelManagerModal />
      <VaultModal />
      <QuickSearchModal />
      <PasswordPromptModal />
      <NetworkToolsModal />
      <DaemonManagerModal />
      <PluginManagerModal />
      <CustomizerModal />

      <div className={`pointer-events-none fixed right-4 z-50 flex flex-col gap-1.5 ${focusMode ? 'bottom-3' : 'bottom-9'}`}>
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2 rounded-[6px] border px-3 py-2 text-[12px] shadow-lg ${
              t.kind === 'error'
                ? 'border-danger-border bg-danger-bg text-danger-text'
                : t.kind === 'success'
                  ? 'border-status-ok-border bg-status-ok-bg text-status-ok-text'
                  : 'border-border-default bg-elevated text-fg-primary'
            }`}
          >
            <span>{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Fechar notificação"
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
