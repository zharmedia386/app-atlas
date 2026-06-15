import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { insightsDir, saveInsight, readInsight, readAllInsights } from '../src/insights-store.js';

const root = mkdtempSync(join(realpathSync(tmpdir()), 'atlas-store-'));
const outDir = '.appatlas';

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('insightsDir', () => {
  it('returns the expected path', () => {
    const dir = insightsDir(root, outDir);
    expect(dir).toBe(join(root, outDir, 'insights'));
  });
});

describe('saveInsight + readInsight round-trip', () => {
  it('saves an insight and reads it back intact', async () => {
    const data = { summary: 'Test system', systems: [] };
    const stored = saveInsight(root, outDir, 'l1-system', data, 'abc123');

    expect(stored.layer).toBe('l1-system');
    expect(stored.graphHash).toBe('abc123');
    expect(stored.version).toBe(1);
    expect(typeof stored.generatedAt).toBe('string');
    expect(stored.data).toEqual(data);

    const read = readInsight(root, outDir, 'l1-system');
    expect(read).not.toBeNull();
    expect(read!.layer).toBe('l1-system');
    expect(read!.graphHash).toBe('abc123');
    expect(read!.data).toEqual(data);
  });

  it('returns null for a layer that has not been saved', () => {
    const result = readInsight(root, outDir, 'l2a-features');
    expect(result).toBeNull();
  });
});

describe('readAllInsights', () => {
  it('returns an array including saved layers', () => {
    const all = readAllInsights(root, outDir);
    expect(Array.isArray(all)).toBe(true);
    const layers = all.map((s) => s.layer);
    expect(layers).toContain('l1-system');
  });

  it('returns empty array when the insights dir does not exist', () => {
    const emptyRoot = mkdtempSync(join(realpathSync(tmpdir()), 'atlas-empty-'));
    try {
      const all = readAllInsights(emptyRoot, '.appatlas');
      expect(all).toEqual([]);
    } finally {
      rmSync(emptyRoot, { recursive: true, force: true });
    }
  });
});
