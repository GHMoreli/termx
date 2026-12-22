import { execFile } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { reverse as dnsReverse } from 'node:dns/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Socket } from 'node:net';
import { join } from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type { LanHostResult, LocalPortEntry, ScanResult, WolHost } from '../../shared/types';

export function buildWolMagicPacket(macAddress: string): Buffer {
  const clean = macAddress.replace(/[^a-fA-F0-9]/g, '');
  if (clean.length !== 12) {
    throw new Error('O endereço MAC deve conter 12 dígitos hexadecimais (ex.: AA:BB:CC:DD:EE:FF)');
  }
  const macBytes = Buffer.from(clean, 'hex');
  const packet = Buffer.alloc(6 + 16 * 6);
  packet.fill(0xff, 0, 6);
  for (let i = 0; i < 16; i++) {
    macBytes.copy(packet, 6 + i * 6);
  }
  return packet;
}

export function sendWakeOnLan(macAddress: string, broadcastIp = '255.255.255.255', port = 9): Promise<void> {
  const packet = buildWolMagicPacket(macAddress);
  return new Promise((resolve, reject) => {
    const udp = createSocket('udp4');
    udp.once('error', (err) => {
      udp.close();
      reject(err);
    });
    udp.bind(0, () => {
      udp.setBroadcast(true);
      udp.send(packet, 0, packet.length, port, broadcastIp, (err) => {
        udp.close();
        if (err) reject(err);
        else resolve();
      });
    });
  });
}

export function expandIpRange(spec: string): string[] {
  const trimmed = spec.trim();
  // CIDR /24 shortcut: e.g. 192.168.1.0/24
  const cidr = trimmed.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}\/24$/);
  if (cidr) {
    return Array.from({ length: 254 }, (_, i) => `${cidr[1]}.${i + 1}`);
  }
  // Range: e.g. 192.168.1.1-50
  const rng = trimmed.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})-(\d{1,3})$/);
  if (rng) {
    const start = Math.max(1, Number.parseInt(rng[2], 10));
    const end = Math.min(254, Number.parseInt(rng[3], 10));
    const ips: string[] = [];
    for (let i = start; i <= end; i++) ips.push(`${rng[1]}.${i}`);
    return ips;
  }
  return trimmed ? [trimmed] : [];
}

function splitAddressPort(token: string): { address: string; port: number } {
  const lastColon = token.lastIndexOf(':');
  if (lastColon < 0) return { address: token, port: 0 };
  const address = token.slice(0, lastColon).replace(/^\[|\]$/g, '');
  const port = Number.parseInt(token.slice(lastColon + 1), 10) || 0;
  return { address, port };
}

export function parseNetstatOutput(netstatText: string, tasklistCsv: string): LocalPortEntry[] {
  const pidMap = new Map<number, string>();
  for (const line of tasklistCsv.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('"')) continue;
    const cols = trimmed.split('","').map((c) => c.replace(/^"|"$/g, ''));
    const name = cols[0];
    const pid = Number.parseInt(cols[1] || '', 10);
    if (name && !Number.isNaN(pid)) {
      pidMap.set(pid, name);
    }
  }

  const entries: LocalPortEntry[] = [];
  for (const rawLine of netstatText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('TCP') && !line.startsWith('UDP')) continue;
    const cols = line.split(/\s+/);
    const protocol = cols[0];
    if (protocol === 'TCP' && cols.length >= 5) {
      const local = splitAddressPort(cols[1]);
      const remote = splitAddressPort(cols[2]);
      const pid = Number.parseInt(cols[4], 10) || 0;
      entries.push({
        protocol,
        localAddress: local.address,
        localPort: local.port,
        remoteAddress: `${remote.address}:${remote.port}`,
        state: cols[3],
        pid,
        processName: pidMap.get(pid) || 'System'
      });
    } else if (protocol === 'UDP' && cols.length >= 4) {
      const local = splitAddressPort(cols[1]);
      const pid = Number.parseInt(cols[3], 10) || 0;
      entries.push({
        protocol,
        localAddress: local.address,
        localPort: local.port,
        remoteAddress: cols[2],
        state: 'STATELESS',
        pid,
        processName: pidMap.get(pid) || 'System'
      });
    }
  }
  return entries;
}

function execAsync(file: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && !stdout) reject(err);
      else resolve(stdout || stderr);
    });
  });
}

export async function getLocalOpenPorts(): Promise<LocalPortEntry[]> {
  const [netstatText, tasklistCsv] = await Promise.all([
    execAsync('netstat.exe', ['-ano']),
    execAsync('tasklist.exe', ['/FO', 'CSV', '/NH']).catch(() => '')
  ]);
  return parseNetstatOutput(netstatText, tasklistCsv);
}

export function killLocalPid(pid: number): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 0) {
    return Promise.reject(new Error('PID inválido'));
  }
  return execAsync('taskkill.exe', ['/PID', String(pid), '/F']).then(() => undefined);
}

