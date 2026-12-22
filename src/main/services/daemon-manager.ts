import { exec } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { createSocket, type Socket as UdpSocket } from 'node:dgram';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import {
  connect as netConnect,
  createServer as createTcpServer,
  type Server as TcpServer,
  type Socket as TcpSocket
} from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import type { BrowserWindow } from 'electron';
import { Server as SshServer } from 'ssh2';
import { v4 as uuidv4 } from 'uuid';
import { IPC } from '../../shared/ipc-channels';
import type { CronJobConfig, DaemonConfig, DaemonStatus, DaemonType } from '../../shared/types';

export interface TftpPacket {
  opcode: number;
  filename?: string;
  mode?: string;
  block?: number;
  data?: Buffer;
}

export function parseTftpPacket(buf: Buffer): TftpPacket | null {
  if (buf.length < 2) return null;
  const opcode = buf.readUInt16BE(0);
  if (opcode === 1 || opcode === 2) {
    const firstZero = buf.indexOf(0, 2);
    if (firstZero < 0) return null;
    const filename = buf.subarray(2, firstZero).toString('utf8');
    const secondZero = buf.indexOf(0, firstZero + 1);
    const mode = secondZero > firstZero ? buf.subarray(firstZero + 1, secondZero).toString('utf8') : 'octet';
    return { opcode, filename, mode };
  }
  if (opcode === 3 && buf.length >= 4) {
    return { opcode, block: buf.readUInt16BE(2), data: buf.subarray(4) };
  }
  if (opcode === 4 && buf.length >= 4) {
    return { opcode, block: buf.readUInt16BE(2) };
  }
  return { opcode };
}

export function buildTftpDataPacket(block: number, payload: Buffer): Buffer {
  const hdr = Buffer.alloc(4);
  hdr.writeUInt16BE(3, 0);
  hdr.writeUInt16BE(block & 0xffff, 2);
  return Buffer.concat([hdr, payload]);
}

export function buildTftpAckPacket(block: number): Buffer {
  const hdr = Buffer.alloc(4);
  hdr.writeUInt16BE(4, 0);
  hdr.writeUInt16BE(block & 0xffff, 2);
  return hdr;
}

