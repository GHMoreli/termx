import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type {
  LocalShellType,
  MacroStep,
  SessionConfig,
  SessionProtocol,
  TunnelConfig,
  TunnelType
} from '../../shared/types';

export interface ParsedExternalBundle {
  folders: Array<{ path: string }>;
  sessions: Array<
    Omit<SessionConfig, 'id' | 'folderId' | 'createdAt' | 'updatedAt'> & { folderPath: string }
  >;
  tunnels: Array<
    Omit<TunnelConfig, 'id' | 'sessionId' | 'createdAt'> & { sessionName?: string; sessionHost?: string }
  >;
  macros: Array<{ name: string; description?: string; steps: MacroStep[] }>;
}

const DEFAULT_PORT_BY_PROTO: Partial<Record<SessionProtocol, number>> = {
  ssh: 22,
  scp: 22,
  mosh: 22,
  telnet: 23,
  rlogin: 513,
  rsh: 514,
  rdp: 3389,
  vnc: 5900,
  ftp: 21
};

function scanDirForMobaIni(dir: string, out: Set<string>): void {
  if (!dir || !existsSync(dir)) return;
  try {
    const direct = join(dir, 'MobaXterm.ini');
    if (existsSync(direct)) out.add(direct);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (/^mobaxterm/i.test(entry.name)) {
        const nested = join(dir, entry.name, 'MobaXterm.ini');
        if (existsSync(nested)) out.add(nested);
      }
    }
  } catch {
    // Ignore permission errors while scanning user/system folders
  }
}

