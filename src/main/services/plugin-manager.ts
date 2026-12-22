import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type { CatalogPackage, PluginInfo } from '../../shared/types';

export const TPKG_CATALOG: CatalogPackage[] = [
  { id: 'git', wingetId: 'Git.Git', name: 'Git', category: 'Dev', description: 'Controle de versão distribuído + Git Bash' },
  { id: 'python', wingetId: 'Python.Python.3.12', name: 'Python 3.12', category: 'Dev', description: 'Interpretador Python e pip' },
  { id: 'jq', wingetId: 'jqlang.jq', name: 'jq', category: 'CLI', description: 'Processador JSON em linha de comando' },
  { id: 'ripgrep', wingetId: 'BurntSushi.ripgrep.MSVC', name: 'ripgrep (rg)', category: 'CLI', description: 'Busca de texto ultra-rápida' },
  { id: 'curl', wingetId: 'cURL.cURL', name: 'cURL', category: 'Rede', description: 'Cliente HTTP/HTTPS/FTP/SFTP CLI' },
  { id: 'nmap', wingetId: 'Insecure.Nmap', name: 'Nmap', category: 'Rede', description: 'Scanner de rede e auditoria de portas' },
  { id: 'openssh', wingetId: 'Microsoft.OpenSSH.Beta', name: 'OpenSSH', category: 'Rede', description: 'Cliente/servidor OpenSSH atualizado' },
  { id: '7zip', wingetId: '7zip.7zip', name: '7-Zip', category: 'Sistema', description: 'Compactador de arquivos (7z, tar, gzip)' },
  { id: 'wireshark', wingetId: 'WiresharkFoundation.Wireshark', name: 'Wireshark / tshark', category: 'Rede', description: 'Analisador e captura de pacotes' },
  { id: 'neovim', wingetId: 'Neovim.Neovim', name: 'Neovim', category: 'CLI', description: 'Editor modal para terminal' },
  { id: 'winscp', wingetId: 'WinSCP.WinSCP', name: 'WinSCP', category: 'Rede', description: 'Cliente SFTP/SCP/FTP complementar' },
  { id: 'ffmpeg', wingetId: 'Gyan.FFmpeg', name: 'FFmpeg', category: 'Mídia', description: 'Utilitário de áudio e vídeo' },
  { id: 'busybox', wingetId: 'frippery.busybox-w32', name: 'BusyBox-w32', category: 'CLI', description: 'Suite POSIX Unix nativa para Windows' },
  { id: 'mc', wingetId: 'GNU.MidnightCommander', name: 'Midnight Commander', category: 'CLI', description: 'Gerenciador de arquivos em modo texto' }
];

const UNIX_SHIMS: Record<string, string> = {
  'ls.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-ChildItem %*"\r\n',
  'll.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-ChildItem -Force %* | Format-Table Mode,Length,LastWriteTime,Name -AutoSize"\r\n',
  'la.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-ChildItem -Force %*"\r\n',
  'cat.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-Content %*"\r\n',
  'grep.cmd': '@echo off\r\nfindstr %*\r\n',
  'sed.cmd': '@echo off\r\npowershell -NoProfile -Command "param($expr,$file) $in = if($file){Get-Content $file}else{$input}; if($expr -match \'^s/(.*)/(.*)/g?$\'){$in | ForEach-Object {$_ -replace $Matches[1],$Matches[2]}}else{$in}" -- %*\r\n',
  'awk.cmd': '@echo off\r\npowershell -NoProfile -Command "Write-Host \'Use awk via WSL/BusyBox (tpkg install busybox) para scripts completos.\'"\r\n',
  'wget.cmd': '@echo off\r\ncurl.exe -LO %*\r\n',
  'head.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-Content %1 -TotalCount 10"\r\n',
  'tail.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-Content %1 -Tail 10"\r\n',
  'which.cmd': '@echo off\r\nwhere %*\r\n',
  'touch.cmd': '@echo off\r\nif not exist "%1" type nul > "%1"\r\n',
  'rm.cmd': '@echo off\r\ndel /Q %*\r\n',
  'cp.cmd': '@echo off\r\ncopy /Y %*\r\n',
  'mv.cmd': '@echo off\r\nmove /Y %*\r\n',
  'clear.cmd': '@echo off\r\ncls\r\n',
  'pwd.cmd': '@echo off\r\ncd\r\n',
  'df.cmd': '@echo off\r\npowershell -NoProfile -Command "Get-PSDrive -PSProvider FileSystem | Format-Table Name,@{N=\'Used(GB)\';E={[math]::Round($_.Used/1GB,1)}},@{N=\'Free(GB)\';E={[math]::Round($_.Free/1GB,1)}} -AutoSize"\r\n',
  'ps.cmd': '@echo off\r\ntasklist\r\n',
  'md5sum.cmd': '@echo off\r\ncertutil -hashfile "%1" MD5\r\n',
  'sha256sum.cmd': '@echo off\r\ncertutil -hashfile "%1" SHA256\r\n',
  'base64.cmd': '@echo off\r\npowershell -NoProfile -Command "[Convert]::ToBase64String([IO.File]::ReadAllBytes(\'%1\'))"\r\n',
  'uname.cmd': '@echo off\r\nver\r\n',
  'uptime.cmd': '@echo off\r\npowershell -NoProfile -Command "(Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime | Select-Object Days,Hours,Minutes,Seconds"\r\n',
  'tpkg.cmd':
    '@echo off\r\n' +
    'if "%1"=="list" (echo Pacotes recomendados: git python jq ripgrep curl nmap openssh 7zip wireshark neovim winscp ffmpeg busybox mc & exit /b 0)\r\n' +
    'if "%1"=="search" (winget search %2 & exit /b %errorlevel%)\r\n' +
    'if "%1"=="install" (winget install --accept-source-agreements --accept-package-agreements %2 & exit /b %errorlevel%)\r\n' +
    'echo Uso: tpkg [list ^| search ^<termo^> ^| install ^<pacote^>]\r\n'
};

