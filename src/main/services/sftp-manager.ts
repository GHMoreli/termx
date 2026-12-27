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

export const SFTP_TARGET_EXISTS_PREFIX = 'SFTP_TARGET_EXISTS:';
const SFTP_OP_TIMEOUT_MS = 6000;

export function formatSftpError(err: unknown, action: string, targetPath?: string): Error {
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (rawMsg.startsWith(SFTP_TARGET_EXISTS_PREFIX)) {
    return err instanceof Error ? err : new Error(rawMsg);
  }
  const code = (err as { code?: number | string } | null)?.code;
  const suffix = targetPath ? ` (${targetPath})` : '';
  if (code === 2 || /no such file|ENOENT/i.test(rawMsg)) {
    return new Error(`Arquivo ou pasta não encontrado${suffix}`);
  }
  if (code === 3 || /permission denied|EACCES|EPERM/i.test(rawMsg)) {
    return new Error(`Permissão negada no servidor ao ${action}${suffix}`);
  }
  if (code === 8 || /unsupported|op unsupported/i.test(rawMsg)) {
    return new Error(`Operação não suportada pelo servidor SFTP ao ${action}${suffix}`);
  }
  if (code === 4 || /^failure$/i.test(rawMsg.trim())) {
    return new Error(
      `Falha na operação remota ao ${action}${suffix}: verifique permissões, espaço em disco ou se o destino já existe`
    );
  }
  if (/EEXIST|already exists/i.test(rawMsg)) {
    return new Error(`O destino já existe${suffix}`);
  }
  return new Error(`Erro ao ${action}${suffix}: ${rawMsg}`);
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
      let settled = false;
      let activeStream: { destroy?: () => void; close?: () => void } | null = null;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          activeStream?.destroy?.();
          activeStream?.close?.();
        } catch {
          // Ignore stream teardown error on timeout
        }
        reject(new Error('Tempo esgotado — equipamento não suporta SFTP/shell POSIX'));
      }, SFTP_OP_TIMEOUT_MS);
      client.exec(cmd, (err, stream) => {
        activeStream = stream;
        if (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
          return;
        }
        const chunks: Buffer[] = [];
        const errChunks: Buffer[] = [];
        stream.on('data', (c: Buffer) => chunks.push(c));
        stream.stderr?.on('data', (c: Buffer) => errChunks.push(c));
        stream.once('error', (streamErr: Error) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(streamErr);
          }
        });
        stream.once('close', (code: number) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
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
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.sftpHandles.delete(connectionId);
        this.shellFallback.add(connectionId);
        reject(new Error('SFTP timeout'));
      }, SFTP_OP_TIMEOUT_MS);
      client.sftp((err, sftp) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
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

  private async pathExists(sftp: SFTPWrapper, targetPath: string): Promise<boolean> {
    return new Promise((resolve) => {
      sftp.stat(targetPath, (err) => resolve(!err));
    });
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
    if (!this.ssh.getClient(connectionId)) {
      throw new Error('Conexão SSH não está ativa');
    }
    const sftp = await this.getSftp(connectionId);
    let resolvedPath: string;
    try {
      resolvedPath = await this.resolvePath(connectionId, remotePath);
    } catch (err) {
      if (!this.ssh.getClient(connectionId)) {
        throw new Error('Conexão SSH não está ativa');
      }
      if (!sftp) {
        throw new Error('SFTP indisponível neste dispositivo (sem subsistema SFTP/POSIX)');
      }
      throw formatSftpError(err, 'acessar diretório', remotePath);
    }

    if (!sftp) {
      // SCP / POSIX shell fallback
      let out: Buffer;
      try {
        out = await this.execShell(connectionId, `LC_ALL=C ls -la ${shQuote(resolvedPath)}`);
      } catch {
        if (!this.ssh.getClient(connectionId)) {
          throw new Error('Conexão SSH não está ativa');
        }
        throw new Error('SFTP indisponível neste dispositivo (sem subsistema SFTP/POSIX)');
      }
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
        if (err) reject(formatSftpError(err, 'listar diretório', resolvedPath));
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
      try {
        await this.execShell(connectionId, `mkdir -p ${shQuote(remotePath)}`);
      } catch (err) {
        throw formatSftpError(err, 'criar pasta', remotePath);
      }
      return;
    }
    await new Promise<void>((resolve, reject) => {
      sftp.mkdir(remotePath, (err) => (err ? reject(formatSftpError(err, 'criar pasta', remotePath)) : resolve()));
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
      try {
        await this.execShell(connectionId, `chmod ${mode.toString(8)} ${shQuote(remotePath)}`);
      } catch (err) {
        throw formatSftpError(err, 'alterar permissões', remotePath);
      }
      return;
    }
    await new Promise<void>((resolve, reject) => {
      sftp.chmod(remotePath, mode, (err) =>
        err ? reject(formatSftpError(err, 'alterar permissões', remotePath)) : resolve()
      );
    });
  }

  async rename(connectionId: string, oldPath: string, newPath: string, overwrite = false): Promise<void> {
    const oldNorm = posix.normalize(oldPath);
    const newNorm = posix.normalize(newPath);
    if (!newNorm || newNorm === '.' || newPath.includes('\0') || oldPath.includes('\0')) {
      throw new Error('Nome ou caminho de destino inválido');
    }
    if (oldNorm === newNorm) return;

    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      if (!overwrite) {
        try {
          const check = await this.execShell(
            connectionId,
            `if [ -e ${shQuote(newNorm)} ]; then echo EXISTS; else echo FREE; fi`
          );
          if (check.toString('utf8').includes('EXISTS')) {
            throw new Error(`${SFTP_TARGET_EXISTS_PREFIX}${newNorm}`);
          }
        } catch (err) {
          throw formatSftpError(err, 'verificar destino', newNorm);
        }
      }
      try {
        await this.execShell(
          connectionId,
          `mv ${overwrite ? '-f ' : ''}-- ${shQuote(oldNorm)} ${shQuote(newNorm)}`
        );
      } catch (err) {
        throw formatSftpError(err, 'renomear', newNorm);
      }
      return;
    }

    if (!overwrite && (await this.pathExists(sftp, newNorm))) {
      throw new Error(`${SFTP_TARGET_EXISTS_PREFIX}${newNorm}`);
    }

    if (overwrite) {
      const extRename = (
        sftp as SFTPWrapper & {
          ext_openssh_rename?: (src: string, dst: string, cb: (err?: Error | null) => void) => void;
        }
      ).ext_openssh_rename;

      if (typeof extRename === 'function') {
        try {
          await new Promise<void>((resolve, reject) => {
            extRename.call(sftp, oldNorm, newNorm, (err) => (err ? reject(err) : resolve()));
          });
          return;
        } catch (extErr) {
          const code = (extErr as { code?: number } | null)?.code;
          const msg = extErr instanceof Error ? extErr.message : String(extErr);
          if (code !== 8 && code !== 4 && !/does not support|unsupported/i.test(msg)) {
            throw formatSftpError(extErr, 'sobrescrever', newNorm);
          }
          // Fallback to POSIX mv -f when OpenSSH posix-rename extension is unsupported
          try {
            await this.execShell(connectionId, `mv -f -- ${shQuote(oldNorm)} ${shQuote(newNorm)}`);
            return;
          } catch (mvErr) {
            throw formatSftpError(mvErr, 'sobrescrever', newNorm);
          }
        }
      }

      try {
        await this.execShell(connectionId, `mv -f -- ${shQuote(oldNorm)} ${shQuote(newNorm)}`);
        return;
      } catch (mvErr) {
        throw formatSftpError(mvErr, 'sobrescrever', newNorm);
      }
    }

    await new Promise<void>((resolve, reject) => {
      sftp.rename(oldNorm, newNorm, (err) => (err ? reject(formatSftpError(err, 'renomear', newNorm)) : resolve()));
    });
  }

  async remove(connectionId: string, remotePath: string, isDir: boolean): Promise<void> {
    const sftp = await this.getSftp(connectionId);
    if (!sftp) {
      try {
        await this.execShell(connectionId, `${isDir ? 'rm -rf' : 'rm -f'} ${shQuote(remotePath)}`);
      } catch (err) {
        throw formatSftpError(err, 'excluir', remotePath);
      }
      return;
    }
    if (!isDir) {
      await new Promise<void>((resolve, reject) => {
        sftp.unlink(remotePath, (err) => (err ? reject(formatSftpError(err, 'excluir', remotePath)) : resolve()));
      });
      return;
    }
    const { entries } = await this.listDir(connectionId, remotePath);
    for (const entry of entries) {
      await this.remove(connectionId, entry.path, entry.isDir);
    }
    await new Promise<void>((resolve, reject) => {
      sftp.rmdir(remotePath, (err) => (err ? reject(formatSftpError(err, 'excluir pasta', remotePath)) : resolve()));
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
      sftp.stat(remotePath, (err, st) => (err ? reject(formatSftpError(err, 'ler', remotePath)) : resolve(st)));
    });
    if (stats.size > maxBytes) {
      throw new Error(`Arquivo excede ${Math.round(maxBytes / (1024 * 1024))} MB`);
    }
    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const stream = sftp.createReadStream(remotePath);
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.once('error', (err: Error) => reject(formatSftpError(err, 'ler', remotePath)));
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
      stream.once('error', (err: Error) => reject(formatSftpError(err, 'gravar', remotePath)));
      stream.once('close', () => resolve());
      stream.end(buf);
    });
  }
}
