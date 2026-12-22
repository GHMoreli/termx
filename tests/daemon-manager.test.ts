import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DaemonManager, matchesCronExpression, parseTftpPacket } from '../src/main/services/daemon-manager';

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

describe('daemon-manager', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-daemon-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('parses RFC 1350 TFTP RRQ, WRQ, DATA, and ACK packets', () => {
    const rrq = Buffer.concat([Buffer.from([0, 1]), Buffer.from('pxelinux.0\0octet\0')]);
    expect(parseTftpPacket(rrq)).toEqual({ opcode: 1, filename: 'pxelinux.0', mode: 'octet' });

    const wrq = Buffer.concat([Buffer.from([0, 2]), Buffer.from('boot.cfg\0netascii\0')]);
    expect(parseTftpPacket(wrq)).toEqual({ opcode: 2, filename: 'boot.cfg', mode: 'netascii' });

    const data = Buffer.concat([Buffer.from([0, 3, 0, 7]), Buffer.from('abc')]);
    const parsedData = parseTftpPacket(data);
    expect(parsedData?.opcode).toBe(3);
    expect(parsedData?.block).toBe(7);
    expect(parsedData?.data?.toString()).toBe('abc');

    const ack = Buffer.from([0, 4, 0, 7]);
    expect(parseTftpPacket(ack)).toEqual({ opcode: 4, block: 7 });
  });

  it('matches cron expressions accurately', () => {
    // 2026-12-21 10:15:00 (Monday = 1)
    const d = new Date(2026, 11, 21, 10, 15, 0);
    expect(matchesCronExpression('* * * * *', d)).toBe(true);
    expect(matchesCronExpression('*/5 * * * *', d)).toBe(true);
    expect(matchesCronExpression('*/7 * * * *', d)).toBe(false);
    expect(matchesCronExpression('10-20 9,10 21 12 1', d)).toBe(true);
    expect(matchesCronExpression('15 11 * * *', d)).toBe(false);
    expect(matchesCronExpression('invalid', d)).toBe(false);
  });

  it('starts HTTP daemon, serves a real file over loopback, and stops cleanly', async () => {
    writeFileSync(join(tempDir, 'hello.txt'), 'TERMX_HTTP_OK', 'utf8');
    const port = await getFreePort();
    const mgr = new DaemonManager(tempDir, () => null);
    try {
      const started = await mgr.start({ type: 'http', port, rootDir: tempDir });
      expect(started.running).toBe(true);

      const res = await fetch(`http://127.0.0.1:${port}/hello.txt`);
      expect(res.ok).toBe(true);
      expect(await res.text()).toBe('TERMX_HTTP_OK');
    } finally {
      mgr.stopAll();
    }
  });
});
