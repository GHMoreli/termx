import { Socket } from 'node:net';
import type { BrowserWindow } from 'electron';
import { IPC } from '../../shared/ipc-channels';

const IAC = 255;
const DONT = 254;
const DO = 253;
const WONT = 252;
const WILL = 251;
const SB = 250;
const SE = 240;

const OPT_ECHO = 1;
const OPT_SUPPRESS_GA = 3;
const OPT_TTYPE = 24;
const OPT_NAWS = 31;

export function buildRloginHandshake(localUser: string, remoteUser: string, term = 'xterm-256color/38400'): Buffer {
  return Buffer.from(`\0${localUser}\0${remoteUser}\0${term}\0`, 'utf8');
}

export function buildRshHandshake(localUser: string, remoteUser: string, command = 'sh -i'): Buffer {
  // RFC 1282 / BSD rsh protocol: \0<localUser>\0<remoteUser>\0<command>\0
  return Buffer.from(`\0${localUser}\0${remoteUser}\0${command}\0`, 'utf8');
}

export function processTelnetChunk(buf: Buffer): { text: string; replies: Buffer[] } {
  const replies: Buffer[] = [];
  const textBytes: number[] = [];
  let i = 0;

  while (i < buf.length) {
    const b = buf[i];
    if (b !== IAC) {
      textBytes.push(b);
      i++;
      continue;
    }

    if (i + 1 >= buf.length) break;
    const cmd = buf[i + 1];

    if (cmd === IAC) {
      textBytes.push(IAC);
      i += 2;
      continue;
    }

    if (cmd === SB) {
      let end = i + 2;
      while (end < buf.length - 1) {
        if (buf[end] === IAC && buf[end + 1] === SE) break;
        end++;
      }
      if (buf[i + 2] === OPT_TTYPE && buf[i + 3] === 1) {
        const term = Buffer.from('xterm-256color', 'ascii');
        replies.push(Buffer.concat([Buffer.from([IAC, SB, OPT_TTYPE, 0]), term, Buffer.from([IAC, SE])]));
      }
      i = end + 2;
      continue;
    }

    if (cmd === DO || cmd === DONT || cmd === WILL || cmd === WONT) {
      if (i + 2 >= buf.length) break;
      const opt = buf[i + 2];
      if (cmd === DO) {
        if (opt === OPT_NAWS || opt === OPT_TTYPE || opt === OPT_SUPPRESS_GA) {
          replies.push(Buffer.from([IAC, WILL, opt]));
        } else {
          replies.push(Buffer.from([IAC, WONT, opt]));
        }
      } else if (cmd === WILL) {
        if (opt === OPT_ECHO || opt === OPT_SUPPRESS_GA) {
          replies.push(Buffer.from([IAC, DO, opt]));
        } else {
          replies.push(Buffer.from([IAC, DONT, opt]));
        }
      }
      i += 3;
      continue;
    }

    i += 2;
  }

  return {
    text: Buffer.from(textBytes).toString('utf8'),
    replies
  };
}

export type LegacyTerminalProtocol = 'telnet' | 'rlogin' | 'rsh';

interface ActiveTelnet {
  id: string;
  socket: Socket;
  protocol: LegacyTerminalProtocol;
}

export class TelnetManager {
  private readonly connections = new Map<string, ActiveTelnet>();
  private readonly getWindow: () => BrowserWindow | null;

  constructor(getWindow: () => BrowserWindow | null) {
    this.getWindow = getWindow;
  }

  connect(
    id: string,
    protocol: LegacyTerminalProtocol,
    host: string,
    port: number,
    username = 'root',
    remoteCommand = 'sh -i'
  ): Promise<void> {
    this.disconnect(id);

    return new Promise((resolve, reject) => {
      const socket = new Socket();
      let settled = false;

      socket.setTimeout(15000);

      socket.once('connect', () => {
        settled = true;
        socket.setTimeout(0);
        this.connections.set(id, { id, socket, protocol });
        if (protocol === 'rlogin') {
          socket.write(buildRloginHandshake(username, username));
        } else if (protocol === 'rsh') {
          socket.write(buildRshHandshake(username, username, remoteCommand));
        }
        resolve();
      });

      socket.on('data', (chunk) => {
        const win = this.getWindow();
        if (!win || win.isDestroyed()) return;
        if (protocol === 'telnet') {
          const { text, replies } = processTelnetChunk(chunk);
          for (const r of replies) socket.write(r);
          if (text) {
            win.webContents.send(IPC.TELNET_DATA, { id, data: text });
          }
        } else {
          win.webContents.send(IPC.TELNET_DATA, { id, data: chunk.toString('utf8') });
        }
      });

      socket.once('timeout', () => {
        socket.destroy(new Error('Tempo limite de conexão esgotado'));
      });

      socket.once('error', (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        } else {
          const win = this.getWindow();
          if (win && !win.isDestroyed()) {
            win.webContents.send(IPC.TELNET_DATA, { id, data: `\r\n\x1b[91m[${err.message}]\x1b[0m\r\n` });
          }
        }
      });

      socket.once('close', () => {
        this.connections.delete(id);
        const win = this.getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.TELNET_EXIT, { id });
        }
      });

      socket.connect(port, host);
    });
  }

  write(id: string, data: string): void {
    this.connections.get(id)?.socket.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    const conn = this.connections.get(id);
    if (!conn || conn.protocol !== 'telnet') return;
    const buf = Buffer.alloc(9);
    buf[0] = IAC;
    buf[1] = SB;
    buf[2] = OPT_NAWS;
    buf.writeUInt16BE(Math.max(20, cols), 3);
    buf.writeUInt16BE(Math.max(5, rows), 5);
    buf[7] = IAC;
    buf[8] = SE;
    conn.socket.write(buf);
  }

  disconnect(id: string): void {
    const conn = this.connections.get(id);
    if (!conn) return;
    this.connections.delete(id);
    conn.socket.destroy();
  }

  disconnectAll(): void {
    for (const id of [...this.connections.keys()]) {
      this.disconnect(id);
    }
  }
}
