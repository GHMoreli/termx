import { createSocket } from 'node:dgram';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client as FtpClient } from 'basic-ftp';
import { Client as SshClient } from 'ssh2';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildTftpAckPacket,
  buildTftpDataPacket,
  DaemonManager,
  parseTftpPacket
} from '../src/main/services/daemon-manager';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => {
        if (addr && typeof addr !== 'string') resolve(addr.port);
        else reject(new Error('Failed to get free port'));
      });
    });
  });
}

describe('e2e loopback daemons & protocols', () => {
  let tempDir: string;
  let mgr: DaemonManager;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-e2e-'));
    mgr = new DaemonManager(tempDir, () => null);
  });

  afterEach(() => {
    mgr.stopAll();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('serves WebDAV PROPFIND, PUT, GET, and DELETE', async () => {
    const port = await getFreePort();
    await mgr.start({ type: 'webdav', port, rootDir: tempDir });
    const base = `http://127.0.0.1:${port}`;

    const putRes = await fetch(`${base}/note.txt`, { method: 'PUT', body: 'WEBDAV_OK' });
    expect(putRes.status).toBe(201);

    const getRes = await fetch(`${base}/note.txt`);
    expect(await getRes.text()).toBe('WEBDAV_OK');

    const propRes = await fetch(`${base}/`, { method: 'PROPFIND' });
    expect(propRes.status).toBe(207);
    expect(await propRes.text()).toContain('note.txt');

    const delRes = await fetch(`${base}/note.txt`, { method: 'DELETE' });
    expect(delRes.status).toBe(204);
    expect(existsSync(join(tempDir, 'note.txt'))).toBe(false);
  });

  it('forwards TCP traffic through tcp-proxy daemon to HTTP daemon', async () => {
    writeFileSync(join(tempDir, 'ping.txt'), 'PROXY_OK', 'utf8');
    const httpPort = await getFreePort();
    const proxyPort = await getFreePort();

    await mgr.start({ type: 'http', port: httpPort, rootDir: tempDir });
    await mgr.start({
      type: 'tcp-proxy',
      port: proxyPort,
      rootDir: tempDir,
      targetHost: '127.0.0.1',
      targetPort: httpPort
    });

    const res = await fetch(`http://127.0.0.1:${proxyPort}/ping.txt`);
    expect(res.ok).toBe(true);
    expect(await res.text()).toBe('PROXY_OK');
  });

  it('completes real FTP list/upload/download roundtrip via basic-ftp', async () => {
    const ftpPort = await getFreePort();
    await mgr.start({ type: 'ftp', port: ftpPort, rootDir: tempDir });

    const localSrc = join(tempDir, 'src.txt');
    const localDst = join(tempDir, 'dst.txt');
    writeFileSync(localSrc, 'FTP_PAYLOAD_123', 'utf8');

    const client = new FtpClient(5000);
    try {
      await client.access({ host: '127.0.0.1', port: ftpPort, user: 'u', password: 'p', secure: false });
      await client.uploadFrom(localSrc, 'uploaded.txt');
      const list = await client.list();
      expect(list.some((f) => f.name === 'uploaded.txt')).toBe(true);
      await client.downloadTo(localDst, 'uploaded.txt');
      expect(readFileSync(localDst, 'utf8')).toBe('FTP_PAYLOAD_123');
    } finally {
      client.close();
    }
  });

  it('completes multi-block TFTP RRQ and WRQ over UDP', async () => {
    const tftpPort = await getFreePort();
    await mgr.start({ type: 'tftp', port: tftpPort, rootDir: tempDir });

    const bigPayload = Buffer.alloc(600, 0x41); // >512 bytes => 2 blocks
    writeFileSync(join(tempDir, 'big.bin'), bigPayload);

    const received = await new Promise<Buffer>((resolve, reject) => {
      const sock = createSocket('udp4');
      const chunks: Buffer[] = [];
      const timer = setTimeout(() => {
        sock.close();
        reject(new Error('TFTP RRQ timeout'));
      }, 3000);

      sock.on('message', (msg) => {
        const pkt = parseTftpPacket(msg);
        if (!pkt || pkt.opcode !== 3 || !pkt.data || pkt.block === undefined) return;
        chunks.push(pkt.data);
        sock.send(buildTftpAckPacket(pkt.block), tftpPort, '127.0.0.1');
        if (pkt.data.length < 512) {
          clearTimeout(timer);
          sock.close();
          resolve(Buffer.concat(chunks));
        }
      });

      const rrq = Buffer.concat([Buffer.from([0, 1]), Buffer.from('big.bin\0octet\0')]);
      sock.send(rrq, tftpPort, '127.0.0.1');
    });

    expect(received).toEqual(bigPayload);

    // WRQ test
    await new Promise<void>((resolve, reject) => {
      const sock = createSocket('udp4');
      const timer = setTimeout(() => {
        sock.close();
        reject(new Error('TFTP WRQ timeout'));
      }, 3000);

      sock.on('message', (msg) => {
        const pkt = parseTftpPacket(msg);
        if (!pkt || pkt.opcode !== 4) return;
        if (pkt.block === 0) {
          sock.send(buildTftpDataPacket(1, Buffer.from('TFTP_UP')), tftpPort, '127.0.0.1');
        } else if (pkt.block === 1) {
          clearTimeout(timer);
          sock.close();
          resolve();
        }
      });

      const wrq = Buffer.concat([Buffer.from([0, 2]), Buffer.from('up.txt\0octet\0')]);
      sock.send(wrq, tftpPort, '127.0.0.1');
    });

    expect(readFileSync(join(tempDir, 'up.txt'), 'utf8')).toBe('TFTP_UP');
  });

  it('echoes data on local Telnet daemon', async () => {
    const port = await getFreePort();
    await mgr.start({ type: 'telnet', port, rootDir: tempDir });

    const out = await new Promise<string>((resolve, reject) => {
      const sock = new Socket();
      let buf = '';
      const timer = setTimeout(() => {
        sock.destroy();
        reject(new Error('Telnet timeout'));
      }, 3000);
      sock.on('data', (d) => {
        buf += d.toString('utf8');
        if (buf.includes('TermX Telnet Server') && !buf.includes('HELLO_TELNET')) {
          sock.write('HELLO_TELNET\r\n');
        } else if (buf.includes('HELLO_TELNET')) {
          clearTimeout(timer);
          sock.destroy();
          resolve(buf);
        }
      });
      sock.connect(port, '127.0.0.1');
    });

    expect(out).toContain('HELLO_TELNET');
  });

  it('authenticates and lists SFTP directory on local SSH/SFTP daemon', async () => {
    writeFileSync(join(tempDir, 'ssh-check.txt'), 'ok', 'utf8');
    const port = await getFreePort();
    await mgr.start({ type: 'ssh', port, rootDir: tempDir, username: 'termx', password: 'secret' });

    const files = await new Promise<string[]>((resolve, reject) => {
      const client = new SshClient();
      const timer = setTimeout(() => {
        client.end();
        reject(new Error('SSH/SFTP timeout'));
      }, 5000);
      client.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      client.on('ready', () => {
        client.sftp((err, sftp) => {
          if (err) {
            clearTimeout(timer);
            client.end();
            return reject(err);
          }
          sftp.readdir('/', (reErr, list) => {
            clearTimeout(timer);
            client.end();
            if (reErr) return reject(reErr);
            resolve(list.map((e) => e.filename));
          });
        });
      });
      client.connect({ host: '127.0.0.1', port, username: 'termx', password: 'secret' });
    });

    expect(files).toContain('ssh-check.txt');
  });
});
