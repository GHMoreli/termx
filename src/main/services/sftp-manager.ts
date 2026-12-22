import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, posix } from 'node:path';
import type { SFTPWrapper, FileEntryWithStats } from 'ssh2';
import type { BrowserWindow } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { IPC } from '../../shared/ipc-channels';
import type { SftpEntry } from '../../shared/types';
import type { SshManager } from './ssh-manager';

function formatMode(mode: number, isDir: boolean): string {
  const perms = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
  const o = perms[(mode >> 6) & 7];
  const g = perms[(mode >> 3) & 7];
  const a = perms[mode & 7];
  return `${isDir ? 'd' : '-'}${o}${g}${a}`;
}

function shQuote(p: string): string {
  return `'${p.replace(/'/g, "'\\''")}'`;
}

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

export class SftpManager {
  private readonly sftpHandles = new Map<string, Promise<SFTPWrapper>>();
  private readonly shellFallback = new Set<string>();
  private readonly ssh: SshManager;
  private readonly getWindow: () => BrowserWindow | null;

  constructor(ssh: SshManager, getWindow: () => BrowserWindow | null) {
    this.ssh = ssh;
    this.getWindow = getWindow;
    this.ssh.onDisconnect((id) => {
      this.sftpHandles.delete(id);
      this.shellFallback.delete(id);
    });
  }

  markScpOnly(connectionId: string): void {
    this.shellFallback.add(connectionId);
  }

  private execShell(connectionId: string, cmd: string, stdinBuf?: Buffer): Promise<Buffer> {
    const client = this.ssh.getClient(connectionId);
    if (!client) return Promise.reject(new Error('Conexão SSH não está ativa'));
    return new Promise((resolve, reject) => {
      client.exec(cmd, (err, stream) => {
        if (err) {
          reject(err);
          return;
        }
        const chunks: Buffer[] = [];
        const errChunks: Buffer[] = [];
        stream.on('data', (c: Buffer) => chunks.push(c));
        stream.stderr?.on('data', (c: Buffer) => errChunks.push(c));
        stream.once('error', reject);
        stream.once('close', (code: number) => {
          if (code && code !== 0 && chunks.length === 0) {
            reject(new Error(Buffer.concat(errChunks).toString('utf8').trim() || `Exit ${code}`));
          } else {
            resolve(Buffer.concat(chunks));
          }
        });
        if (stdinBuf) {
          stream.end(stdinBuf);
        }
      });
    });
  }

  private async getSftp(connectionId: string): Promise<SFTPWrapper | null> {
    if (this.shellFallback.has(connectionId)) return null;
    const existing = this.sftpHandles.get(connectionId);
    if (existing) {
      try {
        return await existing;
      } catch {
        return null;
      }
    }

    const client = this.ssh.getClient(connectionId);
    if (!client) throw new Error('Conexão SSH não está ativa');

    const promise = new Promise<SFTPWrapper>((resolve, reject) => {
      client.sftp((err, sftp) => {
        if (err) {
          this.sftpHandles.delete(connectionId);
          this.shellFallback.add(connectionId);
          reject(err);
        } else {
          resolve(sftp);
        }
      });
    });

    this.sftpHandles.set(connectionId, promise);
    try {
      return await promise;
    } catch {
      return null;
    }
  }

