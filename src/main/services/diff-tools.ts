import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import type { DiffFolderEntry } from '../../shared/types';

function hashFile(filePath: string): string {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

function walkFiles(rootDir: string, out = new Map<string, { fullPath: string; size: number }>()): Map<string, { fullPath: string; size: number }> {
  if (!existsSync(rootDir)) return out;
  for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
    const fullPath = join(rootDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, out);
    } else if (entry.isFile()) {
      const rel = relative(rootDir, fullPath).replace(/\\/g, '/');
      out.set(rel, { fullPath, size: statSync(fullPath).size });
    }
  }
  return out;
}

export function compareFolders(dirA: string, dirB: string): DiffFolderEntry[] {
  const filesA = walkFiles(dirA);
  const filesB = walkFiles(dirB);
  const allRel = new Set([...filesA.keys(), ...filesB.keys()]);
  const results: DiffFolderEntry[] = [];

  for (const relPath of [...allRel].sort()) {
    const a = filesA.get(relPath);
    const b = filesB.get(relPath);
    if (a && !b) {
      results.push({ relPath, status: 'removed', pathA: a.fullPath, sizeA: a.size });
    } else if (!a && b) {
      results.push({ relPath, status: 'added', pathB: b.fullPath, sizeB: b.size });
    } else if (a && b) {
      const same = a.size === b.size && hashFile(a.fullPath) === hashFile(b.fullPath);
      results.push({
        relPath,
        status: same ? 'same' : 'modified',
        pathA: a.fullPath,
        pathB: b.fullPath,
        sizeA: a.size,
        sizeB: b.size
      });
    }
  }

  return results;
}

export function readLocalTextFile(filePath: string): string {
  return readFileSync(filePath, 'utf8');
}

export function writeLocalTextFile(filePath: string, content: string): void {
  writeFileSync(filePath, content, 'utf8');
}

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

export function readImageDataUrl(filePath: string): { dataUrl: string; size: number; ext: string } {
  const buf = readFileSync(filePath);
  const ext = extname(filePath).toLowerCase();
  const mime = MIME_MAP[ext] || 'application/octet-stream';
  return {
    dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    size: buf.length,
    ext
  };
}
