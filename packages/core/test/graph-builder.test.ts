import { describe, it, expect } from 'vitest';
import { buildGraph } from '../src/graph-builder.js';
import type { GraphNode, GraphEdge } from '../src/types.js';

const nodes: GraphNode[] = [
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController' },
  { id: 'controller:users-controller', type: 'controller', name: 'UsersController' },
  { id: 'service:users-service', type: 'service', name: 'UsersService' },
];
const edges: GraphEdge[] = [
  { id: 'e1', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
  { id: 'e2', source: 'controller:users-controller', target: 'service:missing', relation: 'dependsOn' },
];

describe('buildGraph', () => {
  it('dedupes nodes by id', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.nodes).toHaveLength(2);
  });
  it('drops edges with missing endpoints', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].id).toBe('e1');
  });
  it('computes stats per node type', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.stats.controller).toBe(1);
    expect(g.stats.service).toBe(1);
    expect(g.stats.route).toBe(0);
    expect(g.stats.table).toBe(0);
  });
  it('sets version and root', () => {
    const g = buildGraph({ root: '/r', nodes, edges });
    expect(g.version).toBe('0.11.0');
    expect(g.root).toBe('/r');
  });
  it('dedupes edges by id', () => {
    const dupEdges: GraphEdge[] = [
      { id: 'e1', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
      { id: 'e1', source: 'controller:users-controller', target: 'service:users-service', relation: 'dependsOn' },
    ];
    const g = buildGraph({ root: '/r', nodes, edges: dupEdges });
    expect(g.edges).toHaveLength(1);
  });
});
