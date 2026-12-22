import { describe, expect, it } from 'vitest';
import {
  buildSocks5GreetingReply,
  buildSocks5Reply,
  parseSocks5Greeting,
  parseSocks5Request
} from '../src/main/services/socks5-parser';

describe('socks5-parser', () => {
  it('parses valid SOCKS5 greeting and builds reply', () => {
    const greeting = parseSocks5Greeting(Buffer.from([0x05, 0x02, 0x00, 0x02]));
    expect(greeting).toEqual({ valid: true, methods: [0x00, 0x02] });
    expect(buildSocks5GreetingReply(0x00)).toEqual(Buffer.from([0x05, 0x00]));
  });

  it('parses IPv4 CONNECT request', () => {
    const buf = Buffer.from([0x05, 0x01, 0x00, 0x01, 10, 0, 0, 5, 0x15, 0x38]);
    const req = parseSocks5Request(buf);
    expect(req).toEqual({
      version: 5,
      command: 1,
      addressType: 1,
      host: '10.0.0.5',
      port: 5432,
      headerLength: 10
    });
  });

  it('parses Domain CONNECT request', () => {
    const hostBuf = Buffer.from('db.internal');
    const portBuf = Buffer.alloc(2);
    portBuf.writeUInt16BE(443, 0);
    const buf = Buffer.concat([
      Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
      hostBuf,
      portBuf
    ]);
    const req = parseSocks5Request(buf);
    expect(req?.host).toBe('db.internal');
    expect(req?.port).toBe(443);
    expect(req?.addressType).toBe(3);
  });

  it('parses IPv6 CONNECT request and builds standard reply', () => {
    const addr = Buffer.alloc(16);
    addr[15] = 1; // ::1
    const portBuf = Buffer.alloc(2);
    portBuf.writeUInt16BE(8080, 0);
    const buf = Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x04]), addr, portBuf]);
    const req = parseSocks5Request(buf);
    expect(req?.addressType).toBe(4);
    expect(req?.port).toBe(8080);
    expect(buildSocks5Reply(0x00)).toHaveLength(10);
  });
});
