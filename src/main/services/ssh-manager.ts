import { getCiphers } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { connect as netConnect } from 'node:net';
import { Client, type CipherAlgorithm, type ClientChannel, type ConnectConfig } from 'ssh2';
import type { Duplex } from 'node:stream';
import type { BrowserWindow } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type { SessionConfig } from '../../shared/types';
import type { VaultStore } from './vault-store';
import { getX11DisplayAddress, type X11Manager } from './x11-manager';

interface ActiveSshConnection {
  connectionId: string;
  session: SessionConfig;
  client: Client;
  jumpClients: Client[];
  shellStream: ClientChannel | null;
}

const PREFERRED_KEX = [
  'curve25519-sha256',
  'curve25519-sha256@libssh.org',
  'ecdh-sha2-nistp256',
  'ecdh-sha2-nistp384',
  'ecdh-sha2-nistp521',
  'diffie-hellman-group-exchange-sha256',
  'diffie-hellman-group14-sha256',
  'diffie-hellman-group16-sha512',
  'diffie-hellman-group14-sha1'
] as const;

const PREFERRED_HOST_KEYS = [
  'ssh-ed25519',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'rsa-sha2-512',
  'rsa-sha2-256',
  'ssh-rsa'
] as const;

const CIPHER_REQUIREMENTS: ReadonlyArray<{ ssh: CipherAlgorithm; openssl: string }> = [
  { ssh: 'aes256-gcm@openssh.com', openssl: 'aes-256-gcm' },
  { ssh: 'aes128-gcm@openssh.com', openssl: 'aes-128-gcm' },
  { ssh: 'aes256-ctr', openssl: 'aes-256-ctr' },
  { ssh: 'aes192-ctr', openssl: 'aes-192-ctr' },
  { ssh: 'aes128-ctr', openssl: 'aes-128-ctr' },
  { ssh: 'aes256-cbc', openssl: 'aes-256-cbc' },
  { ssh: 'aes128-cbc', openssl: 'aes-128-cbc' }
];

export function buildSupportedAlgorithms(): NonNullable<ConnectConfig['algorithms']> {
  const runtimeCiphers = new Set(getCiphers().map((c) => c.toLowerCase()));
  const cipher: CipherAlgorithm[] = CIPHER_REQUIREMENTS.filter((entry) =>
    runtimeCiphers.has(entry.openssl)
  ).map((entry) => entry.ssh);

  return {
    kex: [...PREFERRED_KEX],
    serverHostKey: [...PREFERRED_HOST_KEYS],
    cipher: cipher.length > 0 ? cipher : ['aes256-gcm@openssh.com', 'aes128-gcm@openssh.com', 'aes256-ctr', 'aes128-ctr']
  };
}

export class SshManager {
  private readonly connections = new Map<string, ActiveSshConnection>();
  private readonly vault: VaultStore;
  private readonly getWindow: () => BrowserWindow | null;
  private readonly x11?: X11Manager;
  private readonly onDisconnectListeners: Array<(connectionId: string) => void> = [];

  constructor(vault: VaultStore, getWindow: () => BrowserWindow | null, x11?: X11Manager) {
    this.vault = vault;
    this.getWindow = getWindow;
    this.x11 = x11;
  }

  onDisconnect(cb: (connectionId: string) => void): void {
    this.onDisconnectListeners.push(cb);
  }

  getClient(connectionId: string): Client | undefined {
    return this.connections.get(connectionId)?.client;
  }

