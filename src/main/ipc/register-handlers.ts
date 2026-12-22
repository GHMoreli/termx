import { readFileSync, writeFileSync } from 'node:fs';
import { basename, posix } from 'node:path';
import { dialog, ipcMain, type BrowserWindow } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type {
  AppSettings,
  CronJobConfig,
  CustomProfileConfig,
  DaemonConfig,
  DaemonType,
  LocalShellType,
  MacroConfig,
  SessionConfig,
  SessionFolder,
  TunnelConfig,
  WolHost,
  XdmcpMode
} from '../../shared/types';
import type { CustomizerService } from '../services/customizer-service';
import type { DaemonManager } from '../services/daemon-manager';
import { compareFolders, readImageDataUrl, readLocalTextFile, writeLocalTextFile } from '../services/diff-tools';
import type { FtpManager } from '../services/ftp-manager';
import type { KeyManager } from '../services/key-manager';
import type { MonitorService } from '../services/monitor-service';
import {
  detectPacketCaptureTool,
  getLocalOpenPorts,
  killLocalPid,
  runPacketCaptureSample,
  runPing,
  runTraceroute,
  scanLanSubnet,
  scanPorts,
  sendWakeOnLan,
  type WolStore
} from '../services/network-tools';
import type { PluginManager } from '../services/plugin-manager';
import type { PtyManager } from '../services/pty-manager';
import type { RdpManager } from '../services/rdp-manager';
import type { SerialManager, SerialOpenOptions } from '../services/serial-manager';
import type { SftpManager } from '../services/sftp-manager';
import type { SshManager } from '../services/ssh-manager';
import type { LegacyTerminalProtocol, TelnetManager } from '../services/telnet-manager';
import type { TunnelManager } from '../services/tunnel-manager';
import type { VaultStore } from '../services/vault-store';
import type { VncProxyManager } from '../services/vnc-proxy';
import type { X11Manager } from '../services/x11-manager';

export interface MainServices {
  vault: VaultStore;
  pty: PtyManager;
  ssh: SshManager;
  sftp: SftpManager;
  tunnel: TunnelManager;
  monitor: MonitorService;
  keys: KeyManager;
  telnet: TelnetManager;
  ftp: FtpManager;
  serial: SerialManager;
  vnc: VncProxyManager;
  rdp: RdpManager;
  daemons: DaemonManager;
  plugins: PluginManager;
  wol: WolStore;
  x11: X11Manager;
  customizer: CustomizerService;
  getWindow: () => BrowserWindow | null;
}

