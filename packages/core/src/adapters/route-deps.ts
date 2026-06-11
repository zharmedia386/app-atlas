import {
  type Project,
  type SourceFile,
  type Node,
  SyntaxKind,
} from 'ts-morph';
import { relative, resolve, dirname } from 'node:path';
import type { Adapter } from './adapter.js';
import type { DiscoverResult, GraphNode, GraphEdge } from '../types.js';
import { nodeId, edgeId } from '../ids.js';
import { collectNextRoutes } from './next-shared.js';

const EXPRESS_HONO_HTTP_METHODS = new Set([
  'get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all',
]);

/**
 * Maps an imported binding name to a human-readable service name.
 * Uses the imported symbol name (named imports) or the local binding (default/namespace).
 */
interface ImportedBinding {
  /** The name used in code (local identifier) */
  localName: string;
  /** Readable service name derived from import */
  serviceName: string;
  /** Resolved target file (relative to root), if available */
  resolvedFile?: string;
}

/**
 * Emits `dependsOn` edges (and corresponding `service` nodes) from
 * function-based route handlers (Next.js App Router, Pages Router, Express, Hono)
 * to local modules they import and actively call.
 *
 * Rules:
 * - Only relative imports (./... or ../...) — skips bare/package imports.
 * - Only bindings that are actually CALLED inside the handler body.
 * - Ignores type-only imports.
 * - Deduplicates nodes and edges with Sets.
 */
export class RouteDepsAdapter implements Adapter {
  name = 'route-deps';
  constructor(private readonly root: string) {}

  discover(project: Project): DiscoverResult {
    const emittedNodes = new Map<string, GraphNode>();
    const emittedEdges = new Map<string, GraphEdge>();

    const emitService = (serviceName: string, resolvedFile?: string): string => {
      const id = nodeId('service', serviceName);
      if (!emittedNodes.has(id)) {
        const node: GraphNode = {
          id,
          type: 'service',
          name: serviceName,
          meta: { origin: 'module' },
        };
        if (resolvedFile) node.file = resolvedFile;
        emittedNodes.set(id, node);
      }
      return id;
    };

    const emitEdge = (routeId: string, serviceId: string) => {
      const id = edgeId('dependsOn', routeId, serviceId);
      if (!emittedEdges.has(id)) {
        emittedEdges.set(id, {
          id,
          source: routeId,
          target: serviceId,
          relation: 'dependsOn',
        });
      }
    };

    const scanHandler = (
      routeId: string,
      handlerNode: Node,
      sourceFile: SourceFile,
    ) => {
      const importMap = buildImportMap(sourceFile, this.root);
      const calledBindings = findCalledBindings(handlerNode, importMap);

      for (const [, binding] of calledBindings) {
        const serviceId = emitService(binding.serviceName, binding.resolvedFile);
        emitEdge(routeId, serviceId);
      }
    };

    // ── Next.js routes ────────────────────────────────────────────────────────
    for (const entry of collectNextRoutes(project, this.root)) {
      const sf = entry.fn.getSourceFile();
      scanHandler(entry.routeId, entry.fn, sf);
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
          scanHandler(routeId, handlerNode, sourceFile);
        }
      }
    }

    return {
      nodes: [...emittedNodes.values()],
      edges: [...emittedEdges.values()],
    };
  }
}

/**
 * Builds a map of localName → ImportedBinding for all non-type relative imports
 * in the given source file.
 */
function buildImportMap(
  sf: SourceFile,
  root: string,
): Map<string, ImportedBinding> {
  const map = new Map<string, ImportedBinding>();
  const sfDir = dirname(sf.getFilePath());

  for (const importDecl of sf.getImportDeclarations()) {
    // Skip type-only import declarations
    if (importDecl.isTypeOnly()) continue;

    const specifier = importDecl.getModuleSpecifierValue();

    // Resolve to a project-local file. This covers relative imports AND tsconfig
    // path aliases (e.g. `@/lib/x`) when the project's tsconfig defines `paths`.
    // Bare package imports resolve into node_modules (or not at all) and are skipped.
    let resolvedAbs: string | undefined;
    try {
      resolvedAbs = importDecl.getModuleSpecifierSourceFile()?.getFilePath();
    } catch {
      // ignore
    }
    // best-effort fallback for relative imports the type system couldn't resolve
    if (!resolvedAbs && (specifier.startsWith('./') || specifier.startsWith('../'))) {
      resolvedAbs = resolve(sfDir, specifier);
    }
    if (!resolvedAbs) continue; // unresolved → treat as external

    const resolvedFile = relative(root, resolvedAbs).replace(/\\/g, '/');
    // must live inside the project and not be a dependency
    if (resolvedFile.startsWith('..') || resolvedFile.includes('node_modules/')) continue;

    // Named imports: `import { foo, bar as baz } from '...'`
    for (const namedImport of importDecl.getNamedImports()) {
      // Skip type-only named specifiers: `import { type Foo }`
      if (namedImport.isTypeOnly()) continue;

      const importedName = namedImport.getName(); // the exported symbol name
      const localName = namedImport.getAliasNode()?.getText() ?? importedName;

      map.set(localName, {
        localName,
        serviceName: importedName, // use the exported name as service name
        resolvedFile,
      });
    }

    // Default import: `import Foo from '...'`
    const defaultImport = importDecl.getDefaultImport();
    if (defaultImport) {
      const localName = defaultImport.getText();
      map.set(localName, {
        localName,
        serviceName: localName,
        resolvedFile,
      });
    }

    // Namespace import: `import * as ns from '...'`
    const namespaceImport = importDecl.getNamespaceImport();
    if (namespaceImport) {
      const localName = namespaceImport.getText();
      map.set(localName, {
        localName,
        serviceName: localName,
        resolvedFile,
      });
    }
  }

  return map;
}

/**
 * Walks all CallExpressions in `handlerNode` and returns the subset of
 * importMap entries whose binding is directly called.
 *
 * Handles two call shapes:
 *   1. `foo(...)` — Identifier call where `foo` is in importMap
 *   2. `ns.method(...)` — PropertyAccess where root identifier `ns` is a
 *      namespace import in importMap
 */
function findCalledBindings(
  handlerNode: Node,
  importMap: Map<string, ImportedBinding>,
): Map<string, ImportedBinding> {
  const called = new Map<string, ImportedBinding>();

  for (const call of handlerNode.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();

    if (expr.isKind(SyntaxKind.Identifier)) {
      // Shape: foo(...)
      const name = expr.getText();
      const binding = importMap.get(name);
      if (binding) called.set(name, binding);
    } else if (expr.isKind(SyntaxKind.PropertyAccessExpression)) {
      // Shape: ns.method(...) — check if the root object is a namespace import
      const root = getRootIdentifier(expr);
      if (root) {
        const binding = importMap.get(root);
        if (binding) called.set(root, binding);
      }
    }
  }

  return called;
}

/**
 * Returns the leftmost identifier in a property access chain:
 *   `a.b.c` → `a`
 */
function getRootIdentifier(node: Node): string | undefined {
  let current: Node = node;
  while (current.isKind(SyntaxKind.PropertyAccessExpression)) {
    current = current.asKindOrThrow(SyntaxKind.PropertyAccessExpression).getExpression();
  }
  if (current.isKind(SyntaxKind.Identifier)) {
    return current.getText();
  }
  return undefined;
}
