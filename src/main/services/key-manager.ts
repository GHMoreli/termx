import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import type { KnownHostEntry, SshKeyInfo } from '../../shared/types';

export class KeyManager {
  private readonly termxKeysDir: string;

  constructor(termxKeysDir: string) {
    this.termxKeysDir = termxKeysDir;
    mkdirSync(this.termxKeysDir, { recursive: true });
  }

  private searchDirs(): string[] {
    const userSsh = join(homedir(), '.ssh');
    return [this.termxKeysDir, ...(existsSync(userSsh) ? [userSsh] : [])];
  }

  listKeys(): SshKeyInfo[] {
    const results: SshKeyInfo[] = [];
    const seen = new Set<string>();

    for (const dir of this.searchDirs()) {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.pub')) continue;
        const base = file.slice(0, -4);
        const privatePath = join(dir, base);
        const publicPath = join(dir, file);
        if (!existsSync(privatePath) || seen.has(privatePath)) continue;
        seen.add(privatePath);
        results.push({
          name: base,
          privatePath,
          publicPath,
          publicKey: readFileSync(publicPath, 'utf8').trim()
        });
      }
    }
    return results;
  }

  generateKey(name: string, type: 'ed25519' | 'rsa' = 'ed25519', passphrase?: string): SshKeyInfo {
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_') || `id_${type}`;
    const privatePath = join(this.termxKeysDir, safeName);
    const publicPath = `${privatePath}.pub`;

    const privateEncoding = passphrase
      ? { type: 'pkcs8' as const, format: 'pem' as const, cipher: 'aes-256-cbc' as const, passphrase }
      : { type: 'pkcs8' as const, format: 'pem' as const };

    if (type === 'ed25519') {
      const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: privateEncoding
      });
      writeFileSync(privatePath, privateKey, { mode: 0o600 });
      writeFileSync(publicPath, publicKey, 'utf8');
      return { name: safeName, privatePath, publicPath, publicKey: publicKey.trim() };
    }

    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 4096,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: privateEncoding
    });
    writeFileSync(privatePath, privateKey, { mode: 0o600 });
    writeFileSync(publicPath, publicKey, 'utf8');
    return { name: safeName, privatePath, publicPath, publicKey: publicKey.trim() };
  }

  importPuttyPpk(ppkFilePath: string): SshKeyInfo {
    const raw = readFileSync(ppkFilePath, 'utf8');
    if (!raw.startsWith('PuTTY-User-Key-File-')) {
      throw new Error('Arquivo selecionado não é uma chave PuTTY (.ppk) válida');
    }
    const baseName = basename(ppkFilePath, '.ppk').replace(/[^a-zA-Z0-9_-]/g, '_');
    const destPriv = join(this.termxKeysDir, baseName);
    const destPub = `${destPriv}.pub`;

    // Try OpenSSH ssh-keygen conversion when available
    try {
      const pubOut = execFileSync('ssh-keygen.exe', ['-i', '-f', ppkFilePath], { encoding: 'utf8', windowsHide: true });
      writeFileSync(destPub, pubOut.trim() + '\n', 'utf8');
      writeFileSync(destPriv, raw, { mode: 0o600 });
      return { name: baseName, privatePath: destPriv, publicPath: destPub, publicKey: pubOut.trim() };
    } catch {
      // Fallback: extract public lines from PPK header
      const lines = raw.split(/\r?\n/);
      const algo = lines[0].includes('ed25519') ? 'ssh-ed25519' : 'ssh-rsa';
      const pubIdx = lines.findIndex((l) => l.startsWith('Public-Lines:'));
      let pubKey = algo;
      if (pubIdx >= 0) {
        const count = Number.parseInt(lines[pubIdx].split(':')[1]?.trim() || '0', 10);
        const body = lines.slice(pubIdx + 1, pubIdx + 1 + count).join('');
        pubKey = `${algo} ${body}`;
      }
      writeFileSync(destPriv, raw, { mode: 0o600 });
      writeFileSync(destPub, pubKey + '\n', 'utf8');
      return { name: baseName, privatePath: destPriv, publicPath: destPub, publicKey: pubKey };
    }
  }

  listKnownHosts(): KnownHostEntry[] {
    const knownHostsPath = join(homedir(), '.ssh', 'known_hosts');
    if (!existsSync(knownHostsPath)) return [];
    const lines = readFileSync(knownHostsPath, 'utf8').split(/\r?\n/);
    const entries: KnownHostEntry[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 3) {
        entries.push({
          host: parts[0],
          keyType: parts[1],
          fingerprint: parts[2].slice(0, 28) + (parts[2].length > 28 ? '…' : '')
        });
      }
    }
    return entries;
  }

  removeKnownHost(host: string): void {
    const knownHostsPath = join(homedir(), '.ssh', 'known_hosts');
    if (!existsSync(knownHostsPath)) return;
    const filtered = readFileSync(knownHostsPath, 'utf8')
      .split(/\r?\n/)
      .filter((line) => {
        const trimmed = line.trim();
        return !trimmed || trimmed.startsWith('#') || trimmed.split(/\s+/)[0] !== host;
      });
    writeFileSync(knownHostsPath, filtered.join('\n'), 'utf8');
  }
}
