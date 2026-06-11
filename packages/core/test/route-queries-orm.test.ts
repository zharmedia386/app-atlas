import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NextApiAdapter } from '../src/adapters/next.js';
import { DrizzleAdapter } from '../src/adapters/drizzle.js';
import { ExpressAdapter } from '../src/adapters/express.js';
import { TypeOrmAdapter } from '../src/adapters/typeorm.js';
import { RouteQueriesAdapter } from '../src/adapters/route-queries.js';
import { buildGraph } from '../src/graph-builder.js';

const here = dirname(fileURLToPath(import.meta.url));

// ─── Next.js + Drizzle fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Next.js + Drizzle', () => {
  const root = join(here, 'fixtures/next-drizzle');

  function runGraph() {
    const project = createProject(root);
    const nextResult = new NextApiAdapter(root).discover(project);
    const drizzleResult = new DrizzleAdapter(root).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(root).discover(project);
    const nodes = [...nextResult.nodes, ...drizzleResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...nextResult.edges, ...drizzleResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root, nodes, edges });
  }

  it('emits a queries edge from GET /api/users → table:users', () => {
    const graph = runGraph();

    // Log all route ids to help debug if this fails
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Next+Drizzle route IDs:', routeIds);
    const tableIds = graph.nodes.filter((n) => n.type === 'table').map((n) => n.id);
    console.log('Next+Drizzle table IDs:', tableIds);
    const queriesEdges = graph.edges.filter((e) => e.relation === 'queries');
    console.log('Next+Drizzle queries edges:', queriesEdges);

    const edge = graph.edges.find(
      (e) =>
        e.relation === 'queries' &&
        e.source === 'route:get-api-users' &&
        e.target === 'table:users',
    );
    expect(
      edge,
      `Expected queries edge from route:get-api-users → table:users. Routes: ${routeIds}`,
    ).toBeDefined();
  });

  it('emits no node entries (adapter is edge-only)', () => {
    const project = createProject(root);
    const { nodes } = new RouteQueriesAdapter(root).discover(project);
    expect(nodes).toHaveLength(0);
  });
});

// ─── Express + TypeORM fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Express + TypeORM', () => {
  const root = join(here, 'fixtures/express-typeorm');

  function runGraph() {
    const project = createProject(root);
    const expressResult = new ExpressAdapter(root).discover(project);
    const typeormResult = new TypeOrmAdapter(root).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(root).discover(project);
    const nodes = [...expressResult.nodes, ...typeormResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...expressResult.edges, ...typeormResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root, nodes, edges });
  }

  it('emits a queries edge from GET /users → table:user', () => {
    const graph = runGraph();

    // Log all route + table ids to help debug if this fails
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Express+TypeORM route IDs:', routeIds);
    const tableIds = graph.nodes.filter((n) => n.type === 'table').map((n) => n.id);
    console.log('Express+TypeORM table IDs:', tableIds);
    const queriesEdges = graph.edges.filter((e) => e.relation === 'queries');
    console.log('Express+TypeORM queries edges:', queriesEdges);

    const edge = graph.edges.find(
      (e) =>
        e.relation === 'queries' &&
        e.source === 'route:get-users' &&
        e.target === 'table:user',
    );
    expect(
      edge,
      `Expected queries edge from route:get-users → table:user. Routes: ${routeIds}`,
    ).toBeDefined();
  });

  it('emits no node entries (adapter is edge-only)', () => {
    const project = createProject(root);
    const { nodes } = new RouteQueriesAdapter(root).discover(project);
    expect(nodes).toHaveLength(0);
  });
});
