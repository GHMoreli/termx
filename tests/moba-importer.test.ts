import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  parseMobaIni,
  parseOpenSshConfig,
  parsePuttySessionRegOutput
} from '../src/main/services/moba-importer';
import { VaultStore } from '../src/main/services/vault-store';

describe('moba-importer', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-moba-import-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('parses all MobaXterm INI session types, nested folders, tunnels, and macros', () => {
    const ini = [
      '[Bookmarks]',
      'SubRep=Infra\\Core',
      'ImgNum=41',
      'Linux SSH=#109#0%10.0.0.10%22%ubuntu%%C:\\keys\\id_ed25519%1%',
      'Router Telnet=#98#1%10.0.0.1%23%admin%%',
      'Legacy Rsh=#99#2%10.0.0.2%514%ops%sh -i%',
      'Unix XDMCP=#100#3%10.0.0.3%0%%',
      'Win RDP=#91#4%10.0.0.4%3389%Administrator%%',
      'Lab VNC=#101#5%10.0.0.5%5900%%%',
      'Files FTP=#102#6%10.0.0.6%21%ftpuser%%',
      'Files SFTP=#103#7%10.0.0.7%22%deploy%%',
      'Switch COM=#104#8%COM4%9600%%%',
      'PowerShell 7=#105#9%%%%',
      'Intranet Web=#106#11%https://intranet.local%%%',
      'Mobile Mosh=#107#12%10.0.0.12%22%dev%%',
      'Ubuntu WSL=#108#13%%%%',
      'Old Rlogin=#110#14%10.0.0.14%513%user%%',
      '[SSHTunnels]',
      'DB Tunnel=5432%127.0.0.1%5432%10.0.0.10%ubuntu%22%L',
      'Socks Proxy=1080%%%10.0.0.10%ubuntu%22%D',
      '[Macros]',
      'Check Uptime=uptime<RETURN><WAIT:500>free -m<RETURN>'
    ].join('\n');

    const bundle = parseMobaIni(ini);
    expect(bundle.folders.map((f) => f.path)).toEqual(['Infra', 'Infra/Core']);
    expect(bundle.sessions).toHaveLength(14);

    const byName = Object.fromEntries(bundle.sessions.map((s) => [s.name, s]));
    expect(byName['Linux SSH']).toMatchObject({
      protocol: 'ssh',
      host: '10.0.0.10',
      port: 22,
      username: 'ubuntu',
      authType: 'key',
      privateKeyPath: 'C:\\keys\\id_ed25519',
      x11Forwarding: true
    });
    expect(byName['Router Telnet'].protocol).toBe('telnet');
    expect(byName['Legacy Rsh'].protocol).toBe('rsh');
    expect(byName['Unix XDMCP'].protocol).toBe('xdmcp');
    expect(byName['Win RDP']).toMatchObject({ protocol: 'rdp', port: 3389, username: 'Administrator' });
    expect(byName['Lab VNC']).toMatchObject({ protocol: 'vnc', port: 5900 });
    expect(byName['Files FTP']).toMatchObject({ protocol: 'ftp', port: 21 });
    expect(byName['Files SFTP']).toMatchObject({ protocol: 'ssh', autoOpenSftp: true });
    expect(byName['Switch COM']).toMatchObject({ protocol: 'serial', serialPort: 'COM4', serialBaudRate: 9600 });
    expect(byName['PowerShell 7']).toMatchObject({ protocol: 'local', localShell: 'pwsh' });
    expect(byName['Intranet Web']).toMatchObject({ protocol: 'web', webUrl: 'https://intranet.local' });
    expect(byName['Mobile Mosh']).toMatchObject({ protocol: 'mosh', host: '10.0.0.12' });
    expect(byName['Ubuntu WSL']).toMatchObject({ protocol: 'local', localShell: 'wsl' });
    expect(byName['Old Rlogin']).toMatchObject({ protocol: 'rlogin', port: 513 });

    expect(bundle.tunnels).toHaveLength(2);
    expect(bundle.tunnels[0]).toMatchObject({ name: 'DB Tunnel', type: 'local', bindPort: 5432, destPort: 5432 });
    expect(bundle.tunnels[1]).toMatchObject({ name: 'Socks Proxy', type: 'dynamic', bindPort: 1080 });

    expect(bundle.macros).toHaveLength(1);
    expect(bundle.macros[0].steps).toEqual([
      { type: 'input', data: 'uptime' },
      { type: 'input', data: '\r' },
      { type: 'delay', ms: 500 },
      { type: 'input', data: 'free -m' },
      { type: 'input', data: '\r' }
    ]);

    // Idempotent import via VaultStore
    const store = new VaultStore(tempDir, false);
    const first = store.importExternalBundle(bundle);
    expect(first).toEqual({
      importedFolders: 2,
      importedSessions: 14,
      importedTunnels: 2,
      importedMacros: 1
    });
    const second = store.importExternalBundle(bundle);
    expect(second).toEqual({
      importedFolders: 0,
      importedSessions: 0,
      importedTunnels: 0,
      importedMacros: 0
    });
  });

  it('parses OpenSSH ~/.ssh/config ignoring wildcards', () => {
    const cfg = [
      'Host *',
      '  ServerAliveInterval 60',
      'Host prod-api',
      '  HostName 203.0.113.5',
      '  User deploy',
      '  Port 2222',
      '  IdentityFile ~/.ssh/prod_key'
    ].join('\n');

    const bundle = parseOpenSshConfig(cfg);
    expect(bundle.sessions).toHaveLength(1);
    expect(bundle.sessions[0]).toMatchObject({
      name: 'prod-api',
      folderPath: 'OpenSSH Config',
      protocol: 'ssh',
      host: '203.0.113.5',
      port: 2222,
      username: 'deploy',
      authType: 'key'
    });
  });

  it('parses PuTTY registry SSH and Serial entries skipping Default Settings', () => {
    expect(parsePuttySessionRegOutput('Default%20Settings', '    HostName    REG_SZ    1.2.3.4')).toBeNull();

    const sshReg = [
      '    HostName    REG_SZ    10.20.30.40',
      '    PortNumber    REG_DWORD    0x16',
      '    Protocol    REG_SZ    ssh',
      '    UserName    REG_SZ    admin'
    ].join('\r\n');
    expect(parsePuttySessionRegOutput('Core%20Switch', sshReg)).toMatchObject({
      name: 'Core Switch',
      protocol: 'ssh',
      host: '10.20.30.40',
      port: 22,
      username: 'admin'
    });

    const serialReg = [
      '    Protocol    REG_SZ    serial',
      '    SerialLine    REG_SZ    COM3',
      '    SerialSpeed    REG_DWORD    0x2580'
    ].join('\r\n');
    expect(parsePuttySessionRegOutput('Console', serialReg)).toMatchObject({
      name: 'Console',
      protocol: 'serial',
      serialPort: 'COM3',
      serialBaudRate: 9600
    });
  });
});
