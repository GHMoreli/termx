import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type {
  AppSettings,
  CredentialMeta,
  CustomProfileConfig,
  DaemonStatus,
  DetectedShell,
  DetectedVendor,
  LayoutMode,
  LocalShellType,
  MacroConfig,
  MacroStep,
  RemoteMetrics,
  SessionConfig,
  SessionFolder,
  SessionProtocol,
  SftpTransferProgress,
  SyntaxProfile,
  ThemeLinkMode,
  TunnelConfig,
  TunnelRuntimeStatus,
  UiThemeMode,
  VaultStatus,
  X11Status
} from '../../shared/types';
import { detectVendorFromSession, VENDOR_META } from '../utils/cli-detector';
import { MacroRecorder, replayMacroSteps } from '../utils/macro-engine';
import { parseQuickConnect } from '../utils/quick-connect';
import {
  applyAppThemeToDocument,
  DEFAULT_CUSTOM_ACCENT,
  findAppTheme,
  resolveUiThemePreset
} from '../utils/theme-catalog';

export type TerminalProtocol = 'local' | 'ssh' | 'scp' | 'mosh' | 'telnet' | 'rlogin' | 'rsh' | 'serial';

interface BaseTab {
  id: string;
  paneIndex: number;
  title: string;
}

export interface TerminalTab extends BaseTab {
  kind: 'terminal';
  protocol: TerminalProtocol;
  shellType?: LocalShellType;
  usesPty?: boolean;
  sessionId?: string;
  session?: SessionConfig;
  syntaxHighlight: boolean;
  syntaxProfile: SyntaxProfile;
  detectedVendor?: DetectedVendor;
  manualSyntaxOverride?: boolean;
  status: 'connecting' | 'connected' | 'closed' | 'error';
  errorMessage?: string;
}

export interface EditorTab extends BaseTab {
  kind: 'editor';
  source: 'local' | 'sftp' | 'ftp';
  connectionId: string;
  remotePath: string;
  content: string;
  savedContent: string;
  saving: boolean;
}

export interface VncTab extends BaseTab {
  kind: 'vnc';
  host: string;
  port: number;
  credentialId?: string;
}

export interface FtpTab extends BaseTab {
  kind: 'ftp';
  session: SessionConfig;
}

export interface WebTab extends BaseTab {
  kind: 'web';
  url: string;
}

export interface DiffTab extends BaseTab {
  kind: 'diff';
}

export interface ImageTab extends BaseTab {
  kind: 'image';
  initialDataUrl?: string;
  initialPath?: string;
  initialSize?: number;
}

export type WorkspaceTab = TerminalTab | EditorTab | VncTab | FtpTab | WebTab | DiffTab | ImageTab;

export type SidebarView = 'sessions' | 'sftp' | 'macros';

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'error';
  message: string;
}

interface AppState {
  folders: SessionFolder[];
  sessions: SessionConfig[];
  tunnels: TunnelConfig[];
  tunnelStatuses: Record<string, TunnelRuntimeStatus>;
  macros: MacroConfig[];
  credentials: CredentialMeta[];
  detectedShells: DetectedShell[];
  settings: AppSettings;
  customProfile: CustomProfileConfig;
  daemonStatuses: DaemonStatus[];
  vaultStatus: VaultStatus;
  x11Status: X11Status;

  tabs: WorkspaceTab[];
  activeTabByPane: Record<number, string | undefined>;
  layoutMode: LayoutMode;
  splitRatioX: number;
  splitRatioY: number;
  activePane: number;
  sidebarOpen: boolean;
  sidebarWidth: number;
  sidebarView: SidebarView;

  followTerminalCwd: boolean;
  terminalCwdSignal: { connectionId: string; path?: string; seq: number } | null;

  resolvedUiTheme: 'dark' | 'light';
  focusMode: boolean;

  multiExecEnabled: boolean;
  multiExecPanes: number[];
  isRecordingMacro: boolean;

  metricsByConnection: Record<string, RemoteMetrics>;
  metricsHistoryByConnection: Record<string, RemoteMetrics[]>;
  sftpTransfers: SftpTransferProgress[];

  sessionModalOpen: boolean;
  editingSession: SessionConfig | null;
  newSessionFolderId: string | null;
  newSessionProtocol: SessionProtocol | null;
  tunnelModalOpen: boolean;
  vaultModalOpen: boolean;
  quickSearchOpen: boolean;
  networkToolsModalOpen: boolean;
  daemonModalOpen: boolean;
  pluginModalOpen: boolean;
  customizerModalOpen: boolean;
  passwordPrompt: { session: SessionConfig; paneIndex: number; forcePrompt?: boolean } | null;

  toasts: ToastItem[];

