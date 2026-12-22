import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compareFolders } from '../src/main/services/diff-tools';
import { buildWolMagicPacket, parseNetstatOutput } from '../src/main/services/network-tools';

describe('network-tools & diff-tools', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-net-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('builds a valid 102-byte Wake-on-LAN magic packet', () => {
    const pkt = buildWolMagicPacket('AA:BB:CC:DD:EE:FF');
    expect(pkt).toHaveLength(102);
    expect(pkt.subarray(0, 6)).toEqual(Buffer.alloc(6, 0xff));
    const mac = Buffer.from('aabbccddeeff', 'hex');
    for (let i = 0; i < 16; i++) {
      expect(pkt.subarray(6 + i * 6, 12 + i * 6)).toEqual(mac);
    }
    expect(() => buildWolMagicPacket('INVALID')).toThrow();
  });

  it('parses Windows netstat -ano output with tasklist CSV process names', () => {
    const netstat = [
      'Proto  Local Address          Foreign Address        State           PID',
      '  TCP    0.0.0.0:22             0.0.0.0:0              LISTENING       1234',
      '  TCP    [::1]:8080             [::]:0                 LISTENING       5678',
      '  UDP    0.0.0.0:5353           *:*                                    1234'
    ].join('\r\n');
    const tasklist = [
      '"sshd.exe","1234","Services","0","12,000 K"',
      '"node.exe","5678","Console","1","45,000 K"'
    ].join('\r\n');

    const parsed = parseNetstatOutput(netstat, tasklist);
    expect(parsed).toEqual([
      {
        protocol: 'TCP',
        localAddress: '0.0.0.0',
        localPort: 22,
        remoteAddress: '0.0.0.0:0',
        state: 'LISTENING',
        pid: 1234,
        processName: 'sshd.exe'
      },
      {
        protocol: 'TCP',
        localAddress: '::1',
        localPort: 8080,
        remoteAddress: ':::0',
        state: 'LISTENING',
        pid: 5678,
        processName: 'node.exe'
      },
      {
        protocol: 'UDP',
        localAddress: '0.0.0.0',
        localPort: 5353,
        remoteAddress: '*:*',
        state: 'STATELESS',
        pid: 1234,
        processName: 'sshd.exe'
      }
    ]);
  });

  it('compares two folders detecting added, removed, modified, and same files', () => {
    const dirA = join(tempDir, 'a');
    const dirB = join(tempDir, 'b');
    mkdirSync(dirA, { recursive: true });
    mkdirSync(dirB, { recursive: true });

    writeFileSync(join(dirA, 'same.txt'), 'hello');
    writeFileSync(join(dirB, 'same.txt'), 'hello');
    writeFileSync(join(dirA, 'mod.txt'), 'v1');
    writeFileSync(join(dirB, 'mod.txt'), 'v2');
    writeFileSync(join(dirA, 'removed.txt'), 'bye');
    writeFileSync(join(dirB, 'added.txt'), 'new');

    const diffs = compareFolders(dirA, dirB);
    const byRel = Object.fromEntries(diffs.map((d) => [d.relPath, d.status]));
    expect(byRel).toEqual({
      'added.txt': 'added',
      'mod.txt': 'modified',
      'removed.txt': 'removed',
      'same.txt': 'same'
    });
  });
});
