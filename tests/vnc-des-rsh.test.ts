import { describe, expect, it } from 'vitest';
import { buildTftpAckPacket, buildTftpDataPacket, parseTftpPacket } from '../src/main/services/daemon-manager';
import { expandIpRange } from '../src/main/services/network-tools';
import { buildRshHandshake } from '../src/main/services/telnet-manager';
import { desEncryptBlock, encryptVncChallenge, reverseBits } from '../src/shared/vnc-des';

describe('vnc-des, rsh, lan-range & tftp-blocks', () => {
  it('reverses bits per byte per RFC 6143 VNC key schedule', () => {
    expect(reverseBits(0b00000001)).toBe(0b10000000);
    expect(reverseBits(0b10110010)).toBe(0b01001101);
  });

  it('matches known DES FIPS-46 test vector', () => {
    const key = Buffer.from('133457799bbcdff1', 'hex');
    const pt = Buffer.from('0123456789abcdef', 'hex');
    const ct = Buffer.from(desEncryptBlock(pt, key)).toString('hex');
    expect(ct).toBe('85e813540f0ab405');
  });

  it('encrypts 16-byte VNC challenge deterministically', () => {
    const challenge = Buffer.alloc(16, 0x42);
    const respA = Buffer.from(encryptVncChallenge(challenge, 'secret'));
    const respB = Buffer.from(encryptVncChallenge(challenge, 'secret'));
    const respC = Buffer.from(encryptVncChallenge(challenge, 'other'));
    expect(respA).toHaveLength(16);
    expect(respA.equals(respB)).toBe(true);
    expect(respA.equals(respC)).toBe(false);
  });

  it('builds RFC 1282 Rsh handshake buffer', () => {
    const hs = buildRshHandshake('local', 'admin', 'uname -a');
    expect(hs.toString('utf8')).toBe('\0local\0admin\0uname -a\0');
  });

  it('expands /24 CIDR and IP ranges', () => {
    expect(expandIpRange('192.168.1.0/24')).toHaveLength(254);
    expect(expandIpRange('10.0.0.5-8')).toEqual(['10.0.0.5', '10.0.0.6', '10.0.0.7', '10.0.0.8']);
    expect(expandIpRange('127.0.0.1')).toEqual(['127.0.0.1']);
  });

  it('builds and parses multi-block TFTP DATA and ACK packets', () => {
    const payload = Buffer.alloc(512, 0x61);
    const dataPkt = buildTftpDataPacket(3, payload);
    const parsed = parseTftpPacket(dataPkt);
    expect(parsed?.opcode).toBe(3);
    expect(parsed?.block).toBe(3);
    expect(parsed?.data).toHaveLength(512);

    const ackPkt = buildTftpAckPacket(3);
    expect(parseTftpPacket(ackPkt)).toEqual({ opcode: 4, block: 3 });
  });
});
