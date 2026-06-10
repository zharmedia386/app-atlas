import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveSafeSource, isWithinRoot } from '../src/server.js';

describe('resolveSafeSource', () => {
  it('resolves a file inside root', () => {
    const r = resolveSafeSource('/proj', 'src/a.ts');
    expect(r).toBe('/proj/src/a.ts');
  });
  it('rejects path traversal outside root', () => {
    expect(() => resolveSafeSource('/proj', '../../etc/passwd')).toThrow();
  });
  it('rejects absolute paths escaping root', () => {
    expect(() => resolveSafeSource('/proj', '/etc/passwd')).toThrow();
  });
});

describe('isWithinRoot', () => {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'atlas-'));
  const realDir = join(base, 'project');
  const linkDir = join(base, 'link');
  mkdirSync(join(realDir, 'src'), { recursive: true });
  writeFileSync(join(realDir, 'src', 'a.ts'), '//x');
  symlinkSync(realDir, linkDir); // access project through a symlinked root

  afterAll(() => rmSync(base, { recursive: true, force: true }));

  it('accepts a file under a symlinked root', () => {
    const real = realpathSync(join(linkDir, 'src', 'a.ts'));
    expect(isWithinRoot(linkDir, real)).toBe(true);
  });
  it('rejects a real path outside the root', () => {
    expect(isWithinRoot(realDir, realpathSync(base))).toBe(false);
  });
});
