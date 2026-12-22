import { generateKeyPairSync, getCiphers } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { Server as SshServer } from 'ssh2';
import { describe, expect, it } from 'vitest';
import { buildSupportedAlgorithms, SshManager } from '../src/main/services/ssh-manager';
import { VaultStore } from '../src/main/services/vault-store';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SessionConfig } from '../src/shared/types';

describe('buildSupportedAlgorithms', () => {
  it('only includes ciphers supported by the active crypto runtime', () => {
    const runtime = new Set(getCiphers().map((c) => c.toLowerCase()));
    const algos = buildSupportedAlgorithms();
    const ciphers = algos.cipher as string[];

    expect(ciphers).toContain('aes256-gcm@openssh.com');
    expect(ciphers).toContain('aes128-gcm@openssh.com');
    expect(ciphers).toContain('aes256-ctr');
    expect(ciphers).toContain('aes128-ctr');

    if (!runtime.has('chacha20') || !runtime.has('chacha20-poly1305')) {
      expect(ciphers).not.toContain('chacha20-poly1305@openssh.com');
    }

    expect((algos.kex as string[]).length).toBeGreaterThanOrEqual(5);
    expect((algos.serverHostKey as string[]).length).toBeGreaterThanOrEqual(5);
  });

  it('connects cleanly to a loopback ssh2 server via password auth', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'termx-ssh-algo-'));
    const vault = new VaultStore(dir, true);
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' }
    });

    const server = new SshServer({ hostKeys: [privateKey] }, (client) => {
      client.on('authentication', (ctx) => {
        if (ctx.method === 'password' && ctx.username === 'tester' && ctx.password === 'secret-pass') {
          ctx.accept();
        } else {
          ctx.reject(['password']);
        }
      });
      client.on('ready', () => {
        client.on('session', (accept) => {
          const sess = accept();
          sess.on('pty', (acceptPty) => acceptPty?.());
          sess.on('shell', (acceptShell) => {
            const ch = acceptShell();
            ch.write('SSH_TEST_READY\r\n');
            ch.on('data', (d: Buffer) => ch.write(d));
          });
        });
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const ssh = new SshManager(vault, () => null);

    const session: SessionConfig = {
      id: 'loopback-ssh',
      name: 'Loopback SSH',
      folderId: null,
      protocol: 'ssh',
      host: '127.0.0.1',
      port,
      username: 'tester',
      authType: 'password',
      syntaxHighlight: false,
      autoOpenSftp: false,
      enableMonitor: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    try {
      await ssh.connect('conn-1', session, 80, 24, 'secret-pass');
      expect(ssh.getClient('conn-1')).toBeDefined();
    } finally {
      ssh.disconnectAll();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
