import { describe, it, expect } from 'vitest';
import { routeSequence, toMermaidSequence } from '../src/sequence.js';
import type { Graph } from '../src/types.js';

/**
 * Simple 3-node chain:
 *   GET /api/projects --dependsOn--> ProjectsService --queries--> table:project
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
      meta: { path: '/api/projects' },
    },
    {
      id: 'service:ProjectsService',
      type: 'service',
      name: 'ProjectsService',
    },
    {
      id: 'table:project',
      type: 'table',
      name: 'project',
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
  ],
  stats: {
    route: 1, controller: 0, service: 1, table: 1,
    event: 0, queue: 0, worker: 0,
    guard: 0, interceptor: 0, pipe: 0, middleware: 0,
  },
};

describe('routeSequence', () => {
  it('returns null for unknown route', () => {
    expect(routeSequence(graph, 'nope')).toBeNull();
  });

  it('returns 3 participants (route first, then service, then table)', () => {
    const seq = routeSequence(graph, 'GET /api/projects');
    expect(seq).not.toBeNull();
    expect(seq!.participants).toHaveLength(3);
    expect(seq!.participants[0].type).toBe('route');
    expect(seq!.participants[1].name).toBe('ProjectsService');
    expect(seq!.participants[2].name).toBe('project');
  });

  it('returns 2 messages with correct relations in order', () => {
    const seq = routeSequence(graph, 'GET /api/projects');
    expect(seq!.messages).toHaveLength(2);
    expect(seq!.messages[0].relation).toBe('dependsOn');
    expect(seq!.messages[1].relation).toBe('queries');
  });

  it('resolves by substring of name', () => {
    const seq = routeSequence(graph, 'projects');
    expect(seq).not.toBeNull();
    expect(seq!.route.name).toBe('GET /api/projects');
  });

  it('exposes route node on result', () => {
    const seq = routeSequence(graph, 'GET /api/projects');
    expect(seq!.route.type).toBe('route');
    expect(seq!.route.name).toBe('GET /api/projects');
  });
});

describe('toMermaidSequence', () => {
  it('starts with sequenceDiagram', () => {
    const out = toMermaidSequence(graph, 'GET /api/projects');
    expect(out.startsWith('sequenceDiagram')).toBe(true);
  });

  it('contains one participant line per node', () => {
    const out = toMermaidSequence(graph, 'GET /api/projects');
    const participantLines = out.split('\n').filter((l) => l.trimStart().startsWith('participant '));
    expect(participantLines).toHaveLength(3);
  });

  it('participant lines include node names', () => {
    const out = toMermaidSequence(graph, 'GET /api/projects');
    expect(out).toContain('as GET /api/projects');
    expect(out).toContain('as ProjectsService');
    expect(out).toContain('as project');
  });

  it('contains arrow lines with ->> and relation labels', () => {
    const out = toMermaidSequence(graph, 'GET /api/projects');
    const arrowLines = out.split('\n').filter((l) => l.includes('->>'));
    expect(arrowLines).toHaveLength(2);
    expect(arrowLines[0]).toContain('dependsOn');
    expect(arrowLines[1]).toContain('queries');
  });

  it('uses sanitized ids in arrows (no colons or slashes)', () => {
    const out = toMermaidSequence(graph, 'GET /api/projects');
    const arrowLines = out.split('\n').filter((l) => l.includes('->>'));
    for (const line of arrowLines) {
      // The portion before " as " in each participant is the id — check arrow ids
      const [lhs] = line.split('->>+');
      // lhs is "  <id>" — should not contain : or /
      expect(lhs.trim()).toMatch(/^[A-Za-z0-9_]+$/);
    }
  });

  it('is deterministic (same output on repeated calls)', () => {
    const a = toMermaidSequence(graph, 'GET /api/projects');
    const b = toMermaidSequence(graph, 'GET /api/projects');
    expect(a).toBe(b);
  });

  it('returns not-found comment when route is unknown', () => {
    const out = toMermaidSequence(graph, 'nope');
    expect(out).toBe('sequenceDiagram\n  %% route not found');
  });
});
