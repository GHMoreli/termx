import { generateKeyPairSync } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs';
import { connect as netConnect, createServer as createTcpServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { Server as SshServer, utils as sshUtils } from 'ssh2';
import { describe, expect, it } from 'vitest';
import { MonitorService } from '../src/main/services/monitor-service';
import { formatSftpError, SFTP_TARGET_EXISTS_PREFIX, SftpManager } from '../src/main/services/sftp-manager';
import { SshManager } from '../src/main/services/ssh-manager';
import { TunnelManager } from '../src/main/services/tunnel-manager';
import { VaultStore, type DpapiCryptoAdapter } from '../src/main/services/vault-store';
import { inferCredentialRole } from '../src/renderer/utils/credential-meta';
import type { SessionConfig } from '../src/shared/types';

function createMockDpapi(available = true): DpapiCryptoAdapter {
  const prefix = 'DPAPI_MOCK:';
  return {
    isAvailable: () => available,
    encrypt: (plain) => Buffer.from(`${prefix}${plain}`, 'utf8').toString('base64'),
    decrypt: (b64) => {
      const decoded = Buffer.from(b64, 'base64').toString('utf8');
      if (!decoded.startsWith(prefix)) throw new Error('bad mock dpapi');
      return decoded.slice(prefix.length);
    }
  };
}

function makeHostKey(): string {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' }
  }).privateKey;
}

