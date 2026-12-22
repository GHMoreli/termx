import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, BrowserWindow, dialog, safeStorage, shell } from 'electron';
import { registerIpcHandlers } from './ipc/register-handlers';
import { CustomizerService } from './services/customizer-service';
import { DaemonManager } from './services/daemon-manager';
import { FtpManager } from './services/ftp-manager';
import { KeyManager } from './services/key-manager';
import { MonitorService } from './services/monitor-service';
import { WolStore } from './services/network-tools';
import { PluginManager } from './services/plugin-manager';
import { PtyManager } from './services/pty-manager';
import { RdpManager } from './services/rdp-manager';
import { SerialManager } from './services/serial-manager';
import { SftpManager } from './services/sftp-manager';
import { SshManager } from './services/ssh-manager';
import { ensureSubDirs, resolveStorageLocation } from './services/storage-paths';
import { TelnetManager } from './services/telnet-manager';
import { TunnelManager } from './services/tunnel-manager';
import { VaultStore, type DpapiCryptoAdapter } from './services/vault-store';
import { VncProxyManager } from './services/vnc-proxy';
import { X11Manager } from './services/x11-manager';

let mainWindow: BrowserWindow | null = null;
let ptyManager: PtyManager | null = null;
let sshManager: SshManager | null = null;
let telnetManager: TelnetManager | null = null;
let ftpManager: FtpManager | null = null;
let serialManager: SerialManager | null = null;
let vncProxy: VncProxyManager | null = null;
let tunnelManager: TunnelManager | null = null;
let monitorService: MonitorService | null = null;
let daemonManager: DaemonManager | null = null;
let x11Manager: X11Manager | null = null;
let startupFinished = false;

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return err.stack || err.message;
  }
  return String(err);
}

function writeCrashLog(label: string, err: unknown): string {
  const details = formatError(err);
  const logPath = join(app.getPath('userData'), 'termx-crash.log');
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    appendFileSync(logPath, `[${new Date().toISOString()}] ${label}\n${details}\n\n`, 'utf8');
  } catch {
    // Ignore log write failure when reporting startup crash.
  }
  return logPath;
}

function reportFatalError(label: string, err: unknown): void {
  const logPath = writeCrashLog(label, err);
  const message = err instanceof Error ? err.message : String(err);
  try {
    dialog.showErrorBox('TermX', `${label}: ${message}\n\nLog: ${logPath}`);
  } catch {
    // dialog may be unavailable before Electron finishes initializing.
  }
}

process.on('uncaughtException', (err) => {
  if (!startupFinished) {
    reportFatalError('Startup error', err);
    app.exit(1);
    return;
  }
  writeCrashLog('uncaughtException', err);
});

process.on('unhandledRejection', (reason) => {
  if (!startupFinished) {
    reportFatalError('Unhandled startup rejection', reason);
    return;
  }
  writeCrashLog('unhandledRejection', reason);
});

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });
}

function resolveIconPath(): string | undefined {
  const candidates = [
    join(__dirname, '../../resources/icon.png'),
    join(process.resourcesPath || '', 'icon.png'),
    join(app.getAppPath(), 'resources/icon.png')
  ];
  return candidates.find((p) => existsSync(p));
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    show: false,
    backgroundColor: '#0d0f12',
    icon: resolveIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

if (gotSingleInstanceLock) {
  app.whenReady().then(() => {
  const storage = resolveStorageLocation(app.getPath('userData'));
  const subDirs = ensureSubDirs(storage.dataDir);
  const dpapiAdapter: DpapiCryptoAdapter = {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (plain) => safeStorage.encryptString(plain).toString('base64'),
    decrypt: (cipherBase64) => safeStorage.decryptString(Buffer.from(cipherBase64, 'base64'))
  };
  const vault = new VaultStore(storage.dataDir, storage.portableMode, dpapiAdapter);
  const pluginManager = new PluginManager(storage.dataDir);
  x11Manager = new X11Manager(storage.dataDir);
  const customizer = new CustomizerService(storage.dataDir);

  const getWindow = () => mainWindow;
  ptyManager = new PtyManager(getWindow, pluginManager.getBinDir());
  sshManager = new SshManager(vault, getWindow, x11Manager);
  const sftpManager = new SftpManager(sshManager, getWindow);
  tunnelManager = new TunnelManager(sshManager, vault, getWindow);
  monitorService = new MonitorService(sshManager, getWindow);
  const keyManager = new KeyManager(subDirs.keysDir);
  telnetManager = new TelnetManager(getWindow);
  ftpManager = new FtpManager(vault, subDirs.cacheDir);
  serialManager = new SerialManager(getWindow);
  vncProxy = new VncProxyManager();
  const rdpManager = new RdpManager(subDirs.cacheDir);
  daemonManager = new DaemonManager(storage.dataDir, getWindow);
  const wolStore = new WolStore(storage.dataDir);

  registerIpcHandlers({
    vault,
    pty: ptyManager,
    ssh: sshManager,
    sftp: sftpManager,
    tunnel: tunnelManager,
    monitor: monitorService,
    keys: keyManager,
    telnet: telnetManager,
    ftp: ftpManager,
    serial: serialManager,
    vnc: vncProxy,
    rdp: rdpManager,
    daemons: daemonManager,
    plugins: pluginManager,
    wol: wolStore,
    x11: x11Manager,
    customizer,
    getWindow
  });

  createWindow();
  startupFinished = true;

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((err) => {
  reportFatalError('Failed to start TermX', err);
  app.quit();
});
}

app.on('before-quit', () => {
  monitorService?.stopAll();
  tunnelManager?.stopAll();
  sshManager?.disconnectAll();
  telnetManager?.disconnectAll();
  ftpManager?.disconnectAll();
  serialManager?.closeAll();
  vncProxy?.stopAll();
  daemonManager?.stopAll();
  x11Manager?.stop();
  ptyManager?.killAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
