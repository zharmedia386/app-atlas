import type { ClassDeclaration } from 'ts-morph';
import { nodeId } from '../ids.js';

/**
 * The graph node id for a class that consumes infrastructure (emits events,
 * enqueues jobs, queries the DB). Controllers and services can both be
 * consumers; anything else is ignored.
 */
export function consumerNodeId(cls: ClassDeclaration): string | null {
  const name = cls.getName();
  if (!name) return null;
  if (cls.getDecorator('Controller')) return nodeId('controller', name);
  if (cls.getDecorator('Injectable')) return nodeId('service', name);
  return null;
}