function matchCronField(field: string, value: number): boolean {
  if (field === '*') return true;
  for (const part of field.split(',')) {
    if (part.startsWith('*/')) {
      const step = Number.parseInt(part.slice(2), 10);
      if (step > 0 && value % step === 0) return true;
    } else if (part.includes('-')) {
      const [a, b] = part.split('-').map((n) => Number.parseInt(n, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && value >= a && value <= b) return true;
    } else {
      const exact = Number.parseInt(part, 10);
      if (exact === value) return true;
    }
  }
  return false;
}

export function matchesCronExpression(expr: string, date: Date): boolean {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const [min, hour, dom, mon, dow] = parts;
  return (
    matchCronField(min, date.getMinutes()) &&
    matchCronField(hour, date.getHours()) &&
    matchCronField(dom, date.getDate()) &&
    matchCronField(mon, date.getMonth() + 1) &&
    matchCronField(dow, date.getDay())
  );
}

interface DaemonInstance {
  status: DaemonStatus;
  stop: () => void;
}

const DEFAULT_PORTS: Record<DaemonType, number> = {
  http: 8080,
  webdav: 8088,
  ftp: 2121,
  tftp: 6969,
  ssh: 2222,
  telnet: 2323,
  'tcp-proxy': 9000
};

export class DaemonManager {
  private readonly instances = new Map<DaemonType, DaemonInstance>();
  private readonly dataDir: string;
  private readonly getWindow: () => BrowserWindow | null;
  private cronJobs: CronJobConfig[] = [];
  private cronTimer: NodeJS.Timeout | null = null;
  private lastCronMinute = '';

  constructor(dataDir: string, getWindow: () => BrowserWindow | null) {
    this.dataDir = dataDir;
    this.getWindow = getWindow;
    this.loadCronJobs();
    this.startCronLoop();
  }

  private cronFile(): string {
    return join(this.dataDir, 'cron-jobs.json');
  }

  private loadCronJobs(): void {
    const f = this.cronFile();
    if (!existsSync(f)) return;
    try {
      this.cronJobs = JSON.parse(readFileSync(f, 'utf8')) as CronJobConfig[];
    } catch {
      this.cronJobs = [];
    }
  }

  private saveCronFile(): void {
    writeFileSync(this.cronFile(), JSON.stringify(this.cronJobs, null, 2), 'utf8');
  }

  listCronJobs(): CronJobConfig[] {
    return [...this.cronJobs];
  }

  saveCronJob(input: Omit<CronJobConfig, 'id'> & { id?: string }): CronJobConfig {
    const idx = input.id ? this.cronJobs.findIndex((c) => c.id === input.id) : -1;
    if (idx >= 0) {
      this.cronJobs[idx] = { ...this.cronJobs[idx], ...input, id: this.cronJobs[idx].id };
      this.saveCronFile();
      return this.cronJobs[idx];
    }
    const created: CronJobConfig = { ...input, id: input.id || uuidv4() };
    this.cronJobs.push(created);
    this.saveCronFile();
    return created;
  }

  deleteCronJob(id: string): void {
    this.cronJobs = this.cronJobs.filter((c) => c.id !== id);
    this.saveCronFile();
  }

  private startCronLoop(): void {
    this.cronTimer = setInterval(() => {
      const now = new Date();
      const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
      if (minuteKey === this.lastCronMinute) return;
      this.lastCronMinute = minuteKey;

      for (const job of this.cronJobs) {
        if (!job.enabled || !matchesCronExpression(job.schedule, now)) continue;
        exec(job.command, { windowsHide: true }, (err, stdout, stderr) => {
          job.lastRunAt = Date.now();
          job.lastExitCode = err ? err.code ?? 1 : 0;
          job.lastOutput = (stdout || stderr || '').slice(0, 500);
          this.saveCronFile();
        });
      }
    }, 10000);
  }

  getAllStatuses(): DaemonStatus[] {
    const types: DaemonType[] = ['http', 'webdav', 'ftp', 'tftp', 'ssh', 'telnet', 'tcp-proxy'];
    return types.map((type) => {
      const inst = this.instances.get(type);
      return (
        inst?.status ?? {
          type,
          running: false,
          port: DEFAULT_PORTS[type],
          rootDir: this.dataDir,
          targetHost: type === 'tcp-proxy' ? '127.0.0.1' : undefined,
          targetPort: type === 'tcp-proxy' ? 80 : undefined,
          logs: []
        }
      );
    });
  }

  private log(type: DaemonType, line: string): void {
    const inst = this.instances.get(type);
    if (!inst) return;
    const stamp = new Date().toLocaleTimeString();
    inst.status.logs = [...inst.status.logs.slice(-49), `[${stamp}] ${line}`];
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.DAEMON_STATUS_EVENT, { ...inst.status });
    }
  }

  private safeJoin(rootDir: string, reqPath: string): string | null {
    const base = resolve(rootDir);
    const cleanRel = normalize(reqPath).replace(/^([/\\])+/, '');
    const full = resolve(base, cleanRel);
    if (!full.startsWith(base)) return null;
    return full;
  }

  async start(config: DaemonConfig): Promise<DaemonStatus> {
    this.stop(config.type);
    const rootDir = config.rootDir || this.dataDir;
    mkdirSync(rootDir, { recursive: true });

    const status: DaemonStatus = {
      type: config.type,
      running: true,
      port: config.port,
      rootDir,
      targetHost: config.targetHost,
      targetPort: config.targetPort,
      logs: []
    };

    if (config.type === 'http') {
      const server = await this.startHttp(config.port, rootDir, (msg) => this.log('http', msg));
      this.instances.set('http', { status, stop: () => server.close() });
    } else if (config.type === 'webdav') {
      const server = await this.startWebDav(config.port, rootDir, (msg) => this.log('webdav', msg));
      this.instances.set('webdav', { status, stop: () => server.close() });
    } else if (config.type === 'tftp') {
      const udp = await this.startTftp(config.port, rootDir, (msg) => this.log('tftp', msg));
      this.instances.set('tftp', { status, stop: () => udp.close() });
    } else if (config.type === 'ftp') {
      const tcp = await this.startFtp(config.port, rootDir, (msg) => this.log('ftp', msg));
      this.instances.set('ftp', { status, stop: () => tcp.close() });
    } else if (config.type === 'ssh') {
      const srv = await this.startSsh(
        config.port,
        rootDir,
        config.username || 'termx',
        config.password || 'termx',
        (msg) => this.log('ssh', msg)
      );
      this.instances.set('ssh', { status, stop: () => srv.close() });
    } else if (config.type === 'telnet') {
      const tcp = await this.startTelnet(config.port, (msg) => this.log('telnet', msg));
      this.instances.set('telnet', { status, stop: () => tcp.close() });
    } else if (config.type === 'tcp-proxy') {
      const tcp = await this.startTcpProxy(
        config.port,
        config.targetHost || '127.0.0.1',
        config.targetPort || 80,
        (msg) => this.log('tcp-proxy', msg)
      );
      this.instances.set('tcp-proxy', { status, stop: () => tcp.close() });
    }

    this.log(config.type, `Servidor ${config.type.toUpperCase()} iniciado na porta ${config.port}`);
    return { ...this.instances.get(config.type)!.status };
  }

  stop(type: DaemonType): DaemonStatus {
    const inst = this.instances.get(type);
    if (inst) {
      this.instances.delete(type);
      try {
        inst.stop();
      } catch {
        // Ignore
      }
      inst.status.running = false;
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.DAEMON_STATUS_EVENT, { ...inst.status });
      }
      return { ...inst.status };
    }
    return {
      type,
      running: false,
      port: DEFAULT_PORTS[type],
      rootDir: this.dataDir,
      logs: []
    };
  }

  stopAll(): void {
    if (this.cronTimer) clearInterval(this.cronTimer);
    for (const type of [...this.instances.keys()]) {
      this.stop(type);
    }
  }

  private startHttp(port: number, rootDir: string, onLog: (m: string) => void): Promise<HttpServer> {
    return new Promise((resolvePromise, reject) => {
      const server = createHttpServer((req, res) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const full = this.safeJoin(rootDir, urlPath);
        if (!full || !existsSync(full)) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        onLog(`${req.method} ${urlPath}`);
        const st = statSync(full);
        if (st.isDirectory()) {
          const items = readdirSync(full, { withFileTypes: true });
          const links = items
            .map((e) => {
              const href = `${urlPath.replace(/\/$/, '')}/${encodeURIComponent(e.name)}${e.isDirectory() ? '/' : ''}`;
              return `<li><a href="${href}" style="color:#38bdf8">${e.name}${e.isDirectory() ? '/' : ''}</a></li>`;
            })
            .join('');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<html><body style="font-family:Segoe UI,sans-serif;background:#0d0f12;color:#e8ecf2;padding:24px"><h3>TermX HTTP — ${urlPath}</h3><ul>${links}</ul></body></html>`);
          return;
        }
        const ext = extname(full).toLowerCase();
        const mime = ext === '.html' ? 'text/html' : ext === '.json' ? 'application/json' : 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime });
        createReadStream(full).pipe(res);
      });
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => resolvePromise(server));
    });
  }

  private startWebDav(port: number, rootDir: string, onLog: (m: string) => void): Promise<HttpServer> {
    const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return new Promise((resolvePromise, reject) => {
      const server = createHttpServer((req, res) => {
        const method = (req.method || 'GET').toUpperCase();
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const full = this.safeJoin(rootDir, urlPath);
        onLog(`${method} ${urlPath}`);
        res.setHeader('DAV', '1');
        res.setHeader('Allow', 'OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, PROPFIND');

        if (method === 'OPTIONS') {
          res.writeHead(200);
          return res.end();
        }
        if (!full) {
          res.writeHead(403);
          return res.end('Forbidden');
        }
        if (method === 'PROPFIND') {
          if (!existsSync(full)) {
            res.writeHead(404);
            return res.end();
          }
          const st = statSync(full);
          const entries = st.isDirectory()
            ? [
                { href: urlPath.endsWith('/') ? urlPath : `${urlPath}/`, isDir: true, size: 0, mtime: st.mtime },
                ...readdirSync(full, { withFileTypes: true }).map((e) => {
                  const est = statSync(join(full, e.name));
                  const base = urlPath.endsWith('/') ? urlPath : `${urlPath}/`;
                  return {
                    href: `${base}${encodeURIComponent(e.name)}${e.isDirectory() ? '/' : ''}`,
                    isDir: e.isDirectory(),
                    size: est.size,
                    mtime: est.mtime
                  };
                })
              ]
            : [{ href: urlPath, isDir: false, size: st.size, mtime: st.mtime }];

          const body =
            '<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">' +
            entries
              .map(
                (e) =>
                  `<D:response><D:href>${xmlEscape(e.href)}</D:href><D:propstat><D:prop>` +
                  `<D:resourcetype>${e.isDir ? '<D:collection/>' : ''}</D:resourcetype>` +
                  `<D:getcontentlength>${e.size}</D:getcontentlength>` +
                  `<D:getlastmodified>${e.mtime.toUTCString()}</D:getlastmodified>` +
                  `</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`
              )
              .join('') +
            '</D:multistatus>';
          res.writeHead(207, { 'Content-Type': 'application/xml; charset=utf-8' });
          return res.end(body);
        }
        if (method === 'GET' || method === 'HEAD') {
          if (!existsSync(full) || statSync(full).isDirectory()) {
            res.writeHead(existsSync(full) ? 200 : 404);
            return res.end();
          }
          res.writeHead(200, { 'Content-Length': statSync(full).size });
          if (method === 'HEAD') return res.end();
          return createReadStream(full).pipe(res);
        }
        if (method === 'PUT') {
          const ws = createWriteStream(full);
          req.pipe(ws);
          ws.once('finish', () => {
            res.writeHead(201);
            res.end();
          });
          ws.once('error', () => {
            res.writeHead(500);
            res.end();
          });
          return;
        }
        if (method === 'MKCOL') {
          mkdirSync(full, { recursive: true });
          res.writeHead(201);
          return res.end();
        }
        if (method === 'DELETE') {
          if (!existsSync(full)) {
            res.writeHead(404);
            return res.end();
          }
          rmSync(full, { recursive: true, force: true });
          res.writeHead(204);
          return res.end();
        }
        res.writeHead(405);
        res.end();
      });
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => resolvePromise(server));
    });
  }

  private startTftp(port: number, rootDir: string, onLog: (m: string) => void): Promise<UdpSocket> {
    interface ReadTransfer {
      data: Buffer;
      block: number;
    }
    interface WriteTransfer {
      target: string;
      chunks: Buffer[];
      expectedBlock: number;
    }
    const reads = new Map<string, ReadTransfer>();
    const writes = new Map<string, WriteTransfer>();

    return new Promise((resolvePromise, reject) => {
      const udp = createSocket('udp4');
      udp.once('error', reject);
      udp.on('message', (msg, rinfo) => {
        const peerKey = `${rinfo.address}:${rinfo.port}`;
        const pkt = parseTftpPacket(msg);
        if (!pkt) return;

        if (pkt.opcode === 1 && pkt.filename) {
          const full = this.safeJoin(rootDir, pkt.filename);
          if (!full || !existsSync(full) || statSync(full).isDirectory()) {
            const errPkt = Buffer.concat([Buffer.from([0, 5, 0, 1]), Buffer.from('File not found\0')]);
            udp.send(errPkt, rinfo.port, rinfo.address);
            return;
          }
          onLog(`RRQ ${pkt.filename} -> ${peerKey}`);
          const data = readFileSync(full);
          reads.set(peerKey, { data, block: 1 });
          udp.send(buildTftpDataPacket(1, data.subarray(0, 512)), rinfo.port, rinfo.address);
        } else if (pkt.opcode === 4 && pkt.block !== undefined) {
          const tr = reads.get(peerKey);
          if (!tr || pkt.block !== tr.block) return;
          const offset = tr.block * 512;
          if (offset > tr.data.length) {
            reads.delete(peerKey);
            return;
          }
          tr.block++;
          const slice = tr.data.subarray(offset, offset + 512);
          udp.send(buildTftpDataPacket(tr.block, slice), rinfo.port, rinfo.address);
          if (slice.length < 512) reads.delete(peerKey);
        } else if (pkt.opcode === 2 && pkt.filename) {
          const full = this.safeJoin(rootDir, pkt.filename);
          if (!full) return;
          onLog(`WRQ ${pkt.filename} <- ${peerKey}`);
          writes.set(peerKey, { target: full, chunks: [], expectedBlock: 1 });
          udp.send(buildTftpAckPacket(0), rinfo.port, rinfo.address);
        } else if (pkt.opcode === 3 && pkt.block !== undefined && pkt.data) {
          const wt = writes.get(peerKey);
          if (!wt || pkt.block !== wt.expectedBlock) return;
          wt.chunks.push(pkt.data);
          udp.send(buildTftpAckPacket(pkt.block), rinfo.port, rinfo.address);
          wt.expectedBlock++;
          if (pkt.data.length < 512) {
            writeFileSync(wt.target, Buffer.concat(wt.chunks));
            writes.delete(peerKey);
          }
        }
      });
      udp.bind(port, '0.0.0.0', () => resolvePromise(udp));
    });
  }

  private startFtp(port: number, rootDir: string, onLog: (m: string) => void): Promise<TcpServer> {
    return new Promise((resolvePromise, reject) => {
      const server = createTcpServer((ctrl) => {
        let cwd = rootDir;
        let pasvServer: TcpServer | null = null;
        let dataSocket: TcpSocket | null = null;
        let renameFrom: string | null = null;

        const send = (line: string) => {
          if (!ctrl.destroyed) ctrl.write(`${line}\r\n`);
        };
        ctrl.on('error', () => {
          pasvServer?.close();
          dataSocket?.destroy();
        });
        send('220 TermX FTP Ready');

        const openData = (cb: (sock: TcpSocket) => void) => {
          if (dataSocket && !dataSocket.destroyed) return cb(dataSocket);
          if (!pasvServer) return send('425 Use PASV first');
          pasvServer.once('connection', (s) => {
            s.on('error', () => s.destroy());
            dataSocket = s;
            cb(s);
          });
        };

        let buf = '';
        ctrl.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() ?? '';
          for (const raw of lines) {
            const trimmed = raw.trim();
            if (!trimmed) continue;
            const space = trimmed.indexOf(' ');
            const cmd = (space < 0 ? trimmed : trimmed.slice(0, space)).toUpperCase();
            const arg = space < 0 ? '' : trimmed.slice(space + 1);
            onLog(`${cmd} ${arg}`);

            if (cmd === 'USER') send('331 Password required');
            else if (cmd === 'PASS') send('230 Logged in');
            else if (cmd === 'SYST') send('215 UNIX Type: L8');
            else if (cmd === 'TYPE') send('200 Type set');
            else if (cmd === 'PWD' || cmd === 'XPWD') send('257 "/" is current directory');
            else if (cmd === 'CWD') {
              const next = arg === '/' ? rootDir : this.safeJoin(cwd, arg);
              if (next && existsSync(next) && statSync(next).isDirectory()) {
                cwd = next;
                send('250 Directory changed');
              } else send('550 Directory not found');
            } else if (cmd === 'PASV') {
              pasvServer?.close();
              pasvServer = createTcpServer((s) => {
                s.on('error', () => s.destroy());
                dataSocket = s;
              });
              pasvServer.listen(0, '127.0.0.1', () => {
                const addr = pasvServer!.address();
                if (!addr || typeof addr === 'string') return;
                const p1 = Math.floor(addr.port / 256);
                const p2 = addr.port % 256;
                send(`227 Entering Passive Mode (127,0,0,1,${p1},${p2})`);
              });
            } else if (cmd === 'LIST' || cmd === 'NLST') {
              send('150 Opening ASCII mode data connection');
              openData((s) => {
                const items = readdirSync(cwd, { withFileTypes: true })
                  .map((e) => {
                    const st = statSync(join(cwd, e.name));
                    return `${e.isDirectory() ? 'd' : '-'}rwxr-xr-x 1 termx termx ${st.size} Jan 01 00:00 ${e.name}`;
                  })
                  .join('\r\n');
                s.end(items ? `${items}\r\n` : '');
                send('226 Transfer complete');
              });
            } else if (cmd === 'RETR') {
              const target = this.safeJoin(cwd, arg);
              if (!target || !existsSync(target)) {
                send('550 File not found');
                continue;
              }
              send('150 Opening binary data connection');
              openData((s) => {
                createReadStream(target).pipe(s);
                s.once('finish', () => send('226 Transfer complete'));
              });
            } else if (cmd === 'STOR') {
              const target = this.safeJoin(cwd, arg);
              if (!target) {
                send('550 Invalid path');
                continue;
              }
              send('150 Ready to receive');
              openData((s) => {
                const ws = createWriteStream(target);
                s.pipe(ws);
                ws.once('finish', () => send('226 Transfer complete'));
              });
            } else if (cmd === 'DELE') {
              const target = this.safeJoin(cwd, arg);
              if (target && existsSync(target)) {
                unlinkSync(target);
                send('250 Deleted');
              } else send('550 Not found');
            } else if (cmd === 'RNFR') {
              renameFrom = this.safeJoin(cwd, arg);
              send('350 Ready for RNTO');
            } else if (cmd === 'RNTO' && renameFrom) {
              const to = this.safeJoin(cwd, arg);
              if (to && existsSync(renameFrom)) {
                renameSync(renameFrom, to);
                send('250 Renamed');
              } else send('550 Rename failed');
              renameFrom = null;
            } else if (cmd === 'QUIT') {
              send('221 Bye');
              ctrl.end();
            } else {
              send('502 Command not implemented');
            }
          }
        });

        ctrl.once('close', () => {
          pasvServer?.close();
          dataSocket?.destroy();
        });
      });
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => resolvePromise(server));
    });
  }

  private startSsh(
    port: number,
    rootDir: string,
    expectedUser: string,
    expectedPass: string,
    onLog: (m: string) => void
  ): Promise<SshServer> {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' }
    });

    return new Promise((resolvePromise, reject) => {
      const srv = new SshServer({ hostKeys: [privateKey] }, (client) => {
        client.on('error', () => {
          // Ignore abrupt client disconnects
        });
        client.on('authentication', (ctx) => {
          if (ctx.method === 'password' && ctx.username === expectedUser && ctx.password === expectedPass) {
            ctx.accept();
          } else if (ctx.method === 'none') {
            ctx.reject(['password']);
          } else {
            ctx.reject();
          }
        });

        client.on('ready', () => {
          onLog(`Cliente SSH/SFTP autenticado (${expectedUser})`);
          client.on('session', (accept) => {
            const session = accept();
            session.on('sftp', (acceptSftp) => {
              const sftp = acceptSftp();
              const handles = new Map<number, string>();
              let nextId = 1;

              sftp.on('OPEN', (reqid, filename) => {
                const full = this.safeJoin(rootDir, filename);
                if (!full || !existsSync(full)) return sftp.status(reqid, 2);
                const id = nextId++;
                handles.set(id, full);
                const handle = Buffer.alloc(4);
                handle.writeUInt32BE(id, 0);
                sftp.handle(reqid, handle);
              });

              sftp.on('READ', (reqid, handle, offset, length) => {
                const full = handles.get(handle.readUInt32BE(0));
                if (!full) return sftp.status(reqid, 4);
                const data = readFileSync(full);
                if (offset >= data.length) return sftp.status(reqid, 1);
                sftp.data(reqid, data.subarray(offset, offset + length));
              });

              sftp.on('OPENDIR', (reqid, path) => {
                const full = this.safeJoin(rootDir, path);
                if (!full || !existsSync(full)) return sftp.status(reqid, 2);
                const id = nextId++;
                handles.set(id, full);
                const handle = Buffer.alloc(4);
                handle.writeUInt32BE(id, 0);
                sftp.handle(reqid, handle);
              });

              sftp.on('READDIR', (reqid, handle) => {
                const id = handle.readUInt32BE(0);
                const full = handles.get(id);
                if (!full) return sftp.status(reqid, 1);
                handles.delete(id);
                const list = readdirSync(full, { withFileTypes: true }).map((e) => {
                  const st = statSync(join(full, e.name));
                  return {
                    filename: e.name,
                    longname: `${e.isDirectory() ? 'd' : '-'}rwxr-xr-x 1 termx termx ${st.size} Jan 01 00:00 ${e.name}`,
                    attrs: {
                      mode: e.isDirectory() ? 0o040755 : 0o100644,
                      uid: 1000,
                      gid: 1000,
                      size: st.size,
                      atime: Math.floor(st.atimeMs / 1000),
                      mtime: Math.floor(st.mtimeMs / 1000)
                    }
                  };
                });
                sftp.name(reqid, list);
              });

              sftp.on('REALPATH', (reqid) => {
                sftp.name(reqid, [{ filename: '/', longname: '/', attrs: {} as never }]);
              });

              sftp.on('CLOSE', (reqid, handle) => {
                handles.delete(handle.readUInt32BE(0));
                sftp.status(reqid, 0);
              });
            });
          });
        });
      });
      srv.once('error', reject);
      srv.listen(port, '0.0.0.0', () => resolvePromise(srv));
    });
  }

  private startTelnet(port: number, onLog: (m: string) => void): Promise<TcpServer> {
    return new Promise((resolvePromise, reject) => {
      const server = createTcpServer((sock) => {
        onLog(`Conexão Telnet de ${sock.remoteAddress}`);
        sock.on('error', () => sock.destroy());
        sock.write('TermX Telnet Server\r\n> ');
        sock.on('data', (chunk) => {
          const text = chunk.toString('utf8');
          sock.write(text);
          if (text.includes('\r') || text.includes('\n')) sock.write('> ');
        });
      });
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => resolvePromise(server));
    });
  }

  private startTcpProxy(
    listenPort: number,
    targetHost: string,
    targetPort: number,
    onLog: (m: string) => void
  ): Promise<TcpServer> {
    return new Promise((resolvePromise, reject) => {
      const server = createTcpServer((clientSock) => {
        onLog(`${clientSock.remoteAddress} -> ${targetHost}:${targetPort}`);
        const upstream = netConnect(targetPort, targetHost);
        clientSock.pipe(upstream);
        upstream.pipe(clientSock);
        const drop = () => {
          clientSock.destroy();
          upstream.destroy();
        };
        clientSock.once('error', drop);
        upstream.once('error', drop);
      });
      server.once('error', reject);
      server.listen(listenPort, '0.0.0.0', () => resolvePromise(server));
    });
  }
}