export function discoverMobaIniPaths(): string[] {
  const found = new Set<string>();
  const home = homedir();
  const appData = process.env.APPDATA || '';

  const exactCandidates = [
    appData ? join(appData, 'MobaXterm', 'MobaXterm.ini') : '',
    join(home, 'Documents', 'MobaXterm', 'MobaXterm.ini'),
    process.env.PORTABLE_EXECUTABLE_DIR ? join(process.env.PORTABLE_EXECUTABLE_DIR, 'MobaXterm.ini') : '',
    join(dirname(process.execPath), 'MobaXterm.ini')
  ];
  for (const p of exactCandidates) {
    if (p && existsSync(p)) found.add(p);
  }

  scanDirForMobaIni(join(home, 'Downloads'), found);
  scanDirForMobaIni(join(home, 'Desktop'), found);
  scanDirForMobaIni('C:\\', found);

  if (process.platform === 'win32') {
    try {
      const regOut = execFileSync(
        'reg.exe',
        ['query', 'HKCU\\Software\\Mobatek\\MobaXterm', '/v', 'IniPath'],
        { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
      );
      const match = regOut.match(/IniPath\s+REG_(?:EXPAND_)?SZ\s+(.+)/i);
      if (match?.[1]) {
        const regPath = match[1].trim();
        if (existsSync(regPath)) found.add(regPath);
      }
    } catch {
      // Registry key absent — normal when portable or not installed
    }
  }

  return [...found];
}

function mapMobaProtoId(protoId: string): SessionProtocol | null {
  switch (protoId) {
    case '0':
      return 'ssh';
    case '1':
      return 'telnet';
    case '2':
      return 'rsh';
    case '3':
      return 'xdmcp';
    case '4':
      return 'rdp';
    case '5':
      return 'vnc';
    case '6':
      return 'ftp';
    case '7':
      return 'ssh'; // SFTP bookmark -> SSH session with autoOpenSftp enabled
    case '8':
      return 'serial';
    case '9':
    case '10':
      return 'local';
    case '11':
      return 'web';
    case '12':
      return 'mosh';
    case '13':
      return 'local'; // WSL
    case '14':
      return 'rlogin';
    default:
      return null;
  }
}

function normalizeFolderPath(subRep: string): string {
  return subRep.replace(/\\+/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

function parseMacroTokens(raw: string): MacroStep[] {
  const steps: MacroStep[] = [];
  const tokenRe = /(<RETURN>|<ENTER>|<TAB>|<SPACE>|<WAIT:(\d+)>|<SLEEP:(\d+)>|\\r|\\n)/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(raw)) !== null) {
    if (match.index > cursor) {
      const text = raw.slice(cursor, match.index);
      if (text) steps.push({ type: 'input', data: text });
    }
    const token = match[1].toUpperCase();
    if (token === '<RETURN>' || token === '<ENTER>' || token === '\\R' || token === '\\N') {
      steps.push({ type: 'input', data: '\r' });
    } else if (token === '<TAB>') {
      steps.push({ type: 'input', data: '\t' });
    } else if (token === '<SPACE>') {
      steps.push({ type: 'input', data: ' ' });
    } else if (match[2] || match[3]) {
      const ms = Number.parseInt(match[2] || match[3], 10);
      if (ms > 0) steps.push({ type: 'delay', ms });
    }
    cursor = match.index + match[0].length;
  }

  if (cursor < raw.length) {
    steps.push({ type: 'input', data: raw.slice(cursor) });
  }
  return steps;
}

function inferLocalShell(hint: string): LocalShellType {
  const lower = hint.toLowerCase();
  if (lower.includes('powershell 7') || lower.includes('pwsh')) return 'pwsh';
  if (lower.includes('powershell')) return 'powershell';
  if (lower.includes('cmd')) return 'cmd';
  if (lower.includes('wsl') || lower.includes('ubuntu') || lower.includes('debian')) return 'wsl';
  return 'bash';
}

export function parseMobaIni(iniText: string): ParsedExternalBundle {
  const lines = iniText.split(/\r?\n/);
  const folderSet = new Set<string>();
  const sessions: ParsedExternalBundle['sessions'] = [];
  const tunnels: ParsedExternalBundle['tunnels'] = [];
  const macros: ParsedExternalBundle['macros'] = [];

  let section = '';
  let currentSubRep = '';

  const registerFolder = (folderPath: string) => {
    if (!folderPath) return;
    const parts = folderPath.split('/').filter(Boolean);
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      folderSet.add(acc);
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim();
      currentSubRep = '';
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();

    if (/^Bookmarks(_\d+)?$/i.test(section)) {
      if (key === 'SubRep') {
        currentSubRep = normalizeFolderPath(val);
        registerFolder(currentSubRep);
        continue;
      }
      if (key === 'ImgNum') continue;
      if (!val.startsWith('#')) continue;

      const secondHash = val.indexOf('#', 1);
      if (secondHash < 0) continue;
      const rest = val.slice(secondHash + 1);
      const fields = rest.split('%');
      const protoId = fields[0]?.trim() || '';
      const protocol = mapMobaProtoId(protoId);
      if (!protocol) continue;

      const f1 = fields[1]?.trim() || '';
      const f2 = fields[2]?.trim() || '';
      const f3 = fields[3]?.trim() || '';
      const f4 = fields[4]?.trim() || '';
      const f5 = fields[5]?.trim() || '';

      if (protocol === 'local') {
        const localShell: LocalShellType = protoId === '13' ? 'wsl' : inferLocalShell(`${key} ${f1}`);
        sessions.push({
          name: key,
          folderPath: currentSubRep,
          protocol: 'local',
          localShell,
          cwd: f2 && !/^\d+$/.test(f2) ? f2 : undefined,
          syntaxHighlight: true,
          syntaxProfile: 'universal',
          autoOpenSftp: false,
          enableMonitor: false
        });
        continue;
      }

      if (protocol === 'serial') {
        const serialPort = f1 || 'COM1';
        const baud = Number.parseInt(f2 || '115200', 10) || 115200;
        sessions.push({
          name: key,
          folderPath: currentSubRep,
          protocol: 'serial',
          serialPort,
          serialBaudRate: baud,
          serialDataBits: 8,
          serialStopBits: 1,
          serialParity: 'none',
          syntaxHighlight: true,
          syntaxProfile: 'universal',
          autoOpenSftp: false,
          enableMonitor: false
        });
        continue;
      }

      if (protocol === 'web') {
        if (!f1) continue;
        const webUrl = /^https?:\/\//i.test(f1) ? f1 : `https://${f1}`;
        sessions.push({
          name: key,
          folderPath: currentSubRep,
          protocol: 'web',
          webUrl,
          syntaxHighlight: false,
          syntaxProfile: 'off',
          autoOpenSftp: false,
          enableMonitor: false
        });
        continue;
      }

      if (protocol === 'xdmcp') {
        sessions.push({
          name: key,
          folderPath: currentSubRep,
          protocol: 'xdmcp',
          host: f1 || '',
          xdmcpMode: f2 === '1' ? 'broadcast' : f2 === '2' ? 'indirect' : 'query',
          syntaxHighlight: false,
          syntaxProfile: 'off',
          autoOpenSftp: false,
          enableMonitor: false
        });
        continue;
      }

      // Network sessions: SSH / SFTP(7) / Telnet / Rsh / Rdp / Vnc / Ftp / Mosh / Rlogin
      const host = f1;
      if (!host) continue;
      const port = Number.parseInt(f2 || '', 10) || DEFAULT_PORT_BY_PROTO[protocol] || 22;
      const username = f3 || (protocol === 'vnc' ? undefined : 'root');
      const isKeyPath = (s: string) => Boolean(s) && (s.includes('\\') || s.includes('/') || /\.(ppk|pem|key)$/i.test(s));
      const privateKeyPath =
        protocol === 'ssh' && isKeyPath(f5) ? f5 : protocol === 'ssh' && isKeyPath(f4) ? f4 : undefined;
      const remoteCommand = protocol === 'rsh' && f4 ? f4 : protocol === 'rsh' ? 'sh -i' : undefined;
      const x11Forwarding = protocol === 'ssh' ? fields[6] === '1' || fields[7] === '1' : undefined;

      sessions.push({
        name: key,
        folderPath: currentSubRep,
        protocol,
        host,
        port,
        username,
        authType: protocol === 'ssh' ? (privateKeyPath ? 'key' : 'password') : undefined,
        privateKeyPath,
        x11Forwarding,
        remoteCommand,
        keepAliveSec: 30,
        syntaxHighlight: protocol === 'ssh' || protocol === 'telnet' || protocol === 'rlogin' || protocol === 'rsh' || protocol === 'mosh',
        syntaxProfile:
          protocol === 'ssh' || protocol === 'telnet' || protocol === 'rlogin' || protocol === 'rsh' || protocol === 'mosh'
            ? 'universal'
            : 'off',
        autoOpenSftp: protocol === 'ssh',
        enableMonitor: protocol === 'ssh'
      });
    } else if (/^(SSHTunnels|Tunnels)$/i.test(section)) {
      // Common MobaXterm format: TunnelName=localPort%destHost%destPort%sshServer%sshUser%sshPort%typeFlag
      const parts = val.split('%');
      const bindPort = Number.parseInt(parts[0] || '', 10);
      if (Number.isNaN(bindPort) || bindPort <= 0) continue;
      const typeFlag = (parts[6] || parts[1] || '').toLowerCase();
      let type: TunnelType = 'local';
      if (typeFlag === 'r' || typeFlag === 'remote' || typeFlag === '1') type = 'remote';
      else if (typeFlag === 'd' || typeFlag === 'dynamic' || typeFlag === 'socks' || typeFlag === '2') type = 'dynamic';

      const destHost = type === 'dynamic' ? '0.0.0.0' : parts[1]?.trim() || '127.0.0.1';
      const destPort = type === 'dynamic' ? 0 : Number.parseInt(parts[2] || '0', 10) || 80;
      const sshHost = parts[3]?.trim() || undefined;
      tunnels.push({
        name: key,
        type,
        bindHost: '127.0.0.1',
        bindPort,
        destHost,
        destPort,
        autoStart: false,
        sessionHost: sshHost
      });
    } else if (/^Macros$/i.test(section)) {
      const steps = parseMacroTokens(val);
      if (steps.length > 0) {
        macros.push({ name: key, description: 'Importada de arquivo INI', steps });
      }
    }
  }

  return {
    folders: [...folderSet].sort().map((path) => ({ path })),
    sessions,
    tunnels,
    macros
  };
}

export function parseOpenSshConfig(configText: string): ParsedExternalBundle {
  const folderPath = 'OpenSSH Config';
  const sessions: ParsedExternalBundle['sessions'] = [];
  let current: { alias: string; host?: string; user?: string; port?: number; key?: string } | null = null;

  const flush = () => {
    if (!current || !current.alias || /[*?]/.test(current.alias)) return;
    const host = current.host || current.alias;
    sessions.push({
      name: current.alias,
      folderPath,
      protocol: 'ssh',
      host,
      port: current.port || 22,
      username: current.user || 'root',
      authType: current.key ? 'key' : 'password',
      privateKeyPath: current.key,
      keepAliveSec: 30,
      syntaxHighlight: true,
      syntaxProfile: 'universal',
      autoOpenSftp: true,
      enableMonitor: true
    });
  };

  for (const rawLine of configText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^(\S+)\s+(.*)$/);
    if (!m) continue;
    const directive = m[1].toLowerCase();
    const arg = m[2].trim();

    if (directive === 'host') {
      flush();
      const firstAlias = arg.split(/\s+/)[0];
      current = firstAlias ? { alias: firstAlias } : null;
    } else if (current) {
      if (directive === 'hostname') current.host = arg;
      else if (directive === 'user') current.user = arg;
      else if (directive === 'port') current.port = Number.parseInt(arg, 10) || 22;
      else if (directive === 'identityfile') {
        current.key = arg.replace(/^~(?=[\\/]|$)/, homedir()).replace(/^"|"$/g, '');
      }
    }
  }
  flush();

  return {
    folders: sessions.length > 0 ? [{ path: folderPath }] : [],
    sessions,
    tunnels: [],
    macros: []
  };
}