  private emitStatus(connectionId: string, status: 'connecting' | 'connected' | 'error' | 'closed', message?: string): void {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.SSH_STATUS, { id: connectionId, status, message });
    }
  }

  private buildConnectConfig(session: SessionConfig, overridePassword?: string): ConnectConfig {
    const config: ConnectConfig = {
      host: session.host || '127.0.0.1',
      port: session.port || 22,
      username: session.username || 'root',
      readyTimeout: 20000,
      keepaliveInterval: (session.keepAliveSec ?? 30) * 1000,
      keepaliveCountMax: 3,
      algorithms: buildSupportedAlgorithms()
    };

    if (session.authType === 'agent') {
      config.agent = process.env.SSH_AUTH_SOCK || '\\\\.\\pipe\\openssh-ssh-agent';
    } else if (session.authType === 'key' && session.privateKeyPath) {
      config.privateKey = readFileSync(session.privateKeyPath);
      if (session.passphraseCredentialId) {
        const passphrase = this.vault.getSecret(session.passphraseCredentialId);
        if (passphrase) config.passphrase = passphrase;
      }
    } else {
      const secret = overridePassword ?? (session.credentialId ? this.vault.getSecret(session.credentialId) : undefined);
      if (secret !== undefined) {
        config.password = secret;
        config.tryKeyboard = true;
      }
    }

    return config;
  }

  private connectClient(session: SessionConfig, sock?: Duplex, overridePassword?: string): Promise<Client> {
    return new Promise((resolve, reject) => {
      const client = new Client();
      const cfg = this.buildConnectConfig(session, overridePassword);
      if (sock) {
        cfg.sock = sock;
      }

      const onError = (err: Error) => {
        client.removeListener('ready', onReady);
        reject(err);
      };
      const onReady = () => {
        client.removeListener('error', onError);
        resolve(client);
      };

      client.once('error', onError);
      client.once('ready', onReady);
      if (typeof cfg.password === 'string' && cfg.tryKeyboard) {
        const secret = cfg.password;
        client.on('keyboard-interactive', (_name, _instructions, _lang, prompts, finish) => {
          finish(prompts.map(() => secret));
        });
      }
      client.connect(cfg);
    });
  }

  private async connectWithJumpChain(
    session: SessionConfig,
    visitedIds: Set<string>,
    overridePassword?: string
  ): Promise<{ client: Client; jumpClients: Client[] }> {
    if (visitedIds.has(session.id)) {
      throw new Error(`Circular jump host reference detected at "${session.name}"`);
    }
    visitedIds.add(session.id);

    if (!session.jumpHostId) {
      const client = await this.connectClient(session, undefined, overridePassword);
      return { client, jumpClients: [] };
    }

    const jumpSession = this.vault.getSessionById(session.jumpHostId);
    if (!jumpSession || jumpSession.protocol !== 'ssh') {
      throw new Error('Configured Jump Host session was not found or is not SSH');
    }

    const { client: jumpClient, jumpClients } = await this.connectWithJumpChain(jumpSession, visitedIds);

    const stream = await new Promise<Duplex>((resolve, reject) => {
      jumpClient.forwardOut(
        '127.0.0.1',
        0,
        session.host || '127.0.0.1',
        session.port || 22,
        (err, channel) => {
          if (err) reject(err);
          else resolve(channel);
        }
      );
    });

    try {
      const targetClient = await this.connectClient(session, stream, overridePassword);
      return { client: targetClient, jumpClients: [...jumpClients, jumpClient] };
    } catch (err) {
      stream.destroy();
      for (const jc of [...jumpClients, jumpClient].reverse()) {
        jc.end();
      }
      throw err;
    }
  }

  async connect(
    connectionId: string,
    session: SessionConfig,
    cols = 100,
    rows = 30,
    overridePassword?: string
  ): Promise<void> {
    this.disconnect(connectionId);
    this.emitStatus(connectionId, 'connecting');

    const { client, jumpClients } = await this.connectWithJumpChain(
      session,
      new Set<string>(),
      overridePassword
    );

    if (session.x11Forwarding && this.x11) {
      const status = this.x11.getStatus();
      if (status.available && !status.running) {
        this.x11.start(0);
      }
      client.on('x11', (_info, accept, reject) => {
        const addr = getX11DisplayAddress(this.x11?.getStatus().display ?? 0);
        const xSock = netConnect(addr.port, addr.host);
        xSock.once('connect', () => {
          const channel = accept();
          xSock.pipe(channel);
          channel.pipe(xSock);
          channel.once('close', () => xSock.destroy());
          xSock.once('close', () => channel.close());
        });
        xSock.once('error', () => {
          reject();
          xSock.destroy();
        });
      });
    }

    const stream = await new Promise<ClientChannel>((resolve, reject) => {
      const ptyOpts = {
        term: 'xterm-256color',
        cols: Math.max(20, cols),
        rows: Math.max(5, rows)
      };
      const cb = (err: Error | undefined, channel: ClientChannel) => {
        if (err) reject(err);
        else resolve(channel);
      };
      if (session.x11Forwarding) {
        client.shell(ptyOpts, { x11: { single: false, screen: 0 } }, cb);
      } else {
        client.shell(ptyOpts, cb);
      }
    });

    const record: ActiveSshConnection = {
      connectionId,
      session,
      client,
      jumpClients,
      shellStream: stream
    };
    this.connections.set(connectionId, record);

    stream.on('data', (chunk: Buffer) => {
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.SSH_DATA, { id: connectionId, data: chunk.toString('utf8') });
      }
    });

    stream.stderr?.on('data', (chunk: Buffer) => {
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.SSH_DATA, { id: connectionId, data: chunk.toString('utf8') });
      }
    });

    const cleanup = () => {
      if (!this.connections.has(connectionId)) return;
      this.disconnect(connectionId);
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.SSH_EXIT, { id: connectionId });
      }
    };

    stream.once('close', cleanup);
    client.once('close', cleanup);
    client.on('error', (err) => {
      this.emitStatus(connectionId, 'error', err.message);
    });

    this.emitStatus(connectionId, 'connected');
  }

  write(connectionId: string, data: string): void {
    this.connections.get(connectionId)?.shellStream?.write(data);
  }

  resize(connectionId: string, cols: number, rows: number): void {
    const stream = this.connections.get(connectionId)?.shellStream;
    if (!stream) return;
    try {
      stream.setWindow(Math.max(2, Math.floor(rows)), Math.max(2, Math.floor(cols)), 0, 0);
    } catch {
      // Ignore transient resize errors
    }
  }

  disconnect(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;
    this.connections.delete(connectionId);

    for (const listener of this.onDisconnectListeners) {
      try {
        listener(connectionId);
      } catch {
        // Ignore listener error
      }
    }

    try {
      conn.shellStream?.close();
    } catch {
      // Ignore
    }
    try {
      conn.client.end();
    } catch {
      // Ignore
    }
    for (const jc of [...conn.jumpClients].reverse()) {
      try {
        jc.end();
      } catch {
        // Ignore
      }
    }
    this.emitStatus(connectionId, 'closed');
  }

  disconnectAll(): void {
    for (const id of [...this.connections.keys()]) {
      this.disconnect(id);
    }
  }
}
