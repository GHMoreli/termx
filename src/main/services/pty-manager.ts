import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import * as pty from '@lydell/node-pty';
import { IPC } from '../../shared/ipc-channels';
import type { DetectedShell, LocalShellType, SessionConfig } from '../../shared/types';

interface ShellCandidate {
  id: LocalShellType;
  label: string;
  paths: string[];
  args?: string[];
}

const SHELL_CANDIDATES: ShellCandidate[] = [
  {
    id: 'pwsh',
    label: 'PowerShell 7',
    paths: [
      'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      'C:\\Program Files (x86)\\PowerShell\\7\\pwsh.exe'
    ],
    args: ['-NoLogo']
  },
  {
    id: 'powershell',
    label: 'Windows PowerShell',
    paths: ['C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'],
    args: ['-NoLogo']
  },
  {
    id: 'cmd',
    label: 'Command Prompt (CMD)',
    paths: ['C:\\WINDOWS\\System32\\cmd.exe']
  },
  {
    id: 'wsl',
    label: 'WSL (Linux)',
    paths: ['C:\\WINDOWS\\system32\\wsl.exe', 'C:\\WINDOWS\\System32\\wsl.exe']
  },
  {
    id: 'bash',
    label: 'Git Bash',
    paths: [
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
      join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'bin', 'bash.exe'),
      join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'usr', 'bin', 'bash.exe')
    ],
    args: ['--login', '-i']
  }
];

export class PtyManager {
  private readonly instances = new Map<string, pty.IPty>();
  private getWindow: () => BrowserWindow | null;
  private extraBinDir: string | null = null;

  constructor(getWindow: () => BrowserWindow | null, extraBinDir?: string) {
    this.getWindow = getWindow;
    this.extraBinDir = extraBinDir ?? null;
  }

  detectShells(): DetectedShell[] {
    return SHELL_CANDIDATES.map((candidate) => {
      const found = candidate.paths.find((p) => p && existsSync(p));
      return {
        id: candidate.id,
        label: candidate.label,
        executable: found || candidate.paths[0],
        available: Boolean(found)
      };
    });
  }

  private resolveShell(shellType: LocalShellType): { executable: string; args: string[] } {
    const candidate = SHELL_CANDIDATES.find((c) => c.id === shellType);
    if (candidate) {
      const found = candidate.paths.find((p) => p && existsSync(p));
      if (found) {
        return { executable: found, args: candidate.args ?? [] };
      }
    }
    const fallback = SHELL_CANDIDATES.find((c) => c.paths.some((p) => existsSync(p)));
    if (fallback) {
      const found = fallback.paths.find((p) => existsSync(p))!;
      return { executable: found, args: fallback.args ?? [] };
    }
    return { executable: 'cmd.exe', args: [] };
  }

  private spawnRaw(tabId: string, executable: string, args: string[], cwd?: string, cols = 100, rows = 30): void {
    this.kill(tabId);
    const workingDir = cwd && existsSync(cwd) ? cwd : homedir();

    const ptyProcess = pty.spawn(executable, args, {
      name: 'xterm-256color',
      cols: Math.max(20, cols),
      rows: Math.max(5, rows),
      cwd: workingDir,
      env: {
        ...process.env,
        PATH: this.extraBinDir ? `${this.extraBinDir};${process.env.PATH || ''}` : process.env.PATH || '',
        TERM: 'xterm-256color',
        COLORTERM: 'truecolor'
      } as Record<string, string>
    });

    this.instances.set(tabId, ptyProcess);

    ptyProcess.onData((data) => {
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.PTY_DATA, { id: tabId, data });
      }
    });

    ptyProcess.onExit(({ exitCode, signal }) => {
      this.instances.delete(tabId);
      const win = this.getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC.PTY_EXIT, { id: tabId, exitCode, signal });
      }
    });
  }

  spawn(tabId: string, shellType: LocalShellType, cwd?: string, cols = 100, rows = 30): void {
    const { executable, args } = this.resolveShell(shellType);
    this.spawnRaw(tabId, executable, args, cwd, cols, rows);
  }

  spawnMosh(tabId: string, session: SessionConfig, cols = 100, rows = 30): void {
    const user = session.username || 'root';
    const host = session.host || '127.0.0.1';
    const port = session.port || 22;
    const sshArg = port !== 22 ? `ssh -p ${port}` : 'ssh';
    const nativeMosh = this.extraBinDir ? join(this.extraBinDir, 'mosh.exe') : '';
    if (nativeMosh && existsSync(nativeMosh)) {
      this.spawnRaw(tabId, nativeMosh, ['--ssh', sshArg, `${user}@${host}`], undefined, cols, rows);
      return;
    }
    const wslPath = 'C:\\WINDOWS\\system32\\wsl.exe';
    if (!existsSync(wslPath)) {
      throw new Error('Mosh requer mosh.exe em termx-data/bin ou WSL com pacote mosh instalado.');
    }
    this.spawnRaw(tabId, wslPath, ['mosh', `--ssh=${sshArg}`, `${user}@${host}`], undefined, cols, rows);
  }

  spawnOpenSsh(tabId: string, session: SessionConfig, cols = 100, rows = 30): void {
    const sshExe = 'C:\\WINDOWS\\System32\\OpenSSH\\ssh.exe';
    const exe = existsSync(sshExe) ? sshExe : 'ssh.exe';
    const args: string[] = [];
    if (session.port && session.port !== 22) {
      args.push('-p', String(session.port));
    }
    if (session.x11Forwarding) {
      args.push('-Y');
    }
    if (session.privateKeyPath) {
      args.push('-i', session.privateKeyPath);
    }
    if (session.keepAliveSec) {
      args.push('-o', `ServerAliveInterval=${session.keepAliveSec}`);
    }
    args.push(`${session.username || 'root'}@${session.host || '127.0.0.1'}`);
    this.spawnRaw(tabId, exe, args, undefined, cols, rows);
  }

  write(tabId: string, data: string): void {
    this.instances.get(tabId)?.write(data);
  }

  resize(tabId: string, cols: number, rows: number): void {
    const p = this.instances.get(tabId);
    if (!p) return;
    const safeCols = Math.max(2, Math.floor(cols));
    const safeRows = Math.max(2, Math.floor(rows));
    try {
      p.resize(safeCols, safeRows);
    } catch {
      // Ignore resize races when process is exiting
    }
  }

  kill(tabId: string): void {
    const existing = this.instances.get(tabId);
    if (existing) {
      this.instances.delete(tabId);
      try {
        existing.kill();
      } catch {
        // Already exited
      }
    }
  }

  killAll(): void {
    for (const id of [...this.instances.keys()]) {
      this.kill(id);
    }
  }
}