export function parsePuttySessionRegOutput(sessionName: string, regOutput: string): ParsedExternalBundle['sessions'][number] | null {
  const decodedName = decodeURIComponent(sessionName);
  if (decodedName === 'Default Settings') return null;

  const getValue = (name: string): string | undefined => {
    const m = regOutput.match(new RegExp(`^\\s*${name}\\s+REG_\\w+\\s+(.+)$`, 'mi'));
    return m?.[1]?.trim();
  };

  const protoRaw = (getValue('Protocol') || 'ssh').toLowerCase();
  const host = getValue('HostName');
  const portHex = getValue('PortNumber');
  const port = portHex?.startsWith('0x') ? Number.parseInt(portHex, 16) : Number.parseInt(portHex || '', 10);
  const user = getValue('UserName') || 'root';
  const ppk = getValue('PublicKeyFile');

  if (protoRaw === 'serial') {
    const serialLine = getValue('SerialLine') || 'COM1';
    const speedHex = getValue('SerialSpeed');
    const baud = speedHex?.startsWith('0x') ? Number.parseInt(speedHex, 16) : Number.parseInt(speedHex || '115200', 10) || 115200;
    return {
      name: decodedName,
      folderPath: 'PuTTY sessions',
      protocol: 'serial',
      serialPort: serialLine,
      serialBaudRate: baud,
      serialDataBits: 8,
      serialStopBits: 1,
      serialParity: 'none',
      syntaxHighlight: true,
      syntaxProfile: 'universal',
      autoOpenSftp: false,
      enableMonitor: false
    };
  }

  if (!host) return null;
  const protocol: SessionProtocol = protoRaw === 'telnet' ? 'telnet' : protoRaw === 'rlogin' ? 'rlogin' : 'ssh';
  return {
    name: decodedName,
    folderPath: 'PuTTY sessions',
    protocol,
    host,
    port: port || DEFAULT_PORT_BY_PROTO[protocol] || 22,
    username: user,
    authType: protocol === 'ssh' ? (ppk ? 'key' : 'password') : undefined,
    privateKeyPath: protocol === 'ssh' && ppk ? ppk : undefined,
    keepAliveSec: 30,
    syntaxHighlight: true,
    syntaxProfile: 'universal',
    autoOpenSftp: protocol === 'ssh',
    enableMonitor: protocol === 'ssh'
  };
}

