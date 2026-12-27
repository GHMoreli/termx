export type LocalShellType = 'pwsh' | 'powershell' | 'cmd' | 'wsl' | 'bash';

export type SessionProtocol =
  | 'local'
  | 'ssh'
  | 'telnet'
  | 'rlogin'
  | 'rsh'
  | 'mosh'
  | 'rdp'
  | 'vnc'
  | 'xdmcp'
  | 'ftp'
  | 'scp'
  | 'serial'
  | 'web';

export type SshAuthType = 'password' | 'key' | 'agent';

export type SshBackend = 'builtin' | 'openssh';

export type SyntaxProfile = 'universal' | 'network' | 'mikrotik' | 'syslog' | 'unix' | 'off';

export type DetectedVendor =
  | 'huawei'
  | 'mikrotik'
  | 'datacom'
  | 'olt'
  | 'cisco'
  | 'juniper'
  | 'linux'
  | 'windows';

export type SyntaxCategoryId =
  | 'critical'
  | 'success'
  | 'warning'
  | 'interface'
  | 'address'
  | 'hardware'
  | 'muted';

export interface CustomSyntaxRule {
  id: string;
  term: string;
  category: SyntaxCategoryId;
  isRegex?: boolean;
  enabled: boolean;
}

export type LayoutMode = 'single' | 'split-v' | 'split-h' | 'grid-4';

export type UiThemeMode = 'dark' | 'light' | 'system';

export type UiDensity = 'comfortable' | 'compact';

export type ThemeLinkMode = 'unified' | 'separate';

export type TerminalThemeId = string;

export type CursorStyle = 'bar' | 'block' | 'underline';

export type TunnelType = 'local' | 'remote' | 'dynamic';

export type XdmcpMode = 'query' | 'broadcast' | 'indirect';

export type CredentialRole = 'root' | 'admin' | 'user' | 'readonly' | 'service';

export type SessionEnvironment = 'prod' | 'staging' | 'dev' | 'lab';

export type DeviceType = 'vm' | 'server' | 'olt' | 'switch' | 'router' | 'firewall' | 'radio' | 'other';

export interface SessionFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

export interface SessionConfig {
  id: string;
  name: string;
  folderId: string | null;
  protocol: SessionProtocol;
  // Local shell fields
  localShell?: LocalShellType;
  cwd?: string;
  // Remote network fields
  host?: string;
  port?: number;
  username?: string;
  authType?: SshAuthType;
  sshBackend?: SshBackend;
  credentialId?: string;
  privateKeyPath?: string;
  passphraseCredentialId?: string;
  jumpHostId?: string | null;
  keepAliveSec?: number;
  x11Forwarding?: boolean;
  // RSH / XDMCP
  remoteCommand?: string;
  xdmcpMode?: XdmcpMode;
  // FTP
  ftpSecure?: boolean;
  // VNC
  vncPasswordCredentialId?: string;
  // RDP
  rdpWidth?: number;
  rdpHeight?: number;
  rdpFullscreen?: boolean;
  // Serial (COM/UART)
  serialPort?: string;
  serialBaudRate?: number;
  serialDataBits?: 5 | 6 | 7 | 8;
  serialStopBits?: 1 | 2;
  serialParity?: 'none' | 'even' | 'odd';
  serialFlowControl?: 'none' | 'xonxoff' | 'rtscts';
  serialLineEnding?: 'cr' | 'lf' | 'crlf';
  serialLocalEcho?: boolean;
  // Web browser tab
  webUrl?: string;
  // Terminal options
  syntaxHighlight: boolean;
  syntaxProfile?: SyntaxProfile;
  autoOpenSftp: boolean;
  enableMonitor: boolean;
  colorTag?: string;
  deviceType?: DeviceType;
  environment?: SessionEnvironment;
  notes?: string;
  lastConnectedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface CredentialMeta {
  id: string;
  label: string;
  username: string;
  role?: CredentialRole;
  notes?: string;
  updatedAt: number;
}

export interface TunnelConfig {
  id: string;
  name: string;
  sessionId: string;
  type: TunnelType;
  bindHost: string;
  bindPort: number;
  destHost: string;
  destPort: number;
  autoStart: boolean;
  createdAt: number;
}

export interface TunnelRuntimeStatus {
  id: string;
  running: boolean;
  activeConnections: number;
  bytesIn: number;
  bytesOut: number;
  error?: string;
}

export interface MacroStep {
  type: 'input' | 'delay';
  data?: string;
  ms?: number;
}

export interface MacroConfig {
  id: string;
  name: string;
  description?: string;
  steps: MacroStep[];
  createdAt: number;
  updatedAt: number;
}

export interface SftpEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtime: number;
  permissions: string;
  owner?: string;
}

