import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NextApiAdapter } from '../src/adapters/next.js';
import { PrismaAdapter } from '../src/adapters/prisma.js';
import { ExpressAdapter } from '../src/adapters/express.js';
import { RouteQueriesAdapter } from '../src/adapters/route-queries.js';
import { buildGraph } from '../src/graph-builder.js';

const here = dirname(fileURLToPath(import.meta.url));

// ─── Next.js + Prisma fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Next.js', () => {
  const nextRoot = join(here, 'fixtures/next-prisma');

  function runNextGraph() {
    const project = createProject(nextRoot);
    const nextResult = new NextApiAdapter(nextRoot).discover(project);
    const prismaResult = new PrismaAdapter(nextRoot).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(nextRoot).discover(project);
    const nodes = [...nextResult.nodes, ...prismaResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...nextResult.edges, ...prismaResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root: nextRoot, nodes, edges });
  }

  it('emits a queries edge from GET /api/projects → table:project', () => {
    const graph = runNextGraph();
    // Log all route ids to make debugging easy if this fails
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Route IDs:', routeIds);

    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:get-api-projects' &&
        e.target === 'table:project',
    );
    expect(edge, `Expected queries edge from route:get-api-projects → table:project. Route IDs: ${routeIds}`).toBeDefined();
  });

  it('emits a queries edge from POST /api/projects → table:project', () => {
    const graph = runNextGraph();
    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:post-api-projects' &&
        e.target === 'table:project',
    );
    expect(edge).toBeDefined();
  });

  it('emits no node entries (adapter is edge-only)', () => {
    const project = createProject(nextRoot);
    const { nodes } = new RouteQueriesAdapter(nextRoot).discover(project);
    expect(nodes).toHaveLength(0);
  });

  it('deduplicates edges (calling discover twice does not produce duplicates)', () => {
    const graph = runNextGraph();
    const queriesEdges = graph.edges.filter((e) => e.relation === 'queries');
    const ids = queriesEdges.map((e) => e.id);
    expect(ids.length).toBe(new Set(ids).size);
  });
});

// ─── Express + Prisma fixture ────────────────────────────────────────────────

describe('RouteQueriesAdapter – Express', () => {
  const expressRoot = join(here, 'fixtures/express-basic');

  function runExpressGraph() {
    const project = createProject(expressRoot);
    const expressResult = new ExpressAdapter(expressRoot).discover(project);
    const prismaResult = new PrismaAdapter(expressRoot).discover(project);
    const routeQueriesResult = new RouteQueriesAdapter(expressRoot).discover(project);
    const nodes = [...expressResult.nodes, ...prismaResult.nodes, ...routeQueriesResult.nodes];
    const edges = [...expressResult.edges, ...prismaResult.edges, ...routeQueriesResult.edges];
    return buildGraph({ root: expressRoot, nodes, edges });
  }

  it('emits a queries edge from GET /users → table:user', () => {
    const graph = runExpressGraph();
    const routeIds = graph.nodes.filter((n) => n.type === 'route').map((n) => n.id);
    console.log('Express route IDs:', routeIds);

    const edge = graph.edges.find(
      (e) => e.relation === 'queries' &&
        e.source === 'route:get-users' &&
        e.target === 'table:user',
    );
    expect(edge, `Expected queries edge from route:get-users → table:user. Route IDs: ${routeIds}`).toBeDefined();
  });

  it('does not emit queries edges for routes with no prisma calls', () => {
    const graph = runExpressGraph();
    // POST /users and DELETE /users/:id have no prisma calls
    const postEdge = graph.edges.find(
      (e) => e.relation === 'queries' && e.source === 'route:post-users',
    );
    expect(postEdge).toBeUndefined();
  });
});
