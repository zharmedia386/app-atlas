import { describe, it, expect } from 'vitest';
import { overview, listNodes, findNodes, nodeDetail } from '../src/query.js';
import type { Graph } from '../src/types.js';

// Small in-memory graph: route → controller → service → table
const graph: Graph = {
  version: '0.13.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    { id: 'route:GET /users', type: 'route', name: 'GET /users', file: 'src/users/users.controller.ts', line: 10 },
    { id: 'controller:UsersController', type: 'controller', name: 'UsersController', file: 'src/users/users.controller.ts', line: 5 },
    { id: 'service:UsersService', type: 'service', name: 'UsersService', file: 'src/users/users.service.ts', line: 3 },
    { id: 'table:User', type: 'table', name: 'User', file: 'prisma/schema.prisma', line: 1 },
  ],
  edges: [
    { id: 'e1', source: 'route:GET /users', target: 'controller:UsersController', relation: 'routesTo' },
    { id: 'e2', source: 'controller:UsersController', target: 'service:UsersService', relation: 'dependsOn' },
    { id: 'e3', source: 'service:UsersService', target: 'table:User', relation: 'queries' },
  ],
  stats: {
    route: 1, controller: 1, service: 1, table: 1,
    event: 0, queue: 0, worker: 0, guard: 0,
    interceptor: 0, pipe: 0, middleware: 0,
  },
};

describe('overview', () => {
  it('returns correct version, root, generatedAt', () => {
    const result = overview(graph);
    expect(result.version).toBe('0.13.0');
    expect(result.root).toBe('/app');
    expect(result.generatedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('returns correct nodeCount and edgeCount', () => {
    const result = overview(graph);
    expect(result.nodeCount).toBe(4);
    expect(result.edgeCount).toBe(3);
  });

  it('returns totals matching stats', () => {
    const result = overview(graph);
    expect(result.totals.route).toBe(1);
    expect(result.totals.controller).toBe(1);
    expect(result.totals.service).toBe(1);
    expect(result.totals.table).toBe(1);
    expect(result.totals.event).toBe(0);
  });
});

describe('listNodes', () => {
  it('returns all nodes when no type filter given', () => {
    const nodes = listNodes(graph);
    expect(nodes).toHaveLength(4);
  });

  it('filters by NodeType', () => {
    const services = listNodes(graph, 'service');
    expect(services).toHaveLength(1);
    expect(services[0].name).toBe('UsersService');
  });

  it('returns empty array for a type with no nodes', () => {
    const events = listNodes(graph, 'event');
    expect(events).toHaveLength(0);
  });
});

describe('findNodes', () => {
  it('matches nodes by substring (case-insensitive)', () => {
    const results = findNodes(graph, 'user');
    // Matches: 'GET /users', 'UsersController', 'UsersService', 'User' — all 4
    expect(results.length).toBe(4);
  });

  it('returns empty array for no matches', () => {
    const results = findNodes(graph, 'xyzzy');
    expect(results).toHaveLength(0);
  });

  it('respects limit parameter', () => {
    const results = findNodes(graph, 'user', 2);
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it('default limit is 25', () => {
    // build a graph with 30 matching nodes
    const bigGraph: Graph = {
      ...graph,
      nodes: Array.from({ length: 30 }, (_, i) => ({
        id: `service:UserSvc${i}`,
        type: 'service' as const,
        name: `UserSvc${i}`,
      })),
      edges: [],
      stats: { ...graph.stats, route: 0, controller: 0, table: 0, service: 30 },
    };
    const results = findNodes(bigGraph, 'user');
    expect(results.length).toBe(25);
  });
});

describe('nodeDetail', () => {
  it('returns null for unknown id/name', () => {
    expect(nodeDetail(graph, 'unknown:thing')).toBeNull();
    expect(nodeDetail(graph, 'Nonexistent')).toBeNull();
  });

  it('finds a node by exact id', () => {
    const result = nodeDetail(graph, 'table:User');
    expect(result).not.toBeNull();
    expect(result!.node.name).toBe('User');
  });

  it('finds a node by exact name (case-insensitive)', () => {
    const result = nodeDetail(graph, 'usersservice');
    expect(result).not.toBeNull();
    expect(result!.node.name).toBe('UsersService');
  });

  it('finds a node by name substring (first match)', () => {
    // 'Controller' matches 'UsersController'
    const result = nodeDetail(graph, 'Controller');
    expect(result).not.toBeNull();
    expect(result!.node.type).toBe('controller');
  });

  it('returns correct outgoing edges for controller', () => {
    const result = nodeDetail(graph, 'controller:UsersController');
    expect(result).not.toBeNull();
    expect(result!.outgoing).toHaveLength(1);
    expect(result!.outgoing[0].relation).toBe('dependsOn');
    expect(result!.outgoing[0].node.name).toBe('UsersService');
  });

  it('returns correct incoming edges for controller', () => {
    const result = nodeDetail(graph, 'controller:UsersController');
    expect(result).not.toBeNull();
    expect(result!.incoming).toHaveLength(1);
    expect(result!.incoming[0].relation).toBe('routesTo');
    expect(result!.incoming[0].node.name).toBe('GET /users');
  });

  it('service has correct outgoing (queries table) and incoming (dependsOn controller)', () => {
    const result = nodeDetail(graph, 'service:UsersService');
    expect(result).not.toBeNull();
    expect(result!.outgoing).toHaveLength(1);
    expect(result!.outgoing[0].relation).toBe('queries');
    expect(result!.outgoing[0].node.name).toBe('User');
    expect(result!.incoming).toHaveLength(1);
    expect(result!.incoming[0].relation).toBe('dependsOn');
    expect(result!.incoming[0].node.name).toBe('UsersController');
  });

  it('table (leaf node) has no outgoing and one incoming', () => {
    const result = nodeDetail(graph, 'table:User');
    expect(result).not.toBeNull();
    expect(result!.outgoing).toHaveLength(0);
    expect(result!.incoming).toHaveLength(1);
    expect(result!.incoming[0].relation).toBe('queries');
  });

  it('route (root node) has one outgoing and no incoming', () => {
    const result = nodeDetail(graph, 'route:GET /users');
    expect(result).not.toBeNull();
    expect(result!.outgoing).toHaveLength(1);
    expect(result!.outgoing[0].relation).toBe('routesTo');
    expect(result!.incoming).toHaveLength(0);
  });
});
