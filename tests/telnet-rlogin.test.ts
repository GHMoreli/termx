import { describe, expect, it } from 'vitest';
import { buildRloginHandshake, processTelnetChunk } from '../src/main/services/telnet-manager';

describe('telnet-rlogin', () => {
  it('builds RFC 1282 rlogin handshake buffer', () => {
    const hs = buildRloginHandshake('localuser', 'remoteuser', 'xterm-256color/38400');
    expect(hs.toString('utf8')).toBe('\0localuser\0remoteuser\0xterm-256color/38400\0');
  });

  it('negotiates Telnet IAC options and strips control bytes from text', () => {
    // IAC DO NAWS(31), IAC DO TTYPE(24), IAC WILL ECHO(1), IAC DO UNKNOWN(99), IAC WILL UNKNOWN(98), escaped IAC IAC, text "OK"
    const chunk = Buffer.from([
      255, 253, 31,
      255, 253, 24,
      255, 251, 1,
      255, 253, 99,
      255, 251, 98,
      255, 255,
      79, 75
    ]);
    const res = processTelnetChunk(chunk);

    expect(res.replies).toEqual([
      Buffer.from([255, 251, 31]), // WILL NAWS
      Buffer.from([255, 251, 24]), // WILL TTYPE
      Buffer.from([255, 253, 1]),  // DO ECHO
      Buffer.from([255, 252, 99]), // WONT 99
      Buffer.from([255, 254, 98])  // DONT 98
    ]);
    expect(Buffer.from(res.text, 'utf8').includes(Buffer.from('OK'))).toBe(true);
    expect(res.text.endsWith('OK')).toBe(true);
  });

  it('responds to Telnet TTYPE SB SEND subnegotiation', () => {
    const sb = Buffer.from([255, 250, 24, 1, 255, 240]);
    const res = processTelnetChunk(sb);
    expect(res.text).toBe('');
    expect(res.replies).toHaveLength(1);
    expect(res.replies[0].subarray(0, 4)).toEqual(Buffer.from([255, 250, 24, 0]));
    expect(res.replies[0].subarray(4, res.replies[0].length - 2).toString('ascii')).toBe('xterm-256color');
    expect(res.replies[0].subarray(-2)).toEqual(Buffer.from([255, 240]));
  });
});
