import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CustomizerService } from '../src/main/services/customizer-service';
import { getX11DisplayAddress } from '../src/main/services/x11-manager';

describe('x11-manager & customizer-service', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'termx-x11-test-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('computes X11 display TCP addresses', () => {
    expect(getX11DisplayAddress(0)).toEqual({ host: '127.0.0.1', port: 6000 });
    expect(getX11DisplayAddress(10)).toEqual({ host: '127.0.0.1', port: 6010 });
    expect(getX11DisplayAddress(-2)).toEqual({ host: '127.0.0.1', port: 6000 });
  });

  it('persists custom branding and exports a portable profile with sentinel', () => {
    const srcDir = join(tempDir, 'src');
    const dstDir = join(tempDir, 'usb');
    mkdirSync(srcDir, { recursive: true });
    const svc = new CustomizerService(srcDir);

    writeFileSync(join(srcDir, 'sessions.json'), '[]', 'utf8');
    const saved = svc.saveProfile({ appTitle: 'MyTermX', accentColor: '#008CFF' });
    expect(saved.appTitle).toBe('MyTermX');

    const exported = svc.exportPortableProfile(dstDir);
    expect(exported.filesCopied).toBeGreaterThanOrEqual(2);
    expect(existsSync(join(dstDir, 'termx.portable'))).toBe(true);
    expect(existsSync(join(dstDir, 'termx-data', 'sessions.json'))).toBe(true);

    const customJson = JSON.parse(readFileSync(join(dstDir, 'termx-data', 'customizer.json'), 'utf8'));
    expect(customJson.appTitle).toBe('MyTermX');
  });
});