  initialize: () => Promise<void>;
  refreshCollections: () => Promise<void>;
  refreshVault: () => Promise<void>;
  refreshTunnelStatuses: () => Promise<void>;
  refreshDaemonStatuses: () => Promise<void>;
  setDaemonStatus: (status: DaemonStatus) => void;
  applyCustomProfile: (profile: CustomProfileConfig) => void;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setResolvedUiTheme: (theme: 'dark' | 'light') => void;
  cycleUiTheme: () => Promise<void>;
  selectTheme: (themeId: string, target?: 'both' | 'ui' | 'terminal') => Promise<void>;
  setThemeLinkMode: (mode: ThemeLinkMode) => Promise<void>;
  toggleFocusMode: () => void;
  runAutoImport: (force?: boolean) => Promise<void>;
  refreshX11Status: () => Promise<void>;
  setLayoutMode: (mode: LayoutMode) => void;
  setSplitRatioX: (r: number) => void;
  setSplitRatioY: (r: number) => void;
  setActivePane: (paneIndex: number) => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (w: number) => void;
  setSidebarView: (view: SidebarView) => void;
  setFollowTerminalCwd: (follow: boolean) => void;
  notifyTerminalCwd: (connectionId: string, path?: string) => void;
  toggleMultiExec: () => void;
  toggleMultiExecPane: (paneIndex: number) => void;
  setMultiExecPanes: (panes: number[]) => void;
  broadcastMultiExecLine: (line: string) => void;
  openLocalShell: (shellType: LocalShellType, paneIndex?: number, title?: string, cwd?: string) => void;
  openQuickConnect: (spec: string) => Promise<void>;
  openConnectAsPrompt: (session: SessionConfig, paneIndex?: number) => void;
  openSession: (
    session: SessionConfig,
    paneIndex?: number,
    overridePassword?: string,
    overrideUsername?: string,
    overrideCredentialId?: string | null
  ) => Promise<void>;
  openSshSession: (
    session: SessionConfig,
    paneIndex?: number,
    overridePassword?: string,
    overrideUsername?: string,
    overrideCredentialId?: string | null
  ) => Promise<void>;
  openToolTab: (kind: 'diff' | 'image') => void;
  openLocalEditor: (filePath?: string) => Promise<void>;
  openRemoteImage: (connectionId: string, remotePath: string, fileName: string, source: 'sftp' | 'ftp') => Promise<void>;
  closePasswordPrompt: () => void;
  openRemoteEditor: (
    connectionId: string,
    remotePath: string,
    fileName: string,
    source?: 'sftp' | 'ftp'
  ) => Promise<void>;
  updateEditorContent: (tabId: string, content: string) => void;
  saveEditorTab: (tabId: string) => Promise<void>;
  saveRemoteEditor: (tabId: string) => Promise<void>;
  selectTab: (paneIndex: number, tabId: string) => void;
  closeTab: (tabId: string) => Promise<void>;
  moveTabToPane: (tabId: string, targetPane: number) => void;
  duplicateTab: (tabId: string) => Promise<void>;
  reconnectTab: (tabId: string) => Promise<void>;
  closeOtherTabs: (tabId: string) => Promise<void>;
  setTabSyntaxProfile: (tabId: string, profile: SyntaxProfile) => void;
  setTabDetectedVendor: (tabId: string, vendor: DetectedVendor) => void;
  toggleTabSyntaxHighlight: (tabId: string) => void;
  sendTerminalInput: (sourceTabId: string, data: string, allowMultiExec?: boolean) => void;

  startMacroRecording: () => void;
  stopMacroRecordingAndSave: (name: string) => Promise<void>;
  runMacro: (macro: MacroConfig) => Promise<void>;

  openSessionModal: (
    session?: SessionConfig | null,
    folderId?: string | null,
    initialProtocol?: SessionProtocol | null
  ) => void;
  closeSessionModal: () => void;
  setTunnelModalOpen: (open: boolean) => void;
  setVaultModalOpen: (open: boolean) => void;
  setQuickSearchOpen: (open: boolean) => void;
  setNetworkToolsModalOpen: (open: boolean) => void;
  setDaemonModalOpen: (open: boolean) => void;
  setPluginModalOpen: (open: boolean) => void;
  setCustomizerModalOpen: (open: boolean) => void;

  addToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;
  setSshStatus: (id: string, status: TerminalTab['status'], message?: string) => void;
  setMetrics: (metrics: RemoteMetrics) => void;
  upsertTransfer: (progress: SftpTransferProgress) => void;
  setTunnelStatus: (status: TunnelRuntimeStatus) => void;
}

const macroRecorder = new MacroRecorder();

function maxPanesForLayout(mode: LayoutMode): number {
  if (mode === 'single') return 1;
  if (mode === 'grid-4') return 4;
  return 2;
}

function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

const PASSWORD_PROTOCOLS = new Set(['ssh', 'scp', 'ftp']);