export function discoverPuttyRegistrySessions(): ParsedExternalBundle {
  if (process.platform !== 'win32') {
    return { folders: [], sessions: [], tunnels: [], macros: [] };
  }
  const sessions: ParsedExternalBundle['sessions'] = [];
  try {
    const rootOut = execFileSync(
      'reg.exe',
      ['query', 'HKCU\\Software\\SimonTatham\\PuTTY\\Sessions'],
      { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const subKeys = rootOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('HKEY_CURRENT_USER\\Software\\SimonTatham\\PuTTY\\Sessions\\'));

    for (const subKey of subKeys) {
      const name = subKey.split('\\').pop() || '';
      if (!name || decodeURIComponent(name) === 'Default Settings') continue;
      try {
        const detail = execFileSync('reg.exe', ['query', subKey], {
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore']
        });
        const parsed = parsePuttySessionRegOutput(name, detail);
        if (parsed) sessions.push(parsed);
      } catch {
        // Skip unreadable subkey
      }
    }
  } catch {
    // PuTTY registry path absent
  }

  return {
    folders: sessions.length > 0 ? [{ path: 'PuTTY sessions' }] : [],
    sessions,
    tunnels: [],
    macros: []
  };
}

export function discoverAllExternalSources(): Array<{ source: string; bundle: ParsedExternalBundle }> {
  const results: Array<{ source: string; bundle: ParsedExternalBundle }> = [];

  for (const iniPath of discoverMobaIniPaths()) {
    try {
      const raw = readFileSync(iniPath, 'utf8');
      results.push({ source: iniPath, bundle: parseMobaIni(raw) });
    } catch {
      // Ignore unreadable INI
    }
  }

  const puttyBundle = discoverPuttyRegistrySessions();
  if (puttyBundle.sessions.length > 0) {
    results.push({ source: 'PuTTY Registry', bundle: puttyBundle });
  }

  const sshConfigPath = join(homedir(), '.ssh', 'config');
  if (existsSync(sshConfigPath)) {
    try {
      const sshBundle = parseOpenSshConfig(readFileSync(sshConfigPath, 'utf8'));
      if (sshBundle.sessions.length > 0) {
        results.push({ source: sshConfigPath, bundle: sshBundle });
      }
    } catch {
      // Ignore unreadable ssh config
    }
  }

  return results;
}
