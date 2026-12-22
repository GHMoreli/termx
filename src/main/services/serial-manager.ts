import type { BrowserWindow } from 'electron';
import { SerialPort } from 'serialport';
import { IPC } from '../../shared/ipc-channels';
import type { SerialPortInfo } from '../../shared/types';

export interface SerialOpenOptions {
  path: string;
  baudRate: number;
  dataBits?: 5 | 6 | 7 | 8;
  stopBits?: 1 | 2;
  parity?: 'none' | 'even' | 'odd';
  flowControl?: 'none' | 'xonxoff' | 'rtscts';
}

export class SerialManager {
  private readonly ports = new Map<string, SerialPort>();
  private readonly getWindow: () => BrowserWindow | null;

  constructor(getWindow: () => BrowserWindow | null) {
    this.getWindow = getWindow;
  }

  async listPorts(): Promise<SerialPortInfo[]> {
    const list = await SerialPort.list();
    return list.map((p) => ({
      path: p.path,
      manufacturer: p.manufacturer,
      friendlyName: (p as { friendlyName?: string }).friendlyName
    }));
  }

  open(connectionId: string, opts: SerialOpenOptions): Promise<void> {
    this.close(connectionId);

    return new Promise((resolve, reject) => {
      const port = new SerialPort({
        path: opts.path,
        baudRate: opts.baudRate || 115200,
        dataBits: opts.dataBits || 8,
        stopBits: opts.stopBits || 1,
        parity: opts.parity || 'none',
        xon: opts.flowControl === 'xonxoff',
        xoff: opts.flowControl === 'xonxoff',
        rtscts: opts.flowControl === 'rtscts',
        autoOpen: false
      });

      port.open((err) => {
        if (err) {
          reject(err);
          return;
        }
        this.ports.set(connectionId, port);
        resolve();
      });

      port.on('data', (chunk: Buffer) => {
        const win = this.getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.SERIAL_DATA, { id: connectionId, data: chunk.toString('utf8') });
        }
      });

      port.on('error', (err) => {
        const win = this.getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.SERIAL_DATA, {
            id: connectionId,
            data: `\r\n\x1b[91m[Serial Error: ${err.message}]\x1b[0m\r\n`
          });
        }
      });

      port.once('close', () => {
        this.ports.delete(connectionId);
        const win = this.getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.SERIAL_EXIT, { id: connectionId });
        }
      });
    });
  }

  write(connectionId: string, data: string): void {
    this.ports.get(connectionId)?.write(data);
  }

  close(connectionId: string): void {
    const port = this.ports.get(connectionId);
    if (!port) return;
    this.ports.delete(connectionId);
    if (port.isOpen) {
      port.close();
    }
  }

  closeAll(): void {
    for (const id of [...this.ports.keys()]) {
      this.close(id);
    }
  }
}
