import { type Project, SyntaxKind, type Node } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { readPrismaModels } from './prisma-schema.js';
import { collectNextRoutes } from './next-shared.js';

const EXPRESS_HONO_HTTP_METHODS = new Set([
  'get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all',
]);

/**
 * Emits `queries` edges from function-based route handlers (Next.js App Router,
 * Next.js Pages Router, Express, Hono) to Prisma DB table nodes.
 *
 * Emits ONLY edges — nodes are produced by the framework-specific adapters.
 * buildGraph silently drops edges whose endpoints don't exist as nodes, so
 * over-emitting extra routes (e.g. from a project without Express) is safe.
 */
export class RouteQueriesAdapter implements Adapter {
  name = 'route-queries';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const models = readPrismaModels(this.root);
    if (models.size === 0) return { nodes: [], edges: [] };

    // Build the tableId lookup once
    const tableIdByModelLower = new Map<string, string>();
    for (const [lower, original] of models) {
      tableIdByModelLower.set(lower, nodeId('table', original));
    }

    const emitted = new Set<string>();
    const edges: GraphEdge[] = [];

    const emit = (routeId: string, tableId: string) => {
      const id = edgeId('queries', routeId, tableId);
      if (emitted.has(id)) return;
      emitted.add(id);
      edges.push({ id, source: routeId, target: tableId, relation: 'queries' });
    };

    // ── Next.js routes ────────────────────────────────────────────────────────
    for (const entry of collectNextRoutes(project, this.root)) {
      for (const tableId of modelCallsIn(entry.fn, tableIdByModelLower)) {
        emit(entry.routeId, tableId);
      }
    }

    // ── Express / Hono routes ─────────────────────────────────────────────────
    // Walk all call expressions of the http-method shape:
    //   <obj>.<method>('<path>', ...<handlers>)
    // where at least one handler arg is a function/arrow/identifier.
    // The route id is derived with the same formula Express/Hono adapters use.
    // buildGraph will drop any edge whose route node doesn't exist.
    for (const sourceFile of project.getSourceFiles()) {
      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expr = call.getExpression();
        if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;

        const methodName = expr.getName().toLowerCase();
        if (!EXPRESS_HONO_HTTP_METHODS.has(methodName)) continue;

        const args = call.getArguments();
        if (args.length < 2) continue;

        const pathArg = args[0].asKind(SyntaxKind.StringLiteral);
        if (!pathArg) continue;

        // At least one subsequent arg must be a handler (function/arrow/identifier)
        const handlerArgs = args.slice(1).filter((arg) => {
          const k = arg.getKind();
          return (
            k === SyntaxKind.ArrowFunction ||
            k === SyntaxKind.FunctionExpression ||
            k === SyntaxKind.Identifier
          );
        });
        if (handlerArgs.length === 0) continue;

        const path = pathArg.getLiteralValue();
        const verb = methodName === 'all' ? 'ALL' : methodName.toUpperCase();
        const routeId = nodeId('route', `${verb} ${path}`);

        for (const handlerNode of handlerArgs) {
          for (const tableId of modelCallsIn(handlerNode, tableIdByModelLower)) {
            emit(routeId, tableId);
          }
        }
      }
    }

    return { nodes: [], edges };
  }
}

/**
 * Walks descendant CallExpressions inside `node` looking for the Prisma call shape:
 *   <anything>.<modelName>.<methodName>(...)
 * Returns the set of matched table node ids.
 */
function modelCallsIn(node: Node, tableIdByModelLower: Map<string, string>): Set<string> {
  const found = new Set<string>();
  for (const call of node.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;
    // shape: <something>.<model>.<method>(...)
    const modelAccess = expr.getExpression();
    if (!modelAccess.isKind(SyntaxKind.PropertyAccessExpression)) continue;
    const modelName = modelAccess.getName().toLowerCase();
    const tableId = tableIdByModelLower.get(modelName);
    if (tableId) found.add(tableId);
  }
  return found;
}
