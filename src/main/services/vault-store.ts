import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type {
  AppSettings,
  CredentialMeta,
  CredentialRole,
  ExportBundle,
  ImportSummary,
  MacroConfig,
  SessionConfig,
  SessionFolder,
  TunnelConfig,
  VaultProtectionMode,
  VaultStatus
} from '../../shared/types';
import { discoverAllExternalSources, parseMobaIni, type ParsedExternalBundle } from './moba-importer';

export interface DpapiCryptoAdapter {
  isAvailable(): boolean;
  encrypt(plain: string): string;
  decrypt(cipherBase64: string): string;
}

interface DpapiBlob {
  v: number;
  dpapi: true;
  data: string;
}

interface EncryptedBlob {
  v: number;
  salt: string;
  iv: string;
  tag: string;
  data: string;
}

interface SecretEntry {
  id: string;
  label: string;
  username: string;
  secret: string;
  role?: CredentialRole;
  notes?: string;
  updatedAt: number;
}

interface DecryptedVaultPayload {
  sentinel: string;
  secrets: Record<string, SecretEntry>;
}

const VAULT_SENTINEL = 'TERMX_VAULT_OK_V1';
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

const DEFAULT_SETTINGS: AppSettings = {
  fontSize: 13,
  fontFamily: '"CaskaydiaMono NF", "Cascadia Code", "JetBrains Mono", Consolas, monospace',
  scrollback: 10000,
  defaultSyntaxHighlight: true,
  defaultSyntaxProfile: 'universal',
  syntaxUniversalMigrated: true,
  customSyntaxRules: [],
  disabledSyntaxCategories: [],
  autoDetectProfile: true,
  autoThemeByDevice: true,
  vendorThemes: {},
  autoLockMinutes: 30,
  uiTheme: 'dark',
  uiThemeId: 'termx-dark',
  themeLinkMode: 'unified',
  density: 'comfortable',
  terminalTheme: 'auto',
  cursorStyle: 'bar',
  cursorBlink: true,
  copyOnSelect: true,
  rightClickPaste: true
};

function atomicWriteJson(filePath: string, value: unknown): void {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(value, null, 2), 'utf8');
  renameSync(tmpPath, filePath);
}

