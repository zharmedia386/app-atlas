import { describe, it, expect } from 'vitest';
import { Project } from 'ts-morph';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { fileDependencies } from '../src/file-deps.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, 'fixtures/file-deps');

function makeProject(): Project {
  const project = new Project({ useInMemoryFileSystem: false, skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths(`${fixtureDir}/**/*.ts`);
  return project;
}

describe('fileDependencies', () => {
  it('returns a FileGraph with nodes, edges, cycles', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    expect(graph).toHaveProperty('nodes');
    expect(graph).toHaveProperty('edges');
    expect(graph).toHaveProperty('cycles');
  });

  it('creates a node for each source file with relative ids', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const ids = graph.nodes.map((n) => n.id);
    expect(ids).toContain('a.ts');
    expect(ids).toContain('b.ts');
    expect(ids).toContain('c.ts');
    expect(ids).toContain('x.ts');
    expect(ids).toContain('y.ts');
  });

  it('nodes include loc, imports, exports fields', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const a = graph.nodes.find((n) => n.id === 'a.ts');
    expect(a).toBeDefined();
    expect(typeof a!.loc).toBe('number');
    expect(a!.loc).toBeGreaterThan(0);
    // a.ts has 2 import declarations
    expect(a!.imports).toBe(2);
    // a.ts exports runA
    expect(a!.exports).toBeGreaterThanOrEqual(1);
  });

  it('creates edge a→b (local import)', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const edge = graph.edges.find((e) => e.source === 'a.ts' && e.target === 'b.ts');
    expect(edge).toBeDefined();
  });

  it('creates edge b→c', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const edge = graph.edges.find((e) => e.source === 'b.ts' && e.target === 'c.ts');
    expect(edge).toBeDefined();
  });

  it('does NOT create an edge for the bare node:fs import', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const externalEdge = graph.edges.find((e) => e.source === 'a.ts' && e.target.includes('node:fs'));
    expect(externalEdge).toBeUndefined();
    // Also: a.ts should only have one outgoing edge (to b.ts), not two
    const aEdges = graph.edges.filter((e) => e.source === 'a.ts');
    expect(aEdges).toHaveLength(1);
  });

  it('detects x↔y cycle', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    const cycleContainsX = graph.cycles.some((c) => c.includes('x.ts'));
    const cycleContainsY = graph.cycles.some((c) => c.includes('y.ts'));
    expect(cycleContainsX).toBe(true);
    expect(cycleContainsY).toBe(true);
    // x and y should be in the SAME cycle
    const cycle = graph.cycles.find((c) => c.includes('x.ts') && c.includes('y.ts'));
    expect(cycle).toBeDefined();
  });

  it('does NOT report a→b→c as a cycle', () => {
    const graph = fileDependencies(makeProject(), fixtureDir);
    // The a,b,c chain is acyclic — no cycle should contain all three
    const falseCycle = graph.cycles.find(
      (c) => c.includes('a.ts') && c.includes('b.ts') && c.includes('c.ts'),
    );
    expect(falseCycle).toBeUndefined();
    // Also confirm a.ts itself is not part of any cycle
    const aCycle = graph.cycles.find((c) => c.includes('a.ts'));
    expect(aCycle).toBeUndefined();
  });
});
