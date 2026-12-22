import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SessionConfig } from '../../shared/types';

export class RdpManager {
  private readonly cacheDir: string;

  constructor(cacheDir: string) {
    this.cacheDir = cacheDir;
  }

  launch(session: SessionConfig): string {
    const host = session.host || '127.0.0.1';
    const port = session.port || 3389;
    const screenMode = session.rdpFullscreen ? 2 : 1;
    const width = session.rdpWidth || 1280;
    const height = session.rdpHeight || 800;

    const lines = [
      `full address:s:${host}:${port}`,
      `screen mode id:i:${screenMode}`,
      `desktopwidth:i:${width}`,
      `desktopheight:i:${height}`,
      'session bpp:i:32',
      'compression:i:1',
      'redirectclipboard:i:1',
      'smart sizing:i:1',
      'prompt for credentials:i:1'
    ];

    if (session.username) {
      lines.push(`username:s:${session.username}`);
    }

    const rdpPath = join(this.cacheDir, `termx-${session.id || Date.now()}.rdp`);
    writeFileSync(rdpPath, lines.join('\r\n') + '\r\n', 'utf8');

    const child = spawn('mstsc.exe', [rdpPath], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();

    return rdpPath;
  }
}
