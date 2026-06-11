import { type Project, SyntaxKind } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { readPrismaModels } from './prisma-schema.js';

export class PrismaAdapter implements Adapter {
  name = 'prisma';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const models = readPrismaModels(this.root); // lowercased model name -> original name
    const tableIdByModelLower = new Map<string, string>();
    for (const [lower, original] of models) {
      const id = nodeId('table', original);
      nodes.push({ id, type: 'table', name: original, meta: { model: original } });
      tableIdByModelLower.set(lower, id);
    }

    for (const cls of project.getSourceFiles().flatMap((f) => f.getClasses())) {
      const name = cls.getName();
      if (!name) continue;
      // Prisma calls can live in services OR directly in controllers (no service
      // layer). The query source is whichever node represents this class.
      const consumerId = cls.getDecorator('Controller')
        ? nodeId('controller', name)
        : cls.getDecorator('Injectable')
          ? nodeId('service', name)
          : null;
      if (!consumerId) continue;

      for (const call of cls.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        // shape: <something>.<model>.<method>(...)
        const modelAccess = expr.getExpression();
        if (!modelAccess.isKind(SyntaxKind.PropertyAccessExpression)) continue;
        const modelName = modelAccess.getName().toLowerCase();
        const tableId = tableIdByModelLower.get(modelName);
        if (!tableId) continue;
        edges.push({
          id: edgeId('queries', consumerId, tableId),
          source: consumerId, target: tableId, relation: 'queries',
        });
      }
    }

    return { nodes, edges };
  }
}
