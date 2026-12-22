import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface StorageLocation {
  dataDir: string;
  portableMode: boolean;
}

export function resolveStorageLocation(userDataFallback: string): StorageLocation {
  const portableEnvDir = process.env.PORTABLE_EXECUTABLE_DIR;
  if (portableEnvDir && existsSync(portableEnvDir)) {
    const dataDir = join(portableEnvDir, 'termx-data');
    mkdirSync(dataDir, { recursive: true });
    return { dataDir, portableMode: true };
  }

  const exeDir = dirname(process.execPath);
  const sentinelPath = join(exeDir, 'termx.portable');
  if (existsSync(sentinelPath)) {
    const dataDir = join(exeDir, 'termx-data');
    mkdirSync(dataDir, { recursive: true });
    return { dataDir, portableMode: true };
  }

  const dataDir = join(userDataFallback, 'termx-data');
  mkdirSync(dataDir, { recursive: true });
  return { dataDir, portableMode: false };
}

export function ensureSubDirs(dataDir: string): {
  keysDir: string;
  cacheDir: string;
  knownHostsPath: string;
} {
  const keysDir = join(dataDir, 'keys');
  const cacheDir = join(dataDir, 'sftp-cache');
  mkdirSync(keysDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });
  return {
    keysDir,
    cacheDir,
    knownHostsPath: join(dataDir, 'known_hosts.json')
  };
}