export const useAppStore = create<AppState>((set, get) => {
  const pushTab = (tab: WorkspaceTab, extra: Partial<AppState> = {}) =>
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabByPane: { ...s.activeTabByPane, [tab.paneIndex]: tab.id },
      activePane: tab.paneIndex,
      ...extra
    }));

  const openSession: AppState['openSession'] = async (
    rawSession,
    paneIndex,
    overridePassword,
    overrideUsername,
    overrideCredentialId
  ) => {
    const state = get();
    const targetPane = paneIndex ?? state.activePane;
    const session: SessionConfig = {
      ...rawSession,
      username: overrideUsername !== undefined ? overrideUsername : rawSession.username,
      credentialId:
        overrideCredentialId !== undefined ? overrideCredentialId || undefined : rawSession.credentialId
    };

    if (session.protocol === 'local') {
      get().openLocalShell(session.localShell || 'pwsh', targetPane, session.name, session.cwd);
      return;
    }

    if (session.protocol === 'rdp') {
      try {
        await window.termx.rdpLaunch(session);
        get().addToast('success', `RDP iniciado: ${session.host}`);
      } catch (err) {
        get().addToast('error', err instanceof Error ? err.message : 'Falha ao iniciar RDP');
      }
      return;
    }

    if (session.protocol === 'xdmcp') {
      const res = await window.termx.x11LaunchXdmcp(session.host || '', session.xdmcpMode || 'query', 1);
      if (res.started) {
        get().addToast('success', `XDMCP iniciado para ${session.host || 'broadcast'}`);
      } else {
        get().addToast('error', res.error || 'Falha ao iniciar XDMCP');
      }
      return;
    }

    if (session.protocol === 'web') {
      pushTab({
        id: uuidv4(),
        kind: 'web',
        paneIndex: targetPane,
        title: session.name,
        url: session.webUrl || 'about:blank'
      });
      return;
    }

    if (session.protocol === 'vnc') {
      pushTab({
        id: uuidv4(),
        kind: 'vnc',
        paneIndex: targetPane,
        title: session.name,
        host: session.host || '127.0.0.1',
        port: session.port || 5900,
        credentialId: session.credentialId || session.vncPasswordCredentialId
      });
      return;
    }

    if (session.protocol === 'mosh') {
      const id = uuidv4();
      const detectedVendor = detectVendorFromSession(session);
      const autoProfile =
        state.settings.autoDetectProfile !== false &&
        detectedVendor &&
        session.syntaxHighlight !== false &&
        (!session.syntaxProfile || session.syntaxProfile === 'universal')
          ? VENDOR_META[detectedVendor].syntaxProfile
          : session.syntaxProfile ?? state.settings.defaultSyntaxProfile;
      const tab: TerminalTab = {
        id,
        kind: 'terminal',
        paneIndex: targetPane,
        title: session.name,
        protocol: 'mosh',
        usesPty: true,
        sessionId: session.id,
        session,
        syntaxHighlight: session.syntaxHighlight,
        syntaxProfile: autoProfile,
        detectedVendor,
        status: 'connected'
      };
      pushTab(tab);
      try {
        await window.termx.spawnMosh(id, session, 100, 30);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        get().setSshStatus(id, 'error', msg);
        get().addToast('error', msg);
      }
      return;
    }

    if ((session.protocol === 'ssh' || session.protocol === 'scp') && session.sshBackend === 'openssh') {
      const id = uuidv4();
      const detectedVendor = detectVendorFromSession(session);
      const autoProfile =
        state.settings.autoDetectProfile !== false &&
        detectedVendor &&
        session.syntaxHighlight !== false &&
        (!session.syntaxProfile || session.syntaxProfile === 'universal')
          ? VENDOR_META[detectedVendor].syntaxProfile
          : session.syntaxProfile ?? state.settings.defaultSyntaxProfile;
      const tab: TerminalTab = {
        id,
        kind: 'terminal',
        paneIndex: targetPane,
        title: session.name,
        protocol: session.protocol,
        usesPty: true,
        sessionId: session.id,
        session,
        syntaxHighlight: session.syntaxHighlight,
        syntaxProfile: autoProfile,
        detectedVendor,
        status: 'connected'
      };
      pushTab(tab);
      await window.termx.spawnOpenSsh(id, session, 100, 30);
      return;
    }

    const needsPassword =
      PASSWORD_PROTOCOLS.has(session.protocol) &&
      (session.protocol === 'ftp' || session.authType === 'password' || !session.authType);
    if (needsPassword && overridePassword === undefined) {
      if (session.credentialId && state.vaultStatus.initialized && !state.vaultStatus.unlocked) {
        set({ vaultModalOpen: true });
        get().addToast('info', 'Desbloqueie o cofre para usar a senha salva');
        return;
      }
      if (!session.credentialId) {
        set({ passwordPrompt: { session, paneIndex: targetPane } });
        return;
      }
    }

    if (session.protocol === 'ftp') {
      const id = uuidv4();
      try {
        await window.termx.ftpConnect(id, session, overridePassword);
        pushTab({ id, kind: 'ftp', paneIndex: targetPane, title: session.name, session }, { passwordPrompt: null });
      } catch (err) {
        set({ passwordPrompt: null });
        get().addToast('error', `FTP (${session.name}): ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    const id = uuidv4();
    const protocol = session.protocol as TerminalProtocol;
    const isSshLike = protocol === 'ssh' || protocol === 'scp';
    const detectedVendor = detectVendorFromSession(session);
    const autoProfile =
      state.settings.autoDetectProfile !== false &&
      detectedVendor &&
      session.syntaxHighlight !== false &&
      (!session.syntaxProfile || session.syntaxProfile === 'universal')
        ? VENDOR_META[detectedVendor].syntaxProfile
        : session.syntaxProfile ?? state.settings.defaultSyntaxProfile;
    const tab: TerminalTab = {
      id,
      kind: 'terminal',
      paneIndex: targetPane,
      title: session.name,
      protocol,
      usesPty: false,
      sessionId: session.id,
      session,
      syntaxHighlight: session.syntaxHighlight,
      syntaxProfile: autoProfile,
      detectedVendor,
      status: 'connecting'
    };

    pushTab(tab, {
      passwordPrompt: null,
      ...(isSshLike && session.autoOpenSftp ? { sidebarOpen: true, sidebarView: 'sftp' as SidebarView } : {})
    });

    try {
      if (isSshLike) {
        await window.termx.connectSsh(id, session, 100, 30, overridePassword);
        await get().refreshTunnelStatuses();
      } else if (protocol === 'telnet' || protocol === 'rlogin' || protocol === 'rsh') {
        const defPort = protocol === 'telnet' ? 23 : protocol === 'rlogin' ? 513 : 514;
        await window.termx.connectTelnet(
          id,
          protocol,
          session.host || '127.0.0.1',
          session.port || defPort,
          session.username,
          session.remoteCommand
        );
      } else if (protocol === 'serial') {
        await window.termx.openSerial(id, {
          path: session.serialPort || 'COM1',
          baudRate: session.serialBaudRate || 115200,
          dataBits: session.serialDataBits,
          stopBits: session.serialStopBits,
          parity: session.serialParity,
          flowControl: session.serialFlowControl
        });
      }
      const curTab = get().tabs.find((t) => t.id === id);
      if (curTab && curTab.kind === 'terminal' && curTab.status === 'connecting') {
        get().setSshStatus(id, 'connected');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().setSshStatus(id, 'error', msg);
      get().addToast('error', `${protocol.toUpperCase()} (${session.name}): ${msg}`);
    }
  };

  return {
    folders: [],
    sessions: [],
    tunnels: [],
    tunnelStatuses: {},
    macros: [],
    credentials: [],
    detectedShells: [],
    settings: {
      fontSize: 13,
      fontFamily: '"CaskaydiaMono NF", "Cascadia Code", "JetBrains Mono", Consolas, monospace',
      scrollback: 10000,
      defaultSyntaxHighlight: true,
      defaultSyntaxProfile: 'universal',
      customSyntaxRules: [],
      disabledSyntaxCategories: [],
      autoDetectProfile: true,
      autoThemeByDevice: true,
      vendorThemes: {},
      autoLockMinutes: 30,
      uiTheme: 'dark',
      uiThemeId: 'termx-dark',
      themeLinkMode: 'unified',
      density: 'comfortable',
      terminalTheme: 'auto',
      cursorStyle: 'bar',
      cursorBlink: true,
      copyOnSelect: true,
      rightClickPaste: true
    },
    customProfile: {
      appTitle: 'TermX',
      accentColor: '#0ea5e9',
      disabledTools: []
    },
    daemonStatuses: [],
    vaultStatus: {
      initialized: false,
      unlocked: false,
      mode: 'uninitialized',
      dpapiAvailable: false,
      portableMode: false,
      dataDir: ''
    },
    x11Status: { available: false, running: false, display: 0 },

    tabs: [],
    activeTabByPane: { 0: undefined },
    layoutMode: 'single',
    splitRatioX: 0.5,
    splitRatioY: 0.5,
    activePane: 0,
    sidebarOpen: true,
    sidebarWidth: 292,
    sidebarView: 'sessions',

    followTerminalCwd: true,
    terminalCwdSignal: null,

    resolvedUiTheme: 'dark',
    focusMode: false,

    multiExecEnabled: false,
    multiExecPanes: [0, 1, 2, 3],
    isRecordingMacro: false,

    metricsByConnection: {},
    metricsHistoryByConnection: {},
    sftpTransfers: [],

    sessionModalOpen: false,
    editingSession: null,
    newSessionFolderId: null,
    newSessionProtocol: null,
    tunnelModalOpen: false,
    vaultModalOpen: false,
    quickSearchOpen: false,
    networkToolsModalOpen: false,
    daemonModalOpen: false,
    pluginModalOpen: false,
    customizerModalOpen: false,
    passwordPrompt: null,
    toasts: [],

    initialize: async () => {
      const [shells, vaultStatus, profile] = await Promise.all([
        window.termx.detectShells(),
        window.termx.vaultStatus(),
        window.termx.customizerGet()
      ]);
      set({ detectedShells: shells, vaultStatus });
      get().applyCustomProfile(profile);
      await get().refreshCollections();
      await get().refreshVault();
      await get().refreshTunnelStatuses();
      await get().refreshDaemonStatuses();
      await get().refreshX11Status();

      if (!get().settings.autoMigrationDone) {
        await get().runAutoImport(false);
      }
    },

    applyCustomProfile: (profile) => {
      set({ customProfile: profile });
      if (typeof document !== 'undefined') {
        document.title = profile.appTitle || 'TermX';
        const st = get();
        const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
        const preset = resolveUiThemePreset(st.settings.uiThemeId, st.settings.uiTheme, prefersLight);
        const accentOverride =
          profile.accentColor &&
          isValidHexColor(profile.accentColor) &&
          profile.accentColor.toLowerCase() !== DEFAULT_CUSTOM_ACCENT.toLowerCase()
            ? profile.accentColor
            : undefined;
        applyAppThemeToDocument(preset, st.settings.density, accentOverride);
      }
    },

    updateSettings: async (patch) => {
      const merged = { ...get().settings, ...patch };
      const prefersLight =
        typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
      const preset = resolveUiThemePreset(merged.uiThemeId, merged.uiTheme, prefersLight);
      const resolvedUiTheme = preset.mode;
      set({ settings: merged, resolvedUiTheme });
      if (typeof document !== 'undefined') {
        const customAccent = get().customProfile.accentColor;
        const accentOverride =
          customAccent &&
          isValidHexColor(customAccent) &&
          customAccent.toLowerCase() !== DEFAULT_CUSTOM_ACCENT.toLowerCase()
            ? customAccent
            : undefined;
        applyAppThemeToDocument(preset, merged.density, accentOverride);
      }
      try {
        const saved = await window.termx.saveSettings(patch);
        const nextPreset = resolveUiThemePreset(saved.uiThemeId ?? merged.uiThemeId, saved.uiTheme, prefersLight);
        set({ settings: { ...merged, ...saved }, resolvedUiTheme: nextPreset.mode });
      } catch (err) {
        get().addToast('error', err instanceof Error ? err.message : 'Erro ao salvar configurações');
      }
    },

    setResolvedUiTheme: (theme) => {
      set({ resolvedUiTheme: theme });
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.theme = theme;
      }
    },

    cycleUiTheme: async () => {
      const current = get().settings;
      const linkMode = current.themeLinkMode ?? 'unified';
      const next: UiThemeMode = current.uiTheme === 'dark' ? 'light' : current.uiTheme === 'light' ? 'system' : 'dark';
      if (linkMode === 'unified') {
        const nextId = next === 'light' ? 'termx-light' : 'termx-dark';
        await get().updateSettings({
          uiTheme: next,
          uiThemeId: nextId,
          terminalTheme: next === 'system' ? 'auto' : nextId
        });
      } else {
        await get().updateSettings({ uiTheme: next });
      }
    },

    selectTheme: async (themeId, target) => {
      const preset = findAppTheme(themeId);
      if (!preset) return;
      const linkMode = get().settings.themeLinkMode ?? 'unified';
      const effectiveTarget = target ?? (linkMode === 'unified' ? 'both' : 'ui');
      if (effectiveTarget === 'both') {
        await get().updateSettings({
          themeLinkMode: 'unified',
          uiThemeId: preset.id,
          uiTheme: preset.mode,
          terminalTheme: preset.id
        });
      } else if (effectiveTarget === 'ui') {
        await get().updateSettings({
          uiThemeId: preset.id,
          uiTheme: preset.mode
        });
      } else {
        await get().updateSettings({
          terminalTheme: preset.id
        });
      }
    },

    setThemeLinkMode: async (mode) => {
      const s = get().settings;
      const prefersLight =
        typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
      const activeUi = resolveUiThemePreset(s.uiThemeId, s.uiTheme, prefersLight);
      if (mode === 'unified') {
        await get().updateSettings({
          themeLinkMode: 'unified',
          uiThemeId: activeUi.id,
          uiTheme: activeUi.mode,
          terminalTheme: activeUi.id
        });
      } else {
        const nextTerm = s.terminalTheme === 'auto' ? activeUi.id : s.terminalTheme;
        await get().updateSettings({
          themeLinkMode: 'separate',
          uiThemeId: activeUi.id,
          terminalTheme: nextTerm
        });
      }
    },

    toggleFocusMode: () => {
      set((s) => ({ focusMode: !s.focusMode }));
    },

    refreshDaemonStatuses: async () => {
      set({ daemonStatuses: await window.termx.daemonListStatus() });
    },

    setDaemonStatus: (status) =>
      set((s) => ({
        daemonStatuses: s.daemonStatuses.some((d) => d.type === status.type)
          ? s.daemonStatuses.map((d) => (d.type === status.type ? status : d))
          : [...s.daemonStatuses, status]
      })),

    runAutoImport: async (force = true) => {
      try {
        const res = await window.termx.autoImportMoba();
        await get().refreshCollections();
        const total =
          res.importedSessions + res.importedFolders + res.importedTunnels + res.importedMacros;
        if (total > 0) {
          get().addToast(
            'success',
            `Importação automática: ${res.importedSessions} sessões, ${res.importedFolders} pastas, ${res.importedTunnels} túneis, ${res.importedMacros} macros`
          );
        } else if (force) {
          get().addToast('info', 'Nenhum item novo encontrado em MobaXterm, PuTTY ou ~/.ssh/config');
        }
      } catch (err) {
        if (force) {
          get().addToast('error', err instanceof Error ? err.message : 'Falha na importação automática');
        }
      }
    },

    refreshCollections: async () => {
      const data = await window.termx.loadAllCollections();
      const nextSettings: AppSettings = {
        ...get().settings,
        ...data.settings
      };
      const prefersLight =
        typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
      const preset = resolveUiThemePreset(nextSettings.uiThemeId, nextSettings.uiTheme, prefersLight);
      set({
        folders: data.folders,
        sessions: data.sessions,
        tunnels: data.tunnels,
        macros: data.macros,
        settings: nextSettings,
        resolvedUiTheme: preset.mode
      });
    },

    refreshVault: async () => {
      const vaultStatus = await window.termx.vaultStatus();
      const credentials = vaultStatus.unlocked ? await window.termx.vaultListCredentials() : [];
      set({ vaultStatus, credentials });
    },

    refreshTunnelStatuses: async () => {
      const list = await window.termx.tunnelStatusList();
      const map: Record<string, TunnelRuntimeStatus> = {};
      for (const st of list) map[st.id] = st;
      set({ tunnelStatuses: map });
    },

    refreshX11Status: async () => {
      set({ x11Status: await window.termx.x11Status() });
    },

    setLayoutMode: (mode) => {
      const maxPane = maxPanesForLayout(mode);
      set((state) => {
        const nextActivePane = Math.min(state.activePane, maxPane - 1);
        const updatedTabs = state.tabs.map((t) =>
          t.paneIndex >= maxPane ? { ...t, paneIndex: maxPane - 1 } : t
        );
        const nextActiveByPane: Record<number, string | undefined> = {};
        for (let p = 0; p < maxPane; p++) {
          const currentId = state.activeTabByPane[p];
          nextActiveByPane[p] =
            currentId && updatedTabs.some((t) => t.id === currentId && t.paneIndex === p)
              ? currentId
              : updatedTabs.find((t) => t.paneIndex === p)?.id;
        }
        return {
          layoutMode: mode,
          activePane: nextActivePane,
          tabs: updatedTabs,
          activeTabByPane: nextActiveByPane
        };
      });
    },

    setSplitRatioX: (r) => set({ splitRatioX: Math.max(0.2, Math.min(0.8, r)) }),
    setSplitRatioY: (r) => set({ splitRatioY: Math.max(0.2, Math.min(0.8, r)) }),
    setActivePane: (paneIndex) => set({ activePane: paneIndex }),
    setSidebarOpen: (open) => set({ sidebarOpen: open }),
    setSidebarWidth: (w) => set({ sidebarWidth: Math.max(252, Math.min(480, w)) }),
    setSidebarView: (view) => set({ sidebarView: view, sidebarOpen: true }),
    setFollowTerminalCwd: (follow) => set({ followTerminalCwd: follow }),
    notifyTerminalCwd: (connectionId, path) =>
      set((s) => ({
        terminalCwdSignal: { connectionId, path, seq: (s.terminalCwdSignal?.seq ?? 0) + 1 }
      })),
    toggleMultiExec: () => set((s) => ({ multiExecEnabled: !s.multiExecEnabled })),
    toggleMultiExecPane: (paneIndex) =>
      set((s) => ({
        multiExecPanes: s.multiExecPanes.includes(paneIndex)
          ? s.multiExecPanes.filter((p) => p !== paneIndex)
          : [...s.multiExecPanes, paneIndex]
      })),
    setMultiExecPanes: (panes) => set({ multiExecPanes: panes }),
    broadcastMultiExecLine: (line) => {
      const state = get();
      if (!line) return;
      const payload = line.endsWith('\r') ? line : `${line}\r`;
      if (macroRecorder.isRecording()) macroRecorder.recordInput(payload);
      let sent = 0;
      const sentIds = new Set<string>();
      for (const paneIdx of state.multiExecPanes) {
        const activeId = state.activeTabByPane[paneIdx];
        if (!activeId || sentIds.has(activeId)) continue;
        const tab = state.tabs.find((t): t is TerminalTab => t.id === activeId && t.kind === 'terminal');
        if (!tab || tab.status !== 'connected') continue;
        sentIds.add(tab.id);
        if (tab.usesPty || tab.protocol === 'local' || tab.protocol === 'mosh') {
          window.termx.writePty(tab.id, payload);
        } else if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
          window.termx.writeSsh(tab.id, payload);
        } else if (tab.protocol === 'telnet' || tab.protocol === 'rlogin' || tab.protocol === 'rsh') {
          window.termx.writeTelnet(tab.id, payload);
        } else if (tab.protocol === 'serial') {
          window.termx.writeSerial(tab.id, payload);
        }
        sent += 1;
      }
      if (sent === 0) {
        state.addToast('info', 'Nenhum terminal conectado nos painéis marcados');
      }
    },

    openLocalShell: (shellType, paneIndex, title, cwd) => {
      const state = get();
      const targetPane = paneIndex ?? state.activePane;
      const id = uuidv4();
      const shellLabel = state.detectedShells.find((s) => s.id === shellType)?.label || shellType;
      const detectedVendor: DetectedVendor = shellType === 'wsl' || shellType === 'bash' ? 'linux' : 'windows';
      pushTab({
        id,
        kind: 'terminal',
        paneIndex: targetPane,
        title: title || shellLabel,
        protocol: 'local',
        usesPty: true,
        shellType,
        syntaxHighlight: state.settings.defaultSyntaxHighlight,
        syntaxProfile: state.settings.defaultSyntaxHighlight ? state.settings.defaultSyntaxProfile : 'off',
        detectedVendor,
        status: 'connected'
      });
      void window.termx.spawnPty(id, shellType, cwd, 100, 30);
      const startup = state.customProfile.startupScript?.trim();
      if (startup) {
        setTimeout(() => window.termx.writePty(id, `${startup}\r`), 350);
      }
    },

    openQuickConnect: async (spec) => {
      const target = parseQuickConnect(spec);
      if (!target) {
        get().addToast('error', 'Endereço inválido. Ex.: ssh user@host:22, telnet://host, ftp://host, vnc://host, COM3:115200 ou wsl');
        return;
      }
      const now = Date.now();
      const title =
        target.protocol === 'local'
          ? target.localShell || 'Shell'
          : target.protocol === 'serial'
            ? `${target.serialPort} (${target.serialBaudRate})`
            : target.protocol === 'web'
              ? target.webUrl || 'Web'
              : `${target.username ? `${target.username}@` : ''}${target.host}`;

      await openSession({
        id: `quick-${now}`,
        name: title,
        folderId: null,
        protocol: target.protocol,
        localShell: target.localShell,
        host: target.host,
        port: target.port,
        username: target.username,
        authType: target.protocol === 'ssh' || target.protocol === 'scp' ? 'password' : undefined,
        ftpSecure: target.ftpSecure,
        serialPort: target.serialPort,
        serialBaudRate: target.serialBaudRate,
        webUrl: target.webUrl,
        syntaxHighlight: get().settings.defaultSyntaxHighlight,
        syntaxProfile: get().settings.defaultSyntaxProfile,
        autoOpenSftp: target.protocol === 'ssh' || target.protocol === 'scp',
        enableMonitor: target.protocol === 'ssh',
        createdAt: now,
        updatedAt: now
      });
    },

    openConnectAsPrompt: (session, paneIndex) =>
      set({
        passwordPrompt: {
          session,
          paneIndex: paneIndex ?? get().activePane,
          forcePrompt: true
        }
      }),

    openSession,
    openSshSession: openSession,

    openToolTab: (kind) => {
      pushTab({
        id: uuidv4(),
        kind,
        paneIndex: get().activePane,
        title: kind === 'diff' ? 'Comparador Diff' : 'Visualizador de Imagens'
      } as DiffTab | ImageTab);
    },

    openLocalEditor: async (filePath) => {
      const target = filePath ?? (await window.termx.toolsPickFile('Abrir arquivo no Editor'));
      if (target === null && filePath === undefined) {
        // User canceled picker — open blank scratch editor
        pushTab({
          id: uuidv4(),
          kind: 'editor',
          source: 'local',
          paneIndex: get().activePane,
          title: 'sem-titulo.txt',
          connectionId: 'local',
          remotePath: '',
          content: '',
          savedContent: '',
          saving: false
        });
        return;
      }
      if (!target) return;
      try {
        const content = await window.termx.toolsReadLocalText(target);
        const name = target.split(/[\\/]/).pop() || target;
        pushTab({
          id: uuidv4(),
          kind: 'editor',
          source: 'local',
          paneIndex: get().activePane,
          title: name,
          connectionId: 'local',
          remotePath: target,
          content,
          savedContent: content,
          saving: false
        });
      } catch (err) {
        get().addToast('error', err instanceof Error ? err.message : 'Erro ao abrir arquivo local');
      }
    },

    openRemoteImage: async (connectionId, remotePath, fileName, source) => {
      try {
        const res =
          source === 'ftp'
            ? await window.termx.ftpReadBinaryDataUrl(connectionId, remotePath)
            : await window.termx.sftpReadBinaryDataUrl(connectionId, remotePath);
        pushTab({
          id: uuidv4(),
          kind: 'image',
          paneIndex: get().activePane,
          title: fileName,
          initialDataUrl: res.dataUrl,
          initialPath: remotePath,
          initialSize: res.size
        });
      } catch (err) {
        get().addToast('error', err instanceof Error ? err.message : 'Erro ao carregar imagem remota');
      }
    },

    closePasswordPrompt: () => set({ passwordPrompt: null }),

    openRemoteEditor: async (connectionId, remotePath, fileName, source = 'sftp') => {
      const existing = get().tabs.find(
        (t): t is EditorTab => t.kind === 'editor' && t.connectionId === connectionId && t.remotePath === remotePath
      );
      if (existing) {
        get().selectTab(existing.paneIndex, existing.id);
        return;
      }
      try {
        const content =
          source === 'ftp'
            ? await window.termx.ftpReadText(connectionId, remotePath)
            : await window.termx.sftpReadText(connectionId, remotePath);
        pushTab({
          id: uuidv4(),
          kind: 'editor',
          source,
          paneIndex: get().activePane,
          title: fileName,
          connectionId,
          remotePath,
          content,
          savedContent: content,
          saving: false
        });
      } catch (err) {
        get().addToast('error', err instanceof Error ? err.message : 'Erro ao abrir arquivo remoto');
      }
    },

    updateEditorContent: (tabId, content) =>
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === tabId && t.kind === 'editor' ? { ...t, content } : t))
      })),

    saveEditorTab: async (tabId) => {
      const tab = get().tabs.find((t): t is EditorTab => t.id === tabId && t.kind === 'editor');
      if (!tab) return;
      const patch = (p: Partial<EditorTab>) =>
        set((s) => ({
          tabs: s.tabs.map((t) => (t.id === tabId && t.kind === 'editor' ? { ...t, ...p } : t))
        }));
      patch({ saving: true });
      try {
        if (tab.source === 'local') {
          if (!tab.remotePath) {
            const savedPath = await window.termx.toolsSaveTextDialog(tab.content, tab.title, 'Salvar arquivo');
            if (!savedPath) {
              patch({ saving: false });
              return;
            }
            const fileName = savedPath.split(/[\\/]/).pop() || tab.title;
            patch({ saving: false, savedContent: tab.content, remotePath: savedPath, title: fileName });
            get().addToast('success', `Salvo: ${fileName}`);
            return;
          }
          await window.termx.toolsWriteLocalText(tab.remotePath, tab.content);
        } else if (tab.source === 'ftp') {
          await window.termx.ftpWriteText(tab.connectionId, tab.remotePath, tab.content);
        } else {
          await window.termx.sftpWriteText(tab.connectionId, tab.remotePath, tab.content);
        }
        patch({ saving: false, savedContent: tab.content });
        get().addToast('success', `Salvo: ${tab.title}`);
      } catch (err) {
        patch({ saving: false });
        get().addToast('error', err instanceof Error ? err.message : 'Erro ao salvar arquivo');
      }
    },

    saveRemoteEditor: async (tabId) => get().saveEditorTab(tabId),

    selectTab: (paneIndex, tabId) =>
      set((s) => ({
        activePane: paneIndex,
        activeTabByPane: { ...s.activeTabByPane, [paneIndex]: tabId }
      })),

    closeTab: async (tabId) => {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (!tab) return;

      if (tab.kind === 'terminal') {
        if (tab.usesPty || tab.protocol === 'local' || tab.protocol === 'mosh') {
          await window.termx.killPty(tab.id);
        } else if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
          await window.termx.disconnectSsh(tab.id);
          await get().refreshTunnelStatuses();
        } else if (tab.protocol === 'telnet' || tab.protocol === 'rlogin' || tab.protocol === 'rsh') {
          await window.termx.disconnectTelnet(tab.id);
        } else if (tab.protocol === 'serial') {
          await window.termx.closeSerial(tab.id);
        }
      } else if (tab.kind === 'ftp') {
        await window.termx.ftpDisconnect(tab.id);
      } else if (tab.kind === 'vnc') {
        await window.termx.vncStopProxy(tab.id);
      }

      set((s) => {
        const remaining = s.tabs.filter((t) => t.id !== tabId);
        const nextActiveByPane = { ...s.activeTabByPane };
        if (nextActiveByPane[tab.paneIndex] === tabId) {
          const fallback = remaining.filter((t) => t.paneIndex === tab.paneIndex);
          nextActiveByPane[tab.paneIndex] = fallback[fallback.length - 1]?.id;
        }
        const nextMetrics = { ...s.metricsByConnection };
        const nextHistory = { ...s.metricsHistoryByConnection };
        delete nextMetrics[tabId];
        delete nextHistory[tabId];
        return {
          tabs: remaining,
          activeTabByPane: nextActiveByPane,
          metricsByConnection: nextMetrics,
          metricsHistoryByConnection: nextHistory
        };
      });
    },

    moveTabToPane: (tabId, targetPane) => {
      set((s) => {
        const tab = s.tabs.find((t) => t.id === tabId);
        if (!tab || tab.paneIndex === targetPane) return s;
        const maxPane = maxPanesForLayout(s.layoutMode);
        const safeTarget = Math.max(0, Math.min(maxPane - 1, targetPane));
        const nextTabs = s.tabs.map((t) => (t.id === tabId ? { ...t, paneIndex: safeTarget } : t));
        const nextActive = { ...s.activeTabByPane, [safeTarget]: tabId };
        if (nextActive[tab.paneIndex] === tabId) {
          const fallback = nextTabs.filter((t) => t.paneIndex === tab.paneIndex);
          nextActive[tab.paneIndex] = fallback[fallback.length - 1]?.id;
        }
        return { tabs: nextTabs, activeTabByPane: nextActive, activePane: safeTarget };
      });
    },

    duplicateTab: async (tabId) => {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (!tab) return;
      if (tab.kind === 'terminal') {
        if (tab.session) {
          await get().openSession(tab.session, tab.paneIndex);
        } else if (tab.protocol === 'local' && tab.shellType) {
          get().openLocalShell(tab.shellType, tab.paneIndex, tab.title);
        }
      } else if (tab.kind === 'web') {
        pushTab({ id: uuidv4(), kind: 'web', paneIndex: tab.paneIndex, title: tab.title, url: tab.url });
      } else if (tab.kind === 'diff') {
        get().openToolTab('diff');
      } else if (tab.kind === 'image') {
        pushTab({
          id: uuidv4(),
          kind: 'image',
          paneIndex: tab.paneIndex,
          title: tab.title,
          initialDataUrl: tab.initialDataUrl,
          initialPath: tab.initialPath,
          initialSize: tab.initialSize
        });
      }
    },

    reconnectTab: async (tabId) => {
      const tab = get().tabs.find((t): t is TerminalTab => t.id === tabId && t.kind === 'terminal');
      if (!tab) return;
      const { paneIndex, session, protocol, shellType, title } = tab;
      await get().closeTab(tabId);
      if (session) {
        await get().openSession(session, paneIndex);
      } else if (protocol === 'local' && shellType) {
        get().openLocalShell(shellType, paneIndex, title);
      }
    },

    closeOtherTabs: async (tabId) => {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (!tab) return;
      const others = get().tabs.filter((t) => t.paneIndex === tab.paneIndex && t.id !== tabId);
      for (const other of others) {
        await get().closeTab(other.id);
      }
    },

    setTabSyntaxProfile: (tabId, profile) =>
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId && t.kind === 'terminal'
            ? { ...t, syntaxProfile: profile, syntaxHighlight: profile !== 'off', manualSyntaxOverride: true }
            : t
        )
      })),

    setTabDetectedVendor: (tabId, vendor) =>
      set((s) => ({
        tabs: s.tabs.map((t) => {
          if (t.id !== tabId || t.kind !== 'terminal') return t;
          const shouldUpdateProfile =
            s.settings.autoDetectProfile !== false && !t.manualSyntaxOverride && t.syntaxProfile !== 'off';
          return {
            ...t,
            detectedVendor: vendor,
            ...(shouldUpdateProfile
              ? {
                  syntaxProfile: VENDOR_META[vendor].syntaxProfile,
                  syntaxHighlight: VENDOR_META[vendor].syntaxProfile !== 'off'
                }
              : {})
          };
        })
      })),

    toggleTabSyntaxHighlight: (tabId) =>
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId && t.kind === 'terminal'
            ? {
                ...t,
                syntaxHighlight: !t.syntaxHighlight,
                syntaxProfile: t.syntaxHighlight ? 'off' : s.settings.defaultSyntaxProfile || 'universal'
              }
            : t
        )
      })),

    sendTerminalInput: (sourceTabId, data, allowMultiExec = true) => {
      const state = get();
      if (macroRecorder.isRecording()) macroRecorder.recordInput(data);

      const writeToTab = (tab: TerminalTab) => {
        if (tab.status !== 'connected') return;
        if (tab.usesPty || tab.protocol === 'local' || tab.protocol === 'mosh') {
          window.termx.writePty(tab.id, data);
        } else if (tab.protocol === 'ssh' || tab.protocol === 'scp') {
          window.termx.writeSsh(tab.id, data);
        } else if (tab.protocol === 'telnet' || tab.protocol === 'rlogin' || tab.protocol === 'rsh') {
          window.termx.writeTelnet(tab.id, data);
        } else if (tab.protocol === 'serial') {
          window.termx.writeSerial(tab.id, data);
        }
      };

      const sourceTab = state.tabs.find((t): t is TerminalTab => t.id === sourceTabId && t.kind === 'terminal');
      if (!sourceTab) return;

      if (!allowMultiExec || !state.multiExecEnabled) {
        writeToTab(sourceTab);
        return;
      }

      const sentIds = new Set<string>();
      for (const paneIdx of state.multiExecPanes) {
        const activeId = state.activeTabByPane[paneIdx];
        if (!activeId || sentIds.has(activeId)) continue;
        const targetTab = state.tabs.find((t): t is TerminalTab => t.id === activeId && t.kind === 'terminal');
        if (targetTab) {
          sentIds.add(targetTab.id);
          writeToTab(targetTab);
        }
      }
      if (!sentIds.has(sourceTab.id)) writeToTab(sourceTab);
    },

    startMacroRecording: () => {
      macroRecorder.start();
      set({ isRecordingMacro: true });
      get().addToast('info', 'Gravação iniciada');
    },

    stopMacroRecordingAndSave: async (name) => {
      const steps: MacroStep[] = macroRecorder.stop();
      set({ isRecordingMacro: false });
      if (steps.length === 0) {
        get().addToast('info', 'Nenhuma entrada gravada');
        return;
      }
      await window.termx.saveMacro({ name: name.trim() || 'Nova Macro', steps });
      await get().refreshCollections();
      get().addToast('success', `Macro "${name}" salva`);
    },

    runMacro: async (macro) => {
      const state = get();
      const activeTabId = state.activeTabByPane[state.activePane];
      const activeTab = state.tabs.find((t): t is TerminalTab => t.id === activeTabId && t.kind === 'terminal');
      if (!activeTab) {
        get().addToast('error', 'Selecione um terminal ativo para executar a macro');
        return;
      }
      await replayMacroSteps(macro.steps, (chunk) => get().sendTerminalInput(activeTab.id, chunk, true));
    },

    openSessionModal: (session = null, folderId = null, initialProtocol = null) =>
      set({
        sessionModalOpen: true,
        editingSession: session,
        newSessionFolderId: folderId,
        newSessionProtocol: initialProtocol
      }),
    closeSessionModal: () =>
      set({
        sessionModalOpen: false,
        editingSession: null,
        newSessionFolderId: null,
        newSessionProtocol: null
      }),
    setTunnelModalOpen: (open) => set({ tunnelModalOpen: open }),
    setVaultModalOpen: (open) => set({ vaultModalOpen: open }),
    setQuickSearchOpen: (open) => set({ quickSearchOpen: open }),
    setNetworkToolsModalOpen: (open) => set({ networkToolsModalOpen: open }),
    setDaemonModalOpen: (open) => set({ daemonModalOpen: open }),
    setPluginModalOpen: (open) => set({ pluginModalOpen: open }),
    setCustomizerModalOpen: (open) => set({ customizerModalOpen: open }),

    addToast: (kind, message) => {
      const id = uuidv4();
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }));
      setTimeout(() => get().dismissToast(id), 4000);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    setSshStatus: (id, status, message) =>
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === id && t.kind === 'terminal' ? { ...t, status, errorMessage: message } : t))
      })),

    setMetrics: (metrics) =>
      set((s) => {
        const prev = s.metricsHistoryByConnection[metrics.connectionId] ?? [];
        const nextHist = [...prev, metrics].slice(-24);
        return {
          metricsByConnection: { ...s.metricsByConnection, [metrics.connectionId]: metrics },
          metricsHistoryByConnection: { ...s.metricsHistoryByConnection, [metrics.connectionId]: nextHist }
        };
      }),

    upsertTransfer: (progress) =>
      set((s) => {
        const idx = s.sftpTransfers.findIndex((p) => p.transferId === progress.transferId);
        if (idx >= 0) {
          const next = [...s.sftpTransfers];
          next[idx] = progress;
          return { sftpTransfers: next.slice(-6) };
        }
        return { sftpTransfers: [...s.sftpTransfers.slice(-5), progress] };
      }),

    setTunnelStatus: (status) => set((s) => ({ tunnelStatuses: { ...s.tunnelStatuses, [status.id]: status } }))
  };
});
