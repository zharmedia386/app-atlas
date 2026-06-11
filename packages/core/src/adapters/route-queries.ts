import { type Project, SyntaxKind, type Node } from 'ts-morph';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { readPrismaModels } from './prisma-schema.js';
import { collectNextRoutes } from './next-shared.js';
import { collectDrizzleTables } from './drizzle-shared.js';

const EXPRESS_HONO_HTTP_METHODS = new Set([
  'get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all',
]);

const TYPEORM_MANAGER_METHODS = new Set([
  'find', 'findOne', 'findOneBy', 'findBy', 'save', 'insert',
  'update', 'delete', 'remove', 'count',
]);

/**
 * Emits `queries` edges from function-based route handlers (Next.js App Router,
 * Next.js Pages Router, Express, Hono) to DB table nodes.
 *
 * Supports Prisma, TypeORM, and Drizzle ORM patterns.
 *
 * Emits ONLY edges — nodes are produced by the framework-specific adapters.
 * buildGraph silently drops edges whose endpoints don't exist as nodes, so
 * over-emitting extra routes (e.g. from a project without Express) is safe.
 */
export class RouteQueriesAdapter implements Adapter {
  name = 'route-queries';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    // ── Prisma model map: lower → tableId ─────────────────────────────────────
    const models = readPrismaModels(this.root);
    const tableIdByModelLower = new Map<string, string>();
    for (const [lower, original] of models) {
      tableIdByModelLower.set(lower, nodeId('table', original));
    }

    // ── TypeORM entity map: className → tableId ───────────────────────────────
    // Scan @Entity() decorated classes across the whole project
    const typeormEntityToTableId = new Map<string, string>();
    for (const sf of project.getSourceFiles()) {
      for (const cls of sf.getClasses()) {
        const entityDec = cls.getDecorator('Entity');
        if (!entityDec) continue;
        const className = cls.getName();
        if (!className) continue;
        // Table name: first string arg to @Entity('name'), else class name
        const args = entityDec.getArguments();
        let tableName = className;
        if (args.length > 0) {
          const first = args[0];
          if (first.isKind(SyntaxKind.StringLiteral)) {
            tableName = first.getLiteralValue();
          }
        }
        typeormEntityToTableId.set(className, nodeId('table', tableName));
      }
    }

    // ── Drizzle var→tableName map ─────────────────────────────────────────────
    const drizzleVarToName = collectDrizzleTables(project);
    // Precompute varName → tableId
    const drizzleVarToTableId = new Map<string, string>();
    for (const [varName, tableName] of drizzleVarToName) {
      drizzleVarToTableId.set(varName, nodeId('table', tableName));
    }

    const emitted = new Set<string>();
    const edges: GraphEdge[] = [];

    const emit = (routeId: string, tableId: string) => {
      const id = edgeId('queries', routeId, tableId);
      if (emitted.has(id)) return;
      emitted.add(id);
      edges.push({ id, source: routeId, target: tableId, relation: 'queries' });
    };

    const scanHandler = (routeId: string, handlerNode: Node) => {
      // Prisma
      for (const tableId of prismaModelCallsIn(handlerNode, tableIdByModelLower)) {
        emit(routeId, tableId);
      }
      // TypeORM
      for (const tableId of typeormCallsIn(handlerNode, typeormEntityToTableId)) {
        emit(routeId, tableId);
      }
      // Drizzle
      for (const tableId of drizzleCallsIn(handlerNode, drizzleVarToTableId)) {
        emit(routeId, tableId);
      }
    };

    // ── Next.js routes ────────────────────────────────────────────────────────
    for (const entry of collectNextRoutes(project, this.root)) {
      scanHandler(entry.routeId, entry.fn);
    }

    // ── Express / Hono routes ─────────────────────────────────────────────────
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
          scanHandler(routeId, handlerNode);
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
function prismaModelCallsIn(node: Node, tableIdByModelLower: Map<string, string>): Set<string> {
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

/**
 * Walks descendant CallExpressions inside `node` looking for TypeORM call shapes:
 *
 *   getRepository(Entity)           — bare call
 *   <x>.getRepository(Entity)       — chained call
 *   <x>.manager.<method>(Entity, …) — EntityManager methods where first arg is identifier
 *
 * Returns the set of matched table node ids.
 */
function typeormCallsIn(node: Node, entityToTableId: Map<string, string>): Set<string> {
  const found = new Set<string>();

  for (const call of node.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    const args = call.getArguments();

    if (expr.isKind(SyntaxKind.PropertyAccessExpression)) {
      const methodName = expr.getName();

      // Shape: <x>.getRepository(Entity)
      if (methodName === 'getRepository') {
        const firstArg = args[0];
        if (firstArg?.isKind(SyntaxKind.Identifier)) {
          const entityName = firstArg.getText().trim();
          const tableId = entityToTableId.get(entityName);
          if (tableId) found.add(tableId);
        }
        continue;
      }

      // Shape: <x>.manager.<method>(Entity, …)
      // The expression object is a PropertyAccessExpression on something called 'manager'
      if (TYPEORM_MANAGER_METHODS.has(methodName)) {
        const receiverExpr = expr.getExpression();
        if (
          receiverExpr.isKind(SyntaxKind.PropertyAccessExpression) &&
          receiverExpr.getName() === 'manager'
        ) {
          const firstArg = args[0];
          if (firstArg?.isKind(SyntaxKind.Identifier)) {
            const entityName = firstArg.getText().trim();
            const tableId = entityToTableId.get(entityName);
            if (tableId) found.add(tableId);
          }
        }
        continue;
      }
    }

    // Shape: getRepository(Entity) — bare call (no member access)
    if (expr.isKind(SyntaxKind.Identifier) && expr.getText() === 'getRepository') {
      const firstArg = args[0];
      if (firstArg?.isKind(SyntaxKind.Identifier)) {
        const entityName = firstArg.getText().trim();
        const tableId = entityToTableId.get(entityName);
        if (tableId) found.add(tableId);
      }
    }
  }

  return found;
}

/**
 * Walks descendant CallExpressions inside `node` looking for Drizzle query-builder shapes:
 *
 *   .from(<var>)            — db.select().from(users) or .from(users)
 *   db.insert(<var>)        — db.insert(users)
 *   db.update(<var>)        — db.update(users)
 *   db.delete(<var>)        — db.delete(users)
 *
 * Returns the set of matched table node ids.
 */
function drizzleCallsIn(node: Node, drizzleVarToTableId: Map<string, string>): Set<string> {
  const found = new Set<string>();
  const DRIZZLE_QUERY_METHODS = new Set(['from', 'insert', 'update', 'delete']);

  for (const call of node.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    if (!expr.isKind(SyntaxKind.PropertyAccessExpression)) continue;

    const methodName = expr.getName();
    if (!DRIZZLE_QUERY_METHODS.has(methodName)) continue;

    const args = call.getArguments();
    const firstArg = args[0];
    if (!firstArg?.isKind(SyntaxKind.Identifier)) continue;

    const varName = firstArg.getText().trim();
    const tableId = drizzleVarToTableId.get(varName);
    if (tableId) found.add(tableId);
  }

  return found;
}
