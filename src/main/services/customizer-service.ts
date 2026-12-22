import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CustomProfileConfig } from '../../shared/types';

const DEFAULT_PROFILE: CustomProfileConfig = {
  appTitle: 'TermX',
  accentColor: '#0ea5e9',
  disabledTools: []
};

export class CustomizerService {
  private readonly dataDir: string;
  private readonly profilePath: string;
  private profile: CustomProfileConfig;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.profilePath = join(dataDir, 'customizer.json');
    this.profile = this.load();
  }

  private load(): CustomProfileConfig {
    if (!existsSync(this.profilePath)) return { ...DEFAULT_PROFILE };
    try {
      return { ...DEFAULT_PROFILE, ...(JSON.parse(readFileSync(this.profilePath, 'utf8')) as Partial<CustomProfileConfig>) };
    } catch {
      return { ...DEFAULT_PROFILE };
    }
  }

  getProfile(): CustomProfileConfig {
    return { ...this.profile };
  }

  saveProfile(next: Partial<CustomProfileConfig>): CustomProfileConfig {
    this.profile = { ...this.profile, ...next };
    writeFileSync(this.profilePath, JSON.stringify(this.profile, null, 2), 'utf8');
    return { ...this.profile };
  }

  exportPortableProfile(targetDir: string): { targetDir: string; filesCopied: number } {
    mkdirSync(targetDir, { recursive: true });
    writeFileSync(join(targetDir, 'termx.portable'), 'TERMX_PORTABLE_PROFILE=1\n', 'utf8');

    const destData = join(targetDir, 'termx-data');
    mkdirSync(destData, { recursive: true });

    const files = [
      'folders.json',
      'sessions.json',
      'tunnels.json',
      'macros.json',
      'settings.json',
      'customizer.json',
      'cron-jobs.json',
      'plugins.json'
    ];
    let filesCopied = 0;
    for (const file of files) {
      const src = join(this.dataDir, file);
      if (existsSync(src)) {
        copyFileSync(src, join(destData, file));
        filesCopied++;
      }
    }
    return { targetDir, filesCopied };
  }
}
