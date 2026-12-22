import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { X11Status, XdmcpMode } from '../../shared/types';

export function getX11DisplayAddress(displayNumber = 0): { host: string; port: number } {
  return {
    host: '127.0.0.1',
    port: 6000 + Math.max(0, displayNumber)
  };
}

export class X11Manager {
  private readonly dataDir: string;
  private process: ChildProcess | null = null;
  private display = 0;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
  }

  findBinary(): string | undefined {
    const candidates = [
      join(this.dataDir, 'xserver', 'vcxsrv.exe'),
      join(this.dataDir, 'xserver', 'Xming.exe'),
      join(process.resourcesPath || '', 'xserver', 'vcxsrv.exe'),
      'C:\\Program Files\\VcXsrv\\vcxsrv.exe',
      'C:\\Program Files (x86)\\VcXsrv\\vcxsrv.exe',
      'C:\\Program Files (x86)\\Xming\\Xming.exe',
      'C:\\Program Files\\Xming\\Xming.exe'
    ];
    return candidates.find((p) => p && existsSync(p));
  }

  getStatus(): X11Status {
    const binaryPath = this.findBinary();
    return {
      available: Boolean(binaryPath),
      running: this.process !== null && !this.process.killed,
      display: this.display,
      binaryPath
    };
  }

  start(displayNumber = 0): X11Status {
    this.stop();
    const binaryPath = this.findBinary();
    this.display = displayNumber;

    if (!binaryPath) {
      return {
        available: false,
        running: false,
        display: displayNumber,
        error: 'VcXsrv/Xming não encontrado. Coloque vcxsrv.exe em termx-data/xserver/ ou instale o VcXsrv.'
      };
    }

    const args = [
      `:${displayNumber}`,
      '-multiwindow',
      '-clipboard',
      '-ac',
      '-wgl',
      '+extension',
      'Composite',
      '+extension',
      'RANDR'
    ];
    const child = spawn(binaryPath, args, {
      detached: false,
      stdio: 'ignore',
      windowsHide: true
    });
    this.process = child;
    child.once('exit', () => {
      if (this.process === child) {
        this.process = null;
      }
    });

    return this.getStatus();
  }

  launchXdmcp(host: string, mode: XdmcpMode = 'query', displayNumber = 1): { started: boolean; error?: string } {
    const binaryPath = this.findBinary();
    if (!binaryPath) {
      return {
        started: false,
        error: 'Servidor X11 (VcXsrv/Xming) não encontrado para sessão XDMCP. Adicione vcxsrv.exe em termx-data/xserver/.'
      };
    }
    const modeFlag = mode === 'broadcast' ? '-broadcast' : mode === 'indirect' ? '-indirect' : '-query';
    const args = [
      `:${displayNumber}`,
      modeFlag,
      ...(mode === 'broadcast' ? [] : [host]),
      '-clipboard',
      '-wgl',
      '+extension',
      'Composite',
      '+extension',
      'RANDR'
    ];
    const child = spawn(binaryPath, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return { started: true };
  }

  stop(): X11Status {
    if (this.process && !this.process.killed) {
      try {
        this.process.kill();
      } catch {
        // Ignore
      }
    }
    this.process = null;
    return this.getStatus();
  }
}
