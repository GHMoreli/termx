import { Socket } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import type { VncProxyInfo } from '../../shared/types';

interface ActiveVncProxy {
  wss: WebSocketServer;
  sockets: Set<Socket>;
}

export class VncProxyManager {
  private readonly proxies = new Map<string, ActiveVncProxy>();

  startProxy(connectionId: string, host: string, port = 5900): Promise<VncProxyInfo> {
    this.stopProxy(connectionId);

    return new Promise((resolve, reject) => {
      const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
      const sockets = new Set<Socket>();

      wss.once('error', reject);
      wss.once('listening', () => {
        const addr = wss.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Failed to bind VNC WebSocket proxy'));
          return;
        }
        this.proxies.set(connectionId, { wss, sockets });
        resolve({
          connectionId,
          wsUrl: `ws://127.0.0.1:${addr.port}`,
          host,
          port
        });
      });

      wss.on('connection', (ws: WebSocket) => {
        const tcp = new Socket();
        sockets.add(tcp);

        tcp.connect(port, host);

        tcp.on('data', (chunk) => {
          if (ws.readyState === ws.OPEN) {
            ws.send(chunk);
          }
        });

        ws.on('message', (data) => {
          const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
          if (!tcp.destroyed) {
            tcp.write(buf);
          }
        });

        const cleanup = () => {
          sockets.delete(tcp);
          tcp.destroy();
          if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
            ws.close();
          }
        };

        tcp.once('close', cleanup);
        tcp.once('error', cleanup);
        ws.once('close', cleanup);
        ws.once('error', cleanup);
      });
    });
  }

  stopProxy(connectionId: string): void {
    const entry = this.proxies.get(connectionId);
    if (!entry) return;
    this.proxies.delete(connectionId);
    for (const s of entry.sockets) s.destroy();
    entry.wss.close();
  }

  stopAll(): void {
    for (const id of [...this.proxies.keys()]) {
      this.stopProxy(id);
    }
  }
}