export interface FtpEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtime: number;
  permissions: string;
}

export interface SftpTransferProgress {
  transferId: string;
  connectionId: string;
  direction: 'upload' | 'download';
  fileName: string;
  remotePath: string;
  localPath: string;
  transferred: number;
  total: number;
  done: boolean;
  error?: string;
}

export interface RemoteMetrics {
  connectionId: string;
  hostname: string;
  cpuPercent: number;
  memUsedMb: number;
  memTotalMb: number;
  diskPercent: number;
  netRxKbps: number;
  netTxKbps: number;
  uptime: string;
  timestamp: number;
}

export interface DetectedShell {
  id: LocalShellType;
  label: string;
  executable: string;
  available: boolean;
}

export interface SerialPortInfo {
  path: string;
  manufacturer?: string;
  friendlyName?: string;
}

export interface VncProxyInfo {
  connectionId: string;
  wsUrl: string;
  host: string;
  port: number;
}

export type VaultProtectionMode = 'dpapi' | 'master' | 'uninitialized';

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  mode: VaultProtectionMode;
  dpapiAvailable: boolean;
  portableMode: boolean;
  dataDir: string;
}

export interface AppSettings {
  fontSize: number;
  fontFamily: string;
  scrollback: number;
  defaultSyntaxHighlight: boolean;
  defaultSyntaxProfile: SyntaxProfile;
  syntaxUniversalMigrated?: boolean;
  customSyntaxRules?: CustomSyntaxRule[];
  disabledSyntaxCategories?: SyntaxCategoryId[];
  autoDetectProfile?: boolean;
  autoThemeByDevice?: boolean;
  vendorThemes?: Partial<Record<DetectedVendor, string>>;
  autoLockMinutes: number;
  autoMigrationDone?: boolean;
  uiTheme: UiThemeMode;
  uiThemeId?: string;
  themeLinkMode?: ThemeLinkMode;
  density: UiDensity;
  terminalTheme: TerminalThemeId;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  copyOnSelect: boolean;
  rightClickPaste: boolean;
  defaultShell?: LocalShellType;
}

export interface ImportSummary {
  sources: string[];
  importedFolders: number;
  importedSessions: number;
  importedTunnels: number;
  importedMacros: number;
}

export interface SshKeyInfo {
  name: string;
  privatePath: string;
  publicPath: string;
  publicKey: string;
}

export interface KnownHostEntry {
  host: string;
  keyType: string;
  fingerprint: string;
}

export interface ExportBundle {
  version: number;
  exportedAt: number;
  folders: SessionFolder[];
  sessions: SessionConfig[];
  tunnels: TunnelConfig[];
  macros: MacroConfig[];
}

export interface DiffFolderEntry {
  relPath: string;
  status: 'added' | 'removed' | 'modified' | 'same';
  pathA?: string;
  pathB?: string;
  sizeA?: number;
  sizeB?: number;
}

export interface LocalPortEntry {
  protocol: string;
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  state: string;
  pid: number;
  processName: string;
}

export interface ScanResult {
  host: string;
  port: number;
  open: boolean;
  latencyMs: number;
  banner?: string;
}

export interface LanHostResult {
  ip: string;
  alive: boolean;
  mac?: string;
  hostname?: string;
  latencyMs: number;
}

export interface WolHost {
  id: string;
  name: string;
  mac: string;
  broadcastIp: string;
}

export type DaemonType = 'http' | 'ftp' | 'tftp' | 'ssh' | 'telnet' | 'webdav' | 'tcp-proxy';

export interface DaemonConfig {
  type: DaemonType;
  port: number;
  rootDir: string;
  username?: string;
  password?: string;
  targetHost?: string;
  targetPort?: number;
}

export interface DaemonStatus {
  type: DaemonType;
  running: boolean;
  port: number;
  rootDir: string;
  targetHost?: string;
  targetPort?: number;
  logs: string[];
  error?: string;
}

export interface CronJobConfig {
  id: string;
  name: string;
  schedule: string;
  command: string;
  enabled: boolean;
  lastRunAt?: number;
  lastExitCode?: number;
  lastOutput?: string;
}

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  description: string;
  commands: string[];
  enabled: boolean;
  installedAt: number;
}

export interface CatalogPackage {
  id: string;
  wingetId: string;
  name: string;
  category: string;
  description: string;
}

export interface X11Status {
  available: boolean;
  running: boolean;
  display: number;
  binaryPath?: string;
  error?: string;
}

export interface CustomProfileConfig {
  appTitle: string;
  accentColor: string;
  customLogoDataUrl?: string;
  startupScript?: string;
  disabledTools: string[];
}
