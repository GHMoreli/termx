import { describe, expect, it } from 'vitest';
import { highlightTerminalOutput } from '../src/renderer/utils/syntax-highlighter';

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
    expect(out).toContain('\x1b[95m-18.2 dBm\x1b[0m');
    expect(out).toContain('\x1b[95ma4be-2b11-3c4d\x1b[0m');
    expect(out).toContain('\x1b[1;91mlos\x1b[0m');
    expect(out).toContain('\x1b[1;91mdying-gasp\x1b[0m');
  });
});
