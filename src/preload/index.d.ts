import type {
  AppSettings,
  CatalogPackage,
  CredentialMeta,
  CronJobConfig,
  CustomProfileConfig,
  DaemonConfig,
  DaemonStatus,
  DaemonType,
  DetectedShell,
  DiffFolderEntry,
  FtpEntry,
  ImportSummary,
  KnownHostEntry,
  LanHostResult,
  LocalPortEntry,
  LocalShellType,
  MacroConfig,
  PluginInfo,
  RemoteMetrics,
  ScanResult,
  SerialPortInfo,
  SessionConfig,
  SessionFolder,
  SftpEntry,
  SftpTransferProgress,
  SshKeyInfo,
  TunnelConfig,
  TunnelRuntimeStatus,
  VaultStatus,
  VncProxyInfo,
  WolHost,
  X11Status,
  XdmcpMode
} from '../shared/types';
import type { SerialOpenOptions } from '../main/services/serial-manager';
import type { LegacyTerminalProtocol } from '../main/services/telnet-manager';

export interface TermxApi {
  detectShells: () => Promise<DetectedShell[]>;
  spawnPty: (id: string, shellType: LocalShellType, cwd?: string, cols?: number, rows?: number) => Promise<void>;
  spawnMosh: (id: string, session: SessionConfig, cols?: number, rows?: number) => Promise<void>;
  spawnOpenSsh: (id: string, session: SessionConfig, cols?: number, rows?: number) => Promise<void>;
  writePty: (id: string, data: string) => void;
  resizePty: (id: string, cols: number, rows: number) => void;
  killPty: (id: string) => Promise<void>;
  onPtyData: (cb: (payload: { id: string; data: string }) => void) => () => void;
  onPtyExit: (cb: (payload: { id: string; exitCode: number; signal?: number }) => void) => () => void;

  connectSsh: (
    connectionId: string,
    session: SessionConfig,
    cols?: number,
    rows?: number,
    password?: string
  ) => Promise<void>;
  writeSsh: (id: string, data: string) => void;
  resizeSsh: (id: string, cols: number, rows: number) => void;
  disconnectSsh: (connectionId: string) => Promise<void>;
  onSshData: (cb: (payload: { id: string; data: string }) => void) => () => void;
  onSshExit: (cb: (payload: { id: string }) => void) => () => void;
  onSshStatus: (cb: (payload: { id: string; status: string; message?: string }) => void) => () => void;

  connectTelnet: (
    id: string,
    protocol: LegacyTerminalProtocol,
    host: string,
    port: number,
    username?: string,
    remoteCommand?: string
  ) => Promise<void>;
  writeTelnet: (id: string, data: string) => void;
  resizeTelnet: (id: string, cols: number, rows: number) => void;
  disconnectTelnet: (id: string) => Promise<void>;
  onTelnetData: (cb: (payload: { id: string; data: string }) => void) => () => void;
  onTelnetExit: (cb: (payload: { id: string }) => void) => () => void;

  listSerialPorts: () => Promise<SerialPortInfo[]>;
  openSerial: (id: string, opts: SerialOpenOptions) => Promise<void>;
  writeSerial: (id: string, data: string) => void;
  closeSerial: (id: string) => Promise<void>;
  onSerialData: (cb: (payload: { id: string; data: string }) => void) => () => void;
  onSerialExit: (cb: (payload: { id: string }) => void) => () => void;

  ftpConnect: (connectionId: string, session: SessionConfig, password?: string) => Promise<void>;
  ftpDisconnect: (connectionId: string) => Promise<void>;
  ftpList: (connectionId: string, remotePath: string) => Promise<{ path: string; entries: FtpEntry[] }>;
  ftpMkdir: (connectionId: string, remotePath: string) => Promise<void>;
  ftpCreateFile: (connectionId: string, remotePath: string) => Promise<void>;
  ftpRename: (connectionId: string, oldPath: string, newPath: string) => Promise<void>;
  ftpRemove: (connectionId: string, remotePath: string, isDir: boolean) => Promise<void>;
  ftpReadText: (connectionId: string, remotePath: string) => Promise<string>;
  ftpWriteText: (connectionId: string, remotePath: string, content: string) => Promise<void>;
  ftpReadBinaryDataUrl: (
    connectionId: string,
    remotePath: string
  ) => Promise<{ dataUrl: string; size: number; ext: string }>;
  ftpUpload: (connectionId: string, localPath: string, remotePath: string) => Promise<void>;
  ftpPickAndUpload: (connectionId: string, remoteDir: string) => Promise<{ uploaded: number }>;
  ftpPickAndDownload: (
    connectionId: string,
    remotePath: string,
    fileName: string
  ) => Promise<{ saved: boolean; localPath?: string }>;

