import type { LocalShellType, SessionProtocol } from '../../shared/types';

export interface QuickConnectTarget {
  protocol: SessionProtocol;
  localShell?: LocalShellType;
  host?: string;
  port?: number;
  username?: string;
  ftpSecure?: boolean;
  serialPort?: string;
  serialBaudRate?: number;
  webUrl?: string;
}

const LOCAL_SHELLS = new Set<LocalShellType>(['wsl', 'cmd', 'pwsh', 'powershell', 'bash']);

function parseUserHostPort(raw: string, defaultPort: number): {
  username?: string;
  host: string;
  port: number;
} | null {
  const cleaned = raw.trim().replace(/\/.*$/, '');
  if (!cleaned) return null;
  let username: string | undefined;
  let hostPort = cleaned;
  const atIdx = cleaned.lastIndexOf('@');
  if (atIdx >= 0) {
    username = cleaned.slice(0, atIdx).trim() || undefined;
    hostPort = cleaned.slice(atIdx + 1).trim();
  }
  if (!hostPort) return null;

  let host = hostPort;
  let port = defaultPort;

  if (hostPort.startsWith('[')) {
    const closeIdx = hostPort.indexOf(']');
    if (closeIdx > 0) {
      host = hostPort.slice(1, closeIdx);
      const rest = hostPort.slice(closeIdx + 1);
      if (rest.startsWith(':')) {
        const parsed = Number.parseInt(rest.slice(1), 10);
        if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 65535) port = parsed;
      }
    }
  } else {
    const colonIdx = hostPort.lastIndexOf(':');
    if (colonIdx > 0) {
      const maybePort = hostPort.slice(colonIdx + 1);
      const parsed = Number.parseInt(maybePort, 10);
      if (/^\d+$/.test(maybePort) && parsed > 0 && parsed <= 65535) {
        host = hostPort.slice(0, colonIdx);
        port = parsed;
      }
    }
  }

  if (!host) return null;
  return { username, host, port };
}

export function parseQuickConnect(spec: string): QuickConnectTarget | null {
  const raw = spec.trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();
  if (LOCAL_SHELLS.has(lower as LocalShellType)) {
    return { protocol: 'local', localShell: lower as LocalShellType };
  }

  const serialMatch = raw.match(/^(COM\d{1,2})(?::(\d+))?$/i);
  if (serialMatch) {
    const baud = serialMatch[2] ? Number.parseInt(serialMatch[2], 10) : 115200;
    return {
      protocol: 'serial',
      serialPort: serialMatch[1].toUpperCase(),
      serialBaudRate: baud > 0 ? baud : 115200
    };
  }

  if (/^https?:\/\//i.test(raw)) {
    return { protocol: 'web', webUrl: raw };
  }

  const schemeMatch = raw.match(/^(ssh|telnet|ftp|ftps|vnc|rdp):\/\/(.*)$/i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const rest = schemeMatch[2].trim();
    if (!rest) return null;
    const defaults: Record<string, { protocol: SessionProtocol; port: number; ftpSecure?: boolean }> = {
      ssh: { protocol: 'ssh', port: 22 },
      telnet: { protocol: 'telnet', port: 23 },
      ftp: { protocol: 'ftp', port: 21, ftpSecure: false },
      ftps: { protocol: 'ftp', port: 21, ftpSecure: true },
      vnc: { protocol: 'vnc', port: 5900 },
      rdp: { protocol: 'rdp', port: 3389 }
    };
    const meta = defaults[scheme];
    const parsed = parseUserHostPort(rest, meta.port);
    if (!parsed) return null;
    return {
      protocol: meta.protocol,
      host: parsed.host,
      port: parsed.port,
      username: parsed.username,
      ...(meta.ftpSecure !== undefined ? { ftpSecure: meta.ftpSecure } : {})
    };
  }

  const cmdMatch = raw.match(/^(ssh|telnet)\s+(\S+)(?:\s+(\d+))?$/i);
  if (cmdMatch) {
    const proto = cmdMatch[1].toLowerCase() as 'ssh' | 'telnet';
    const defPort = proto === 'ssh' ? 22 : 23;
    const explicitPort = cmdMatch[3] ? Number.parseInt(cmdMatch[3], 10) : defPort;
    const parsed = parseUserHostPort(cmdMatch[2], explicitPort > 0 && explicitPort <= 65535 ? explicitPort : defPort);
    if (!parsed) return null;
    return {
      protocol: proto,
      host: parsed.host,
      port: parsed.port,
      username: parsed.username ?? (proto === 'ssh' ? 'root' : undefined)
    };
  }

  const fallback = parseUserHostPort(raw, 22);
  if (!fallback) return null;
  return {
    protocol: 'ssh',
    host: fallback.host,
    port: fallback.port,
    username: fallback.username ?? 'root'
  };
}
