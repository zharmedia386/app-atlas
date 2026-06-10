import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { NestLifecycleAdapter } from '../src/adapters/nest-lifecycle.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-lifecycle');

function run() {
  const project = createProject(root);
  return new NestLifecycleAdapter(root).discover(project);
}

describe('NestLifecycleAdapter', () => {
  it('creates a guard node for AuthGuard', () => {
    const { nodes } = run();
    const n = nodes.find((n) => n.id === 'guard:auth-guard');
    expect(n).toBeDefined();
    expect(n?.type).toBe('guard');
  });

  it('creates an interceptor node for LoggingInterceptor', () => {
    const { nodes } = run();
    const n = nodes.find((n) => n.id === 'interceptor:logging-interceptor');
    expect(n).toBeDefined();
    expect(n?.type).toBe('interceptor');
  });

  it('creates a pipe node for ValidationPipe', () => {
    const { nodes } = run();
    const n = nodes.find((n) => n.id === 'pipe:validation-pipe');
    expect(n).toBeDefined();
    expect(n?.type).toBe('pipe');
  });

  it('creates a middleware node for LoggerMiddleware', () => {
    const { nodes } = run();
    const n = nodes.find((n) => n.id === 'middleware:logger-middleware');
    expect(n).toBeDefined();
    expect(n?.type).toBe('middleware');
  });

  it('emits a uses edge from CatsController to AuthGuard (class-level @UseGuards)', () => {
    const { edges } = run();
    const e = edges.find(
      (x) =>
        x.relation === 'uses' &&
        x.source === 'controller:cats-controller' &&
        x.target === 'guard:auth-guard',
    );
    expect(e).toBeDefined();
  });

  it('emits a uses edge from CatsController to LoggingInterceptor (method-level @UseInterceptors)', () => {
    const { edges } = run();
    const e = edges.find(
      (x) =>
        x.relation === 'uses' &&
        x.source === 'controller:cats-controller' &&
        x.target === 'interceptor:logging-interceptor',
    );
    expect(e).toBeDefined();
  });
});
