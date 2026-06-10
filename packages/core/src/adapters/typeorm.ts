import { type Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { consumerNodeId } from './util.js';

const REPO_METHODS = new Set([
  'find', 'findOne', 'findOneBy', 'findBy', 'save', 'insert',
  'update', 'delete', 'remove', 'create', 'count', 'query',
]);

export class TypeOrmAdapter implements Adapter {
  name = 'typeorm';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    // Pass 1: collect @Entity() decorated classes → table nodes
    // Map entity class name → table node id (for consumer lookup)
    const entityClassNameToTableId = new Map<string, string>();

    for (const sf of project.getSourceFiles()) {
      for (const cls of sf.getClasses()) {
        const entityDec = cls.getDecorator('Entity');
        if (!entityDec) continue;

        const className = cls.getName();
        if (!className) continue;

        // Table name: first string argument to @Entity('name'), else class name
        const args = entityDec.getArguments();
        let tableName = className;
        if (args.length > 0) {
          const first = args[0];
          if (first.isKind(SyntaxKind.StringLiteral)) {
            tableName = first.getLiteralValue();
          }
        }

        const id = nodeId('table', tableName);
        const filePath = relative(this.root, sf.getFilePath());
        const startLine = cls.getStartLineNumber();

        nodes.push({
          id,
          type: 'table',
          name: tableName,
          file: filePath,
          line: startLine,
          meta: { orm: 'typeorm' },
        });

        // Keep a mapping from the class name (as it appears in @InjectRepository)
        // to the table node id it resolves to
        entityClassNameToTableId.set(className, id);
      }
    }

    // Pass 2: find classes with @InjectRepository(Entity) constructor params
    // and repo method calls in their body → emit queries edges
    const emittedEdgeIds = new Set<string>();

    for (const sf of project.getSourceFiles()) {
      for (const cls of sf.getClasses()) {
        const consumerId = consumerNodeId(cls);
        if (!consumerId) continue;

        // Collect entity class names injected via @InjectRepository(EntityClass)
        const injectedEntityNames = new Set<string>();
        const ctor = cls.getConstructors()[0];
        if (ctor) {
          for (const param of ctor.getParameters()) {
            const dec = param.getDecorator('InjectRepository');
            if (!dec) continue;
            const decArgs = dec.getArguments();
            if (decArgs.length === 0) continue;
            // The argument is an identifier like `User`
            const entityName = decArgs[0].getText().trim();
            injectedEntityNames.add(entityName);
          }
        }

        if (injectedEntityNames.size === 0) continue;

        // Check for repository method calls in the class body
        let hasRepoMethodCall = false;
        for (const call of cls.getDescendantsOfKind(SyntaxKind.CallExpression)) {
          const expr = call.getExpression();
          if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
          const methodName = expr.getName();
          if (REPO_METHODS.has(methodName)) {
            hasRepoMethodCall = true;
            break;
          }
        }

        if (!hasRepoMethodCall) continue;

        // Emit a queries edge for each injected entity
        for (const entityName of injectedEntityNames) {
          // Resolve to an existing table id or create a stub
          let targetId = entityClassNameToTableId.get(entityName);
          if (!targetId) {
            // Entity class not found via @Entity scan — create a stub table node
            targetId = nodeId('table', entityName);
            nodes.push({
              id: targetId,
              type: 'table',
              name: entityName,
              meta: { orm: 'typeorm', stub: true },
            });
            entityClassNameToTableId.set(entityName, targetId);
          }

          const eid = edgeId('queries', consumerId, targetId);
          if (!emittedEdgeIds.has(eid)) {
            emittedEdgeIds.add(eid);
            edges.push({
              id: eid,
              source: consumerId,
              target: targetId,
              relation: 'queries',
            });
          }
        }
      }
    }

    return { nodes, edges };
  }
}