export function registerIpcHandlers(services: MainServices): void {
  const {
    vault,
    pty,
    ssh,
    sftp,
    tunnel,
    monitor,
    keys,
    telnet,
    ftp,
    serial,
    vnc,
    rdp,
    daemons,
    plugins,
    wol,
    x11,
    customizer,
    getWindow
  } = services;

  // --- Local PTY / Mosh / OpenSSH ---
  ipcMain.handle(IPC.PTY_DETECT_SHELLS, () => pty.detectShells());
  ipcMain.handle(
    IPC.PTY_SPAWN,
    (_e, args: { id: string; shellType: LocalShellType; cwd?: string; cols?: number; rows?: number }) => {
      pty.spawn(args.id, args.shellType, args.cwd, args.cols, args.rows);
    }
  );
  ipcMain.handle(
    IPC.PTY_SPAWN_MOSH,
    (_e, args: { id: string; session: SessionConfig; cols?: number; rows?: number }) => {
      pty.spawnMosh(args.id, args.session, args.cols, args.rows);
    }
  );
  ipcMain.handle(
    IPC.PTY_SPAWN_OPENSSH,
    (_e, args: { id: string; session: SessionConfig; cols?: number; rows?: number }) => {
      pty.spawnOpenSsh(args.id, args.session, args.cols, args.rows);
    }
  );
  ipcMain.on(IPC.PTY_WRITE, (_e, args: { id: string; data: string }) => pty.write(args.id, args.data));
  ipcMain.on(IPC.PTY_RESIZE, (_e, args: { id: string; cols: number; rows: number }) =>
    pty.resize(args.id, args.cols, args.rows)
  );
  ipcMain.handle(IPC.PTY_KILL, (_e, id: string) => pty.kill(id));

  // --- SSH ---
  ipcMain.handle(
    IPC.SSH_CONNECT,
    async (
      _e,
      args: { connectionId: string; session: SessionConfig; cols?: number; rows?: number; password?: string }
    ) => {
      await ssh.connect(args.connectionId, args.session, args.cols, args.rows, args.password);
      if (args.session.protocol === 'scp') {
        sftp.markScpOnly(args.connectionId);
      }
      if (args.session.enableMonitor) {
        monitor.start(args.connectionId);
      }
      for (const t of vault.listTunnels()) {
        if (t.sessionId === args.session.id && t.autoStart) {
          void tunnel.startTunnel(t.id, args.connectionId).catch(() => {});
        }
      }
    }
  );
  ipcMain.on(IPC.SSH_WRITE, (_e, args: { id: string; data: string }) => ssh.write(args.id, args.data));
  ipcMain.on(IPC.SSH_RESIZE, (_e, args: { id: string; cols: number; rows: number }) =>
    ssh.resize(args.id, args.cols, args.rows)
  );
  ipcMain.handle(IPC.SSH_DISCONNECT, (_e, connectionId: string) => ssh.disconnect(connectionId));

  // --- Telnet, Rlogin & Rsh ---
  ipcMain.handle(
    IPC.TELNET_CONNECT,
    (
      _e,
      args: {
        id: string;
        protocol: LegacyTerminalProtocol;
        host: string;
        port: number;
        username?: string;
        remoteCommand?: string;
      }
    ) => telnet.connect(args.id, args.protocol, args.host, args.port, args.username, args.remoteCommand)
  );
  ipcMain.on(IPC.TELNET_WRITE, (_e, args: { id: string; data: string }) => telnet.write(args.id, args.data));
  ipcMain.on(IPC.TELNET_RESIZE, (_e, args: { id: string; cols: number; rows: number }) =>
    telnet.resize(args.id, args.cols, args.rows)
  );
  ipcMain.handle(IPC.TELNET_DISCONNECT, (_e, id: string) => telnet.disconnect(id));

  // --- Serial (COM/UART) ---
  ipcMain.handle(IPC.SERIAL_LIST_PORTS, () => serial.listPorts());
  ipcMain.handle(IPC.SERIAL_OPEN, (_e, args: { id: string; opts: SerialOpenOptions }) =>
    serial.open(args.id, args.opts)
  );
  ipcMain.on(IPC.SERIAL_WRITE, (_e, args: { id: string; data: string }) => serial.write(args.id, args.data));
  ipcMain.handle(IPC.SERIAL_CLOSE, (_e, id: string) => serial.close(id));

  // --- FTP / FTPS ---
  ipcMain.handle(
    IPC.FTP_CONNECT,
    (_e, args: { connectionId: string; session: SessionConfig; password?: string }) =>
      ftp.connect(args.connectionId, args.session, args.password)
  );
  ipcMain.handle(IPC.FTP_DISCONNECT, (_e, connectionId: string) => ftp.disconnect(connectionId));
  ipcMain.handle(IPC.FTP_LIST, (_e, args: { connectionId: string; remotePath: string }) =>
    ftp.listDir(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_MKDIR, (_e, args: { connectionId: string; remotePath: string }) =>
    ftp.mkdir(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_CREATE_FILE, (_e, args: { connectionId: string; remotePath: string }) =>
    ftp.createFile(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_RENAME, (_e, args: { connectionId: string; oldPath: string; newPath: string }) =>
    ftp.rename(args.connectionId, args.oldPath, args.newPath)
  );
  ipcMain.handle(IPC.FTP_REMOVE, (_e, args: { connectionId: string; remotePath: string; isDir: boolean }) =>
    ftp.remove(args.connectionId, args.remotePath, args.isDir)
  );
  ipcMain.handle(IPC.FTP_READ_TEXT, (_e, args: { connectionId: string; remotePath: string }) =>
    ftp.readText(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_WRITE_TEXT, (_e, args: { connectionId: string; remotePath: string; content: string }) =>
    ftp.writeText(args.connectionId, args.remotePath, args.content)
  );
  ipcMain.handle(IPC.FTP_READ_BINARY_DATA_URL, (_e, args: { connectionId: string; remotePath: string }) =>
    ftp.readBinaryDataUrl(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_UPLOAD, (_e, args: { connectionId: string; localPath: string; remotePath: string }) =>
    ftp.uploadFile(args.connectionId, args.localPath, args.remotePath)
  );
  ipcMain.handle(IPC.FTP_PICK_AND_UPLOAD, async (_e, args: { connectionId: string; remoteDir: string }) => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Enviar arquivos via FTP',
      properties: ['openFile', 'multiSelections']
    });
    if (res.canceled || res.filePaths.length === 0) return { uploaded: 0 };
    for (const lp of res.filePaths) {
      await ftp.uploadFile(args.connectionId, lp, posix.join(args.remoteDir, basename(lp)));
    }
    return { uploaded: res.filePaths.length };
  });
  ipcMain.handle(
    IPC.FTP_PICK_AND_DOWNLOAD,
    async (_e, args: { connectionId: string; remotePath: string; fileName: string }) => {
      const res = await dialog.showSaveDialog(getWindow()!, {
        title: 'Salvar arquivo FTP',
        defaultPath: args.fileName
      });
      if (res.canceled || !res.filePath) return { saved: false };
      await ftp.downloadFile(args.connectionId, args.remotePath, res.filePath);
      return { saved: true, localPath: res.filePath };
    }
  );

  // --- VNC, RDP & XDMCP ---
  ipcMain.handle(IPC.VNC_START_PROXY, (_e, args: { connectionId: string; host: string; port: number }) =>
    vnc.startProxy(args.connectionId, args.host, args.port)
  );
  ipcMain.handle(IPC.VNC_STOP_PROXY, (_e, connectionId: string) => vnc.stopProxy(connectionId));
  ipcMain.handle(IPC.VNC_GET_CREDENTIAL, (_e, credentialId: string) => {
    try {
      return vault.getSecret(credentialId) ?? null;
    } catch {
      return null;
    }
  });
  ipcMain.handle(IPC.RDP_LAUNCH, (_e, session: SessionConfig) => rdp.launch(session));
  ipcMain.handle(
    IPC.X11_LAUNCH_XDMCP,
    (_e, args: { host: string; mode?: XdmcpMode; display?: number }) =>
      x11.launchXdmcp(args.host, args.mode ?? 'query', args.display ?? 1)
  );

  // --- SFTP & SCP Fallback ---
  ipcMain.handle(IPC.SFTP_LIST, (_e, args: { connectionId: string; remotePath: string }) =>
    sftp.listDir(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.SFTP_MKDIR, (_e, args: { connectionId: string; remotePath: string }) =>
    sftp.mkdir(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.SFTP_CREATE_FILE, (_e, args: { connectionId: string; remotePath: string }) =>
    sftp.createFile(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.SFTP_CHMOD, (_e, args: { connectionId: string; remotePath: string; modeOctal: string }) =>
    sftp.chmod(args.connectionId, args.remotePath, args.modeOctal)
  );
  ipcMain.handle(
    IPC.SFTP_RENAME,
    (_e, args: { connectionId: string; oldPath: string; newPath: string; overwrite?: boolean }) =>
      sftp.rename(args.connectionId, args.oldPath, args.newPath, args.overwrite ?? false)
  );
  ipcMain.handle(IPC.SFTP_REMOVE, (_e, args: { connectionId: string; remotePath: string; isDir: boolean }) =>
    sftp.remove(args.connectionId, args.remotePath, args.isDir)
  );
  ipcMain.handle(IPC.SFTP_UPLOAD, (_e, args: { connectionId: string; localPath: string; remotePath: string }) =>
    sftp.uploadFile(args.connectionId, args.localPath, args.remotePath)
  );
  ipcMain.handle(IPC.SFTP_DOWNLOAD, (_e, args: { connectionId: string; remotePath: string; localPath: string }) =>
    sftp.downloadFile(args.connectionId, args.remotePath, args.localPath)
  );
  ipcMain.handle(IPC.SFTP_READ_TEXT, (_e, args: { connectionId: string; remotePath: string }) =>
    sftp.readRemoteText(args.connectionId, args.remotePath)
  );
  ipcMain.handle(
    IPC.SFTP_WRITE_TEXT,
    (_e, args: { connectionId: string; remotePath: string; content: string }) =>
      sftp.writeRemoteText(args.connectionId, args.remotePath, args.content)
  );
  ipcMain.handle(IPC.SFTP_READ_BINARY_DATA_URL, (_e, args: { connectionId: string; remotePath: string }) =>
    sftp.readRemoteBinaryDataUrl(args.connectionId, args.remotePath)
  );
  ipcMain.handle(IPC.SFTP_GET_CWD, (_e, connectionId: string) => sftp.getRemoteCwd(connectionId));
  ipcMain.handle(IPC.SFTP_PICK_AND_UPLOAD, async (_e, args: { connectionId: string; remoteDir: string }) => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Enviar arquivos via SFTP',
      properties: ['openFile', 'multiSelections']
    });
    if (res.canceled || res.filePaths.length === 0) return { uploaded: 0 };
    for (const localPath of res.filePaths) {
      await sftp.uploadFile(args.connectionId, localPath, posix.join(args.remoteDir, basename(localPath)));
    }
    return { uploaded: res.filePaths.length };
  });
  ipcMain.handle(
    IPC.SFTP_PICK_AND_DOWNLOAD,
    async (_e, args: { connectionId: string; remotePath: string; fileName: string }) => {
      const res = await dialog.showSaveDialog(getWindow()!, {
        title: 'Salvar arquivo remoto',
        defaultPath: args.fileName
      });
      if (res.canceled || !res.filePath) return { saved: false };
      await sftp.downloadFile(args.connectionId, args.remotePath, res.filePath);
      return { saved: true, localPath: res.filePath };
    }
  );

  // --- Tunnels ---
  ipcMain.handle(IPC.TUNNEL_LIST, () => vault.listTunnels());
  ipcMain.handle(IPC.TUNNEL_SAVE, (_e, input: Omit<TunnelConfig, 'id' | 'createdAt'> & { id?: string }) =>
    vault.saveTunnel(input)
  );
  ipcMain.handle(IPC.TUNNEL_DELETE, (_e, id: string) => {
    tunnel.stopTunnel(id);
    vault.deleteTunnel(id);
  });
  ipcMain.handle(IPC.TUNNEL_START, (_e, args: { tunnelId: string; connectionId: string }) =>
    tunnel.startTunnel(args.tunnelId, args.connectionId)
  );
  ipcMain.handle(IPC.TUNNEL_STOP, (_e, tunnelId: string) => tunnel.stopTunnel(tunnelId));
  ipcMain.handle(IPC.TUNNEL_STATUS_LIST, () => tunnel.getStatuses());

  // --- Monitor ---
  ipcMain.handle(IPC.MONITOR_START, (_e, connectionId: string) => monitor.start(connectionId));
  ipcMain.handle(IPC.MONITOR_STOP, (_e, connectionId: string) => monitor.stop(connectionId));

  // --- Vault ---
  ipcMain.handle(IPC.VAULT_STATUS, () => vault.getVaultStatus());
  ipcMain.handle(IPC.VAULT_SETUP, (_e, pw: string) => vault.setupMasterPassword(pw));
  ipcMain.handle(IPC.VAULT_UNLOCK, (_e, pw: string) => vault.unlockVault(pw));
  ipcMain.handle(IPC.VAULT_LOCK, () => vault.lockVault());
  ipcMain.handle(IPC.VAULT_CHANGE_PASSWORD, (_e, args: { oldPw: string; newPw: string }) =>
    vault.changeMasterPassword(args.oldPw, args.newPw)
  );
  ipcMain.handle(IPC.VAULT_DISABLE_MASTER, (_e, currentPw: string) => vault.disableMasterPassword(currentPw));
  ipcMain.handle(IPC.VAULT_LIST_CREDENTIALS, () => vault.listCredentials());
  ipcMain.handle(
    IPC.VAULT_SAVE_CREDENTIAL,
    (
      _e,
      args: {
        id?: string;
        label: string;
        username: string;
        secret: string;
        role?: import('../../shared/types').CredentialRole;
        notes?: string;
      }
    ) => vault.saveCredential(args.id, args.label, args.username, args.secret, args.role, args.notes)
  );
  ipcMain.handle(IPC.VAULT_DELETE_CREDENTIAL, (_e, id: string) => vault.deleteCredential(id));

  // --- Sessions / Folders / Macros / Settings ---
  ipcMain.handle(IPC.SESSIONS_LOAD_ALL, () => vault.getAllCollections());
  ipcMain.handle(
    IPC.FOLDER_SAVE,
    (_e, folder: Omit<SessionFolder, 'id' | 'createdAt'> & { id?: string }) => vault.saveFolder(folder)
  );
  ipcMain.handle(IPC.FOLDER_DELETE, (_e, id: string) => vault.deleteFolder(id));
  ipcMain.handle(
    IPC.SESSION_SAVE,
    (_e, session: Omit<SessionConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) =>
      vault.saveSession(session)
  );
  ipcMain.handle(IPC.SESSION_DELETE, (_e, id: string) => vault.deleteSession(id));
  ipcMain.handle(IPC.MACRO_SAVE, (_e, macro: Omit<MacroConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) =>
    vault.saveMacro(macro)
  );
  ipcMain.handle(IPC.MACRO_DELETE, (_e, id: string) => vault.deleteMacro(id));
  ipcMain.handle(IPC.SETTINGS_GET, () => vault.getSettings());
  ipcMain.handle(IPC.SETTINGS_SAVE, (_e, settings: Partial<AppSettings>) => vault.saveSettings(settings));

  ipcMain.handle(IPC.SESSIONS_EXPORT, async () => {
    const res = await dialog.showSaveDialog(getWindow()!, {
      title: 'Exportar sessões do TermX',
      defaultPath: 'termx-sessions.json',
      filters: [{ name: 'Pacote JSON TermX', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { exported: false };
    writeFileSync(res.filePath, JSON.stringify(vault.exportBundle(), null, 2), 'utf8');
    return { exported: true, filePath: res.filePath };
  });

  ipcMain.handle(IPC.SESSIONS_IMPORT_DIALOG, async () => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Importar sessões (.json, .mxtsessions, .ini)',
      filters: [
        { name: 'Arquivos de Sessão', extensions: ['json', 'mxtsessions', 'ini'] },
        { name: 'Todos os arquivos', extensions: ['*'] }
      ],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return { importedSessions: 0, importedFolders: 0 };
    const filePath = res.filePaths[0];
    const content = readFileSync(filePath, 'utf8');
    if (filePath.toLowerCase().endsWith('.json')) {
      return vault.importJsonBundle(content);
    }
    return vault.importIniSessions(content);
  });

  ipcMain.handle(IPC.SESSIONS_AUTO_IMPORT, () => vault.autoImportExternalSources());

  // --- SSH Keys & Known Hosts ---
  ipcMain.handle(IPC.KEYS_LIST, () => keys.listKeys());
  ipcMain.handle(IPC.KEYS_GENERATE, (_e, args: { name: string; type: 'ed25519' | 'rsa'; passphrase?: string }) =>
    keys.generateKey(args.name, args.type, args.passphrase)
  );
  ipcMain.handle(IPC.KEYS_IMPORT_PPK, async () => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Importar chave PuTTY (.ppk)',
      filters: [{ name: 'PuTTY Private Key', extensions: ['ppk'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return keys.importPuttyPpk(res.filePaths[0]);
  });
  ipcMain.handle(IPC.KEYS_PICK_FILE, async () => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Selecionar chave privada',
      properties: ['openFile']
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle(IPC.KNOWN_HOSTS_LIST, () => keys.listKnownHosts());
  ipcMain.handle(IPC.KNOWN_HOSTS_REMOVE, (_e, host: string) => keys.removeKnownHost(host));

  // --- Tools (Diff, Image, Network) ---
  ipcMain.handle(IPC.TOOLS_PICK_FILE, async (_e, title?: string) => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: title || 'Selecionar arquivo',
      properties: ['openFile']
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle(IPC.TOOLS_PICK_DIR, async (_e, title?: string) => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: title || 'Selecionar pasta',
      properties: ['openDirectory']
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle(IPC.TOOLS_READ_LOCAL_TEXT, (_e, filePath: string) => readLocalTextFile(filePath));
  ipcMain.handle(IPC.TOOLS_WRITE_LOCAL_TEXT, (_e, args: { filePath: string; content: string }) =>
    writeLocalTextFile(args.filePath, args.content)
  );
  ipcMain.handle(
    IPC.TOOLS_SAVE_TEXT_DIALOG,
    async (_e, args: { content: string; defaultName?: string; title?: string }) => {
      const res = await dialog.showSaveDialog(getWindow()!, {
        title: args.title || 'Salvar arquivo',
        defaultPath: args.defaultName || 'saida.log',
        filters: [
          { name: 'Logs e Texto', extensions: ['log', 'txt', 'md', 'json', 'conf', 'sh'] },
          { name: 'Todos os arquivos', extensions: ['*'] }
        ]
      });
      if (res.canceled || !res.filePath) return null;
      writeLocalTextFile(res.filePath, args.content);
      return res.filePath;
    }
  );
  ipcMain.handle(IPC.TOOLS_COMPARE_FOLDERS, (_e, args: { dirA: string; dirB: string }) =>
    compareFolders(args.dirA, args.dirB)
  );
  ipcMain.handle(IPC.TOOLS_READ_IMAGE, (_e, filePath: string) => readImageDataUrl(filePath));
  ipcMain.handle(IPC.TOOLS_WOL, (_e, args: { mac: string; broadcastIp?: string; port?: number }) =>
    sendWakeOnLan(args.mac, args.broadcastIp, args.port)
  );
  ipcMain.handle(IPC.TOOLS_WOL_LIST, () => wol.list());
  ipcMain.handle(IPC.TOOLS_WOL_SAVE, (_e, input: Omit<WolHost, 'id'> & { id?: string }) => wol.save(input));
  ipcMain.handle(IPC.TOOLS_WOL_DELETE, (_e, id: string) => wol.delete(id));
  ipcMain.handle(IPC.TOOLS_LOCAL_PORTS, () => getLocalOpenPorts());
  ipcMain.handle(IPC.TOOLS_KILL_PID, (_e, pid: number) => killLocalPid(pid));
  ipcMain.handle(IPC.TOOLS_SCAN_PORTS, (_e, args: { host: string; ports: number[]; timeoutMs?: number }) =>
    scanPorts(args.host, args.ports, args.timeoutMs)
  );
  ipcMain.handle(IPC.TOOLS_SCAN_LAN, (_e, spec: string) => scanLanSubnet(spec));
  ipcMain.handle(IPC.TOOLS_PING, (_e, host: string) => runPing(host));
  ipcMain.handle(IPC.TOOLS_TRACEROUTE, (_e, host: string) => runTraceroute(host));
  ipcMain.handle(IPC.TOOLS_CAPTURE_DETECT, () => detectPacketCaptureTool());
  ipcMain.handle(IPC.TOOLS_CAPTURE_RUN, (_e, iface?: string) => runPacketCaptureSample(iface));

  // --- Daemons & Cron ---
  ipcMain.handle(IPC.DAEMON_LIST_STATUS, () => daemons.getAllStatuses());
  ipcMain.handle(IPC.DAEMON_START, (_e, config: DaemonConfig) => daemons.start(config));
  ipcMain.handle(IPC.DAEMON_STOP, (_e, type: DaemonType) => daemons.stop(type));
  ipcMain.handle(IPC.CRON_LIST, () => daemons.listCronJobs());
  ipcMain.handle(IPC.CRON_SAVE, (_e, job: Omit<CronJobConfig, 'id'> & { id?: string }) => daemons.saveCronJob(job));
  ipcMain.handle(IPC.CRON_DELETE, (_e, id: string) => daemons.deleteCronJob(id));

  // --- Plugins, Unix Aliases & tpkg ---
  ipcMain.handle(IPC.PLUGIN_LIST, () => ({
    plugins: plugins.listPlugins(),
    unixEnabled: plugins.isUnixAliasesEnabled(),
    binDir: plugins.getBinDir(),
    binCommands: plugins.listBinCommands()
  }));
  ipcMain.handle(IPC.PLUGIN_INSTALL_DIALOG, async () => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Instalar pacote (.txpkg / .json)',
      filters: [{ name: 'Pacote TermX', extensions: ['txpkg', 'json'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return plugins.installPackageFile(res.filePaths[0]);
  });
  ipcMain.handle(IPC.PLUGIN_DELETE, (_e, id: string) => plugins.deletePlugin(id));
  ipcMain.handle(IPC.PLUGIN_TOGGLE_UNIX, (_e, enabled: boolean) => plugins.toggleUnixAliases(enabled));
  ipcMain.handle(IPC.PLUGIN_UNIX_STATUS, () => plugins.isUnixAliasesEnabled());
  ipcMain.handle(IPC.TPKG_CATALOG, () => plugins.getCatalog());
  ipcMain.handle(IPC.TPKG_INSTALL, (_e, wingetId: string) => plugins.installWingetPackage(wingetId));

  // --- X11 & Customizer ---
  ipcMain.handle(IPC.X11_STATUS, () => x11.getStatus());
  ipcMain.handle(IPC.X11_START, (_e, display?: number) => x11.start(display ?? 0));
  ipcMain.handle(IPC.X11_STOP, () => x11.stop());
  ipcMain.handle(IPC.CUSTOMIZER_GET, () => customizer.getProfile());
  ipcMain.handle(IPC.CUSTOMIZER_SAVE, (_e, next: Partial<CustomProfileConfig>) => customizer.saveProfile(next));
  ipcMain.handle(IPC.CUSTOMIZER_EXPORT_PORTABLE, async () => {
    const res = await dialog.showOpenDialog(getWindow()!, {
      title: 'Selecionar pasta para perfil portátil',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return customizer.exportPortableProfile(res.filePaths[0]);
  });

  // --- Window controls ---
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => getWindow()?.minimize());
  ipcMain.handle(IPC.WINDOW_MAXIMIZE, () => {
    const win = getWindow();
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle(IPC.WINDOW_CLOSE, () => getWindow()?.close());
  ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, () => getWindow()?.isMaximized() ?? false);
  ipcMain.handle(IPC.WINDOW_TOGGLE_FULLSCREEN, () => {
    const win = getWindow();
    if (!win) return false;
    const next = !win.isFullScreen();
    win.setFullScreen(next);
    return next;
  });
}
