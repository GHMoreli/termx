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
});
