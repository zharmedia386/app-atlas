import { type Project, SyntaxKind } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { consumerNodeId } from './util.js';

/**
 * Discovers Nest EventEmitter usage: `x.emit('name', ...)` calls and
 * `@OnEvent('name')` handler methods. Both endpoints attach to an `event` node.
 */
export class EventsAdapter implements Adapter {
  name = 'events';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const seenEvent = new Set<string>();

    const addEvent = (name: string): string => {
      const id = nodeId('event', name);
      if (!seenEvent.has(id)) {
        seenEvent.add(id);
        nodes.push({ id, type: 'event', name });
      }
      return id;
    };

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const consumerId = consumerNodeId(cls);
      if (!consumerId) continue;

      // emits: <expr>.emit('event.name', ...)
      for (const call of cls.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        if (expr.getName() !== 'emit') continue;
        const name = call.getArguments()[0]?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
        if (!name) continue;
        const eventId = addEvent(name);
        edges.push({ id: edgeId('emits', consumerId, eventId), source: consumerId, target: eventId, relation: 'emits' });
      }

      // listensTo: @OnEvent('event.name') on methods
      for (const method of cls.getMethods()) {
        const dec = method.getDecorator('OnEvent');
        if (!dec) continue;
        const name = dec.getArguments()[0]?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
        if (!name) continue;
        const eventId = addEvent(name);
        edges.push({ id: edgeId('listensTo', consumerId, eventId), source: consumerId, target: eventId, relation: 'listensTo' });
      }
    }

    return { nodes, edges };
  }
}
