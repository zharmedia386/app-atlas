import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { ExpressAdapter } from '../src/adapters/express.js';
import { NextApiAdapter } from '../src/adapters/next.js';
import { RouteDepsAdapter } from '../src/adapters/route-deps.js';
import { buildGraph } from '../src/graph-builder.js';

const here = dirname(fileURLToPath(import.meta.url));

// ─── Express + local service modules ────────────────────────────────────────

describe('RouteDepsAdapter – Express', () => {
  const expressRoot = join(here, 'fixtures/express-services');

  function runGraph() {
    const project = createProject(expressRoot);
    const expressResult = new ExpressAdapter(expressRoot).discover(project);
    const depsResult = new RouteDepsAdapter(expressRoot).discover(project);
    const nodes = [...expressResult.nodes, ...depsResult.nodes];
    const edges = [...expressResult.edges, ...depsResult.edges];
    const graph = buildGraph({ root: expressRoot, nodes, edges });

    // Log for easy debugging
    console.log(
      'Express route IDs:',
      graph.nodes.filter((n) => n.type === 'route').map((n) => n.id),
    );
    console.log(
      'Service nodes:',
      graph.nodes.filter((n) => n.type === 'service').map((n) => n.id),
    );
    console.log(
      'dependsOn edges:',
      graph.edges.filter((e) => e.relation === 'dependsOn').map((e) => `${e.source} → ${e.target}`),
    );

    return graph;
  }

  it('emits a service node for listUsers', () => {
    const graph = runGraph();
    const node = graph.nodes.find((n) => n.id === 'service:list-users');
    expect(node, 'Expected service:list-users node').toBeDefined();
    expect(node?.type).toBe('service');
  });

  it('emits a service node for createUser', () => {
    const graph = runGraph();
    const node = graph.nodes.find((n) => n.id === 'service:create-user');
    expect(node, 'Expected service:create-user node').toBeDefined();
  });

  it('emits a dependsOn edge from route:get-users → service:list-users', () => {
    const graph = runGraph();
    const edge = graph.edges.find(
      (e) =>
        e.relation === 'dependsOn' &&
        e.source === 'route:get-users' &&
        e.target === 'service:list-users',
    );
    expect(edge, 'Expected dependsOn edge from route:get-users → service:list-users').toBeDefined();
  });

  it('emits a dependsOn edge from route:post-users → service:create-user', () => {
    const graph = runGraph();
    const edge = graph.edges.find(
      (e) =>
        e.relation === 'dependsOn' &&
        e.source === 'route:post-users' &&
        e.target === 'service:create-user',
    );
    expect(edge, 'Expected dependsOn edge from route:post-users → service:create-user').toBeDefined();
  });

  // NEGATIVE: deleteUser is imported but never called in a handler
  it('does NOT emit a service node for deleteUser (imported but not called)', () => {
    const graph = runGraph();
    const node = graph.nodes.find((n) => n.id === 'service:delete-user');
    expect(node, 'deleteUser is never called — should produce no service node').toBeUndefined();
  });

  // NEGATIVE: bare package import (express) must never become a service node
  it('does NOT emit a service node for express (bare package import)', () => {
    const graph = runGraph();
    const expressServiceNode = graph.nodes.find(
      (n) => n.type === 'service' && n.name.toLowerCase().includes('express'),
    );
    expect(expressServiceNode, 'express package should not be a service node').toBeUndefined();
  });

  it('deduplicates nodes and edges', () => {
    const graph = runGraph();
    const ids = graph.nodes.map((n) => n.id);
    expect(ids.length).toBe(new Set(ids).size);
    const eids = graph.edges.map((e) => e.id);
    expect(eids.length).toBe(new Set(eids).size);
  });
});

// ─── Next.js + local service modules ────────────────────────────────────────

describe('RouteDepsAdapter – Next.js', () => {
  const nextRoot = join(here, 'fixtures/next-services');

  function runGraph() {
    const project = createProject(nextRoot);
    const nextResult = new NextApiAdapter(nextRoot).discover(project);
    const depsResult = new RouteDepsAdapter(nextRoot).discover(project);
    const nodes = [...nextResult.nodes, ...depsResult.nodes];
    const edges = [...nextResult.edges, ...depsResult.edges];
    const graph = buildGraph({ root: nextRoot, nodes, edges });

    console.log(
      'Next route IDs:',
      graph.nodes.filter((n) => n.type === 'route').map((n) => n.id),
    );
    console.log(
      'Service nodes:',
      graph.nodes.filter((n) => n.type === 'service').map((n) => n.id),
    );
    console.log(
      'dependsOn edges:',
      graph.edges.filter((e) => e.relation === 'dependsOn').map((e) => `${e.source} → ${e.target}`),
    );

    return graph;
  }

  it('emits a service node for getProjects', () => {
    const graph = runGraph();
    const node = graph.nodes.find((n) => n.id === 'service:get-projects');
    expect(node, 'Expected service:get-projects node').toBeDefined();
    expect(node?.type).toBe('service');
    expect(node?.meta?.origin).toBe('module');
  });

  it('emits a dependsOn edge from route:get-api-projects → service:get-projects', () => {
    const graph = runGraph();
    const edge = graph.edges.find(
      (e) =>
        e.relation === 'dependsOn' &&
        e.source === 'route:get-api-projects' &&
        e.target === 'service:get-projects',
    );
    expect(edge, 'Expected dependsOn edge from route:get-api-projects → service:get-projects').toBeDefined();
  });

  // NEGATIVE: deleteProject is imported but not called
  it('does NOT emit a service node for deleteProject (imported but not called)', () => {
    const graph = runGraph();
    const node = graph.nodes.find((n) => n.id === 'service:delete-project');
    expect(node, 'deleteProject is never called — should produce no service node').toBeUndefined();
  });
});
