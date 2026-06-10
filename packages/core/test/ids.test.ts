import { describe, it, expect } from 'vitest';
import { nodeId, edgeId } from '../src/ids.js';

describe('nodeId', () => {
  it('kebab-cases name and prefixes with type', () => {
    expect(nodeId('controller', 'UsersController')).toBe('controller:users-controller');
    expect(nodeId('service', 'NotificationService')).toBe('service:notification-service');
  });
  it('handles route names with verb and path', () => {
    expect(nodeId('route', 'GET /users/:id')).toBe('route:get-users-id');
  });
  it('splits acronyms in class names', () => {
    expect(nodeId('controller', 'APIController')).toBe('controller:api-controller');
  });
});

describe('edgeId', () => {
  it('combines relation, source, target', () => {
    expect(edgeId('dependsOn', 'a', 'b')).toBe('dependsOn:a->b');
  });
});
