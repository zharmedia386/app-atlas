import { describe, it, expect } from 'vitest';
import { resolveSafeSource } from '../src/server.js';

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
