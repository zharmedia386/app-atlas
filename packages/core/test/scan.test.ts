import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from '../src/scan.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-basic');

describe('scan', () => {
  it('produces a full graph from a Nest+Prisma project', () => {
    const g = scan(root);
    expect(g.stats.controller).toBe(1);
    expect(g.stats.service).toBe(2);
    expect(g.stats.table).toBe(2);
    expect(g.stats.route).toBe(2);
  });
  it('includes cross-adapter edges (routesTo, dependsOn, queries)', () => {
    const g = scan(root);
    const rels = new Set(g.edges.map((e) => e.relation));
    expect(rels.has('routesTo')).toBe(true);
    expect(rels.has('dependsOn')).toBe(true);
    expect(rels.has('queries')).toBe(true);
  });
  it('drops no valid edges (all endpoints exist)', () => {
    const g = scan(root);
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(g.edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
  });
});