function probeTcpPort(host: string, port: number, timeoutMs: number): Promise<ScanResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new Socket();
    let done = false;
    let banner = '';

    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({
        host,
        port,
        open,
        latencyMs: Date.now() - start,
        banner: banner.trim() || undefined
      });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      setTimeout(() => finish(true), 120);
    });
    socket.on('data', (chunk) => {
      if (banner.length < 120) {
        banner += chunk.toString('utf8').replace(/[\r\n]+/g, ' ');
      }
    });
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export async function scanPorts(host: string, ports: number[], timeoutMs = 800): Promise<ScanResult[]> {
  const uniquePorts = [...new Set(ports.filter((p) => p > 0 && p <= 65535))];
  const results: ScanResult[] = [];
  const batchSize = 25;

  for (let i = 0; i < uniquePorts.length; i += batchSize) {
    const slice = uniquePorts.slice(i, i + batchSize);
    const batch = await Promise.all(slice.map((p) => probeTcpPort(host, p, timeoutMs)));
    results.push(...batch);
  }
  return results;
}

async function pingSingleHost(ip: string): Promise<{ alive: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    const out = await execAsync('ping.exe', ['-n', '1', '-w', '400', ip]);
    const alive = /TTL=/i.test(out);
    return { alive, latencyMs: Date.now() - start };
  } catch {
    return { alive: false, latencyMs: Date.now() - start };
  }
}

async function loadArpTable(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const out = await execAsync('arp.exe', ['-a']);
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F-]{17})/);
      if (m) map.set(m[1], m[2].replace(/-/g, ':').toUpperCase());
    }
  } catch {
    // Ignore ARP failure
  }
  return map;
}

export async function scanLanSubnet(spec: string): Promise<LanHostResult[]> {
  const ips = expandIpRange(spec).slice(0, 254);
  const aliveList: LanHostResult[] = [];
  const batchSize = 32;

  for (let i = 0; i < ips.length; i += batchSize) {
    const slice = ips.slice(i, i + batchSize);
    const results = await Promise.all(
      slice.map(async (ip) => {
        const { alive, latencyMs } = await pingSingleHost(ip);
        return alive ? { ip, alive: true, latencyMs } : null;
      })
    );
    for (const r of results) if (r) aliveList.push(r);
  }

  const arp = await loadArpTable();
  await Promise.all(
    aliveList.map(async (h) => {
      h.mac = arp.get(h.ip);
      try {
        const names = await dnsReverse(h.ip);
        if (names[0]) h.hostname = names[0];
      } catch {
        // Reverse DNS optional
      }
    })
  );

  return aliveList;
}

export function runPing(host: string): Promise<string> {
  return execAsync('ping.exe', ['-n', '4', host]);
}

export function runTraceroute(host: string): Promise<string> {
  return execAsync('tracert.exe', ['-d', '-h', '20', host]);
}

export function detectPacketCaptureTool(): { tool: string; path: string } | null {
  const candidates = [
    { tool: 'Wireshark tshark', path: 'C:\\Program Files\\Wireshark\\tshark.exe' },
    { tool: 'Windows Packet Monitor (pktmon)', path: 'C:\\Windows\\System32\\pktmon.exe' }
  ];
  return candidates.find((c) => existsSync(c.path)) ?? null;
}

export async function runPacketCaptureSample(interfaceName = '1'): Promise<string> {
  const tshark = 'C:\\Program Files\\Wireshark\\tshark.exe';
  if (existsSync(tshark)) {
    return execAsync(tshark, ['-i', interfaceName, '-c', '40', '-T', 'fields', '-e', 'frame.number', '-e', 'ip.src', '-e', 'ip.dst', '-e', '_ws.col.Protocol', '-e', '_ws.col.Info']);
  }
  // Fallback when Wireshark/tshark is absent: live TCP/UDP socket snapshot
  const out = await execAsync('netstat.exe', ['-ano', '-p', 'TCP']);
  return `[tshark não encontrado — exibindo conexões TCP ativas]\n\n${out}`;
}

export class WolStore {
  private readonly filePath: string;
  private hosts: WolHost[] = [];

  constructor(dataDir: string) {
    this.filePath = join(dataDir, 'wol-hosts.json');
    if (existsSync(this.filePath)) {
      try {
        this.hosts = JSON.parse(readFileSync(this.filePath, 'utf8')) as WolHost[];
      } catch {
        this.hosts = [];
      }
    }
  }

  private persist(): void {
    writeFileSync(this.filePath, JSON.stringify(this.hosts, null, 2), 'utf8');
  }

  list(): WolHost[] {
    return [...this.hosts];
  }

  save(input: Omit<WolHost, 'id'> & { id?: string }): WolHost {
    const idx = input.id ? this.hosts.findIndex((h) => h.id === input.id) : -1;
    if (idx >= 0) {
      this.hosts[idx] = { ...this.hosts[idx], ...input, id: this.hosts[idx].id };
      this.persist();
      return this.hosts[idx];
    }
    const created: WolHost = { ...input, id: input.id || uuidv4() };
    this.hosts.push(created);
    this.persist();
    return created;
  }

  delete(id: string): void {
    this.hosts = this.hosts.filter((h) => h.id !== id);
    this.persist();
  }
}
