import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

const FORBIDDEN_MARKERS = [
  'Target found at index 5',
  'Target found',
  '4, 6, 5',
  '3 middle elements inspected',
  'GEMINI_API_KEY',
  'SESSION_SECRET',
  'Solution shown from the built-in reference',
];

function collectFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

describe('Bundle and client source security checks', () => {
  it('contains no reference trace markers or secrets in src/ or shared/', () => {
    const files = [
      ...collectFiles(path.join(ROOT, 'src')),
      ...collectFiles(path.join(ROOT, 'shared')),
    ];
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const marker of FORBIDDEN_MARKERS) {
        expect(content, `${file} leaked "${marker}"`).not.toContain(marker);
      }
    }
  });

  it('contains no reference trace markers or secrets in built dist/ assets', () => {
    const distAssetsDir = path.join(ROOT, 'dist', 'assets');
    const files = collectFiles(distAssetsDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const marker of FORBIDDEN_MARKERS) {
        expect(content, `${file} leaked "${marker}"`).not.toContain(marker);
      }
    }
  });
});