  vncStartProxy: (connectionId: string, host: string, port: number) => Promise<VncProxyInfo>;
  vncStopProxy: (connectionId: string) => Promise<void>;
  vncGetCredential: (credentialId: string) => Promise<string | null>;
  rdpLaunch: (session: SessionConfig) => Promise<string>;
  x11LaunchXdmcp: (
    host: string,
    mode?: XdmcpMode,
    display?: number
  ) => Promise<{ started: boolean; error?: string }>;

  sftpList: (connectionId: string, remotePath: string) => Promise<{ path: string; entries: SftpEntry[] }>;
  sftpMkdir: (connectionId: string, remotePath: string) => Promise<void>;
  sftpCreateFile: (connectionId: string, remotePath: string) => Promise<void>;
  sftpChmod: (connectionId: string, remotePath: string, modeOctal: string) => Promise<void>;
  sftpRename: (connectionId: string, oldPath: string, newPath: string, overwrite?: boolean) => Promise<void>;
  sftpRemove: (connectionId: string, remotePath: string, isDir: boolean) => Promise<void>;
  sftpUpload: (connectionId: string, localPath: string, remotePath: string) => Promise<void>;
  sftpDownload: (connectionId: string, remotePath: string, localPath: string) => Promise<void>;
  sftpReadText: (connectionId: string, remotePath: string) => Promise<string>;
  sftpWriteText: (connectionId: string, remotePath: string, content: string) => Promise<void>;
  sftpReadBinaryDataUrl: (
    connectionId: string,
    remotePath: string
  ) => Promise<{ dataUrl: string; size: number; ext: string }>;
  sftpGetCwd: (connectionId: string) => Promise<string>;
  sftpPickAndUpload: (connectionId: string, remoteDir: string) => Promise<{ uploaded: number }>;
  sftpPickAndDownload: (
    connectionId: string,
    remotePath: string,
    fileName: string
  ) => Promise<{ saved: boolean; localPath?: string }>;
  onSftpProgress: (cb: (payload: SftpTransferProgress) => void) => () => void;
  getPathForFile: (file: File) => string;

  tunnelList: () => Promise<TunnelConfig[]>;
  tunnelSave: (input: Omit<TunnelConfig, 'id' | 'createdAt'> & { id?: string }) => Promise<TunnelConfig>;
  tunnelDelete: (id: string) => Promise<void>;
  tunnelStart: (tunnelId: string, connectionId: string) => Promise<TunnelRuntimeStatus>;
  tunnelStop: (tunnelId: string) => Promise<TunnelRuntimeStatus>;
  tunnelStatusList: () => Promise<TunnelRuntimeStatus[]>;
  onTunnelStatus: (cb: (payload: TunnelRuntimeStatus) => void) => () => void;

  monitorStart: (connectionId: string) => Promise<void>;
  monitorStop: (connectionId: string) => Promise<void>;
  onMonitorMetrics: (cb: (payload: RemoteMetrics) => void) => () => void;

  vaultStatus: () => Promise<VaultStatus>;
  vaultSetup: (pw: string) => Promise<VaultStatus>;
  vaultUnlock: (pw: string) => Promise<VaultStatus>;
  vaultLock: () => Promise<VaultStatus>;
  vaultChangePassword: (oldPw: string, newPw: string) => Promise<VaultStatus>;
  vaultDisableMaster: (currentPw: string) => Promise<VaultStatus>;
  vaultListCredentials: () => Promise<CredentialMeta[]>;
  vaultSaveCredential: (
    id: string | undefined,
    label: string,
    username: string,
    secret: string,
    role?: import('../shared/types').CredentialRole,
    notes?: string
  ) => Promise<CredentialMeta>;
  vaultDeleteCredential: (id: string) => Promise<void>;