describe('VaultStore DPAPI + Master Password migration', () => {
  it('auto-unlocks in DPAPI mode, persists CRUD, migrates DPAPI -> Master -> DPAPI without data loss', () => {
    const dir = mkdtempSync(join(tmpdir(), 'termx-vault-dpapi-'));
    try {
      const dpapi = createMockDpapi(true);
      const store1 = new VaultStore(dir, true, dpapi);
      expect(store1.getVaultStatus().mode).toBe('dpapi');
      expect(store1.getVaultStatus().unlocked).toBe(true);
      expect(store1.getVaultStatus().initialized).toBe(true);

      const saved = store1.saveCredential(undefined, 'VM Prod', 'moreli', 's3cr3t-1');
      expect(store1.getSecret(saved.id)).toBe('s3cr3t-1');
      expect(store1.listCredentials()).toHaveLength(1);
      expect(existsSync(join(dir, 'vault.dpapi.json'))).toBe(true);

      // Update existing credential
      store1.saveCredential(saved.id, 'VM Prod Edit', 'root', 's3cr3t-2');
      expect(store1.getSecret(saved.id)).toBe('s3cr3t-2');

      // Reload from disk in DPAPI mode
      const store2 = new VaultStore(dir, true, dpapi);
      expect(store2.getVaultStatus().mode).toBe('dpapi');
      expect(store2.getVaultStatus().unlocked).toBe(true);
      expect(store2.getSecret(saved.id)).toBe('s3cr3t-2');

      // Migrate DPAPI -> Master Password
      const statusMaster = store2.setupMasterPassword('Master#2026');
      expect(statusMaster.mode).toBe('master');
      expect(statusMaster.unlocked).toBe(true);
      expect(existsSync(join(dir, 'vault.enc'))).toBe(true);
      expect(existsSync(join(dir, 'vault.dpapi.json'))).toBe(false);
      expect(store2.getSecret(saved.id)).toBe('s3cr3t-2');

      // Lock & reload -> must require unlock
      const store3 = new VaultStore(dir, true, dpapi);
      expect(store3.getVaultStatus().mode).toBe('master');
      expect(store3.getVaultStatus().unlocked).toBe(false);
      expect(() => store3.unlockVault('wrong')).toThrow();
      expect(store3.unlockVault('Master#2026').unlocked).toBe(true);
      expect(store3.getSecret(saved.id)).toBe('s3cr3t-2');

      // Migrate Master Password -> DPAPI
      const backToDpapi = store3.disableMasterPassword('Master#2026');
      expect(backToDpapi.mode).toBe('dpapi');
      expect(backToDpapi.unlocked).toBe(true);
      expect(existsSync(join(dir, 'vault.enc'))).toBe(false);
      expect(existsSync(join(dir, 'vault.dpapi.json'))).toBe(true);
      expect(store3.getSecret(saved.id)).toBe('s3cr3t-2');

      // Delete credential
      store3.deleteCredential(saved.id);
      expect(store3.listCredentials()).toHaveLength(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('formatSftpError', () => {
  it('translates SFTP v3 status codes and errno messages into clear Portuguese', () => {
    expect(formatSftpError(Object.assign(new Error('No such file'), { code: 2 }), 'renomear', '/a').message).toContain(
      'não encontrado'
    );
    expect(formatSftpError(Object.assign(new Error('Denied'), { code: 3 }), 'gravar', '/a').message).toContain(
      'Permissão negada'
    );
    expect(formatSftpError(Object.assign(new Error('Failure'), { code: 4 }), 'renomear', '/b').message).toContain(
      'verifique permissões'
    );
    expect(formatSftpError(Object.assign(new Error('Unsupported'), { code: 8 }), 'renomear', '/b').message).toContain(
      'não suportada'
    );
    expect(formatSftpError(new Error(`${SFTP_TARGET_EXISTS_PREFIX}/x`), 'renomear').message).toBe(
      `${SFTP_TARGET_EXISTS_PREFIX}/x`
    );
  });
});

describe('SFTP full CRUD + rename collision/overwrite + SSH auth modes + Tunnels (loopback)', () => {
  it('runs complete SSH (password, keyboard-interactive, key) + SFTP rename collision/overwrite + Jump + Tunnel flow', async () => {
    const tmpRoot = mkdtempSync(join(tmpdir(), 'termx-full-e2e-'));
    const remoteRoot = join(tmpRoot, 'remote');
    const localRoot = join(tmpRoot, 'local');
    const vaultDir = join(tmpRoot, 'vault');
    mkdirSync(remoteRoot, { recursive: true });
    mkdirSync(localRoot, { recursive: true });

    const clientKeyPair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' }
    });
    const clientKeyPath = join(tmpRoot, 'id_rsa');
    writeFileSync(clientKeyPath, clientKeyPair.privateKey, { mode: 0o600 });
    const parsedClientPub = sshUtils.parseKey(clientKeyPair.privateKey);
    if (parsedClientPub instanceof Error) throw parsedClientPub;

    const toLocal = (p: string): string => {
      const norm = posix.normalize(p.startsWith('/') ? p : `/${p}`);
      const rel = norm.replace(/^\/+/, '');
      return join(remoteRoot, rel);
    };

    const sftpOpenHandles = new Map<string, string>();
    const sftpDirHandles = new Map<string, boolean>();
    let nextHandle = 1;

    // Echo target server for tunnel -L test
    const echoServer = createTcpServer((sock) => {
      sock.on('data', (d) => sock.write(Buffer.concat([Buffer.from('TUNNEL:'), d])));
    });
    await new Promise<void>((r) => echoServer.listen(0, '127.0.0.1', r));
    const echoPort = (echoServer.address() as AddressInfo).port;

    const sshServer = new SshServer({ hostKeys: [makeHostKey()] }, (client) => {
      client.on('authentication', (ctx) => {
        if (ctx.method === 'password' && ctx.username === 'moreli' && ctx.password === 'pw-123') {
          ctx.accept();
        } else if (ctx.method === 'keyboard-interactive' && ctx.username === 'pamuser') {
          ctx.prompt([{ prompt: 'Password: ', echo: false }], (answers) => {
            if (answers[0] === 'pam-pass') ctx.accept();
            else ctx.reject(['keyboard-interactive']);
          });
        } else if (ctx.method === 'publickey' && ctx.username === 'keyuser') {
          if (ctx.key.algo === parsedClientPub.type && ctx.key.data.equals(parsedClientPub.getPublicSSH())) {
            ctx.accept();
          } else {
            ctx.reject(['publickey']);
          }
        } else {
          ctx.reject(['password', 'keyboard-interactive', 'publickey']);
        }
      });

      client.on('ready', () => {
        client.on('tcpip', (accept, _reject, info) => {
          const upstream = netConnect(info.destPort, info.destIP);
          upstream.once('connect', () => {
            const ch = accept();
            ch.pipe(upstream);
            upstream.pipe(ch);
            ch.once('close', () => upstream.destroy());
            upstream.once('close', () => ch.close());
          });
          upstream.once('error', () => {
            upstream.destroy();
          });
        });

        client.on('session', (accept) => {
          const sess = accept();
          sess.on('pty', (a) => a?.());
          sess.on('shell', (a) => {
            const ch = a();
            ch.write('LOOPBACK_READY\r\n');
          });
          sess.on('exec', (a, _r, info) => {
            const ch = a();
            // Handle mv -f fallback in overwrite test
            const mvMatch = info.command.match(/^mv -f -- '([^']+)' '([^']+)'$/);
            if (mvMatch) {
              try {
                const src = toLocal(mvMatch[1]);
                const dst = toLocal(mvMatch[2]);
                if (existsSync(dst)) unlinkSync(dst);
                renameSync(src, dst);
                ch.exit(0);
              } catch (e) {
                ch.stderr.write(String(e));
                ch.exit(1);
              }
              ch.end();
              return;
            }
            ch.write('EXEC_OK\n');
            ch.exit(0);
            ch.end();
          });
          sess.on('sftp', (acceptSftp) => {
            const sftp = acceptSftp();
            sftp.on('REALPATH', (reqid, reqPath) => {
              const p = reqPath === '.' ? '/' : posix.normalize(reqPath.startsWith('/') ? reqPath : `/${reqPath}`);
              sftp.name(reqid, [{ filename: p, longname: p, attrs: { mode: 0o040755, size: 0, mtime: 0, atime: 0, uid: 0, gid: 0 } }]);
            });
            sftp.on('STAT', (reqid, reqPath) => {
              const lp = toLocal(reqPath);
              if (!existsSync(lp)) return sftp.status(reqid, 2);
              const st = statSync(lp);
              sftp.attrs(reqid, { mode: st.isDirectory() ? 0o040755 : 0o100644, size: st.size, mtime: Math.floor(st.mtimeMs / 1000), atime: Math.floor(st.atimeMs / 1000), uid: 0, gid: 0 });
            });
            sftp.on('LSTAT', (reqid, reqPath) => {
              const lp = toLocal(reqPath);
              if (!existsSync(lp)) return sftp.status(reqid, 2);
              const st = statSync(lp);
              sftp.attrs(reqid, { mode: st.isDirectory() ? 0o040755 : 0o100644, size: st.size, mtime: Math.floor(st.mtimeMs / 1000), atime: Math.floor(st.atimeMs / 1000), uid: 0, gid: 0 });
            });
            sftp.on('OPENDIR', (reqid, reqPath) => {
              const lp = toLocal(reqPath);
              if (!existsSync(lp)) return sftp.status(reqid, 2);
              const h = Buffer.from(`d${nextHandle++}`);
              sftpDirHandles.set(h.toString(), false);
              sftpOpenHandles.set(h.toString(), lp);
              sftp.handle(reqid, h);
            });
            sftp.on('READDIR', (reqid, handle) => {
              const key = handle.toString();
              if (sftpDirHandles.get(key)) return sftp.status(reqid, 1); // EOF
              sftpDirHandles.set(key, true);
              const dirPath = sftpOpenHandles.get(key)!;
              const items = readdirSync(dirPath).map((name) => {
                const st = statSync(join(dirPath, name));
                return {
                  filename: name,
                  longname: name,
                  attrs: { mode: st.isDirectory() ? 0o040755 : 0o100644, size: st.size, mtime: Math.floor(st.mtimeMs / 1000), atime: Math.floor(st.atimeMs / 1000), uid: 0, gid: 0 }
                };
              });
              sftp.name(reqid, items);
            });
            sftp.on('OPEN', (reqid, reqPath) => {
              const h = Buffer.from(`f${nextHandle++}`);
              sftpOpenHandles.set(h.toString(), toLocal(reqPath));
              sftp.handle(reqid, h);
            });
            sftp.on('READ', (reqid, handle, offset, len) => {
              const lp = sftpOpenHandles.get(handle.toString());
              if (!lp || !existsSync(lp)) return sftp.status(reqid, 2);
              const buf = readFileSync(lp);
              if (offset >= buf.length) return sftp.status(reqid, 1);
              sftp.data(reqid, buf.subarray(offset, offset + len));
            });
            sftp.on('WRITE', (reqid, handle, offset, data) => {
              const lp = sftpOpenHandles.get(handle.toString());
              if (!lp) return sftp.status(reqid, 4);
              const existing = existsSync(lp) ? readFileSync(lp) : Buffer.alloc(0);
              const end = Math.max(existing.length, offset + data.length);
              const out = Buffer.alloc(end);
              existing.copy(out);
              data.copy(out, offset);
              writeFileSync(lp, out);
              sftp.status(reqid, 0);
            });
            sftp.on('CLOSE', (reqid, handle) => {
              const key = handle.toString();
              sftpOpenHandles.delete(key);
              sftpDirHandles.delete(key);
              sftp.status(reqid, 0);
            });
            sftp.on('MKDIR', (reqid, reqPath) => {
              mkdirSync(toLocal(reqPath), { recursive: true });
              sftp.status(reqid, 0);
            });
            sftp.on('SETSTAT', (reqid: number, reqPath: string, attrs: { mode?: number }) => {
              try {
                if (typeof attrs.mode === 'number') chmodSync(toLocal(reqPath), attrs.mode & 0o777);
                sftp.status(reqid, 0);
              } catch {
                sftp.status(reqid, 4);
              }
            });
            sftp.on('RENAME', (reqid, oldP, newP) => {
              const src = toLocal(oldP);
              const dst = toLocal(newP);
              if (!existsSync(src)) return sftp.status(reqid, 2);
              if (existsSync(dst)) return sftp.status(reqid, 4); // Simulate OpenSSH SSH_FX_FAILURE on collision!
              renameSync(src, dst);
              sftp.status(reqid, 0);
            });
            sftp.on('REMOVE', (reqid: number, reqPath: string) => {
              const lp = toLocal(reqPath);
              if (!existsSync(lp)) return sftp.status(reqid, 2);
              unlinkSync(lp);
              sftp.status(reqid, 0);
            });
            sftp.on('RMDIR', (reqid: number, reqPath: string) => {
              rmSync(toLocal(reqPath), { recursive: true, force: true });
              sftp.status(reqid, 0);
            });
          });
        });
      });
    });

    await new Promise<void>((r) => sshServer.listen(0, '127.0.0.1', r));
    const sshPort = (sshServer.address() as AddressInfo).port;

    const vault = new VaultStore(vaultDir, true, createMockDpapi(true));
    const ssh = new SshManager(vault, () => null);
    const sftp = new SftpManager(ssh, () => null);
    const tunnels = new TunnelManager(ssh, vault, () => null);

    const baseSession: SessionConfig = {
      id: 'loop-base',
      name: 'Loopback',
      folderId: null,
      protocol: 'ssh',
      host: '127.0.0.1',
      port: sshPort,
      username: 'moreli',
      authType: 'password',
      syntaxHighlight: false,
      autoOpenSftp: false,
      enableMonitor: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    try {
      // 1. Password auth
      await ssh.connect('c-pass', baseSession, 80, 24, 'pw-123');
      expect(ssh.getClient('c-pass')).toBeDefined();

      // 2. SFTP CRUD + collision + overwrite + localized missing error
      await sftp.mkdir('c-pass', '/folder');
      await sftp.createFile('c-pass', '/folder/a.txt');
      await sftp.writeRemoteText('c-pass', '/folder/a.txt', 'hello-a');
      await sftp.writeRemoteText('c-pass', '/folder/b.txt', 'hello-b');
      expect(await sftp.readRemoteText('c-pass', '/folder/a.txt')).toBe('hello-a');
      await sftp.chmod('c-pass', '/folder/a.txt', '644');

      // Normal rename
      await sftp.rename('c-pass', '/folder/a.txt', '/folder/c.txt', false);
      expect(await sftp.readRemoteText('c-pass', '/folder/c.txt')).toBe('hello-a');

      // Collision without overwrite -> must throw structured SFTP_TARGET_EXISTS:
      await expect(sftp.rename('c-pass', '/folder/c.txt', '/folder/b.txt', false)).rejects.toThrow(
        SFTP_TARGET_EXISTS_PREFIX
      );

      // Overwrite enabled -> must succeed via ext_openssh_rename or mv -f fallback
      await sftp.rename('c-pass', '/folder/c.txt', '/folder/b.txt', true);
      expect(await sftp.readRemoteText('c-pass', '/folder/b.txt')).toBe('hello-a');

      // Missing source -> localized Portuguese error (never raw "Failure")
      await expect(sftp.rename('c-pass', '/folder/missing.txt', '/folder/dest.txt', false)).rejects.toThrow(
        /não encontrado|Falha na operação remota/i
      );

      // Upload & Download
      const localUp = join(localRoot, 'up.txt');
      const localDown = join(localRoot, 'down.txt');
      writeFileSync(localUp, 'UPLOAD_PAYLOAD', 'utf8');
      await sftp.uploadFile('c-pass', localUp, '/folder/up.txt');
      await sftp.downloadFile('c-pass', '/folder/up.txt', localDown);
      expect(readFileSync(localDown, 'utf8')).toBe('UPLOAD_PAYLOAD');

      // Recursive remove directory
      const listed = await sftp.listDir('c-pass', '/folder');
      expect(listed.entries.length).toBeGreaterThanOrEqual(2);
      await sftp.remove('c-pass', '/folder', true);
      expect(existsSync(join(remoteRoot, 'folder'))).toBe(false);

      // 3. Tunnel -L forward through SSH
      const tun = vault.saveTunnel({
        name: 'echo-tunnel',
        sessionId: baseSession.id,
        type: 'local',
        bindHost: '127.0.0.1',
        bindPort: 0,
        destHost: '127.0.0.1',
        destPort: echoPort,
        autoStart: false
      });
      const tunStatus = await tunnels.startTunnel(tun.id, 'c-pass');
      expect(tunStatus.running).toBe(true);
      tunnels.stopTunnel(tun.id);

      // 4. keyboard-interactive PAM auth
      await ssh.connect('c-pam', { ...baseSession, username: 'pamuser' }, 80, 24, 'pam-pass');
      expect(ssh.getClient('c-pam')).toBeDefined();

      // 5. Public key auth
      await ssh.connect(
        'c-key',
        { ...baseSession, username: 'keyuser', authType: 'key', privateKeyPath: clientKeyPath },
        80,
        24
      );
      expect(ssh.getClient('c-key')).toBeDefined();
    } finally {
      tunnels.stopAll();
      ssh.disconnectAll();
      await new Promise<void>((r) => sshServer.close(() => r()));
      await new Promise<void>((r) => echoServer.close(() => r()));
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('persists credential roles/notes, preserves password on empty edit, unbinds deleted refs, and stores ISP session metadata', () => {
    const tmpRoot = mkdtempSync(join(tmpdir(), 'termx-roles-'));
    try {
      const vault = new VaultStore(tmpRoot, false, createMockDpapi(true));
      const roCred = vault.saveCredential(
        undefined,
        'OLT NOC',
        'noc_readonly',
        'secret-ro',
        'readonly',
        'Somente leitura para consulta GPON'
      );
      expect(roCred.role).toBe('readonly');
      expect(roCred.notes).toBe('Somente leitura para consulta GPON');

      // Update metadata with empty secret -> password must remain intact
      const updated = vault.saveCredential(
        roCred.id,
        'OLT NOC GPON',
        'noc_readonly',
        '',
        'admin',
        'Atualizado para manutenção'
      );
      expect(updated.role).toBe('admin');
      expect(updated.notes).toBe('Atualizado para manutenção');
      expect(vault.getSecret(roCred.id)).toBe('secret-ro');

      // Session with deviceType, environment, notes and bound credentialId
      const sess = vault.saveSession({
        name: 'OLT-Paraiso-01',
        folderId: null,
        protocol: 'ssh',
        host: '10.255.0.10',
        port: 22,
        username: 'noc_readonly',
        authType: 'password',
        credentialId: roCred.id,
        deviceType: 'olt',
        environment: 'prod',
        notes: 'VLAN 1210 QinQ · Uplink XGE0/0/1',
        syntaxHighlight: true,
        syntaxProfile: 'network',
        autoOpenSftp: false,
        enableMonitor: true
      });
      expect(sess.deviceType).toBe('olt');
      expect(sess.environment).toBe('prod');
      expect(sess.notes).toBe('VLAN 1210 QinQ · Uplink XGE0/0/1');

      // Deleting credential unbinds dangling credentialId from sessions
      vault.deleteCredential(roCred.id);
      expect(vault.listCredentials().find((c) => c.id === roCred.id)).toBeUndefined();
      const reloadedSession = vault.getAllCollections().sessions.find((s) => s.id === sess.id);
      expect(reloadedSession?.credentialId).toBeUndefined();

      // Role inference
      expect(inferCredentialRole('root')).toBe('root');
      expect(inferCredentialRole('admin_isp')).toBe('admin');
      expect(inferCredentialRole('viewer_ro')).toBe('readonly');
      expect(inferCredentialRole('svc_backup')).toBe('service');
      expect(inferCredentialRole('moreli')).toBe('user');
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('throws clean disconnected error in SftpManager.listDir and auto-stops MonitorService on non-Linux hosts', async () => {
    const tmpRoot = mkdtempSync(join(tmpdir(), 'termx-sftp-guard-'));
    try {
      const vault = new VaultStore(tmpRoot, false, createMockDpapi(true));
      const ssh = new SshManager(vault, () => null);
      const sftp = new SftpManager(ssh, () => null);

      await expect(sftp.listDir('not-connected-id', '.')).rejects.toThrow('Conexão SSH não está ativa');

      // Mock SshManager client whose exec returns non-Linux CLI output
      let execCalls = 0;
      const fakeSsh = {
        onDisconnect: () => {},
        getClient: () => ({
          exec: (_cmd: string, cb: (err: Error | undefined, stream: unknown) => void) => {
            execCalls++;
            const handlers: Record<string, Array<(arg?: Buffer) => void>> = {};
            const stream = {
              on: (ev: string, fn: (arg?: Buffer) => void) => {
                (handlers[ev] ??= []).push(fn);
                return stream;
              },
              once: (ev: string, fn: (arg?: Buffer) => void) => {
                (handlers[ev] ??= []).push(fn);
                return stream;
              }
            };
            cb(undefined, stream);
            queueMicrotask(() => {
              handlers.data?.forEach((fn) => fn(Buffer.from('bad command name echo')));
              handlers.close?.forEach((fn) => fn());
            });
          }
        })
      } as unknown as SshManager;

      const monitor = new MonitorService(fakeSsh, () => null);
      monitor.start('mk-router-1');
      // Wait for initial poll + 1 interval poll (~2.7s) -> must auto-stop at failedPolls >= 2
      await new Promise((r) => setTimeout(r, 2900));
      const callsAfterAutoStop = execCalls;
      expect(callsAfterAutoStop).toBe(2);
      // Confirm no more polls run
      await new Promise((r) => setTimeout(r, 2700));
      expect(execCalls).toBe(2);
      monitor.stopAll();
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  }, 10000);

  it('migrates legacy default syslog settings and sessions to universal while preserving explicit off', () => {
    const tmpRoot = mkdtempSync(join(tmpdir(), 'termx-syntax-mig-'));
    try {
      writeFileSync(
        join(tmpRoot, 'settings.json'),
        JSON.stringify({ defaultSyntaxProfile: 'syslog', defaultSyntaxHighlight: true }),
        'utf8'
      );
      writeFileSync(
        join(tmpRoot, 'sessions.json'),
        JSON.stringify([
          {
            id: 's-legacy',
            name: 'Altair',
            folderId: null,
            protocol: 'ssh',
            host: '10.255.0.59',
            port: 22,
            syntaxHighlight: true,
            syntaxProfile: 'syslog',
            autoOpenSftp: true,
            enableMonitor: true,
            createdAt: 1,
            updatedAt: 1
          },
          {
            id: 's-off',
            name: 'RawSession',
            folderId: null,
            protocol: 'ssh',
            host: '10.255.0.60',
            port: 22,
            syntaxHighlight: false,
            syntaxProfile: 'off',
            autoOpenSftp: false,
            enableMonitor: false,
            createdAt: 1,
            updatedAt: 1
          }
        ]),
        'utf8'
      );

      const vault = new VaultStore(tmpRoot, false, createMockDpapi(true));
      expect(vault.getSettings().defaultSyntaxProfile).toBe('universal');
      expect(vault.getSettings().syntaxUniversalMigrated).toBe(true);
      const sessions = vault.getAllCollections().sessions;
      expect(sessions.find((s) => s.id === 's-legacy')?.syntaxProfile).toBe('universal');
      expect(sessions.find((s) => s.id === 's-off')?.syntaxProfile).toBe('off');
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
