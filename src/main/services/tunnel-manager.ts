import { createServer, connect as netConnect, type Server, type Socket } from 'node:net';
import type { BrowserWindow } from 'electron';
import type { Client } from 'ssh2';
import { IPC } from '../../shared/ipc-channels';
import type { TunnelConfig, TunnelRuntimeStatus } from '../../shared/types';
import {
  buildSocks5GreetingReply,
  buildSocks5Reply,
  parseSocks5Greeting,
  parseSocks5Request
} from './socks5-parser';
import type { SshManager } from './ssh-manager';
import type { VaultStore } from './vault-store';

interface RunningTunnel {
  config: TunnelConfig;
  connectionId: string;
  server?: Server;
  status: TunnelRuntimeStatus;
  cleanup?: () => void;
}

export class TunnelManager {
  private readonly running = new Map<string, RunningTunnel>();
  private readonly ssh: SshManager;
  private readonly vault: VaultStore;
  private readonly getWindow: () => BrowserWindow | null;

  constructor(ssh: SshManager, vault: VaultStore, getWindow: () => BrowserWindow | null) {
    this.ssh = ssh;
    this.vault = vault;
    this.getWindow = getWindow;
    this.ssh.onDisconnect((connectionId) => {
      for (const [tunnelId, entry] of [...this.running.entries()]) {
        if (entry.connectionId === connectionId) {
          this.stopTunnel(tunnelId);
        }
      }
    });
  }

  getStatuses(): TunnelRuntimeStatus[] {
    return this.vault.listTunnels().map((t) => {
      const active = this.running.get(t.id);
      return (
        active?.status ?? {
          id: t.id,
          running: false,
          activeConnections: 0,
          bytesIn: 0,
          bytesOut: 0
        }
      );
    });
  }

