import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { JobsAdapter } from '../src/adapters/jobs.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-events-jobs');

function run() {
  const project = createProject(root);
  return new JobsAdapter(root).discover(project);
}

describe('JobsAdapter', () => {
  it('creates a queue node from @Processor', () => {
    const { nodes } = run();
    const q = nodes.find((n) => n.id === 'queue:mail');
    expect(q).toBeDefined();
    expect(q?.type).toBe('queue');
  });
  it('creates a worker node for the @Processor class', () => {
    const { nodes } = run();
    const w = nodes.find((n) => n.id === 'worker:mail-processor');
    expect(w).toBeDefined();
    expect(w?.type).toBe('worker');
  });
  it('links queue to worker with processes', () => {
    const { edges } = run();
    const e = edges.find(
      (x) => x.relation === 'processes' &&
        x.source === 'queue:mail' &&
        x.target === 'worker:mail-processor',
    );
    expect(e).toBeDefined();
  });
  it('creates an enqueues edge from a producer with @InjectQueue + .add()', () => {
    const { edges } = run();
    const e = edges.find(
      (x) => x.relation === 'enqueues' &&
        x.source === 'service:mail-producer' &&
        x.target === 'queue:mail',
    );
    expect(e).toBeDefined();
  });
});