  loadAllCollections: () => Promise<{
    folders: SessionFolder[];
    sessions: SessionConfig[];
    tunnels: TunnelConfig[];
    macros: MacroConfig[];
    settings: AppSettings;
  }>;
  saveFolder: (folder: Omit<SessionFolder, 'id' | 'createdAt'> & { id?: string }) => Promise<SessionFolder>;
  deleteFolder: (id: string) => Promise<void>;
  saveSession: (
    session: Omit<SessionConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<SessionConfig>;
  deleteSession: (id: string) => Promise<void>;
  saveMacro: (macro: Omit<MacroConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<MacroConfig>;
  deleteMacro: (id: string) => Promise<void>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>;
  exportSessions: () => Promise<{ exported: boolean; filePath?: string }>;
  importSessionsDialog: () => Promise<{ importedSessions: number; importedFolders: number }>;
  autoImportMoba: () => Promise<ImportSummary>;

  keysList: () => Promise<SshKeyInfo[]>;
  keysGenerate: (name: string, type: 'ed25519' | 'rsa', passphrase?: string) => Promise<SshKeyInfo>;
  keysImportPpk: () => Promise<SshKeyInfo | null>;
  keysPickFile: () => Promise<string | null>;
  knownHostsList: () => Promise<KnownHostEntry[]>;
  knownHostsRemove: (host: string) => Promise<void>;

  toolsPickFile: (title?: string) => Promise<string | null>;
  toolsPickDir: (title?: string) => Promise<string | null>;
  toolsReadLocalText: (filePath: string) => Promise<string>;
  toolsWriteLocalText: (filePath: string, content: string) => Promise<void>;
  toolsSaveTextDialog: (content: string, defaultName?: string, title?: string) => Promise<string | null>;
  toolsCompareFolders: (dirA: string, dirB: string) => Promise<DiffFolderEntry[]>;
  toolsReadImage: (filePath: string) => Promise<{ dataUrl: string; size: number; ext: string }>;
  toolsWol: (mac: string, broadcastIp?: string, port?: number) => Promise<void>;
  toolsWolList: () => Promise<WolHost[]>;
  toolsWolSave: (input: Omit<WolHost, 'id'> & { id?: string }) => Promise<WolHost>;
  toolsWolDelete: (id: string) => Promise<void>;
  toolsLocalPorts: () => Promise<LocalPortEntry[]>;
  toolsKillPid: (pid: number) => Promise<void>;
  toolsScanPorts: (host: string, ports: number[], timeoutMs?: number) => Promise<ScanResult[]>;
  toolsScanLan: (spec: string) => Promise<LanHostResult[]>;
  toolsPing: (host: string) => Promise<string>;
  toolsTraceroute: (host: string) => Promise<string>;
  toolsCaptureDetect: () => Promise<{ tool: string; path: string } | null>;
  toolsCaptureRun: (iface?: string) => Promise<string>;

  daemonListStatus: () => Promise<DaemonStatus[]>;
  daemonStart: (config: DaemonConfig) => Promise<DaemonStatus>;
  daemonStop: (type: DaemonType) => Promise<DaemonStatus>;
  onDaemonStatus: (cb: (status: DaemonStatus) => void) => () => void;
  cronList: () => Promise<CronJobConfig[]>;
  cronSave: (job: Omit<CronJobConfig, 'id'> & { id?: string }) => Promise<CronJobConfig>;
  cronDelete: (id: string) => Promise<void>;

  pluginList: () => Promise<{
    plugins: PluginInfo[];
    unixEnabled: boolean;
    binDir: string;
    binCommands: string[];
  }>;
  pluginInstallDialog: () => Promise<PluginInfo | null>;
  pluginDelete: (id: string) => Promise<void>;
  pluginToggleUnix: (enabled: boolean) => Promise<boolean>;
  tpkgCatalog: () => Promise<CatalogPackage[]>;
  tpkgInstall: (wingetId: string) => Promise<{ ok: boolean; output: string }>;

  x11Status: () => Promise<X11Status>;
  x11Start: (display?: number) => Promise<X11Status>;
  x11Stop: () => Promise<X11Status>;
  customizerGet: () => Promise<CustomProfileConfig>;
  customizerSave: (next: Partial<CustomProfileConfig>) => Promise<CustomProfileConfig>;
  customizerExportPortable: () => Promise<{ targetDir: string; filesCopied: number } | null>;

  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
}

declare global {
  interface Window {
    termx: TermxApi;
  }
}

export {};