  async resolvePath(connectionId: string, targetPath: string): Promise<string> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      const out = await this.execShell(connectionId, `cd ${shQuote(targetPath || '.')} 2>/dev/null && pwd || pwd`);
      return out.toString('utf8').trim() || '/';
    }
    return new Promise((resolve, reject) => {
      sftp.realpath(targetPath || '.', (err, absPath) => {
        if (err) reject(err);
        else resolve(absPath);
      });
    });
  }

  async getRemoteCwd(connectionId: string): Promise<string> {
    const cmd =
      'PID=$(pgrep -n -u "$(id -u)" "^(bash|zsh|ash|dash|sh)$" 2>/dev/null); ' +
      'if [ -n "$PID" ] && [ -d "/proc/$PID/cwd" ]; then readlink -f "/proc/$PID/cwd"; else pwd; fi';
    const out = await this.execShell(connectionId, cmd);
    const p = out.toString('utf8').trim().split(/\r?\n/)[0];
    return p && p.startsWith('/') ? p : '/';
  }

  async listDir(connectionId: string, remotePath = '.'): Promise<{ path: string; entries: SftpEntry[] }> {
    const sftp = await this.getSftp(connectionId);
    const resolvedPath = await this.resolvePath(connectionId, remotePath);

    if (!sftp) {
      // SCP / POSIX shell fallback
      const out = await this.execShell(connectionId, `LC_ALL=C ls -la ${shQuote(resolvedPath)}`);
      const lines = out.toString('utf8').split(/\r?\n/);
      const entries: SftpEntry[] = [];
      for (const line of lines) {
        if (!line || line.startsWith('total ')) continue;
        const m = line.match(/^([dlrwxstST-]{10})\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\w+\s+\d+\s+[\d:]+\s+(.+)$/);
        if (!m) continue;
        const perms = m[1];
        const size = Number.parseInt(m[2], 10) || 0;
        let name = m[3];
        if (perms.startsWith('l') && name.includes(' -> ')) name = name.split(' -> ')[0];
        if (name === '.' || name === '..') continue;
        const isDir = perms.startsWith('d');
        entries.push({
          name,
          path: posix.join(resolvedPath, name),
          isDir,
          size,
          mtime: Date.now(),
          permissions: perms
        });
      }
      entries.sort((a, b) => (a.isDir !== b.isDir ? (a.isDir ? -1 : 1) : a.name.localeCompare(b.name)));
      return { path: resolvedPath, entries };
    }

    const rawList = await new Promise<FileEntryWithStats[]>((resolve, reject) => {
      sftp.readdir(resolvedPath, (err, list) => {
        if (err) reject(err);
        else resolve(list);
      });
    });

    const entries: SftpEntry[] = rawList
      .filter((item) => item.filename !== '.' && item.filename !== '..')
      .map((item) => {
        const isDir = item.attrs.isDirectory();
        return {
          name: item.filename,
          path: posix.join(resolvedPath, item.filename),
          isDir,
          size: item.attrs.size,
          mtime: item.attrs.mtime * 1000,
          permissions: formatMode(item.attrs.mode, isDir)
        };
      })
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    return { path: resolvedPath, entries };
  }

  async mkdir(connectionId: string, remotePath: string): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      await this.execShell(connectionId, `mkdir -p ${shQuote(remotePath)}`);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      sftp.mkdir(remotePath, (err) => (err ? reject(err) : resolve()));
    });
  }

  async createFile(connectionId: string, remotePath: string): Promise<void> {
    await this.writeRemoteText(connectionId, remotePath, '');
  }

  async chmod(connectionId: string, remotePath: string, modeOctal: string): Promise<void> {
    const mode = Number.parseInt(modeOctal.replace(/[^0-7]/g, ''), 8);
    if (Number.isNaN(mode)) throw new Error('Permissão octal inválida (ex: 644 ou 755)');
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      await this.execShell(connectionId, `chmod ${mode.toString(8)} ${shQuote(remotePath)}`);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      sftp.chmod(remotePath, mode, (err) => (err ? reject(err) : resolve()));
    });
  }

  async rename(connectionId: string, oldPath: string, newPath: string): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      await this.execShell(connectionId, `mv ${shQuote(oldPath)} ${shQuote(newPath)}`);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      sftp.rename(oldPath, newPath, (err) => (err ? reject(err) : resolve()));
    });
  }

  async remove(connectionId: string, remotePath: string, isDir: boolean): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      await this.execShell(connectionId, `${isDir ? 'rm -rf' : 'rm -f'} ${shQuote(remotePath)}`);
      return;
    }
    if (!isDir) {
      await new Promise<void>((resolve, reject) => {
        sftp.unlink(remotePath, (err) => (err ? reject(err) : resolve()));
      });
      return;
    }
    const { entries } = await this.listDir(connectionId, remotePath);
    for (const entry of entries) {
      await this.remove(connectionId, entry.path, entry.isDir);
    }
    await new Promise<void>((resolve, reject) => {
      sftp.rmdir(remotePath, (err) => (err ? reject(err) : resolve()));
    });
  }

  private emitProgress(payload: {
    transferId: string;
    connectionId: string;
    direction: 'upload' | 'download';
    fileName: string;
    remotePath: string;
    localPath: string;
    transferred: number;
    total: number;
    done: boolean;
    error?: string;
  }): void {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.SFTP_PROGRESS, payload);
    }
  }

  async uploadFile(connectionId: string, localPath: string, remotePath: string): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    const transferId = uuidv4();
    const fileName = basename(localPath);

    if (!sftp) {
      const data = readFileSync(localPath);
      await this.execShell(connectionId, `cat > ${shQuote(remotePath)}`, data);
      this.emitProgress({
        transferId,
        connectionId,
        direction: 'upload',
        fileName,
        remotePath,
        localPath,
        transferred: data.length,
        total: data.length,
        done: true
      });
      return;
    }

    await new Promise<void>((resolve, reject) => {
      sftp.fastPut(
        localPath,
        remotePath,
        {
          step: (transferred, _chunk, total) => {
            this.emitProgress({
              transferId,
              connectionId,
              direction: 'upload',
              fileName,
              remotePath,
              localPath,
              transferred,
              total,
              done: false
            });
          }
        },
        (err) => {
          this.emitProgress({
            transferId,
            connectionId,
            direction: 'upload',
            fileName,
            remotePath,
            localPath,
            transferred: err ? 0 : 1,
            total: err ? 0 : 1,
            done: true,
            error: err?.message
          });
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  async downloadFile(connectionId: string, remotePath: string, localPath: string): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    const transferId = uuidv4();
    const fileName = posix.basename(remotePath);

    if (!sftp) {
      const data = await this.execShell(connectionId, `cat ${shQuote(remotePath)}`);
      writeFileSync(localPath, data);
      this.emitProgress({
        transferId,
        connectionId,
        direction: 'download',
        fileName,
        remotePath,
        localPath,
        transferred: data.length,
        total: data.length,
        done: true
      });
      return;
    }

    await new Promise<void>((resolve, reject) => {
      sftp.fastGet(
        remotePath,
        localPath,
        {
          step: (transferred, _chunk, total) => {
            this.emitProgress({
              transferId,
              connectionId,
              direction: 'download',
              fileName,
              remotePath,
              localPath,
              transferred,
              total,
              done: false
            });
          }
        },
        (err) => {
          this.emitProgress({
            transferId,
            connectionId,
            direction: 'download',
            fileName,
            remotePath,
            localPath,
            transferred: err ? 0 : 1,
            total: err ? 0 : 1,
            done: true,
            error: err?.message
          });
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  private async readRemoteBuffer(connectionId: string, remotePath: string, maxBytes: number): Promise<Buffer> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      const data = await this.execShell(connectionId, `cat ${shQuote(remotePath)}`);
      if (data.length > maxBytes) {
        throw new Error(`Arquivo excede ${Math.round(maxBytes / (1024 * 1024))} MB`);
      }
      return data;
    }
    const stats = await new Promise<{ size: number }>((resolve, reject) => {
      sftp.stat(remotePath, (err, st) => (err ? reject(err) : resolve(st)));
    });
    if (stats.size > maxBytes) {
      throw new Error(`Arquivo excede ${Math.round(maxBytes / (1024 * 1024))} MB`);
    }
    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const stream = sftp.createReadStream(remotePath);
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.once('error', reject);
      stream.once('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  async readRemoteText(connectionId: string, remotePath: string, maxBytes = 5 * 1024 * 1024): Promise<string> {
    const buf = await this.readRemoteBuffer(connectionId, remotePath, maxBytes);
    return buf.toString('utf8');
  }

  async readRemoteBinaryDataUrl(
    connectionId: string,
    remotePath: string,
    maxBytes = 10 * 1024 * 1024
  ): Promise<{ dataUrl: string; size: number; ext: string }> {
    const buf = await this.readRemoteBuffer(connectionId, remotePath, maxBytes);
    const ext = extname(remotePath).toLowerCase();
    const mime = MIME_MAP[ext] || 'application/octet-stream';
    return {
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      size: buf.length,
      ext
    };
  }

  async writeRemoteText(connectionId: string, remotePath: string, content: string): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    const buf = Buffer.from(content, 'utf8');
    if (!sftp) {
      await this.execShell(connectionId, `cat > ${shQuote(remotePath)}`, buf);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const stream = sftp.createWriteStream(remotePath);
      stream.once('error', reject);
      stream.once('close', () => resolve());
      stream.end(buf);
    });
  }
}
