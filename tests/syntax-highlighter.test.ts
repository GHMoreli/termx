import { describe, expect, it } from 'vitest';
import {
  buildThemeSyntaxPalette,
  SYNTAX_CATEGORY_ORDER,
  wcagContrastRatio
} from '../src/renderer/utils/syntax-dictionary';
import { highlightTerminalOutput } from '../src/renderer/utils/syntax-highlighter';
import { findAppTheme } from '../src/renderer/utils/theme-catalog';

describe('syntax-highlighter', () => {
  it('highlights errors, warnings, successes, IPs and URLs', () => {
    const line = 'ERROR connecting to 10.20.30.40:5432 via https://api.example.com/health WARN OK';
    const out = highlightTerminalOutput(line);
    expect(out).toContain('\x1b[1;91mERROR\x1b[0m');
    expect(out).toContain('\x1b[96m10.20.30.40:5432\x1b[0m');
    expect(out).toContain('\x1b[4;94mhttps://api.example.com/health\x1b[0m');
    expect(out).toContain('\x1b[1;93mWARN\x1b[0m');
    expect(out).toContain('\x1b[1;92mOK\x1b[0m');
  });

  it('preserves existing ANSI CSI and SGR escape sequences without corruption', () => {
    const colored = '\x1b[32mERROR already green\x1b[0m plain ERROR here';
    const out = highlightTerminalOutput(colored);
    expect(out.startsWith('\x1b[32mERROR already green\x1b[0m')).toBe(true);
    expect(out.endsWith('plain \x1b[1;91mERROR\x1b[0m here')).toBe(true);
  });

  it('highlights ISP/NOC Huawei, Datacom, OLT and optical power outputs', () => {
    const lines = [
      'Interface       PHY     Protocol  Description',
      'Eth-Trunk3      up      up        OLT-PARAISO',
      'Loop0           up      up(s)     LOOPBACK',
      'XGE0/0/16       *down   down      LACP-OLT-QINQ',
      '100GE0/0/1      up      up        Vlanif1210',
      'RX: -29.4 dBm  TX: -18.2 dBm  MAC: a4be-2b11-3c4d  los dying-gasp'
    ].join('\n');
    const out = highlightTerminalOutput(lines, 'network');
    expect(out).toContain('\x1b[96mInterface\x1b[0m');
    expect(out).toContain('\x1b[96mPHY\x1b[0m');
    expect(out).toContain('\x1b[96mProtocol\x1b[0m');
    expect(out).toContain('\x1b[96mDescription\x1b[0m');
    expect(out).toContain('\x1b[96mEth-Trunk3\x1b[0m');
    expect(out).toContain('\x1b[96mXGE0/0/16\x1b[0m');
    expect(out).toContain('\x1b[96m100GE0/0/1\x1b[0m');
    expect(out).toContain('\x1b[96mVlanif1210\x1b[0m');
    expect(out).toContain('\x1b[1;92mup\x1b[0m');
    expect(out).toContain('\x1b[1;92mup(s)\x1b[0m');
    expect(out).toContain('\x1b[1;91m*down\x1b[0m');
    expect(out).toContain('\x1b[1;91mdown\x1b[0m');
    expect(out).toContain('\x1b[1;93mOLT\x1b[0m');
    expect(out).toContain('\x1b[1;93mLACP\x1b[0m');
    expect(out).toContain('\x1b[1;93mQINQ\x1b[0m');
    expect(out).toContain('\x1b[1;91m-29.4 dBm\x1b[0m');
    expect(out).toContain('\x1b[1;92m-18.2 dBm\x1b[0m');
    expect(out).toContain('\x1b[95ma4be-2b11-3c4d\x1b[0m');
    expect(out).toContain('\x1b[1;91mlos\x1b[0m');
    expect(out).toContain('\x1b[1;91mdying-gasp\x1b[0m');
  });

  it('colors MikroTik, Parks/Huawei OLT, optical tiers, Cisco/Juniper, and Linux under universal profile', () => {
    const sample = [
      '/ip/route/print AS262589 2001:db8::1/64 sfp-sfpplus1 masquerade ether1',
      'prks00d06241 -19.5 dBm -25.2 dBm -30.1 dBm dying-gasp *down up(s)',
      'xe-0/0/1 Gi0/1 ERROR drwxr-xr-x 2026-12-27 10:35:00'
    ].join('\n');
    const out = highlightTerminalOutput(sample, 'universal');
    expect(out).toContain('\x1b[96m/ip/route/print\x1b[0m');
    expect(out).toContain('\x1b[94mAS262589\x1b[0m');
    expect(out).toContain('\x1b[94m2001:db8::1/64\x1b[0m');
    expect(out).toContain('\x1b[96msfp-sfpplus1\x1b[0m');
    expect(out).toContain('\x1b[1;93mmasquerade\x1b[0m');
    expect(out).toContain('\x1b[96mether1\x1b[0m');
    expect(out).toContain('\x1b[95mprks00d06241\x1b[0m');
    expect(out).toContain('\x1b[1;92m-19.5 dBm\x1b[0m');
    expect(out).toContain('\x1b[1;93m-25.2 dBm\x1b[0m');
    expect(out).toContain('\x1b[1;91m-30.1 dBm\x1b[0m');
    expect(out).toContain('\x1b[1;91mdying-gasp\x1b[0m');
    expect(out).toContain('\x1b[1;91m*down\x1b[0m');
    expect(out).toContain('\x1b[1;92mup(s)\x1b[0m');
    expect(out).toContain('\x1b[96mxe-0/0/1\x1b[0m');
    expect(out).toContain('\x1b[96mGi0/1\x1b[0m');
    expect(out).toContain('\x1b[1;91mERROR\x1b[0m');
    expect(out).toContain('\x1b[90mdrwxr-xr-x\x1b[0m');
  });

  it('adapts TrueColor escapes coherently to Dracula, Nord, and Light themes with WCAG contrast', () => {
    const dracula = findAppTheme('Dracula')!.terminal;
    const nord = findAppTheme('Nord')!.terminal;
    const light = findAppTheme('termx-light')!.terminal;

    const dOut = highlightTerminalOutput('up down', 'universal', { theme: dracula });
    const nOut = highlightTerminalOutput('up down', 'universal', { theme: nord });
    expect(dOut).toContain('\x1b[1;38;2;');
    expect(nOut).toContain('\x1b[1;38;2;');
    expect(dOut).not.toBe(nOut);

    const lightPalette = buildThemeSyntaxPalette(light);
    for (const cat of SYNTAX_CATEGORY_ORDER) {
      const min = cat === 'muted' ? 3.2 : 4.5;
      expect(wcagContrastRatio(lightPalette[cat].hex, String(light.background))).toBeGreaterThanOrEqual(min);
    }
  });

  it('applies custom user dictionary rules, ignores invalid regex, and respects disabled categories', () => {
    const out = highlightTerminalOutput('CAJOBI up down', 'universal', {
      customRules: [
        { id: '1', term: 'CAJOBI', category: 'interface', enabled: true },
        { id: '2', term: '[invalid(', category: 'critical', isRegex: true, enabled: true }
      ],
      disabledCategories: ['critical']
    });
    expect(out).toContain('\x1b[96mCAJOBI\x1b[0m');
    expect(out).toContain('\x1b[1;92mup\x1b[0m');
    expect(out).toContain(' down');
    expect(out).not.toContain('\x1b[1;91mdown\x1b[0m');
  });

  it('colors real Huawei S6730 Altair switch output richly (#down, -down, *down, Tun0, V0052, DM4370, CCR-1036, CRS317, More)', () => {
    const lines = [
      '<TURBONET-S6730-ALTAIR-01>display interface description',
      'Eth-Trunk1      down    down      CCR-1036-ESCOLA-ESTADUAL-ALTAIR',
      'Tun0            up      up        TUNNEL-S6730-GUARACI-OLIMPIA',
      'Vlanif52        up      up        V0052-DM4370-ONDA-VERDE',
      'XGE0/0/1        up      up        CRS317-ONDA-VERDE-L2L-N4',
      'XGE0/0/2        #down   -down     *down  ---- More ----'
    ].join('\n');
    const out = highlightTerminalOutput(lines, 'universal');
    expect(out).toContain('\x1b[94m<TURBONET-S6730-ALTAIR-01>\x1b[0m');
    expect(out).toContain('\x1b[96mTun0\x1b[0m');
    expect(out).toContain('\x1b[1;93mCCR-1036\x1b[0m');
    expect(out).toContain('\x1b[1;93mDM4370\x1b[0m');
    expect(out).toContain('\x1b[1;93mCRS317\x1b[0m');
    expect(out).toContain('\x1b[1;93mV0052\x1b[0m');
    expect(out).toContain('\x1b[1;93mS6730\x1b[0m');
    expect(out).toContain('\x1b[1;91m#down\x1b[0m');
    expect(out).toContain('\x1b[1;91m-down\x1b[0m');
    expect(out).toContain('\x1b[1;91m*down\x1b[0m');
    expect(out).toContain('\x1b[90m---- More ----\x1b[0m');
  });
});
