import { describe, it, expect } from 'vitest';
import { graphHash, buildLayerInputs } from '../src/insights.js';
import type { Graph, InsightLayer } from '../src/index.js';

// Minimal graph for tests: route → service → table
const baseGraph: Graph = {
  version: '0.12.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    {
      id: 'route:GET /users',
      type: 'route',
      name: 'GET /users',
      file: 'src/users/users.controller.ts',
      line: 10,
      meta: { method: 'GET', path: '/users' },
    },
    {
      id: 'service:UsersService',
      type: 'service',
      name: 'UsersService',
      file: 'src/users/users.service.ts',
      line: 3,
    },
    {
      id: 'table:User',
      type: 'table',
      name: 'User',
      file: 'prisma/schema.prisma',
      line: 1,
    },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /users', target: 'service:UsersService', relation: 'dependsOn' },
    { id: 'e2', source: 'service:UsersService', target: 'table:User', relation: 'queries' },
  ],
  stats: {
    route: 1,
    controller: 0,
    service: 1,
    table: 1,
    event: 0,
    queue: 0,
    worker: 0,
    guard: 0,
    interceptor: 0,
    pipe: 0,
    middleware: 0,
  },
};

describe('graphHash', () => {
  it('returns a non-empty string', () => {
    const hash = graphHash(baseGraph);
    expect(typeof hash).toBe('string');
    expect(hash.length).toBeGreaterThan(0);
  });

  it('is deterministic — same graph produces same hash', () => {
    const h1 = graphHash(baseGraph);
    const h2 = graphHash(baseGraph);
    expect(h1).toBe(h2);
  });

  it('is stable regardless of node array order', () => {
    const shuffledGraph: Graph = {
      ...baseGraph,
      nodes: [...baseGraph.nodes].reverse(),
    };
    expect(graphHash(shuffledGraph)).toBe(graphHash(baseGraph));
  });

  it('is stable regardless of edge array order', () => {
    const shuffledGraph: Graph = {
      ...baseGraph,
      edges: [...baseGraph.edges].reverse(),
    };
    expect(graphHash(shuffledGraph)).toBe(graphHash(baseGraph));
  });

  it('changes when a node is added', () => {
    const modified: Graph = {
      ...baseGraph,
      nodes: [
        ...baseGraph.nodes,
        { id: 'table:Post', type: 'table', name: 'Post' },
      ],
    };
    expect(graphHash(modified)).not.toBe(graphHash(baseGraph));
  });

  it('changes when an edge is added', () => {
    const modified: Graph = {
      ...baseGraph,
      edges: [
        ...baseGraph.edges,
        { id: 'e3', source: 'service:UsersService', target: 'table:User', relation: 'calls' },
      ],
    };
    expect(graphHash(modified)).not.toBe(graphHash(baseGraph));
  });

  it('changes when a node id changes', () => {
    const modified: Graph = {
      ...baseGraph,
      nodes: baseGraph.nodes.map((n) =>
        n.id === 'table:User' ? { ...n, id: 'table:Users' } : n,
      ),
    };
    expect(graphHash(modified)).not.toBe(graphHash(baseGraph));
  });
});

describe('buildLayerInputs — l1-system', () => {
  const inputs = buildLayerInputs(baseGraph, 'l1-system');

  it('returns an object', () => {
    expect(typeof inputs).toBe('object');
    expect(inputs).not.toBeNull();
  });

  it('has "overview" key', () => {
    expect('overview' in inputs).toBe(true);
  });

  it('has "subsystems" key', () => {
    expect('subsystems' in inputs).toBe(true);
  });

  it('has "routes" key', () => {
    expect('routes' in inputs).toBe(true);
  });

  it('has "tables" key', () => {
    expect('tables' in inputs).toBe(true);
  });

  it('routes contains route meta method+path', () => {
    const { routes } = inputs as { routes: Array<{ method: unknown; path: unknown }> };
    expect(Array.isArray(routes)).toBe(true);
    expect(routes.length).toBe(1);
    expect(routes[0].method).toBe('GET');
    expect(routes[0].path).toBe('/users');
  });

  it('tables contains table node names', () => {
    const { tables } = inputs as { tables: string[] };
    expect(Array.isArray(tables)).toBe(true);
    expect(tables).toContain('User');
  });

  it('subsystems is an array with nodeCount and counts', () => {
    const { subsystems } = inputs as {
      subsystems: Array<{ name: string; nodeCount: number; counts: object }>;
    };
    expect(Array.isArray(subsystems)).toBe(true);
    expect(subsystems.length).toBeGreaterThan(0);
    expect(typeof subsystems[0].nodeCount).toBe('number');
    expect(typeof subsystems[0].counts).toBe('object');
  });

  it('has "relations" key with edge relation counts', () => {
    const { relations } = inputs as { relations: Record<string, number> };
    expect(typeof relations).toBe('object');
    // baseGraph has dependsOn × 1, queries × 1
    expect(relations['dependsOn']).toBe(1);
    expect(relations['queries']).toBe(1);
  });
});

describe('buildLayerInputs — unsupported layers', () => {
  const unsupportedLayers: InsightLayer[] = [
    'l2a-features',
    'l2b-api',
    'l3-sequence',
    'l4-files',
    'l5-flow',
    'connections',
  ];

  for (const layer of unsupportedLayers) {
    it(`returns a "note" for ${layer}`, () => {
      const result = buildLayerInputs(baseGraph, layer) as { note: string };
      expect(typeof result.note).toBe('string');
    });
  }
});
