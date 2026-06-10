import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createProject } from '../src/scanner.js';
import { EventsAdapter } from '../src/adapters/events.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures/nest-events-jobs');

function run() {
  const project = createProject(root);
  return new EventsAdapter(root).discover(project);
}

describe('EventsAdapter', () => {
  it('creates an event node from an emitted event name', () => {
    const { nodes } = run();
    const ev = nodes.find((n) => n.id === 'event:user-created');
    expect(ev).toBeDefined();
    expect(ev?.type).toBe('event');
    expect(ev?.name).toBe('user.created');
  });
  it('creates an emits edge from the emitting class', () => {
    const { edges } = run();
    const e = edges.find(
      (x) => x.relation === 'emits' &&
        x.source === 'service:notifications-service' &&
        x.target === 'event:user-created',
    );
    expect(e).toBeDefined();
  });
  it('creates a listensTo edge from an @OnEvent handler', () => {
    const { edges } = run();
    const e = edges.find(
      (x) => x.relation === 'listensTo' &&
        x.source === 'service:welcome-listener' &&
        x.target === 'event:user-created',
    );
    expect(e).toBeDefined();
  });
});
