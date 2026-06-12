import { describe, it, expect } from 'vitest';
import { subsystems, traceRoute } from '../src/subsystems.js';
import type { Graph } from '../src/types.js';

/**
 * Two disconnected clusters:
 *   Cluster A: GET /api/projects → ProjectsService → table:project
 *   Cluster B: GET /api/users → table:user  (no service)
 */
const graph: Graph = {
  version: '0.10.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    {
      id: 'route:GET /api/projects',
      type: 'route',
      name: 'GET /api/projects',
      file: 'src/projects/projects.controller.ts',
      line: 10,
      meta: { path: '/api/projects' },
    },
    {
      id: 'service:ProjectsService',
      type: 'service',
      name: 'ProjectsService',
      file: 'src/projects/projects.service.ts',
      line: 3,
    },
    {
      id: 'table:project',
      type: 'table',
      name: 'project',
      file: 'prisma/schema.prisma',
      line: 5,
    },
    {
      id: 'route:GET /api/users',
      type: 'route',
      name: 'GET /api/users',
      file: 'src/users/users.controller.ts',
      line: 10,
      meta: { path: '/api/users' },
    },
    {
      id: 'table:user',
      type: 'table',
      name: 'user',
      file: 'prisma/schema.prisma',
      line: 15,
    },
  ],
  edges: [
    {
      id: 'e1',
      source: 'route:GET /api/projects',
      target: 'service:ProjectsService',
      relation: 'dependsOn',
    },
    {
      id: 'e2',
      source: 'service:ProjectsService',
      target: 'table:project',
      relation: 'queries',
    },
    {
      id: 'e3',
      source: 'route:GET /api/users',
      target: 'table:user',
      relation: 'queries',
    },
  ],
  stats: {
    route: 2,
    controller: 0,
    service: 1,
    table: 2,
    event: 0,
    queue: 0,
    worker: 0,
    guard: 0,
    interceptor: 0,
    pipe: 0,
    middleware: 0,
  },
};

describe('subsystems', () => {
  it('returns exactly 2 subsystems for two disconnected clusters', () => {
    const result = subsystems(graph);
    expect(result).toHaveLength(2);
  });

  it('subsystems contain all node ids (no node missing or duplicated)', () => {
    const result = subsystems(graph);
    const allIds = result.flatMap((s) => s.nodeIds).sort();
    const expected = graph.nodes.map((n) => n.id).sort();
    expect(allIds).toEqual(expected);
  });

  it('larger cluster comes first (sorted by nodeCount desc)', () => {
    const result = subsystems(graph);
    expect(result[0].nodeCount).toBeGreaterThanOrEqual(result[1].nodeCount);
    expect(result[0].nodeCount).toBe(3); // projects cluster has 3 nodes
    expect(result[1].nodeCount).toBe(2); // users cluster has 2 nodes
  });

  it('subsystem names are sensible (route-based: "projects" and "users")', () => {
    const result = subsystems(graph);
    const names = result.map((s) => s.name);
    expect(names).toContain('projects');
    expect(names).toContain('users');
  });

  it('edgeCount counts only edges within the component', () => {
    const result = subsystems(graph);
    const projectsSub = result.find((s) => s.name === 'projects')!;
    expect(projectsSub.edgeCount).toBe(2); // e1 + e2
    const usersSub = result.find((s) => s.name === 'users')!;
    expect(usersSub.edgeCount).toBe(1); // e3
  });

  it('counts.route and counts.table are correct per subsystem', () => {
    const result = subsystems(graph);
    const projectsSub = result.find((s) => s.name === 'projects')!;
    expect(projectsSub.counts.route).toBe(1);
    expect(projectsSub.counts.service).toBe(1);
    expect(projectsSub.counts.table).toBe(1);

    const usersSub = result.find((s) => s.name === 'users')!;
    expect(usersSub.counts.route).toBe(1);
    expect(usersSub.counts.table).toBe(1);
    expect(usersSub.counts.service).toBe(0);
  });

  it('each subsystem has a stable slug id', () => {
    const result = subsystems(graph);
    for (const s of result) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe('traceRoute', () => {
  it('finds route by exact name and returns route + reachable nodes', () => {
    const result = traceRoute(graph, 'GET /api/projects');
    expect(result).not.toBeNull();
    expect(result!.route.id).toBe('route:GET /api/projects');
    const nodeIds = result!.nodes.map((n) => n.id);
    expect(nodeIds).toContain('route:GET /api/projects');
    expect(nodeIds).toContain('service:ProjectsService');
    expect(nodeIds).toContain('table:project');
  });

  it('finds route by exact id', () => {
    const result = traceRoute(graph, 'route:GET /api/projects');
    expect(result).not.toBeNull();
    expect(result!.route.name).toBe('GET /api/projects');
  });

  it('finds route by meta.path match', () => {
    const result = traceRoute(graph, '/api/projects');
    expect(result).not.toBeNull();
    expect(result!.route.id).toBe('route:GET /api/projects');
  });

  it('finds route by name substring', () => {
    const result = traceRoute(graph, 'api/projects');
    expect(result).not.toBeNull();
  });

  it('returns steps for every edge traversed in BFS order', () => {
    const result = traceRoute(graph, 'GET /api/projects');
    expect(result).not.toBeNull();
    expect(result!.steps).toHaveLength(2);
    expect(result!.steps[0]).toEqual({
      from: 'route:GET /api/projects',
      relation: 'dependsOn',
      to: 'service:ProjectsService',
    });
    expect(result!.steps[1]).toEqual({
      from: 'service:ProjectsService',
      relation: 'queries',
      to: 'table:project',
    });
  });

  it('does not cross into a different subsystem', () => {
    const result = traceRoute(graph, 'GET /api/projects');
    expect(result).not.toBeNull();
    const nodeIds = result!.nodes.map((n) => n.id);
    expect(nodeIds).not.toContain('route:GET /api/users');
    expect(nodeIds).not.toContain('table:user');
  });

  it('returns null for unknown identifier', () => {
    const result = traceRoute(graph, 'nope');
    expect(result).toBeNull();
  });

  it('returns null when the resolved node is not a route', () => {
    const result = traceRoute(graph, 'service:ProjectsService');
    expect(result).toBeNull();
  });
});

describe('subsystems — isolated node', () => {
  it('isolated node becomes its own singleton subsystem', () => {
    const isolated: Graph = {
      ...graph,
      nodes: [...graph.nodes, { id: 'service:Orphan', type: 'service', name: 'Orphan' }],
      stats: { ...graph.stats, service: 2 },
    };
    const result = subsystems(isolated);
    expect(result).toHaveLength(3);
    const orphan = result.find((s) => s.nodeIds.includes('service:Orphan'));
    expect(orphan).toBeDefined();
    expect(orphan!.nodeCount).toBe(1);
  });
});
