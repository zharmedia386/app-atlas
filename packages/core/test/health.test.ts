import { describe, it, expect } from 'vitest';
import { Project } from 'ts-morph';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { analyzeHealth } from '../src/health.js';
import type { Graph } from '../src/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, 'fixtures/health-basic');

function makeProject(): Project {
  const project = new Project({ useInMemoryFileSystem: false, skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths(`${fixtureDir}/**/*.ts`);
  return project;
}

function makeGraph(extra: Partial<Graph> = {}): Graph {
  return {
    version: '0.12.0',
    generatedAt: new Date(0).toISOString(),
    root: fixtureDir,
    nodes: [],
    edges: [],
    stats: {
      route: 0, controller: 0, service: 0, table: 0,
      event: 0, queue: 0, worker: 0, guard: 0,
      interceptor: 0, pipe: 0, middleware: 0,
    },
    ...extra,
  };
}

describe('analyzeHealth', () => {
  it('detects a high-complexity function in hotspots (complexity >= 10)', () => {
    const project = makeProject();
    const graph = makeGraph();
    const report = analyzeHealth(project, graph, fixtureDir);

    expect(report.hotspots.length).toBeGreaterThan(0);
    const top = report.hotspots[0];
    expect(top.complexity).toBeGreaterThanOrEqual(10);
    expect(top.name).toBe('highComplexity');
    expect(top.file).toMatch(/complex\.ts$/);
    expect(typeof top.line).toBe('number');
  });

  it('detects N+1 patterns (DB call inside for loop)', () => {
    const project = makeProject();
    const graph = makeGraph();
    const report = analyzeHealth(project, graph, fixtureDir);

    expect(report.nPlusOne.length).toBeGreaterThan(0);
    const hit = report.nPlusOne[0];
    expect(hit.file).toMatch(/complex\.ts$/);
    expect(typeof hit.line).toBe('number');
    expect(hit.detail).toContain('findMany');
  });

  it('detects orphan nodes (nodes with no edges)', () => {
    const project = makeProject();
    const graph = makeGraph({
      nodes: [
        { id: 'service:orphan-svc', type: 'service', name: 'OrphanService' },
        { id: 'service:connected-svc', type: 'service', name: 'ConnectedService' },
        { id: 'service:also-connected', type: 'service', name: 'AlsoConnected' },
      ],
      edges: [
        { id: 'e1', source: 'service:connected-svc', target: 'service:also-connected', relation: 'dependsOn' },
      ],
    });
    const report = analyzeHealth(project, graph, fixtureDir);

    expect(report.orphans).toContain('service:orphan-svc');
    expect(report.orphans).not.toContain('service:connected-svc');
    expect(report.orphans).not.toContain('service:also-connected');
  });

  it('returns a summary with expected shape', () => {
    const project = makeProject();
    const graph = makeGraph();
    const report = analyzeHealth(project, graph, fixtureDir);

    const s = report.summary;
    expect(typeof s.fileCount).toBe('number');
    expect(typeof s.functionCount).toBe('number');
    expect(typeof s.avgComplexity).toBe('number');
    expect(typeof s.maxComplexity).toBe('number');
    expect(typeof s.hotspotCount).toBe('number');
    expect(typeof s.godFileCount).toBe('number');
    expect(typeof s.orphanCount).toBe('number');
    expect(typeof s.nPlusOneCount).toBe('number');
    expect(s.fileCount).toBeGreaterThan(0);
    expect(s.functionCount).toBeGreaterThan(0);
    expect(s.maxComplexity).toBeGreaterThanOrEqual(10);
    expect(s.hotspotCount).toBe(report.hotspots.length);
    expect(s.orphanCount).toBe(report.orphans.length);
    expect(s.nPlusOneCount).toBe(report.nPlusOne.length);
  });

  it('does not include .d.ts files', () => {
    const project = makeProject();
    const graph = makeGraph();
    const report = analyzeHealth(project, graph, fixtureDir);

    expect(report.hotspots.every((h) => !h.file.endsWith('.d.ts'))).toBe(true);
    expect(report.godFiles.every((g) => !g.file.endsWith('.d.ts'))).toBe(true);
    expect(report.nPlusOne.every((n) => !n.file.endsWith('.d.ts'))).toBe(true);
  });
});
