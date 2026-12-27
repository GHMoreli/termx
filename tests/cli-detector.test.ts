import { describe, expect, it } from 'vitest';
import {
  detectVendorFromCliText,
  detectVendorFromSession,
  resolveTabTerminalThemeId
} from '../src/renderer/utils/cli-detector';
import type { SessionConfig } from '../src/shared/types';

function makeSession(overrides: Partial<SessionConfig>): SessionConfig {
  return {
    id: 's1',
    name: 'Test',
    folderId: null,
    protocol: 'ssh',
    syntaxHighlight: true,
    autoOpenSftp: false,
    enableMonitor: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides
  };
}

describe('cli-detector', () => {
  it('detects vendor from session metadata cleanly', () => {
    expect(detectVendorFromSession(makeSession({ name: 'OLT-Paraiso-01', deviceType: 'olt' }))).toBe('olt');
    expect(detectVendorFromSession(makeSession({ name: 'CCR-1036-Borda' }))).toBe('mikrotik');
    expect(detectVendorFromSession(makeSession({ name: 'TURBONET-S6730-ALTAIR-01' }))).toBe('huawei');
    expect(detectVendorFromSession(makeSession({ name: 'DM4370-Embauba' }))).toBe('datacom');
    expect(detectVendorFromSession(makeSession({ name: 'Catalyst-Core' }))).toBe('cisco');
    expect(detectVendorFromSession(makeSession({ name: 'MX204-Peering' }))).toBe('juniper');
    expect(detectVendorFromSession(makeSession({ name: 'VM-ParksNM', deviceType: 'vm' }))).toBe('linux');
    expect(detectVendorFromSession(makeSession({ protocol: 'local', localShell: 'pwsh' }))).toBe('windows');
    expect(detectVendorFromSession(makeSession({ protocol: 'local', localShell: 'wsl' }))).toBe('linux');
  });

  it('detects vendor from live CLI banners and outputs (ANSI stripped)', () => {
    expect(detectVendorFromCliText('\x1b[32m<TURBONET-S6730-ALTAIR-01>\x1b[0mdisplay interface')).toBe('huawei');
    expect(detectVendorFromCliText('Info: The max number of VTY users is 20')).toBe('huawei');
    expect(detectVendorFromCliText('[admin@CCR-1036] > /ip/route/print')).toBe('mikrotik');
    expect(detectVendorFromCliText('sfp-sfpplus1 established')).toBe('mikrotik');
    expect(detectVendorFromCliText('ONU prks00d06241 dying-gasp')).toBe('olt');
    expect(detectVendorFromCliText('Datacom DmOS DM4370 ready')).toBe('datacom');
    expect(detectVendorFromCliText('Cisco IOS GigabitEthernet0/1')).toBe('cisco');
    expect(detectVendorFromCliText('Juniper Networks {master:0} xe-0/0/1')).toBe('juniper');
    expect(detectVendorFromCliText('PS C:\\Users\\Suporte>')).toBe('windows');
    expect(detectVendorFromCliText('moreli@noc-interno:~$')).toBe('linux');
  });

  it('resolves per-vendor terminal themes while preserving global themes for linux/windows and manual disable', () => {
    const base = { terminalTheme: 'Dracula', autoThemeByDevice: true, vendorThemes: {} };
    expect(resolveTabTerminalThemeId(base, 'huawei')).toBe('NOC_Carbon');
    expect(resolveTabTerminalThemeId(base, 'olt')).toBe('Parks_Atelier');
    expect(resolveTabTerminalThemeId(base, 'mikrotik')).toBe('Cyber_Cyan');
    expect(resolveTabTerminalThemeId(base, 'linux')).toBe('Dracula');
    expect(resolveTabTerminalThemeId(base, 'windows')).toBe('Dracula');

    // User override takes precedence
    expect(
      resolveTabTerminalThemeId(
        { ...base, vendorThemes: { huawei: 'Tokyo_Night' } },
        'huawei'
      )
    ).toBe('Tokyo_Night');

    // When disabled, every device uses global terminal theme
    expect(resolveTabTerminalThemeId({ ...base, autoThemeByDevice: false }, 'huawei')).toBe('Dracula');
  });
});
