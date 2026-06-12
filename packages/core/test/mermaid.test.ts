import { describe, it, expect } from 'vitest';
import { toMermaid } from '../src/export/mermaid.js';
import type { Graph } from '../src/types.js';

const graph: Graph = {
  version: '0.10.0',
  generatedAt: '2026-01-01T00:00:00.000Z',
  root: '/app',
  nodes: [
    { id: 'route:/users/GET', type: 'route', name: 'GET /users' },
    { id: 'service:UserService', type: 'service', name: 'UserService' },
    { id: 'controller:UserController', type: 'controller', name: 'UserController' },
  ],
  edges: [
    { id: 'e1', source: 'route:/users/GET', target: 'service:UserService', relation: 'routesTo' },
    { id: 'e2', source: 'controller:UserController', target: 'service:UserService', relation: 'dependsOn' },
  ],
  stats: {
    route: 1, controller: 1, service: 1,
    table: 0, event: 0, queue: 0, worker: 0,
    guard: 0, interceptor: 0, pipe: 0, middleware: 0,
  },
};

describe('toMermaid', () => {
  let output: string;

  it('starts with flowchart LR', () => {
    output = toMermaid(graph);
    expect(output.startsWith('flowchart LR\n')).toBe(true);
  });

  it('ends with a trailing newline', () => {
    output = toMermaid(graph);
    expect(output.endsWith('\n')).toBe(true);
  });

  it('contains sanitized node tokens with quoted names', () => {
    output = toMermaid(graph);
    // id "route:/users/GET" → "route__users_GET"
    expect(output).toContain('route__users_GET["GET /users"]');
    expect(output).toContain('service_UserService["UserService"]');
  });

  it('contains an edge line with the relation label', () => {
    output = toMermaid(graph);
    expect(output).toContain('route__users_GET -->|routesTo| service_UserService');
    expect(output).toContain('controller_UserController -->|dependsOn| service_UserService');
  });

  it('contains a classDef for each present node type', () => {
    output = toMermaid(graph);
    expect(output).toContain('classDef route ');
    expect(output).toContain('classDef service ');
    expect(output).toContain('classDef controller ');
  });

  it('contains class assignments for nodes', () => {
    output = toMermaid(graph);
    expect(output).toContain('class route__users_GET route;');
    expect(output).toContain('class service_UserService service;');
  });

  it('handles name with double quotes by escaping them', () => {
    const g: Graph = {
      ...graph,
      nodes: [{ id: 'route:test', type: 'route', name: 'Say "hello"' }],
      edges: [],
      stats: { ...graph.stats, service: 0, controller: 0 },
    };
    const out = toMermaid(g);
    expect(out).toContain('route_test["Say \\"hello\\""]');
  });

  it('resolves token collisions by appending index', () => {
    // Two different ids that both map to the same sanitized token
    const g: Graph = {
      ...graph,
      nodes: [
        { id: 'a:b', type: 'route', name: 'First' },
        { id: 'a-b', type: 'service', name: 'Second' },
      ],
      edges: [{ id: 'e1', source: 'a:b', target: 'a-b', relation: 'calls' }],
      stats: { ...graph.stats, controller: 0 },
    };
    const out = toMermaid(g);
    // Both tokens should be present and be distinct (one has suffix _1 or similar)
    expect(out).toContain('["First"]');
    expect(out).toContain('["Second"]');
    // The edge line should use two distinct tokens
    const lines = out.split('\n');
    const edgeLine = lines.find((l) => l.includes('-->|calls|'));
    expect(edgeLine).toBeDefined();
    const [src, tgt] = edgeLine!.split('-->|calls|').map((s) => s.trim());
    expect(src).not.toBe(tgt);
  });
});
