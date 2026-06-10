import { type Project, type ClassDeclaration, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { consumerNodeId } from './util.js';

/**
 * Discovers BullMQ / Nest queue usage:
 * - `@Processor('queue')` classes become workers bound to a queue.
 * - classes injecting a queue via `@InjectQueue('queue')` that call `.add(...)`
 *   enqueue onto that queue.
 */
export class JobsAdapter implements Adapter {
  name = 'jobs';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const seenQueue = new Set<string>();

    const addQueue = (name: string): string => {
      const id = nodeId('queue', name);
      if (!seenQueue.has(id)) {
        seenQueue.add(id);
        nodes.push({ id, type: 'queue', name });
      }
      return id;
    };

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const name = cls.getName();
      if (!name) continue;

      // worker: @Processor('queue')
      const processor = cls.getDecorator('Processor');
      if (processor) {
        const queueName = decoratorStringArg(processor);
        const workerId = nodeId('worker', name);
        nodes.push({
          id: workerId,
          type: 'worker',
          name,
          file: relative(this.root, cls.getSourceFile().getFilePath()),
          line: cls.getStartLineNumber(),
        });
        if (queueName) {
          const queueId = addQueue(queueName);
          edges.push({ id: edgeId('processes', queueId, workerId), source: queueId, target: workerId, relation: 'processes' });
        }
      }

      // producer: @InjectQueue('queue') params + a .add(...) call somewhere
      const injected = injectedQueueNames(cls);
      if (injected.length > 0 && hasAddCall(cls)) {
        const consumerId = consumerNodeId(cls);
        if (consumerId) {
          for (const queueName of injected) {
            const queueId = addQueue(queueName);
            edges.push({ id: edgeId('enqueues', consumerId, queueId), source: consumerId, target: queueId, relation: 'enqueues' });
          }
        }
      }
    }

    return { nodes, edges };
  }
}

function decoratorStringArg(dec: import('ts-morph').Decorator): string | undefined {
  return dec.getArguments()[0]?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
}

function injectedQueueNames(cls: ClassDeclaration): string[] {
  const ctor = cls.getConstructors()[0];
  if (!ctor) return [];
  const names: string[] = [];
  for (const param of ctor.getParameters()) {
    const dec = param.getDecorator('InjectQueue');
    if (!dec) continue;
    const name = decoratorStringArg(dec);
    if (name) names.push(name);
  }
  return names;
}

function hasAddCall(cls: ClassDeclaration): boolean {
  return cls
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .some((call) => {
      const expr = call.getExpression();
      return expr.isKind(SyntaxKind.PropertyAccessExpression) && expr.getName() === 'add';
    });
}
