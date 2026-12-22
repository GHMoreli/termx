import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VaultStore } from '../src/main/services/vault-store';

describe('VaultStore', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-vault-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('encrypts secrets with AES-256-GCM and rejects invalid master passwords', () => {
    const store = new VaultStore(tempDir, true);
    expect(store.getVaultStatus().initialized).toBe(false);

    store.setupMasterPassword('MasterPass#2026');
    const saved = store.saveCredential(undefined, 'Prod SSH', 'deploy', 's3cr3t-token');
    expect(store.getSecret(saved.id)).toBe('s3cr3t-token');

    store.lockVault();
    expect(() => store.getSecret(saved.id)).toThrow();
    expect(() => store.unlockVault('wrong-pass')).toThrow('Invalid master password');

    const reopened = new VaultStore(tempDir, true);
    reopened.unlockVault('MasterPass#2026');
    expect(reopened.getSecret(saved.id)).toBe('s3cr3t-token');
  });

  it('supports high-volume sessions, tunnels, and macros (>50 items)', () => {
    const store = new VaultStore(tempDir, false);
    for (let i = 0; i < 60; i++) {
      const sess = store.saveSession({
        name: `Server-${i}`,
        folderId: null,
        protocol: 'ssh',
        host: `10.0.0.${(i % 250) + 1}`,
        port: 22,
        username: 'admin',
        authType: 'password',
        syntaxHighlight: true,
        autoOpenSftp: true,
        enableMonitor: true
      });
      store.saveTunnel({
        name: `Tunnel-${i}`,
        sessionId: sess.id,
        type: 'local',
        bindHost: '127.0.0.1',
        bindPort: 10000 + i,
        destHost: '127.0.0.1',
        destPort: 5432,
        autoStart: false
      });
      store.saveMacro({
        name: `Macro-${i}`,
        steps: [{ type: 'input', data: `echo ${i}\r` }]
      });
    }

    const reloaded = new VaultStore(tempDir, false);
    const all = reloaded.getAllCollections();
    expect(all.sessions).toHaveLength(60);
    expect(all.tunnels).toHaveLength(60);
    expect(all.macros).toHaveLength(60);
  });

  it('imports .mxtsessions INI and JSON session bundles', () => {
    const store = new VaultStore(tempDir, false);
    const ini = [
      '[Bookmarks]',
      'SubRep=Production\\Web',
      'ImgNum=41',
      'App01=#109#0%192.168.10.5%22%ubuntu%%',
      'App02=#109#0%192.168.10.6%2222%deploy%%'
    ].join('\n');

    const res = store.importIniSessions(ini);
    expect(res.importedFolders).toBe(2);
    expect(res.importedSessions).toBe(2);

    const bundle = JSON.stringify(store.exportBundle());
    const otherDir = mkdtempSync(join(tmpdir(), 'termx-import-test-'));
    try {
      const store2 = new VaultStore(otherDir, false);
      const imported = store2.importJsonBundle(bundle);
      expect(imported.importedFolders).toBe(2);
      expect(imported.importedSessions).toBe(2);
    } finally {
      rmSync(otherDir, { recursive: true, force: true });
    }
  });
});
