import { describe, it, expect } from 'vitest';
import { toAgentContext } from '../src/agent-context.js';
import type { Graph } from '../src/types.js';

/**
 * Minimal in-memory graph:
 *   route:GET /api/items → service:ItemsService → table:item
 *   health: hotspot + god file + orphan + n+1 hint
 */
const graph: Graph = {
  version: '0.11.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/projects/myapp',
  nodes: [
    {
      id: 'route:GET /api/items',
      type: 'route',
      name: 'GET /api/items',
      file: 'src/items/items.controller.ts',
      line: 12,
      meta: { path: '/api/items', method: 'GET', handler: 'ItemsController.findAll' },
    },
    {
      id: 'service:ItemsService',
      type: 'service',
      name: 'ItemsService',
      file: 'src/items/items.service.ts',
      line: 5,
    },
    {
      id: 'table:item',
      type: 'table',
      name: 'item',
      file: 'prisma/schema.prisma',
      line: 10,
    },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /api/items', target: 'service:ItemsService', relation: 'dependsOn' },
    { id: 'e2', source: 'service:ItemsService', target: 'table:item', relation: 'queries' },
  ],
  stats: {
    route: 1, controller: 0, service: 1, table: 1,
    event: 0, queue: 0, worker: 0, guard: 0, interceptor: 0, pipe: 0, middleware: 0,
  },
  health: {
    hotspots: [
      { file: 'src/items/items.service.ts', line: 20, name: 'processAll', complexity: 15 },
    ],
    godFiles: [
      { file: 'src/items/items.service.ts', loc: 350, functions: 20 },
    ],
    orphans: ['orphan:unused'],
    nPlusOne: [
      { file: 'src/items/items.service.ts', line: 45, detail: 'items.map(i => repo.find(i.id))' },
    ],
    summary: {
      fileCount: 5,
      functionCount: 30,
      avgComplexity: 4,
      maxComplexity: 15,
      hotspotCount: 1,
      godFileCount: 1,
      orphanCount: 1,
      nPlusOneCount: 1,
    },
  },
};

describe('toAgentContext', () => {
  it('contains the Architecture heading with the project basename', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('# Architecture — myapp');
  });

  it('contains the Overview section with node and edge counts', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('## Overview');
    expect(out).toContain('Nodes: 3');
    expect(out).toContain('Edges: 2');
  });

  it('lists node type counts in the overview', () => {
    const out = toAgentContext(graph);
    // Should list types with count > 0
    expect(out).toContain('`route: 1`');
    expect(out).toContain('`service: 1`');
    expect(out).toContain('`table: 1`');
    // Should NOT list types with count 0
    expect(out).not.toContain('`controller:`');
  });

  it('contains the subsystem name derived from routes', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('## Subsystems');
    // subsystem name will be derived from /api/items → "items"
    expect(out).toContain('### items');
  });

  it('contains a route line with method and path', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('## Routes');
    expect(out).toContain('GET /api/items');
  });

  it('contains a table section with the table name', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('## Data');
    expect(out).toContain('- item');
  });

  it('lists the querying service next to the table', () => {
    const out = toAgentContext(graph);
    // table:item is queried by ItemsService
    expect(out).toContain('queried by');
    expect(out).toContain('ItemsService');
  });

  it('contains the Health section with hotspot info', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('## Health');
    expect(out).toContain('processAll');
    expect(out).toContain('cx 15');
  });

  it('contains orphan and N+1 counts', () => {
    const out = toAgentContext(graph);
    expect(out).toContain('Orphans: 1');
    expect(out).toContain('N+1 hints: 1');
  });

  it('is deterministic — two calls with the same graph produce identical output', () => {
    const first = toAgentContext(graph);
    const second = toAgentContext(graph);
    expect(first).toBe(second);
  });

  it('does not include a timestamp in the output', () => {
    const out = toAgentContext(graph);
    // The generatedAt field from graph should NOT appear in the context
    expect(out).not.toContain('2026-01-01');
  });

  it('omits the Health section entirely when graph.health is absent', () => {
    const noHealth: Graph = { ...graph, health: undefined };
    const out = toAgentContext(noHealth);
    expect(out).not.toContain('## Health');
  });
});
