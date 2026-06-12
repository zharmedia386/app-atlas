import { describe, it, expect } from 'vitest';
import { diffGraphs } from '../src/diff.js';
import type { Graph, GraphNode, GraphEdge } from '../src/types.js';

function makeGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  const stats: Graph['stats'] = {
    route: 0, controller: 0, service: 0, table: 0, event: 0, queue: 0,
    worker: 0, guard: 0, interceptor: 0, pipe: 0, middleware: 0,
  };
  for (const n of nodes) stats[n.type] = (stats[n.type] ?? 0) + 1;
  return {
    version: '0.11.0',
    generatedAt: new Date().toISOString(),
    root: '/test',
    nodes,
    edges,
    stats,
  };
}

const baseNodes: GraphNode[] = [
  { id: 'route:GET:/users', type: 'route', name: 'GET /users', file: 'src/users.ts', line: 10 },
  { id: 'route:POST:/users', type: 'route', name: 'POST /users', file: 'src/users.ts', line: 20 },
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController', file: 'src/users.ts', line: 5 },
  { id: 'service:users-service', type: 'service', name: 'UsersService', file: 'src/users.service.ts', line: 1 },
];

const baseEdges: GraphEdge[] = [
  { id: 'e1', source: 'controller:users-controller', target: 'route:GET:/users', relation: 'routesTo' },
  { id: 'e2', source: 'controller:users-controller', target: 'route:POST:/users', relation: 'routesTo' },
  { id: 'e3', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
];

// Head: adds a new route + edge, removes POST /users (breaking), changes UsersController file
const headNodes: GraphNode[] = [
  { id: 'route:GET:/users', type: 'route', name: 'GET /users', file: 'src/users.ts', line: 10 },
  // route:POST:/users is REMOVED (breaking)
  { id: 'route:DELETE:/users/:id', type: 'route', name: 'DELETE /users/:id', file: 'src/users.ts', line: 30 }, // ADDED
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController', file: 'src/users/users.controller.ts', line: 5 }, // CHANGED file
  { id: 'service:users-service', type: 'service', name: 'UsersService', file: 'src/users.service.ts', line: 1 },
];

const headEdges: GraphEdge[] = [
  { id: 'e1', source: 'controller:users-controller', target: 'route:GET:/users', relation: 'routesTo' },
  // e2 removed (POST /users removed)
  { id: 'e3', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
  { id: 'e4', source: 'controller:users-controller', target: 'route:DELETE:/users/:id', relation: 'routesTo' }, // ADDED
];

const base = makeGraph(baseNodes, baseEdges);
const head = makeGraph(headNodes, headEdges);

describe('diffGraphs', () => {
  it('identifies added nodes', () => {
    const d = diffGraphs(base, head);
    expect(d.addedNodes).toHaveLength(1);
    expect(d.addedNodes[0].id).toBe('route:DELETE:/users/:id');
  });

  it('identifies removed nodes', () => {
    const d = diffGraphs(base, head);
    expect(d.removedNodes).toHaveLength(1);
    expect(d.removedNodes[0].id).toBe('route:POST:/users');
  });

  it('identifies changed nodes (file moved)', () => {
    const d = diffGraphs(base, head);
    expect(d.changedNodes).toHaveLength(1);
    const changed = d.changedNodes[0];
    expect(changed.id).toBe('controller:users-controller');
    expect(changed.changes).toContain('file');
    expect(changed.before.file).toBe('src/users.ts');
    expect(changed.after.file).toBe('src/users/users.controller.ts');
  });

  it('identifies added edges', () => {
    const d = diffGraphs(base, head);
    expect(d.addedEdges).toHaveLength(1);
    expect(d.addedEdges[0].id).toBe('e4');
  });

  it('identifies removed edges', () => {
    const d = diffGraphs(base, head);
    expect(d.removedEdges).toHaveLength(1);
    expect(d.removedEdges[0].id).toBe('e2');
  });

  it('flags removed route as breaking change', () => {
    const d = diffGraphs(base, head);
    expect(d.breaking).toHaveLength(1);
    expect(d.breaking[0].kind).toBe('route-removed');
    expect(d.breaking[0].id).toBe('route:POST:/users');
  });

  it('produces correct summary counts', () => {
    const d = diffGraphs(base, head);
    expect(d.summary.addedNodes).toBe(1);
    expect(d.summary.removedNodes).toBe(1);
    expect(d.summary.changedNodes).toBe(1);
    expect(d.summary.addedEdges).toBe(1);
    expect(d.summary.removedEdges).toBe(1);
    expect(d.summary.breaking).toBe(1);
  });

  it('returns empty diff for identical graphs', () => {
    const d = diffGraphs(base, base);
    expect(d.addedNodes).toHaveLength(0);
    expect(d.removedNodes).toHaveLength(0);
    expect(d.changedNodes).toHaveLength(0);
    expect(d.addedEdges).toHaveLength(0);
    expect(d.removedEdges).toHaveLength(0);
    expect(d.breaking).toHaveLength(0);
  });

  it('detects meta changes', () => {
    const baseWithMeta = makeGraph(
      [{ id: 'route:GET:/health', type: 'route', name: 'GET /health', meta: { method: 'GET' } }],
      [],
    );
    const headWithMeta = makeGraph(
      [{ id: 'route:GET:/health', type: 'route', name: 'GET /health', meta: { method: 'GET', auth: true } }],
      [],
    );
    const d = diffGraphs(baseWithMeta, headWithMeta);
    expect(d.changedNodes).toHaveLength(1);
    expect(d.changedNodes[0].changes).toContain('meta');
  });
});
