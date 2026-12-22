import { isIPv6 } from 'node:net';

export interface Socks5Request {
  version: number;
  command: number;
  addressType: number;
  host: string;
  port: number;
  headerLength: number;
}

export function parseSocks5Greeting(buf: Buffer): { valid: boolean; methods: number[] } {
  if (buf.length < 2) return { valid: false, methods: [] };
  const ver = buf[0];
  const nMethods = buf[1];
  if (ver !== 0x05 || buf.length < 2 + nMethods) {
    return { valid: false, methods: [] };
  }
  const methods: number[] = [];
  for (let i = 0; i < nMethods; i++) {
    methods.push(buf[2 + i]);
  }
  return { valid: true, methods };
}

export function buildSocks5GreetingReply(method = 0x00): Buffer {
  return Buffer.from([0x05, method]);
}

export function parseSocks5Request(buf: Buffer): Socks5Request | null {
  if (buf.length < 4) return null;
  const version = buf[0];
  const command = buf[1];
  const addressType = buf[3];
  if (version !== 0x05) return null;

  let host = '';
  let offset = 4;

  if (addressType === 0x01) {
    // IPv4
    if (buf.length < offset + 4 + 2) return null;
    host = `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
    offset += 4;
  } else if (addressType === 0x03) {
    // Domain name
    if (buf.length < offset + 1) return null;
    const len = buf[offset];
    offset += 1;
    if (buf.length < offset + len + 2) return null;
    host = buf.subarray(offset, offset + len).toString('utf8');
    offset += len;
  } else if (addressType === 0x04) {
    // IPv6
    if (buf.length < offset + 16 + 2) return null;
    const parts: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      parts.push(buf.readUInt16BE(offset + i).toString(16));
    }
    host = parts.join(':');
    if (!isIPv6(host)) {
      host = parts.map((p) => p.padStart(4, '0')).join(':');
    }
    offset += 16;
  } else {
    return null;
  }

  const port = buf.readUInt16BE(offset);
  offset += 2;

  return {
    version,
    command,
    addressType,
    host,
    port,
    headerLength: offset
  };
}

export function buildSocks5Reply(replyCode: number): Buffer {
  return Buffer.from([0x05, replyCode, 0x00, 0x01, 0, 0, 0, 0, 0, 0]);
}
