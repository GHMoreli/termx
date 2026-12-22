import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VaultStore } from '../src/main/services/vault-store';
import { parseQuickConnect } from '../src/renderer/utils/quick-connect';
import { resolveTerminalTheme, TERMINAL_THEMES } from '../src/renderer/utils/terminal-themes';
import type { TerminalThemeId } from '../src/shared/types';

describe('parseQuickConnect', () => {
  it('parses local shells', () => {
    expect(parseQuickConnect('wsl')).toEqual({ protocol: 'local', localShell: 'wsl' });
    expect(parseQuickConnect('PWSH')).toEqual({ protocol: 'local', localShell: 'pwsh' });
    expect(parseQuickConnect('cmd')).toEqual({ protocol: 'local', localShell: 'cmd' });
    expect(parseQuickConnect('bash')).toEqual({ protocol: 'local', localShell: 'bash' });
  });

  it('parses serial ports with optional baud rate', () => {
    expect(parseQuickConnect('COM3')).toEqual({
      protocol: 'serial',
      serialPort: 'COM3',
      serialBaudRate: 115200
    });
    expect(parseQuickConnect('com12:9600')).toEqual({
      protocol: 'serial',
      serialPort: 'COM12',
      serialBaudRate: 9600
    });
  });

  it('parses web URLs', () => {
    expect(parseQuickConnect('https://intranet.local:8443/status')).toEqual({
      protocol: 'web',
      webUrl: 'https://intranet.local:8443/status'
    });
    expect(parseQuickConnect('http://127.0.0.1:8080')).toEqual({
      protocol: 'web',
      webUrl: 'http://127.0.0.1:8080'
    });
  });

  it('parses URI schemes for ssh, telnet, ftp, ftps, vnc, and rdp', () => {
    expect(parseQuickConnect('ssh://admin@10.0.0.5:2222')).toEqual({
      protocol: 'ssh',
      host: '10.0.0.5',
      port: 2222,
      username: 'admin'
    });
    expect(parseQuickConnect('telnet://switch.local')).toEqual({
      protocol: 'telnet',
      host: 'switch.local',
      port: 23,
      username: undefined
    });
    expect(parseQuickConnect('ftp://deploy@files.local:2121')).toEqual({
      protocol: 'ftp',
      host: 'files.local',
      port: 2121,
      username: 'deploy',
      ftpSecure: false
    });
    expect(parseQuickConnect('ftps://files.local')).toEqual({
      protocol: 'ftp',
      host: 'files.local',
      port: 21,
      username: undefined,
      ftpSecure: true
    });
    expect(parseQuickConnect('vnc://192.168.1.20:5901')).toEqual({
      protocol: 'vnc',
      host: '192.168.1.20',
      port: 5901,
      username: undefined
    });
    expect(parseQuickConnect('rdp://corp\\user@10.1.2.3')).toEqual({
      protocol: 'rdp',
      host: '10.1.2.3',
      port: 3389,
      username: 'corp\\user'
    });
  });

  it('parses ssh/telnet commands and bare host specs including IPv6', () => {
    expect(parseQuickConnect('ssh root@192.168.0.10:2200')).toEqual({
      protocol: 'ssh',
      host: '192.168.0.10',
      port: 2200,
      username: 'root'
    });
    expect(parseQuickConnect('telnet 10.0.0.1 2323')).toEqual({
      protocol: 'telnet',
      host: '10.0.0.1',
      port: 2323,
      username: undefined
    });
    expect(parseQuickConnect('admin@[::1]:2222')).toEqual({
      protocol: 'ssh',
      host: '::1',
      port: 2222,
      username: 'admin'
    });
    expect(parseQuickConnect('   ')).toBeNull();
    expect(parseQuickConnect('ssh://')).toBeNull();
  });
});

describe('resolveTerminalTheme', () => {
  it('resolves auto theme according to UI mode', () => {
    const darkAuto = resolveTerminalTheme('auto', 'dark');
    const lightAuto = resolveTerminalTheme('auto', 'light');
    expect(darkAuto.background).toBe('#0f1115');
    expect(lightAuto.background).toBe('#ffffff');
  });

  it('resolves every registered terminal theme ID cleanly', () => {
    const ids: TerminalThemeId[] = ['auto', ...TERMINAL_THEMES.map((t) => t.id)];
    for (const id of ids) {
      const darkTheme = resolveTerminalTheme(id, 'dark');
      const lightTheme = resolveTerminalTheme(id, 'light');
      expect(darkTheme.background).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(darkTheme.foreground).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(lightTheme.background).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(lightTheme.foreground).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});

describe('VaultStore AppSettings mode persistence', () => {
  it('persists uiTheme, density, terminalTheme, cursorStyle, copyOnSelect, rightClickPaste', () => {
    const dir = mkdtempSync(join(tmpdir(), 'termx-settings-'));
    try {
      const store1 = new VaultStore(dir, true);
      const defaults = store1.getSettings();
      expect(defaults.uiTheme).toBe('dark');
      expect(defaults.density).toBe('comfortable');
      expect(defaults.terminalTheme).toBe('auto');

      store1.saveSettings({
        uiTheme: 'light',
        density: 'compact',
        terminalTheme: 'nord',
        cursorStyle: 'block',
        cursorBlink: false,
        copyOnSelect: false,
        rightClickPaste: false
      });

      const store2 = new VaultStore(dir, true);
      const reloaded = store2.getSettings();
      expect(reloaded.uiTheme).toBe('light');
      expect(reloaded.density).toBe('compact');
      expect(reloaded.terminalTheme).toBe('nord');
      expect(reloaded.cursorStyle).toBe('block');
      expect(reloaded.cursorBlink).toBe(false);
      expect(reloaded.copyOnSelect).toBe(false);
      expect(reloaded.rightClickPaste).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
