import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type {
  AppSettings,
  CronJobConfig,
  CustomProfileConfig,
  DaemonConfig,
  DaemonStatus,
  DaemonType,
  LocalShellType,
  MacroConfig,
  RemoteMetrics,
  SessionConfig,
  SessionFolder,
  SftpTransferProgress,
  TunnelConfig,
  TunnelRuntimeStatus,
  WolHost,
  XdmcpMode
} from '../shared/types';
import type { SerialOpenOptions } from '../main/services/serial-manager';
import type { LegacyTerminalProtocol } from '../main/services/telnet-manager';

function onChannel<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api = {
  // Local PTY / Mosh / OpenSSH
  detectShells: () => ipcRenderer.invoke(IPC.PTY_DETECT_SHELLS),
  spawnPty: (id: string, shellType: LocalShellType, cwd?: string, cols?: number, rows?: number) =>
    ipcRenderer.invoke(IPC.PTY_SPAWN, { id, shellType, cwd, cols, rows }),
  spawnMosh: (id: string, session: SessionConfig, cols?: number, rows?: number) =>
    ipcRenderer.invoke(IPC.PTY_SPAWN_MOSH, { id, session, cols, rows }),
  spawnOpenSsh: (id: string, session: SessionConfig, cols?: number, rows?: number) =>
    ipcRenderer.invoke(IPC.PTY_SPAWN_OPENSSH, { id, session, cols, rows }),
  writePty: (id: string, data: string) => ipcRenderer.send(IPC.PTY_WRITE, { id, data }),
  resizePty: (id: string, cols: number, rows: number) => ipcRenderer.send(IPC.PTY_RESIZE, { id, cols, rows }),
  killPty: (id: string) => ipcRenderer.invoke(IPC.PTY_KILL, id),
  onPtyData: (cb: (payload: { id: string; data: string }) => void) => onChannel(IPC.PTY_DATA, cb),
  onPtyExit: (cb: (payload: { id: string; exitCode: number; signal?: number }) => void) =>
    onChannel(IPC.PTY_EXIT, cb),

  // SSH
  connectSsh: (connectionId: string, session: SessionConfig, cols?: number, rows?: number, password?: string) =>
    ipcRenderer.invoke(IPC.SSH_CONNECT, { connectionId, session, cols, rows, password }),
  writeSsh: (id: string, data: string) => ipcRenderer.send(IPC.SSH_WRITE, { id, data }),
  resizeSsh: (id: string, cols: number, rows: number) => ipcRenderer.send(IPC.SSH_RESIZE, { id, cols, rows }),
  disconnectSsh: (connectionId: string) => ipcRenderer.invoke(IPC.SSH_DISCONNECT, connectionId),
  onSshData: (cb: (payload: { id: string; data: string }) => void) => onChannel(IPC.SSH_DATA, cb),
  onSshExit: (cb: (payload: { id: string }) => void) => onChannel(IPC.SSH_EXIT, cb),
  onSshStatus: (cb: (payload: { id: string; status: string; message?: string }) => void) =>
    onChannel(IPC.SSH_STATUS, cb),

  // Telnet, Rlogin & Rsh
  connectTelnet: (
    id: string,
    protocol: LegacyTerminalProtocol,
    host: string,
    port: number,
    username?: string,
    remoteCommand?: string
  ) => ipcRenderer.invoke(IPC.TELNET_CONNECT, { id, protocol, host, port, username, remoteCommand }),
  writeTelnet: (id: string, data: string) => ipcRenderer.send(IPC.TELNET_WRITE, { id, data }),
  resizeTelnet: (id: string, cols: number, rows: number) => ipcRenderer.send(IPC.TELNET_RESIZE, { id, cols, rows }),
  disconnectTelnet: (id: string) => ipcRenderer.invoke(IPC.TELNET_DISCONNECT, id),
  onTelnetData: (cb: (payload: { id: string; data: string }) => void) => onChannel(IPC.TELNET_DATA, cb),
  onTelnetExit: (cb: (payload: { id: string }) => void) => onChannel(IPC.TELNET_EXIT, cb),

  // Serial
  listSerialPorts: () => ipcRenderer.invoke(IPC.SERIAL_LIST_PORTS),
  openSerial: (id: string, opts: SerialOpenOptions) => ipcRenderer.invoke(IPC.SERIAL_OPEN, { id, opts }),
  writeSerial: (id: string, data: string) => ipcRenderer.send(IPC.SERIAL_WRITE, { id, data }),
  closeSerial: (id: string) => ipcRenderer.invoke(IPC.SERIAL_CLOSE, id),
  onSerialData: (cb: (payload: { id: string; data: string }) => void) => onChannel(IPC.SERIAL_DATA, cb),
  onSerialExit: (cb: (payload: { id: string }) => void) => onChannel(IPC.SERIAL_EXIT, cb),

  // FTP / FTPS
  ftpConnect: (connectionId: string, session: SessionConfig, password?: string) =>
    ipcRenderer.invoke(IPC.FTP_CONNECT, { connectionId, session, password }),
  ftpDisconnect: (connectionId: string) => ipcRenderer.invoke(IPC.FTP_DISCONNECT, connectionId),
  ftpList: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_LIST, { connectionId, remotePath }),
  ftpMkdir: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_MKDIR, { connectionId, remotePath }),
  ftpCreateFile: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_CREATE_FILE, { connectionId, remotePath }),
  ftpRename: (connectionId: string, oldPath: string, newPath: string) =>
    ipcRenderer.invoke(IPC.FTP_RENAME, { connectionId, oldPath, newPath }),
  ftpRemove: (connectionId: string, remotePath: string, isDir: boolean) =>
    ipcRenderer.invoke(IPC.FTP_REMOVE, { connectionId, remotePath, isDir }),
  ftpReadText: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_READ_TEXT, { connectionId, remotePath }),
  ftpWriteText: (connectionId: string, remotePath: string, content: string) =>
    ipcRenderer.invoke(IPC.FTP_WRITE_TEXT, { connectionId, remotePath, content }),
  ftpReadBinaryDataUrl: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_READ_BINARY_DATA_URL, { connectionId, remotePath }),
  ftpUpload: (connectionId: string, localPath: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FTP_UPLOAD, { connectionId, localPath, remotePath }),
  ftpPickAndUpload: (connectionId: string, remoteDir: string) =>
    ipcRenderer.invoke(IPC.FTP_PICK_AND_UPLOAD, { connectionId, remoteDir }),
  ftpPickAndDownload: (connectionId: string, remotePath: string, fileName: string) =>
    ipcRenderer.invoke(IPC.FTP_PICK_AND_DOWNLOAD, { connectionId, remotePath, fileName }),

  // VNC, RDP & XDMCP
  vncStartProxy: (connectionId: string, host: string, port: number) =>
    ipcRenderer.invoke(IPC.VNC_START_PROXY, { connectionId, host, port }),
  vncStopProxy: (connectionId: string) => ipcRenderer.invoke(IPC.VNC_STOP_PROXY, connectionId),
  vncGetCredential: (credentialId: string) => ipcRenderer.invoke(IPC.VNC_GET_CREDENTIAL, credentialId),
  rdpLaunch: (session: SessionConfig) => ipcRenderer.invoke(IPC.RDP_LAUNCH, session),
  x11LaunchXdmcp: (host: string, mode?: XdmcpMode, display?: number) =>
    ipcRenderer.invoke(IPC.X11_LAUNCH_XDMCP, { host, mode, display }),

  // SFTP / SCP
  sftpList: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_LIST, { connectionId, remotePath }),
  sftpMkdir: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_MKDIR, { connectionId, remotePath }),
  sftpCreateFile: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_CREATE_FILE, { connectionId, remotePath }),
  sftpChmod: (connectionId: string, remotePath: string, modeOctal: string) =>
    ipcRenderer.invoke(IPC.SFTP_CHMOD, { connectionId, remotePath, modeOctal }),
  sftpRename: (connectionId: string, oldPath: string, newPath: string, overwrite?: boolean) =>
    ipcRenderer.invoke(IPC.SFTP_RENAME, { connectionId, oldPath, newPath, overwrite }),
  sftpRemove: (connectionId: string, remotePath: string, isDir: boolean) =>
    ipcRenderer.invoke(IPC.SFTP_REMOVE, { connectionId, remotePath, isDir }),
  sftpUpload: (connectionId: string, localPath: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_UPLOAD, { connectionId, localPath, remotePath }),
  sftpDownload: (connectionId: string, remotePath: string, localPath: string) =>
    ipcRenderer.invoke(IPC.SFTP_DOWNLOAD, { connectionId, remotePath, localPath }),
  sftpReadText: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_READ_TEXT, { connectionId, remotePath }),
  sftpWriteText: (connectionId: string, remotePath: string, content: string) =>
    ipcRenderer.invoke(IPC.SFTP_WRITE_TEXT, { connectionId, remotePath, content }),
  sftpReadBinaryDataUrl: (connectionId: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.SFTP_READ_BINARY_DATA_URL, { connectionId, remotePath }),
  sftpGetCwd: (connectionId: string) => ipcRenderer.invoke(IPC.SFTP_GET_CWD, connectionId),
  sftpPickAndUpload: (connectionId: string, remoteDir: string) =>
    ipcRenderer.invoke(IPC.SFTP_PICK_AND_UPLOAD, { connectionId, remoteDir }),
  sftpPickAndDownload: (connectionId: string, remotePath: string, fileName: string) =>
    ipcRenderer.invoke(IPC.SFTP_PICK_AND_DOWNLOAD, { connectionId, remotePath, fileName }),
  onSftpProgress: (cb: (payload: SftpTransferProgress) => void) => onChannel(IPC.SFTP_PROGRESS, cb),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  // Tunnels
  tunnelList: () => ipcRenderer.invoke(IPC.TUNNEL_LIST),
  tunnelSave: (input: Omit<TunnelConfig, 'id' | 'createdAt'> & { id?: string }) =>
    ipcRenderer.invoke(IPC.TUNNEL_SAVE, input),
  tunnelDelete: (id: string) => ipcRenderer.invoke(IPC.TUNNEL_DELETE, id),
  tunnelStart: (tunnelId: string, connectionId: string) =>
    ipcRenderer.invoke(IPC.TUNNEL_START, { tunnelId, connectionId }),
  tunnelStop: (tunnelId: string) => ipcRenderer.invoke(IPC.TUNNEL_STOP, tunnelId),
  tunnelStatusList: () => ipcRenderer.invoke(IPC.TUNNEL_STATUS_LIST),
  onTunnelStatus: (cb: (payload: TunnelRuntimeStatus) => void) => onChannel(IPC.TUNNEL_STATUS_EVENT, cb),

  // Monitor
  monitorStart: (connectionId: string) => ipcRenderer.invoke(IPC.MONITOR_START, connectionId),
  monitorStop: (connectionId: string) => ipcRenderer.invoke(IPC.MONITOR_STOP, connectionId),
  onMonitorMetrics: (cb: (payload: RemoteMetrics) => void) => onChannel(IPC.MONITOR_METRICS, cb),

  // Vault
  vaultStatus: () => ipcRenderer.invoke(IPC.VAULT_STATUS),
  vaultSetup: (pw: string) => ipcRenderer.invoke(IPC.VAULT_SETUP, pw),
  vaultUnlock: (pw: string) => ipcRenderer.invoke(IPC.VAULT_UNLOCK, pw),
  vaultLock: () => ipcRenderer.invoke(IPC.VAULT_LOCK),
  vaultChangePassword: (oldPw: string, newPw: string) =>
    ipcRenderer.invoke(IPC.VAULT_CHANGE_PASSWORD, { oldPw, newPw }),
  vaultDisableMaster: (currentPw: string) => ipcRenderer.invoke(IPC.VAULT_DISABLE_MASTER, currentPw),
  vaultListCredentials: () => ipcRenderer.invoke(IPC.VAULT_LIST_CREDENTIALS),
  vaultSaveCredential: (
    id: string | undefined,
    label: string,
    username: string,
    secret: string,
    role?: import('../shared/types').CredentialRole,
    notes?: string
  ) => ipcRenderer.invoke(IPC.VAULT_SAVE_CREDENTIAL, { id, label, username, secret, role, notes }),
  vaultDeleteCredential: (id: string) => ipcRenderer.invoke(IPC.VAULT_DELETE_CREDENTIAL, id),

  // Sessions / Folders / Macros / Settings
  loadAllCollections: () => ipcRenderer.invoke(IPC.SESSIONS_LOAD_ALL),
  saveFolder: (folder: Omit<SessionFolder, 'id' | 'createdAt'> & { id?: string }) =>
    ipcRenderer.invoke(IPC.FOLDER_SAVE, folder),
  deleteFolder: (id: string) => ipcRenderer.invoke(IPC.FOLDER_DELETE, id),
  saveSession: (session: Omit<SessionConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) =>
    ipcRenderer.invoke(IPC.SESSION_SAVE, session),
  deleteSession: (id: string) => ipcRenderer.invoke(IPC.SESSION_DELETE, id),
  saveMacro: (macro: Omit<MacroConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) =>
    ipcRenderer.invoke(IPC.MACRO_SAVE, macro),
  deleteMacro: (id: string) => ipcRenderer.invoke(IPC.MACRO_DELETE, id),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  saveSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke(IPC.SETTINGS_SAVE, settings),
  exportSessions: () => ipcRenderer.invoke(IPC.SESSIONS_EXPORT),
  importSessionsDialog: () => ipcRenderer.invoke(IPC.SESSIONS_IMPORT_DIALOG),
  autoImportMoba: () => ipcRenderer.invoke(IPC.SESSIONS_AUTO_IMPORT),

  // Keys & Known Hosts
  keysList: () => ipcRenderer.invoke(IPC.KEYS_LIST),
  keysGenerate: (name: string, type: 'ed25519' | 'rsa', passphrase?: string) =>
    ipcRenderer.invoke(IPC.KEYS_GENERATE, { name, type, passphrase }),
  keysImportPpk: () => ipcRenderer.invoke(IPC.KEYS_IMPORT_PPK),
  keysPickFile: () => ipcRenderer.invoke(IPC.KEYS_PICK_FILE),
  knownHostsList: () => ipcRenderer.invoke(IPC.KNOWN_HOSTS_LIST),
  knownHostsRemove: (host: string) => ipcRenderer.invoke(IPC.KNOWN_HOSTS_REMOVE, host),

  // Tools
  toolsPickFile: (title?: string) => ipcRenderer.invoke(IPC.TOOLS_PICK_FILE, title),
  toolsPickDir: (title?: string) => ipcRenderer.invoke(IPC.TOOLS_PICK_DIR, title),
  toolsReadLocalText: (filePath: string) => ipcRenderer.invoke(IPC.TOOLS_READ_LOCAL_TEXT, filePath),
  toolsWriteLocalText: (filePath: string, content: string) =>
    ipcRenderer.invoke(IPC.TOOLS_WRITE_LOCAL_TEXT, { filePath, content }),
  toolsSaveTextDialog: (content: string, defaultName?: string, title?: string) =>
    ipcRenderer.invoke(IPC.TOOLS_SAVE_TEXT_DIALOG, { content, defaultName, title }),
  toolsCompareFolders: (dirA: string, dirB: string) =>
    ipcRenderer.invoke(IPC.TOOLS_COMPARE_FOLDERS, { dirA, dirB }),
  toolsReadImage: (filePath: string) => ipcRenderer.invoke(IPC.TOOLS_READ_IMAGE, filePath),
  toolsWol: (mac: string, broadcastIp?: string, port?: number) =>
    ipcRenderer.invoke(IPC.TOOLS_WOL, { mac, broadcastIp, port }),
  toolsWolList: () => ipcRenderer.invoke(IPC.TOOLS_WOL_LIST),
  toolsWolSave: (input: Omit<WolHost, 'id'> & { id?: string }) => ipcRenderer.invoke(IPC.TOOLS_WOL_SAVE, input),
  toolsWolDelete: (id: string) => ipcRenderer.invoke(IPC.TOOLS_WOL_DELETE, id),
  toolsLocalPorts: () => ipcRenderer.invoke(IPC.TOOLS_LOCAL_PORTS),
  toolsKillPid: (pid: number) => ipcRenderer.invoke(IPC.TOOLS_KILL_PID, pid),
  toolsScanPorts: (host: string, ports: number[], timeoutMs?: number) =>
    ipcRenderer.invoke(IPC.TOOLS_SCAN_PORTS, { host, ports, timeoutMs }),
  toolsScanLan: (spec: string) => ipcRenderer.invoke(IPC.TOOLS_SCAN_LAN, spec),
  toolsPing: (host: string) => ipcRenderer.invoke(IPC.TOOLS_PING, host),
  toolsTraceroute: (host: string) => ipcRenderer.invoke(IPC.TOOLS_TRACEROUTE, host),
  toolsCaptureDetect: () => ipcRenderer.invoke(IPC.TOOLS_CAPTURE_DETECT),
  toolsCaptureRun: (iface?: string) => ipcRenderer.invoke(IPC.TOOLS_CAPTURE_RUN, iface),

  // Daemons & Cron
  daemonListStatus: () => ipcRenderer.invoke(IPC.DAEMON_LIST_STATUS),
  daemonStart: (config: DaemonConfig) => ipcRenderer.invoke(IPC.DAEMON_START, config),
  daemonStop: (type: DaemonType) => ipcRenderer.invoke(IPC.DAEMON_STOP, type),
  onDaemonStatus: (cb: (status: DaemonStatus) => void) => onChannel(IPC.DAEMON_STATUS_EVENT, cb),
  cronList: () => ipcRenderer.invoke(IPC.CRON_LIST),
  cronSave: (job: Omit<CronJobConfig, 'id'> & { id?: string }) => ipcRenderer.invoke(IPC.CRON_SAVE, job),
  cronDelete: (id: string) => ipcRenderer.invoke(IPC.CRON_DELETE, id),

  // Plugins & tpkg
  pluginList: () => ipcRenderer.invoke(IPC.PLUGIN_LIST),
  pluginInstallDialog: () => ipcRenderer.invoke(IPC.PLUGIN_INSTALL_DIALOG),
  pluginDelete: (id: string) => ipcRenderer.invoke(IPC.PLUGIN_DELETE, id),
  pluginToggleUnix: (enabled: boolean) => ipcRenderer.invoke(IPC.PLUGIN_TOGGLE_UNIX, enabled),
  tpkgCatalog: () => ipcRenderer.invoke(IPC.TPKG_CATALOG),
  tpkgInstall: (wingetId: string) => ipcRenderer.invoke(IPC.TPKG_INSTALL, wingetId),

  // X11 & Customizer
  x11Status: () => ipcRenderer.invoke(IPC.X11_STATUS),
  x11Start: (display?: number) => ipcRenderer.invoke(IPC.X11_START, display),
  x11Stop: () => ipcRenderer.invoke(IPC.X11_STOP),
  customizerGet: () => ipcRenderer.invoke(IPC.CUSTOMIZER_GET),
  customizerSave: (next: Partial<CustomProfileConfig>) => ipcRenderer.invoke(IPC.CUSTOMIZER_SAVE, next),
  customizerExportPortable: () => ipcRenderer.invoke(IPC.CUSTOMIZER_EXPORT_PORTABLE),

  // Window
  minimizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
  maximizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE),
  closeWindow: () => ipcRenderer.invoke(IPC.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),
  toggleFullscreen: () => ipcRenderer.invoke(IPC.WINDOW_TOGGLE_FULLSCREEN)
};

contextBridge.exposeInMainWorld('termx', api);
export type TermxApi = typeof api;