  private emitStatus(status: TunnelRuntimeStatus): void {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.TUNNEL_STATUS_EVENT, status);
    }
  }

  private wireTraffic(localSocket: Socket, remoteChannel: NodeJS.ReadWriteStream, rt: RunningTunnel): void {
    rt.status.activeConnections++;
    this.emitStatus({ ...rt.status });

    localSocket.on('data', (chunk) => {
      rt.status.bytesOut += chunk.length;
    });
    remoteChannel.on('data', (chunk: Buffer) => {
      rt.status.bytesIn += chunk.length;
    });

    localSocket.pipe(remoteChannel);
    remoteChannel.pipe(localSocket);

    let closed = false;
    const onEnd = () => {
      if (closed) return;
      closed = true;
      rt.status.activeConnections = Math.max(0, rt.status.activeConnections - 1);
      this.emitStatus({ ...rt.status });
      localSocket.destroy();
    };

    localSocket.once('close', onEnd);
    localSocket.once('error', onEnd);
    remoteChannel.once('close', onEnd);
    remoteChannel.once('error', onEnd);
  }

  async startTunnel(tunnelId: string, connectionId: string): Promise<TunnelRuntimeStatus> {
    const config = this.vault.listTunnels().find((t) => t.id === tunnelId);
    if (!config) throw new Error('Tunnel configuration not found');

    const client = this.ssh.getClient(connectionId);
    if (!client) throw new Error('Target SSH session is not currently connected');

    this.stopTunnel(tunnelId);

    const status: TunnelRuntimeStatus = {
      id: tunnelId,
      running: true,
      activeConnections: 0,
      bytesIn: 0,
      bytesOut: 0
    };
    const rt: RunningTunnel = { config, connectionId, status };

    if (config.type === 'local') {
      await this.startLocalForward(rt, client);
    } else if (config.type === 'dynamic') {
      await this.startSocks5Forward(rt, client);
    } else {
      await this.startRemoteForward(rt, client);
    }

    this.running.set(tunnelId, rt);
    this.emitStatus({ ...rt.status });
    return { ...rt.status };
  }

  private startLocalForward(rt: RunningTunnel, client: Client): Promise<void> {
    const { config } = rt;
    return new Promise((resolve, reject) => {
      const server = createServer((socket) => {
        client.forwardOut(
          socket.remoteAddress || '127.0.0.1',
          socket.remotePort || 0,
          config.destHost,
          config.destPort,
          (err, channel) => {
            if (err) {
              socket.destroy();
              return;
            }
            this.wireTraffic(socket, channel, rt);
          }
        );
      });
      server.once('error', (err) => {
        rt.status.running = false;
        rt.status.error = err.message;
        this.emitStatus({ ...rt.status });
        reject(err);
      });
      server.listen(config.bindPort, config.bindHost || '127.0.0.1', () => {
        rt.server = server;
        resolve();
      });
    });
  }

  private startSocks5Forward(rt: RunningTunnel, client: Client): Promise<void> {
    const { config } = rt;
    return new Promise((resolve, reject) => {
      const server = createServer((socket) => {
        let stage: 'greeting' | 'request' | 'streaming' = 'greeting';
        let buffer = Buffer.alloc(0);

        const onData = (chunk: Buffer) => {
          buffer = Buffer.concat([buffer, chunk]);
          if (stage === 'greeting') {
            const greeting = parseSocks5Greeting(buffer);
            if (!greeting.valid) return;
            buffer = Buffer.alloc(0);
            if (!greeting.methods.includes(0x00)) {
              socket.end(buildSocks5GreetingReply(0xff));
              return;
            }
            stage = 'request';
            socket.write(buildSocks5GreetingReply(0x00));
            return;
          }

          if (stage === 'request') {
            const req = parseSocks5Request(buffer);
            if (!req) return;
            const trailing = buffer.subarray(req.headerLength);
            buffer = Buffer.alloc(0);

            if (req.command !== 0x01) {
              socket.end(buildSocks5Reply(0x07)); // Command not supported
              return;
            }

            stage = 'streaming';
            socket.removeListener('data', onData);
            client.forwardOut(
              socket.remoteAddress || '127.0.0.1',
              socket.remotePort || 0,
              req.host,
              req.port,
              (err, channel) => {
                if (err) {
                  socket.end(buildSocks5Reply(0x05));
                  return;
                }
                socket.write(buildSocks5Reply(0x00));
                if (trailing.length > 0) {
                  channel.write(trailing);
                }
                this.wireTraffic(socket, channel, rt);
              }
            );
          }
        };

        socket.on('data', onData);
        socket.on('error', () => socket.destroy());
      });

      server.once('error', (err) => {
        rt.status.running = false;
        rt.status.error = err.message;
        this.emitStatus({ ...rt.status });
        reject(err);
      });
      server.listen(config.bindPort, config.bindHost || '127.0.0.1', () => {
        rt.server = server;
        resolve();
      });
    });
  }

  private startRemoteForward(rt: RunningTunnel, client: Client): Promise<void> {
    const { config } = rt;
    const bindHost = config.bindHost || '127.0.0.1';
    const bindPort = config.bindPort;

    return new Promise((resolve, reject) => {
      const onTcpConnection = (
        info: { destIP: string; destPort: number; srcIP: string; srcPort: number },
        accept: () => NodeJS.ReadWriteStream,
        rejectConn: () => void
      ) => {
        if (info.destPort !== bindPort) return;
        const channel = accept();
        const localSocket = netConnect(config.destPort, config.destHost || '127.0.0.1');
        localSocket.once('error', () => {
          try {
            rejectConn();
          } catch {
            // Already accepted
          }
          localSocket.destroy();
        });
        this.wireTraffic(localSocket, channel, rt);
      };

      client.on('tcp connection', onTcpConnection);
      client.forwardIn(bindHost, bindPort, (err) => {
        if (err) {
          client.removeListener('tcp connection', onTcpConnection);
          reject(err);
          return;
        }
        rt.cleanup = () => {
          client.removeListener('tcp connection', onTcpConnection);
          try {
            client.unforwardIn(bindHost, bindPort);
          } catch {
            // Connection may already be closed
          }
        };
        resolve();
      });
    });
  }

  stopTunnel(tunnelId: string): TunnelRuntimeStatus {
    const entry = this.running.get(tunnelId);
    if (entry) {
      this.running.delete(tunnelId);
      try {
        entry.server?.close();
      } catch {
        // Ignore
      }
      entry.cleanup?.();
      entry.status.running = false;
      entry.status.activeConnections = 0;
      this.emitStatus({ ...entry.status });
      return { ...entry.status };
    }
    return {
      id: tunnelId,
      running: false,
      activeConnections: 0,
      bytesIn: 0,
      bytesOut: 0
    };
  }

  stopAll(): void {
    for (const id of [...this.running.keys()]) {
      this.stopTunnel(id);
    }
  }
}
