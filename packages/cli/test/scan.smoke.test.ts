import { describe, it, expect, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, rmSync } from 'node:fs';
import { runScan } from '../src/commands/scan.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, '../../core/test/fixtures/nest-basic');

afterAll(() => rmSync(join(fixture, '.appatlas'), { recursive: true, force: true }));

describe('runScan', () => {
  it('writes a structurally valid graph.json', async () => {
    const out = await runScan(fixture);
    const graph = JSON.parse(readFileSync(out, 'utf8'));
    expect(graph.version).toBe('0.14.0');
    expect(Array.isArray(graph.nodes)).toBe(true);
    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(graph.stats.controller).toBe(1);
  });
});
