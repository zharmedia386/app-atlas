import { describe, it, expect } from 'vitest';
import { graphHash, buildLayerInputs } from '../src/insights.js';
import type { Graph, InsightLayer } from '../src/index.js';

// Minimal graph for tests: route → service → table
const baseGraph: Graph = {
  version: '0.13.0',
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

// ---------------------------------------------------------------------------
// Rich graph for l1-system tech-stack tests.
// Has:
//   - dependencies on graph (simulating what scan.ts attaches from package.json)
//   - a route with meta.framework = 'next'
//   - a table with meta.orm = 'prisma'
// ---------------------------------------------------------------------------
const techStackGraph: Graph = {
  version: '0.13.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  dependencies: ['next', '@prisma/client', 'ioredis', '@aws-sdk/client-s3', '@liveblocks/node', 'react'],
  nodes: [
    {
      id: 'route:GET /api/users',
      type: 'route',
      name: 'GET /api/users',
      file: 'src/app/api/users/route.ts',
      line: 5,
      meta: { method: 'GET', path: '/api/users', framework: 'next' },
    },
    {
      id: 'table:User',
      type: 'table',
      name: 'User',
      file: 'prisma/schema.prisma',
      line: 1,
      meta: { orm: 'prisma' },
    },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /api/users', target: 'table:User', relation: 'queries' },
  ],
  stats: {
    route: 1,
    controller: 0,
    service: 0,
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

// ---------------------------------------------------------------------------
// l1-system: new tech-stack interaction model
// ---------------------------------------------------------------------------

describe('buildLayerInputs — l1-system (tech-stack model)', () => {
  const inputs = buildLayerInputs(techStackGraph, 'l1-system') as {
    dependencies: string[];
    frameworks: string[];
    orms: string[];
    dataStores: string[];
    externalHints: string[];
    stats: object;
  };

  it('returns an object', () => {
    expect(typeof inputs).toBe('object');
    expect(inputs).not.toBeNull();
  });

  it('has "dependencies" key with sorted string array', () => {
    expect(Array.isArray(inputs.dependencies)).toBe(true);
    // Should contain all deps from graph.dependencies
    expect(inputs.dependencies).toContain('next');
    expect(inputs.dependencies).toContain('@prisma/client');
    expect(inputs.dependencies).toContain('ioredis');
  });

  it('has "frameworks" key derived from route meta.framework + controller nodes', () => {
    expect(Array.isArray(inputs.frameworks)).toBe(true);
    expect(inputs.frameworks).toContain('next');
  });

  it('has "orms" key derived from table meta.orm', () => {
    expect(Array.isArray(inputs.orms)).toBe(true);
    expect(inputs.orms).toContain('prisma');
  });

  it('has "dataStores" key listing table node names', () => {
    expect(Array.isArray(inputs.dataStores)).toBe(true);
    expect(inputs.dataStores).toContain('User');
  });

  it('has "externalHints" key with matched external service dep names', () => {
    expect(Array.isArray(inputs.externalHints)).toBe(true);
    // ioredis → redis/cache keyword match
    expect(inputs.externalHints).toContain('ioredis');
    // @aws-sdk/client-s3 → s3/aws-sdk keyword match
    expect(inputs.externalHints).toContain('@aws-sdk/client-s3');
    // @liveblocks/node → liveblocks keyword match
    expect(inputs.externalHints).toContain('@liveblocks/node');
    // 'next' and 'react' are NOT external service hints
    expect(inputs.externalHints).not.toContain('next');
    expect(inputs.externalHints).not.toContain('react');
  });

  it('has "stats" key with node count context', () => {
    expect(typeof inputs.stats).toBe('object');
    expect(inputs.stats).not.toBeNull();
  });

  it('works when graph.dependencies is absent (graceful fallback)', () => {
    const graphNoDeps: Graph = { ...baseGraph };
    // Ensure dependencies is not set
    delete (graphNoDeps as { dependencies?: string[] }).dependencies;
    const result = buildLayerInputs(graphNoDeps, 'l1-system') as { dependencies: string[]; externalHints: string[] };
    expect(Array.isArray(result.dependencies)).toBe(true);
    expect(result.dependencies).toHaveLength(0);
    expect(Array.isArray(result.externalHints)).toBe(true);
    expect(result.externalHints).toHaveLength(0);
  });
});

describe('buildLayerInputs — unsupported layers', () => {
  const unsupportedLayers: InsightLayer[] = [
    'l2b-api',
    'l4-files',
    'l5-flow',
  ];

  for (const layer of unsupportedLayers) {
    it(`returns a "note" for ${layer}`, () => {
      const result = buildLayerInputs(baseGraph, layer) as { note: string };
      expect(typeof result.note).toBe('string');
    });
  }
});

// ---------------------------------------------------------------------------
// l3-sequence graph:
//   route A: GET /items → service:ItemService → table:Item  (2 downstream steps)
//   route B: GET /ping  (no outgoing edges — orphan route)
// ---------------------------------------------------------------------------

const sequenceGraph: Graph = {
  version: '0.13.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    {
      id: 'route:GET /items',
      type: 'route',
      name: 'GET /items',
      file: 'src/items/items.controller.ts',
      line: 5,
      meta: { method: 'GET', path: '/items' },
    },
    {
      id: 'service:ItemService',
      type: 'service',
      name: 'ItemService',
      file: 'src/items/items.service.ts',
      line: 3,
    },
    {
      id: 'table:Item',
      type: 'table',
      name: 'Item',
      file: 'prisma/schema.prisma',
      line: 1,
    },
    {
      id: 'route:GET /ping',
      type: 'route',
      name: 'GET /ping',
      file: 'src/ping/ping.controller.ts',
      line: 1,
      meta: { method: 'GET', path: '/ping' },
    },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /items', target: 'service:ItemService', relation: 'dependsOn' },
    { id: 'e2', source: 'service:ItemService', target: 'table:Item', relation: 'queries' },
  ],
  stats: {
    route: 2,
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

describe('buildLayerInputs — l3-sequence', () => {
  const inputs = buildLayerInputs(sequenceGraph, 'l3-sequence') as {
    routes: Array<{ id: string; method?: string; path?: string }>;
    traces: Array<{
      route: string;
      participants: Array<{ id: string; type: string; name: string }>;
      steps: Array<{ from: string; to: string; relation: string }>;
    }>;
    orphanRoutes: string[];
  };

  it('returns an object (not the stub note)', () => {
    expect(typeof inputs).toBe('object');
    expect(inputs).not.toBeNull();
    expect('note' in inputs).toBe(false);
  });

  it('has "routes" key with all route nodes', () => {
    expect(Array.isArray(inputs.routes)).toBe(true);
    expect(inputs.routes.length).toBe(2);
  });

  it('routes entries have id, method, path', () => {
    const r = inputs.routes.find((x) => x.id === 'route:GET /items');
    expect(r).toBeDefined();
    expect(r!.method).toBe('GET');
    expect(r!.path).toBe('/items');
  });

  it('has "traces" key with one entry per route', () => {
    expect(Array.isArray(inputs.traces)).toBe(true);
    expect(inputs.traces.length).toBe(2);
  });

  it('the traced route has 2 steps (service + table)', () => {
    const trace = inputs.traces.find((t) => t.route === 'route:GET /items');
    expect(trace).toBeDefined();
    expect(trace!.steps.length).toBe(2);
  });

  it('trace steps carry from, to, relation', () => {
    const trace = inputs.traces.find((t) => t.route === 'route:GET /items');
    expect(trace!.steps[0].from).toBe('route:GET /items');
    expect(trace!.steps[0].to).toBe('service:ItemService');
    expect(trace!.steps[0].relation).toBe('dependsOn');
    expect(trace!.steps[1].relation).toBe('queries');
  });

  it('trace participants include id, type, name', () => {
    const trace = inputs.traces.find((t) => t.route === 'route:GET /items');
    expect(trace!.participants.length).toBeGreaterThan(0);
    const p = trace!.participants[0];
    expect(typeof p.id).toBe('string');
    expect(typeof p.type).toBe('string');
    expect(typeof p.name).toBe('string');
  });

  it('has "orphanRoutes" key', () => {
    expect(Array.isArray(inputs.orphanRoutes)).toBe(true);
  });

  it('orphanRoutes contains route with no downstream edges', () => {
    // GET /ping has no outgoing edges → routeSequence returns 0 messages
    expect(inputs.orphanRoutes).toContain('route:GET /ping');
  });

  it('orphanRoutes does NOT contain the route with a trace', () => {
    expect(inputs.orphanRoutes).not.toContain('route:GET /items');
  });
});

// ---------------------------------------------------------------------------
// Two-cluster graph for l2a-features and connections tests
//   Cluster A: route:GET /orders → service:OrderService → table:Order
//   Cluster B: route:GET /products → service:ProductService → table:Product
//   Orphan:    service:Orphan  (no edges)
//   Cross-edge: service:OrderService → service:ProductService (dependsOn)
// ---------------------------------------------------------------------------

const twoClusterGraph: Graph = {
  version: '0.13.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    { id: 'route:GET /orders', type: 'route', name: 'GET /orders', file: 'src/orders/orders.controller.ts', line: 5, meta: { method: 'GET', path: '/orders' } },
    { id: 'service:OrderService', type: 'service', name: 'OrderService', file: 'src/orders/orders.service.ts', line: 3 },
    { id: 'table:Order', type: 'table', name: 'Order', file: 'prisma/schema.prisma', line: 10 },
    { id: 'route:GET /products', type: 'route', name: 'GET /products', file: 'src/products/products.controller.ts', line: 5, meta: { method: 'GET', path: '/products' } },
    { id: 'service:ProductService', type: 'service', name: 'ProductService', file: 'src/products/products.service.ts', line: 3 },
    { id: 'table:Product', type: 'table', name: 'Product', file: 'prisma/schema.prisma', line: 20 },
    { id: 'service:Orphan', type: 'service', name: 'Orphan', file: 'src/orphan.service.ts', line: 1 },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /orders', target: 'service:OrderService', relation: 'dependsOn' },
    { id: 'e2', source: 'service:OrderService', target: 'table:Order', relation: 'queries' },
    { id: 'e3', source: 'route:GET /products', target: 'service:ProductService', relation: 'dependsOn' },
    { id: 'e4', source: 'service:ProductService', target: 'table:Product', relation: 'queries' },
    // cross-subsystem edge: orders cluster → products cluster
    { id: 'e5', source: 'service:OrderService', target: 'service:ProductService', relation: 'dependsOn' },
  ],
  stats: {
    route: 2, controller: 0, service: 3, table: 2,
    event: 0, queue: 0, worker: 0, guard: 0, interceptor: 0, pipe: 0, middleware: 0,
  },
};

describe('buildLayerInputs — l2a-features', () => {
  const inputs = buildLayerInputs(twoClusterGraph, 'l2a-features') as {
    subsystems: Array<{ name: string; nodeCount: number; counts: object }>;
    members: Array<{ name: string; nodes: Array<{ id: string; type: string; name: string }> }>;
    crossEdges: Array<{ source: string; target: string; relation: string; fromFeature: string; toFeature: string }>;
  };

  it('returns an object with "subsystems" key', () => {
    expect(Array.isArray(inputs.subsystems)).toBe(true);
    expect(inputs.subsystems.length).toBeGreaterThan(0);
  });

  it('subsystems entries have name, nodeCount, counts', () => {
    const s = inputs.subsystems[0];
    expect(typeof s.name).toBe('string');
    expect(typeof s.nodeCount).toBe('number');
    expect(typeof s.counts).toBe('object');
  });

  it('returns an object with "members" key', () => {
    expect(Array.isArray(inputs.members)).toBe(true);
    expect(inputs.members.length).toBeGreaterThan(0);
  });

  it('members entries have name and nodes array with id/type/name', () => {
    const m = inputs.members[0];
    expect(typeof m.name).toBe('string');
    expect(Array.isArray(m.nodes)).toBe(true);
    expect(m.nodes.length).toBeGreaterThan(0);
    const n = m.nodes[0];
    expect(typeof n.id).toBe('string');
    expect(typeof n.type).toBe('string');
    expect(typeof n.name).toBe('string');
  });

  it('returns an object with "crossEdges" key', () => {
    expect(Array.isArray(inputs.crossEdges)).toBe(true);
  });

  it('crossEdges captures edges between different subsystems', () => {
    // e5: OrderService → ProductService is a cross-cluster edge
    expect(inputs.crossEdges.length).toBeGreaterThan(0);
    const ce = inputs.crossEdges[0];
    expect(typeof ce.source).toBe('string');
    expect(typeof ce.target).toBe('string');
    expect(typeof ce.relation).toBe('string');
    expect(typeof ce.fromFeature).toBe('string');
    expect(typeof ce.toFeature).toBe('string');
  });
});

describe('buildLayerInputs — connections', () => {
  const inputs = buildLayerInputs(twoClusterGraph, 'connections') as {
    nodes: Array<{ id: string; type: string; name: string; file?: string }>;
    edges: Array<{ source: string; target: string; relation: string }>;
    orphans: string[];
    weaklyConnected: string[];
  };

  it('returns an object with "nodes" key', () => {
    expect(Array.isArray(inputs.nodes)).toBe(true);
    expect(inputs.nodes.length).toBe(twoClusterGraph.nodes.length);
  });

  it('nodes entries have id, type, name, file', () => {
    const n = inputs.nodes[0];
    expect(typeof n.id).toBe('string');
    expect(typeof n.type).toBe('string');
    expect(typeof n.name).toBe('string');
    // file is optional (undefined is fine), but key should exist when present
  });

  it('returns an object with "edges" key', () => {
    expect(Array.isArray(inputs.edges)).toBe(true);
    expect(inputs.edges.length).toBe(twoClusterGraph.edges.length);
  });

  it('edges entries have source, target, relation', () => {
    const e = inputs.edges[0];
    expect(typeof e.source).toBe('string');
    expect(typeof e.target).toBe('string');
    expect(typeof e.relation).toBe('string');
  });

  it('returns an object with "orphans" key', () => {
    expect(Array.isArray(inputs.orphans)).toBe(true);
  });

  it('orphans contains the isolated node', () => {
    // service:Orphan has no edges at all → degree 0
    expect(inputs.orphans).toContain('service:Orphan');
  });

  it('returns an object with "weaklyConnected" key', () => {
    expect(Array.isArray(inputs.weaklyConnected)).toBe(true);
  });

  it('weaklyConnected contains nodes with exactly degree 1', () => {
    // table:Order has 1 incoming (from OrderService) and 0 outgoing → degree 1
    expect(inputs.weaklyConnected).toContain('table:Order');
    // table:Product has 1 incoming (from ProductService) and 0 outgoing → degree 1
    expect(inputs.weaklyConnected).toContain('table:Product');
    // The orphan has degree 0, so it should NOT be in weaklyConnected
    expect(inputs.weaklyConnected).not.toContain('service:Orphan');
  });
});