function readJsonOrDefault<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export class VaultStore {
  private readonly dataDir: string;
  private readonly portableMode: boolean;
  private readonly dpapi?: DpapiCryptoAdapter;
  private mode: VaultProtectionMode = 'uninitialized';
  private masterKey: Buffer | null = null;
  private unlockedPayload: DecryptedVaultPayload | null = null;

  private folders: SessionFolder[] = [];
  private sessions: SessionConfig[] = [];
  private tunnels: TunnelConfig[] = [];
  private macros: MacroConfig[] = [];
  private settings: AppSettings = { ...DEFAULT_SETTINGS };

  constructor(dataDir: string, portableMode = false, dpapi?: DpapiCryptoAdapter) {
    this.dataDir = dataDir;
    this.portableMode = portableMode;
    this.dpapi = dpapi;
    mkdirSync(this.dataDir, { recursive: true });
    this.loadCollections();
    this.initializeProtectionMode();
  }

  private dpapiAvailable(): boolean {
    try {
      return Boolean(this.dpapi?.isAvailable());
    } catch {
      return false;
    }
  }

  private initializeProtectionMode(): void {
    if (existsSync(this.file('vault.enc'))) {
      this.mode = 'master';
      return;
    }
    if (this.dpapiAvailable()) {
      this.mode = 'dpapi';
      this.loadDpapiVault();
      return;
    }
    this.mode = 'uninitialized';
  }

  private loadDpapiVault(): void {
    const dpapiPath = this.file('vault.dpapi.json');
    if (!existsSync(dpapiPath)) {
      this.unlockedPayload = { sentinel: VAULT_SENTINEL, secrets: {} };
      return;
    }
    try {
      const blob = JSON.parse(readFileSync(dpapiPath, 'utf8')) as DpapiBlob;
      const decrypted = this.dpapi!.decrypt(blob.data);
      const parsed = JSON.parse(decrypted) as DecryptedVaultPayload;
      if (parsed.sentinel === VAULT_SENTINEL && parsed.secrets) {
        this.unlockedPayload = parsed;
      } else {
        this.unlockedPayload = { sentinel: VAULT_SENTINEL, secrets: {} };
      }
    } catch {
      this.unlockedPayload = { sentinel: VAULT_SENTINEL, secrets: {} };
    }
  }

  private file(name: string): string {
    return join(this.dataDir, name);
  }

  private loadCollections(): void {
    this.folders = readJsonOrDefault<SessionFolder[]>(this.file('folders.json'), []);
    this.sessions = readJsonOrDefault<SessionConfig[]>(this.file('sessions.json'), []);
    this.tunnels = readJsonOrDefault<TunnelConfig[]>(this.file('tunnels.json'), []);
    this.macros = readJsonOrDefault<MacroConfig[]>(this.file('macros.json'), []);
    const storedSettings = readJsonOrDefault<Partial<AppSettings>>(this.file('settings.json'), {});
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...storedSettings,
      syntaxUniversalMigrated: storedSettings.syntaxUniversalMigrated ?? false
    };

    // One-time migration: upgrade legacy default 'syslog' -> 'universal' so existing
    // switches/routers/OLTs/VMs open vibrantly colored without overwriting explicit 'off'.
    if (!this.settings.syntaxUniversalMigrated) {
      if (this.settings.defaultSyntaxProfile === 'syslog') {
        this.settings.defaultSyntaxProfile = 'universal';
      }
      let sessionsUpdated = false;
      this.sessions = this.sessions.map((s) => {
        if (s.syntaxHighlight !== false && (!s.syntaxProfile || s.syntaxProfile === 'syslog')) {
          sessionsUpdated = true;
          return { ...s, syntaxProfile: 'universal' };
        }
        return s;
      });
      this.settings.syntaxUniversalMigrated = true;
      atomicWriteJson(this.file('settings.json'), this.settings);
      if (sessionsUpdated) {
        atomicWriteJson(this.file('sessions.json'), this.sessions);
      }
    }
  }

  getVaultStatus(): VaultStatus {
    const hasMaster = existsSync(this.file('vault.enc'));
    if (hasMaster) {
      this.mode = 'master';
    } else if (this.mode === 'uninitialized' && this.dpapiAvailable()) {
      this.mode = 'dpapi';
      if (!this.unlockedPayload) {
        this.unlockedPayload = { sentinel: VAULT_SENTINEL, secrets: {} };
      }
    }
    const initialized = this.mode === 'master' ? hasMaster : this.mode === 'dpapi';
    const unlocked =
      this.mode === 'dpapi'
        ? this.unlockedPayload !== null
        : this.masterKey !== null && this.unlockedPayload !== null;
    return {
      initialized,
      unlocked,
      mode: this.mode,
      dpapiAvailable: this.dpapiAvailable(),
      portableMode: this.portableMode,
      dataDir: this.dataDir
    };
  }

  private deriveKey(password: string, salt: Buffer): Buffer {
    return scryptSync(password, salt, 32, SCRYPT_PARAMS);
  }

  private encryptPayload(payload: DecryptedVaultPayload, key: Buffer, salt: Buffer): EncryptedBlob {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      v: 1,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64')
    };
  }

  private decryptPayload(blob: EncryptedBlob, password: string): { key: Buffer; payload: DecryptedVaultPayload } {
    const salt = Buffer.from(blob.salt, 'base64');
    const iv = Buffer.from(blob.iv, 'base64');
    const tag = Buffer.from(blob.tag, 'base64');
    const data = Buffer.from(blob.data, 'base64');

    const key = this.deriveKey(password, salt);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    const payload = JSON.parse(decrypted.toString('utf8')) as DecryptedVaultPayload;
    if (payload.sentinel !== VAULT_SENTINEL) {
      throw new Error('Vault sentinel mismatch');
    }
    return { key, payload };
  }

  setupMasterPassword(password: string): VaultStatus {
    if (!password || password.length < 4) {
      throw new Error('A senha mestra deve ter ao menos 4 caracteres');
    }
    if (existsSync(this.file('vault.enc'))) {
      throw new Error('Cofre com senha mestra já está inicializado');
    }
    const existingSecrets =
      this.mode === 'dpapi' && this.unlockedPayload ? { ...this.unlockedPayload.secrets } : {};
    const salt = randomBytes(16);
    const key = this.deriveKey(password, salt);
    const payload: DecryptedVaultPayload = {
      sentinel: VAULT_SENTINEL,
      secrets: existingSecrets
    };
    const blob = this.encryptPayload(payload, key, salt);
    atomicWriteJson(this.file('vault.enc'), blob);
    const dpapiPath = this.file('vault.dpapi.json');
    if (existsSync(dpapiPath)) {
      unlinkSync(dpapiPath);
    }
    this.mode = 'master';
    this.masterKey = key;
    this.unlockedPayload = payload;
    return this.getVaultStatus();
  }

  disableMasterPassword(currentPassword: string): VaultStatus {
    if (!this.dpapiAvailable()) {
      throw new Error('Proteção automática do Windows (DPAPI) não está disponível neste ambiente');
    }
    if (!existsSync(this.file('vault.enc'))) {
      this.mode = 'dpapi';
      if (!this.unlockedPayload) this.loadDpapiVault();
      return this.getVaultStatus();
    }
    this.unlockVault(currentPassword);
    const payload: DecryptedVaultPayload = this.unlockedPayload ?? {
      sentinel: VAULT_SENTINEL,
      secrets: {}
    };
    const dpapiBlob: DpapiBlob = {
      v: 1,
      dpapi: true,
      data: this.dpapi!.encrypt(JSON.stringify(payload))
    };
    atomicWriteJson(this.file('vault.dpapi.json'), dpapiBlob);
    unlinkSync(this.file('vault.enc'));
    if (this.masterKey) {
      this.masterKey.fill(0);
      this.masterKey = null;
    }
    this.mode = 'dpapi';
    this.unlockedPayload = payload;
    return this.getVaultStatus();
  }

  unlockVault(password: string): VaultStatus {
    if (this.mode === 'dpapi') {
      return this.getVaultStatus();
    }
    const vaultPath = this.file('vault.enc');
    if (!existsSync(vaultPath)) {
      throw new Error('Cofre não inicializado');
    }
    const blob = JSON.parse(readFileSync(vaultPath, 'utf8')) as EncryptedBlob;
    try {
      const { key, payload } = this.decryptPayload(blob, password);
      this.mode = 'master';
      this.masterKey = key;
      this.unlockedPayload = payload;
      return this.getVaultStatus();
    } catch {
      throw new Error('Senha mestra inválida');
    }
  }

  lockVault(): VaultStatus {
    if (this.mode === 'dpapi') {
      return this.getVaultStatus();
    }
    if (this.masterKey) {
      this.masterKey.fill(0);
      this.masterKey = null;
    }
    this.unlockedPayload = null;
    return this.getVaultStatus();
  }

  changeMasterPassword(oldPassword: string, newPassword: string): VaultStatus {
    if (!newPassword || newPassword.length < 4) {
      throw new Error('A nova senha mestra deve ter ao menos 4 caracteres');
    }
    this.unlockVault(oldPassword);
    const salt = randomBytes(16);
    const newKey = this.deriveKey(newPassword, salt);
    const payload = this.unlockedPayload!;
    const blob = this.encryptPayload(payload, newKey, salt);
    atomicWriteJson(this.file('vault.enc'), blob);
    if (this.masterKey) this.masterKey.fill(0);
    this.masterKey = newKey;
    return this.getVaultStatus();
  }

  private persistVault(): void {
    if (this.mode === 'dpapi') {
      if (!this.unlockedPayload || !this.dpapiAvailable()) {
        throw new Error('Proteção automática (DPAPI) indisponível');
      }
      const dpapiBlob: DpapiBlob = {
        v: 1,
        dpapi: true,
        data: this.dpapi!.encrypt(JSON.stringify(this.unlockedPayload))
      };
      atomicWriteJson(this.file('vault.dpapi.json'), dpapiBlob);
      return;
    }
    if (!this.masterKey || !this.unlockedPayload) {
      throw new Error('Cofre bloqueado');
    }
    const vaultPath = this.file('vault.enc');
    const existing = JSON.parse(readFileSync(vaultPath, 'utf8')) as EncryptedBlob;
    const salt = Buffer.from(existing.salt, 'base64');
    const blob = this.encryptPayload(this.unlockedPayload, this.masterKey, salt);
    atomicWriteJson(vaultPath, blob);
  }

  listCredentials(): CredentialMeta[] {
    if (!this.unlockedPayload) return [];
    return Object.values(this.unlockedPayload.secrets)
      .map(({ id, label, username, role, notes, updatedAt }) => ({
        id,
        label,
        username,
        role: role ?? 'user',
        notes,
        updatedAt
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  saveCredential(
    id: string | undefined,
    label: string,
    username: string,
    secret: string,
    role?: CredentialRole,
    notes?: string
  ): CredentialMeta {
    if (!this.unlockedPayload) {
      throw new Error('Cofre bloqueado. Desbloqueie o cofre antes de salvar credenciais.');
    }
    const existing = id ? this.unlockedPayload.secrets[id] : undefined;
    const finalSecret = secret || existing?.secret || '';
    if (!finalSecret) {
      throw new Error('Informe a senha para salvar o usuário.');
    }
    const credId = id || uuidv4();
    const now = Date.now();
    const cleanNotes = notes?.trim() || undefined;
    const finalRole: CredentialRole = role ?? existing?.role ?? 'user';
    this.unlockedPayload.secrets[credId] = {
      id: credId,
      label: label.trim() || username || 'Credential',
      username,
      secret: finalSecret,
      role: finalRole,
      notes: cleanNotes,
      updatedAt: now
    };
    this.persistVault();
    return {
      id: credId,
      label: this.unlockedPayload.secrets[credId].label,
      username,
      role: finalRole,
      notes: cleanNotes,
      updatedAt: now
    };
  }

  getSecret(id: string): string | undefined {
    if (!this.unlockedPayload) {
      throw new Error('Cofre bloqueado. Desbloqueie o cofre para ler credenciais salvas.');
    }
    return this.unlockedPayload.secrets[id]?.secret;
  }

  deleteCredential(id: string): void {
    if (!this.unlockedPayload) {
      throw new Error('Cofre bloqueado');
    }
    delete this.unlockedPayload.secrets[id];
    this.persistVault();

    let sessionsChanged = false;
    this.sessions = this.sessions.map((s) => {
      if (
        s.credentialId === id ||
        s.vncPasswordCredentialId === id ||
        s.passphraseCredentialId === id
      ) {
        sessionsChanged = true;
        return {
          ...s,
          credentialId: s.credentialId === id ? undefined : s.credentialId,
          vncPasswordCredentialId: s.vncPasswordCredentialId === id ? undefined : s.vncPasswordCredentialId,
          passphraseCredentialId: s.passphraseCredentialId === id ? undefined : s.passphraseCredentialId,
          updatedAt: Date.now()
        };
      }
      return s;
    });
    if (sessionsChanged) {
      atomicWriteJson(this.file('sessions.json'), this.sessions);
    }
  }

  // --- Folders, Sessions, Tunnels, Macros, Settings ---

  getAllCollections(): {
    folders: SessionFolder[];
    sessions: SessionConfig[];
    tunnels: TunnelConfig[];
    macros: MacroConfig[];
    settings: AppSettings;
  } {
    return {
      folders: [...this.folders],
      sessions: [...this.sessions],
      tunnels: [...this.tunnels],
      macros: [...this.macros],
      settings: { ...this.settings }
    };
  }

  saveFolder(folder: Omit<SessionFolder, 'id' | 'createdAt'> & { id?: string }): SessionFolder {
    const idx = folder.id ? this.folders.findIndex((f) => f.id === folder.id) : -1;
    if (idx >= 0) {
      this.folders[idx] = { ...this.folders[idx], name: folder.name, parentId: folder.parentId };
      atomicWriteJson(this.file('folders.json'), this.folders);
      return this.folders[idx];
    }
    const created: SessionFolder = {
      id: folder.id || uuidv4(),
      name: folder.name,
      parentId: folder.parentId ?? null,
      createdAt: Date.now()
    };
    this.folders.push(created);
    atomicWriteJson(this.file('folders.json'), this.folders);
    return created;
  }

  deleteFolder(id: string): void {
    this.folders = this.folders.filter((f) => f.id !== id);
    this.sessions = this.sessions.map((s) => (s.folderId === id ? { ...s, folderId: null } : s));
    atomicWriteJson(this.file('folders.json'), this.folders);
    atomicWriteJson(this.file('sessions.json'), this.sessions);
  }

  saveSession(input: Omit<SessionConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): SessionConfig {
    const now = Date.now();
    const idx = input.id ? this.sessions.findIndex((s) => s.id === input.id) : -1;
    if (idx >= 0) {
      this.sessions[idx] = {
        ...this.sessions[idx],
        ...input,
        id: this.sessions[idx].id,
        createdAt: this.sessions[idx].createdAt,
        updatedAt: now
      };
      atomicWriteJson(this.file('sessions.json'), this.sessions);
      return this.sessions[idx];
    }
    const created: SessionConfig = {
      ...input,
      id: input.id || uuidv4(),
      createdAt: now,
      updatedAt: now
    };
    this.sessions.push(created);
    atomicWriteJson(this.file('sessions.json'), this.sessions);
    return created;
  }

  deleteSession(id: string): void {
    this.sessions = this.sessions.filter((s) => s.id !== id);
    this.tunnels = this.tunnels.filter((t) => t.sessionId !== id);
    atomicWriteJson(this.file('sessions.json'), this.sessions);
    atomicWriteJson(this.file('tunnels.json'), this.tunnels);
  }

  getSessionById(id: string): SessionConfig | undefined {
    return this.sessions.find((s) => s.id === id);
  }

  saveTunnel(input: Omit<TunnelConfig, 'id' | 'createdAt'> & { id?: string }): TunnelConfig {
    const idx = input.id ? this.tunnels.findIndex((t) => t.id === input.id) : -1;
    if (idx >= 0) {
      this.tunnels[idx] = { ...this.tunnels[idx], ...input, id: this.tunnels[idx].id };
      atomicWriteJson(this.file('tunnels.json'), this.tunnels);
      return this.tunnels[idx];
    }
    const created: TunnelConfig = {
      ...input,
      id: input.id || uuidv4(),
      createdAt: Date.now()
    };
    this.tunnels.push(created);
    atomicWriteJson(this.file('tunnels.json'), this.tunnels);
    return created;
  }

  deleteTunnel(id: string): void {
    this.tunnels = this.tunnels.filter((t) => t.id !== id);
    atomicWriteJson(this.file('tunnels.json'), this.tunnels);
  }

  listTunnels(): TunnelConfig[] {
    return [...this.tunnels];
  }

  saveMacro(input: Omit<MacroConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): MacroConfig {
    const now = Date.now();
    const idx = input.id ? this.macros.findIndex((m) => m.id === input.id) : -1;
    if (idx >= 0) {
      this.macros[idx] = {
        ...this.macros[idx],
        ...input,
        id: this.macros[idx].id,
        createdAt: this.macros[idx].createdAt,
        updatedAt: now
      };
      atomicWriteJson(this.file('macros.json'), this.macros);
      return this.macros[idx];
    }
    const created: MacroConfig = {
      ...input,
      id: input.id || uuidv4(),
      createdAt: now,
      updatedAt: now
    };
    this.macros.push(created);
    atomicWriteJson(this.file('macros.json'), this.macros);
    return created;
  }

  deleteMacro(id: string): void {
    this.macros = this.macros.filter((m) => m.id !== id);
    atomicWriteJson(this.file('macros.json'), this.macros);
  }

  getSettings(): AppSettings {
    return { ...this.settings };
  }

  saveSettings(next: Partial<AppSettings>): AppSettings {
    this.settings = { ...this.settings, ...next };
    atomicWriteJson(this.file('settings.json'), this.settings);
    return { ...this.settings };
  }

  exportBundle(): ExportBundle {
    return {
      version: 1,
      exportedAt: Date.now(),
      folders: [...this.folders],
      sessions: [...this.sessions],
      tunnels: [...this.tunnels],
      macros: [...this.macros]
    };
  }

  importJsonBundle(rawJson: string): { importedSessions: number; importedFolders: number } {
    const parsed = JSON.parse(rawJson) as Partial<ExportBundle>;
    let importedFolders = 0;
    let importedSessions = 0;

    const existingFolderIds = new Set(this.folders.map((f) => f.id));
    for (const folder of parsed.folders ?? []) {
      if (folder?.id && folder?.name && !existingFolderIds.has(folder.id)) {
        this.folders.push(folder);
        existingFolderIds.add(folder.id);
        importedFolders++;
      }
    }

    const existingSessionIds = new Set(this.sessions.map((s) => s.id));
    for (const session of parsed.sessions ?? []) {
      if (session?.name && session?.protocol) {
        const id = session.id && !existingSessionIds.has(session.id) ? session.id : uuidv4();
        existingSessionIds.add(id);
        this.sessions.push({ ...session, id });
        importedSessions++;
      }
    }

    for (const tunnel of parsed.tunnels ?? []) {
      if (tunnel?.name && !this.tunnels.some((t) => t.id === tunnel.id)) {
        this.tunnels.push(tunnel);
      }
    }

    for (const macro of parsed.macros ?? []) {
      if (macro?.name && !this.macros.some((m) => m.id === macro.id)) {
        this.macros.push(macro);
      }
    }

    atomicWriteJson(this.file('folders.json'), this.folders);
    atomicWriteJson(this.file('sessions.json'), this.sessions);
    atomicWriteJson(this.file('tunnels.json'), this.tunnels);
    atomicWriteJson(this.file('macros.json'), this.macros);

    return { importedSessions, importedFolders };
  }

  /**
   * Idempotently imports folders, sessions, tunnels, and macros from an external bundle.
   */
  importExternalBundle(bundle: ParsedExternalBundle): Omit<ImportSummary, 'sources'> {
    const folderMap = new Map<string, string>();
    let importedFolders = 0;
    let importedSessions = 0;
    let importedTunnels = 0;
    let importedMacros = 0;

    const ensureFolderPath = (relPath: string): string | null => {
      const cleaned = relPath.replace(/\\+/g, '/').replace(/^\/+|\/+$/g, '');
      if (!cleaned) return null;
      const parts = cleaned.split('/').filter(Boolean);
      let parentId: string | null = null;
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        const cached = folderMap.get(acc);
        if (cached) {
          parentId = cached;
          continue;
        }
        const existing = this.folders.find((f) => f.name === part && f.parentId === parentId);
        if (existing) {
          folderMap.set(acc, existing.id);
          parentId = existing.id;
        } else {
          const created = this.saveFolder({ name: part, parentId });
          folderMap.set(acc, created.id);
          parentId = created.id;
          importedFolders++;
        }
      }
      return parentId;
    };

    for (const f of bundle.folders) {
      ensureFolderPath(f.path);
    }

    const sessionKey = (s: {
      protocol: string;
      name: string;
      host?: string;
      port?: number;
      serialPort?: string;
      webUrl?: string;
    }) => `${s.protocol}|${s.name.toLowerCase()}|${(s.host || '').toLowerCase()}|${s.port ?? ''}|${s.serialPort || ''}|${s.webUrl || ''}`;

    const existingSessionKeys = new Set(this.sessions.map(sessionKey));

    for (const sess of bundle.sessions) {
      const key = sessionKey(sess);
      if (existingSessionKeys.has(key)) continue;
      const { folderPath, ...rest } = sess;
      const folderId = folderPath ? ensureFolderPath(folderPath) : null;
      this.saveSession({ ...rest, folderId });
      existingSessionKeys.add(key);
      importedSessions++;
    }

    const tunnelKey = (t: { name: string; type: string; bindPort: number }) =>
      `${t.name.toLowerCase()}|${t.type}|${t.bindPort}`;
    const existingTunnelKeys = new Set(this.tunnels.map(tunnelKey));

    for (const t of bundle.tunnels) {
      const key = tunnelKey(t);
      if (existingTunnelKeys.has(key)) continue;
      const matchSess =
        (t.sessionHost
          ? this.sessions.find((s) => s.protocol === 'ssh' && s.host === t.sessionHost)
          : undefined) || this.sessions.find((s) => s.protocol === 'ssh');
      if (!matchSess) continue;
      const { sessionHost: _sh, sessionName: _sn, ...rest } = t;
      this.saveTunnel({ ...rest, sessionId: matchSess.id });
      existingTunnelKeys.add(key);
      importedTunnels++;
    }

    const existingMacroNames = new Set(this.macros.map((m) => m.name.toLowerCase()));
    for (const m of bundle.macros) {
      if (existingMacroNames.has(m.name.toLowerCase())) continue;
      this.saveMacro({ name: m.name, description: m.description, steps: m.steps });
      existingMacroNames.add(m.name.toLowerCase());
      importedMacros++;
    }

    return { importedFolders, importedSessions, importedTunnels, importedMacros };
  }

  /**
   * Parses .mxtsessions / .ini session files into TermX folders, sessions, tunnels, and macros.
   */
  importIniSessions(iniText: string): { importedSessions: number; importedFolders: number } {
    const res = this.importExternalBundle(parseMobaIni(iniText));
    return { importedSessions: res.importedSessions, importedFolders: res.importedFolders };
  }

  /**
   * Discovers and idempotently imports sessions, tunnels, and macros from external INI, PuTTY Registry, and ~/.ssh/config.
   */
  autoImportExternalSources(): ImportSummary {
    const sources: string[] = [];
    let importedFolders = 0;
    let importedSessions = 0;
    let importedTunnels = 0;
    let importedMacros = 0;

    for (const entry of discoverAllExternalSources()) {
      const res = this.importExternalBundle(entry.bundle);
      if (
        res.importedFolders > 0 ||
        res.importedSessions > 0 ||
        res.importedTunnels > 0 ||
        res.importedMacros > 0
      ) {
        sources.push(entry.source);
        importedFolders += res.importedFolders;
        importedSessions += res.importedSessions;
        importedTunnels += res.importedTunnels;
        importedMacros += res.importedMacros;
      }
    }

    this.saveSettings({ autoMigrationDone: true });
    return { sources, importedFolders, importedSessions, importedTunnels, importedMacros };
  }
}