export class PluginManager {
  private readonly pluginsDir: string;
  private readonly binDir: string;
  private readonly manifestPath: string;
  private plugins: PluginInfo[] = [];
  private unixAliasesEnabled = true;

  constructor(dataDir: string) {
    this.pluginsDir = join(dataDir, 'plugins');
    this.binDir = join(dataDir, 'bin');
    this.manifestPath = join(dataDir, 'plugins.json');
    mkdirSync(this.pluginsDir, { recursive: true });
    mkdirSync(this.binDir, { recursive: true });
    this.load();
    this.syncUnixShims();
  }

  private load(): void {
    if (!existsSync(this.manifestPath)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.manifestPath, 'utf8')) as {
        plugins?: PluginInfo[];
        unixAliasesEnabled?: boolean;
      };
      this.plugins = parsed.plugins ?? [];
      this.unixAliasesEnabled = parsed.unixAliasesEnabled ?? true;
    } catch {
      this.plugins = [];
    }
  }

  private save(): void {
    writeFileSync(
      this.manifestPath,
      JSON.stringify({ plugins: this.plugins, unixAliasesEnabled: this.unixAliasesEnabled }, null, 2),
      'utf8'
    );
  }

  getBinDir(): string {
    return this.binDir;
  }

  getCatalog(): CatalogPackage[] {
    return TPKG_CATALOG;
  }

  installWingetPackage(wingetId: string): Promise<{ ok: boolean; output: string }> {
    return new Promise((resolve) => {
      execFile(
        'winget.exe',
        ['install', '--id', wingetId, '-e', '--accept-source-agreements', '--accept-package-agreements'],
        { windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
        (err, stdout, stderr) => {
          resolve({
            ok: !err,
            output: (stdout || stderr || err?.message || '').trim()
          });
        }
      );
    });
  }

  isUnixAliasesEnabled(): boolean {
    return this.unixAliasesEnabled;
  }

  toggleUnixAliases(enabled: boolean): boolean {
    this.unixAliasesEnabled = enabled;
    this.syncUnixShims();
    this.save();
    return this.unixAliasesEnabled;
  }

  private syncUnixShims(): void {
    for (const [cmdName, script] of Object.entries(UNIX_SHIMS)) {
      const target = join(this.binDir, cmdName);
      if (this.unixAliasesEnabled) {
        writeFileSync(target, script, 'utf8');
      } else if (existsSync(target)) {
        rmSync(target, { force: true });
      }
    }
  }

  listPlugins(): PluginInfo[] {
    return [...this.plugins];
  }

  listBinCommands(): string[] {
    if (!existsSync(this.binDir)) return [];
    return readdirSync(this.binDir);
  }

  installPackageFile(filePath: string): PluginInfo {
    const raw = readFileSync(filePath, 'utf8');
    const pkg = JSON.parse(raw) as {
      name?: string;
      version?: string;
      description?: string;
      commands?: Record<string, string>;
    };

    const id = uuidv4();
    const pluginDir = join(this.pluginsDir, id);
    mkdirSync(pluginDir, { recursive: true });

    const commandNames: string[] = [];
    for (const [cmdName, content] of Object.entries(pkg.commands ?? {})) {
      const safeCmd = basename(cmdName);
      writeFileSync(join(this.binDir, safeCmd), content, 'utf8');
      commandNames.push(safeCmd);
    }

    const info: PluginInfo = {
      id,
      name: pkg.name || basename(filePath),
      version: pkg.version || '1.0.0',
      description: pkg.description || 'Pacote TermX (.txpkg)',
      commands: commandNames,
      enabled: true,
      installedAt: Date.now()
    };

    this.plugins.push(info);
    this.save();
    return info;
  }

  deletePlugin(id: string): void {
    const plugin = this.plugins.find((p) => p.id === id);
    if (plugin) {
      for (const cmd of plugin.commands) {
        rmSync(join(this.binDir, cmd), { force: true });
      }
      rmSync(join(this.pluginsDir, id), { recursive: true, force: true });
    }
    this.plugins = this.plugins.filter((p) => p.id !== id);
    this.save();
  }
}
