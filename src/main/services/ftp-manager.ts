import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, extname, join, posix } from 'node:path';
import { Client } from 'basic-ftp';
import type { FtpEntry, SessionConfig } from '../../shared/types';
import type { VaultStore } from './vault-store';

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

export class FtpManager {
  private readonly clients = new Map<string, Client>();
  private readonly vault: VaultStore;
  private readonly cacheDir: string;

  constructor(vault: VaultStore, cacheDir: string) {
    this.vault = vault;
    this.cacheDir = cacheDir;
  }

  async connect(connectionId: string, session: SessionConfig, overridePassword?: string): Promise<void> {
    this.disconnect(connectionId);
    const client = new Client(20000);
    const password =
      overridePassword ?? (session.credentialId ? this.vault.getSecret(session.credentialId) : undefined) ?? '';

    await client.access({
      host: session.host || '127.0.0.1',
      port: session.port || 21,
      user: session.username || 'anonymous',
      password,
      secure: session.ftpSecure ?? false,
      secureOptions: { rejectUnauthorized: false }
    });

    this.clients.set(connectionId, client);
  }

  private requireClient(connectionId: string): Client {
    const c = this.clients.get(connectionId);
    if (!c || c.closed) throw new Error('FTP session is not connected');
    return c;
  }

  async listDir(connectionId: string, remotePath = '.'): Promise<{ path: string; entries: FtpEntry[] }> {
    const client = this.requireClient(connectionId);
    if (remotePath && remotePath !== '.') {
      await client.cd(remotePath);
    }
    const pwd = await client.pwd();
    const list = await client.list();
    const entries: FtpEntry[] = list
      .filter((item) => item.name !== '.' && item.name !== '..')
      .map((item) => ({
        name: item.name,
        path: posix.join(pwd, item.name),
        isDir: item.isDirectory,
        size: item.size,
        mtime: item.modifiedAt ? item.modifiedAt.getTime() : 0,
        permissions: item.rawModifiedAt ? `${item.isDirectory ? 'd' : '-'}rwxr-xr-x` : '----------'
      }))
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    return { path: pwd, entries };
  }

  async mkdir(connectionId: string, remotePath: string): Promise<void> {
    const client = this.requireClient(connectionId);
    await client.ensureDir(remotePath);
  }

  async createFile(connectionId: string, remotePath: string): Promise<void> {
    await this.writeText(connectionId, remotePath, '');
  }

  async readBinaryDataUrl(
    connectionId: string,
    remotePath: string
  ): Promise<{ dataUrl: string; size: number; ext: string }> {
    const tmpFile = join(this.cacheDir, `ftp-img-${Date.now()}-${basename(remotePath)}`);
    try {
      await this.downloadFile(connectionId, remotePath, tmpFile);
      const buf = readFileSync(tmpFile);
      const ext = extname(remotePath).toLowerCase();
      const mime = MIME_MAP[ext] || 'application/octet-stream';
      return { dataUrl: `data:${mime};base64,${buf.toString('base64')}`, size: buf.length, ext };
    } finally {
      if (existsSync(tmpFile)) unlinkSync(tmpFile);
    }
  }

  async rename(connectionId: string, oldPath: string, newPath: string): Promise<void> {
    const client = this.requireClient(connectionId);
    await client.rename(oldPath, newPath);
  }

  async remove(connectionId: string, remotePath: string, isDir: boolean): Promise<void> {
    const client = this.requireClient(connectionId);
    if (isDir) {
      await client.removeDir(remotePath);
    } else {
      await client.remove(remotePath);
    }
  }

  async uploadFile(connectionId: string, localPath: string, remotePath: string): Promise<void> {
    const client = this.requireClient(connectionId);
    await client.uploadFrom(localPath, remotePath);
  }

  async downloadFile(connectionId: string, remotePath: string, localPath: string): Promise<void> {
    const client = this.requireClient(connectionId);
    await client.downloadTo(localPath, remotePath);
  }

  async readText(connectionId: string, remotePath: string): Promise<string> {
    const tmpFile = join(this.cacheDir, `ftp-${Date.now()}-${basename(remotePath)}`);
    try {
      await this.downloadFile(connectionId, remotePath, tmpFile);
      return readFileSync(tmpFile, 'utf8');
    } finally {
      if (existsSync(tmpFile)) unlinkSync(tmpFile);
    }
  }

  async writeText(connectionId: string, remotePath: string, content: string): Promise<void> {
    const tmpFile = join(this.cacheDir, `ftp-write-${Date.now()}-${basename(remotePath)}`);
    try {
      writeFileSync(tmpFile, content, 'utf8');
      await this.uploadFile(connectionId, tmpFile, remotePath);
    } finally {
      if (existsSync(tmpFile)) unlinkSync(tmpFile);
    }
  }

  disconnect(connectionId: string): void {
    const client = this.clients.get(connectionId);
    if (!client) return;
    this.clients.delete(connectionId);
    client.close();
  }

  disconnectAll(): void {
    for (const id of [...this.clients.keys()]) {
      this.disconnect(id);
    }
  }
}
