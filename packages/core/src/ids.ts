import type { NodeType, EdgeType } from './types.js';

export function kebab(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    // split acronym→word boundaries (APIController -> API Controller) before camelCase
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export function nodeId(type: NodeType, name: string): string {
  return `${type}:${kebab(name)}`;
}

export function edgeId(relation: EdgeType, source: string, target: string): string {
  return `${relation}:${source}->${target}`;
}
