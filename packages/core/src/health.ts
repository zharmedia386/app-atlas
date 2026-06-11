import { type Project, SyntaxKind, type SourceFile, type Node } from 'ts-morph';
import type { Graph } from './types.js';
import { relative } from 'node:path';

// ---- Types -----------------------------------------------------------------

export interface HotspotEntry {
  file: string;
  line: number;
  name: string;
  complexity: number;
}

export interface GodFileEntry {
  file: string;
  loc: number;
  functions: number;
}

export interface NPlusOneEntry {
  file: string;
  line: number;
  detail: string;
}

export interface HealthSummary {
  fileCount: number;
  functionCount: number;
  avgComplexity: number;
  maxComplexity: number;
  hotspotCount: number;
  godFileCount: number;
  orphanCount: number;
  nPlusOneCount: number;
}

export interface HealthReport {
  hotspots: HotspotEntry[];
  godFiles: GodFileEntry[];
  orphans: string[];
  nPlusOne: NPlusOneEntry[];
  summary: HealthSummary;
}

// ---- Decision-point SyntaxKinds for cyclomatic complexity ------------------

const DECISION_KINDS = new Set([
  SyntaxKind.IfStatement,
  SyntaxKind.ForStatement,
  SyntaxKind.ForInStatement,
  SyntaxKind.ForOfStatement,
  SyntaxKind.WhileStatement,
  SyntaxKind.DoStatement,
  SyntaxKind.CaseClause,       // exclude DefaultClause
  SyntaxKind.CatchClause,
  SyntaxKind.ConditionalExpression,
]);

const LOGICAL_BINARY_OPERATORS = new Set([
  SyntaxKind.AmpersandAmpersandToken,
  SyntaxKind.BarBarToken,
  SyntaxKind.QuestionQuestionToken,
]);

// ---- DB method names for N+1 heuristic ------------------------------------

const DB_METHODS = new Set([
  'find', 'findMany', 'findUnique', 'findFirst', 'findOne',
  'findOneBy', 'findBy', 'save', 'create', 'update', 'delete',
  'remove', 'count', 'query', 'select', 'insert',
]);

// ---- Loop ancestor kinds ---------------------------------------------------

const LOOP_KINDS = new Set([
  SyntaxKind.ForStatement,
  SyntaxKind.ForOfStatement,
  SyntaxKind.ForInStatement,
  SyntaxKind.WhileStatement,
  SyntaxKind.DoStatement,
]);

// ---- Array iteration method names -----------------------------------------

const ARRAY_ITER_METHODS = new Set([
  'map', 'forEach', 'filter', 'reduce',
]);

// ---- Function-like SyntaxKinds ---------------------------------------------

const FUNC_KINDS = new Set([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
]);

// ---- Helpers ---------------------------------------------------------------

function isDecisionPoint(node: Node): boolean {
  const kind = node.getKind();
  if (DECISION_KINDS.has(kind)) return true;
  // BinaryExpression with a logical operator
  if (kind === SyntaxKind.BinaryExpression) {
    const op = (node as import('ts-morph').BinaryExpression).getOperatorToken().getKind();
    return LOGICAL_BINARY_OPERATORS.has(op);
  }
  return false;
}

function isFunctionLike(node: Node): boolean {
  return FUNC_KINDS.has(node.getKind());
}

/**
 * Compute cyclomatic complexity for a function-like node.
 * Counts only direct (non-nested-function) decision points by using
 * getDescendants and skipping nodes inside nested functions.
 */
function computeComplexity(funcNode: Node): number {
  let count = 1; // base complexity

  function walk(node: Node): void {
    for (const child of node.getChildren()) {
      // Skip nested function bodies (don't double-count)
      if (isFunctionLike(child) && child !== funcNode) {
        continue;
      }
      if (isDecisionPoint(child)) {
        count++;
      }
      walk(child);
    }
  }

  walk(funcNode);
  return count;
}

function getFuncName(node: Node): string {
  const kind = node.getKind();
  if (kind === SyntaxKind.FunctionDeclaration) {
    const name = (node as import('ts-morph').FunctionDeclaration).getName();
    return name ?? '(anonymous)';
  }
  if (kind === SyntaxKind.MethodDeclaration) {
    return (node as import('ts-morph').MethodDeclaration).getName();
  }
  // ArrowFunction / FunctionExpression: try to get the variable it's assigned to
  const parent = node.getParent();
  if (parent && parent.getKind() === SyntaxKind.VariableDeclaration) {
    const varName = (parent as import('ts-morph').VariableDeclaration).getName();
    return varName ?? '(anonymous)';
  }
  if (parent && parent.getKind() === SyntaxKind.PropertyAssignment) {
    const propName = (parent as import('ts-morph').PropertyAssignment).getName();
    return propName ?? '(anonymous)';
  }
  return '(anonymous)';
}

function hasLoopOrArrayIterAncestor(node: Node): boolean {
  let current: Node | undefined = node.getParent();
  while (current) {
    const kind = current.getKind();
    if (LOOP_KINDS.has(kind)) return true;

    // Check if inside an array-iterator callback: a CallExpression whose
    // callee is a PropertyAccessExpression with .map/.forEach/.filter/.reduce
    if (kind === SyntaxKind.CallExpression) {
      const callExpr = current as import('ts-morph').CallExpression;
      const callee = callExpr.getExpression();
      if (callee.getKind() === SyntaxKind.PropertyAccessExpression) {
        const methodName = (callee as import('ts-morph').PropertyAccessExpression).getName();
        if (ARRAY_ITER_METHODS.has(methodName)) return true;
      }
    }

    current = current.getParent();
  }
  return false;
}

// ---- Per-file analysis -----------------------------------------------------

interface FuncEntry {
  file: string;
  line: number;
  name: string;
  complexity: number;
}

interface FileAnalysis {
  file: string;
  loc: number;
  functions: FuncEntry[];
  nPlusOne: NPlusOneEntry[];
}

function analyzeFile(sf: SourceFile, root: string): FileAnalysis {
  const filePath = sf.getFilePath();
  if (filePath.endsWith('.d.ts')) {
    return { file: relative(root, filePath), loc: 0, functions: [], nPlusOne: [] };
  }

  const relFile = relative(root, filePath);
  const loc = sf.getEndLineNumber();
  const functions: FuncEntry[] = [];
  const nPlusOne: NPlusOneEntry[] = [];

  // Walk all nodes, collecting function-like nodes and DB calls
  sf.forEachDescendant((node) => {
    const kind = node.getKind();

    // Function-like: compute complexity
    if (FUNC_KINDS.has(kind)) {
      const complexity = computeComplexity(node);
      functions.push({
        file: relFile,
        line: node.getStartLineNumber(),
        name: getFuncName(node),
        complexity,
      });
    }

    // DB call inside loop/array-iteration
    if (kind === SyntaxKind.CallExpression) {
      const callExpr = node as import('ts-morph').CallExpression;
      const callee = callExpr.getExpression();
      let methodName: string | undefined;

      if (callee.getKind() === SyntaxKind.PropertyAccessExpression) {
        methodName = (callee as import('ts-morph').PropertyAccessExpression).getName();
      }

      if (methodName && DB_METHODS.has(methodName) && hasLoopOrArrayIterAncestor(node)) {
        nPlusOne.push({
          file: relFile,
          line: node.getStartLineNumber(),
          detail: node.getText().trim().slice(0, 120),
        });
      }
    }
  });

  return { file: relFile, loc, functions, nPlusOne };
}

// ---- Main export -----------------------------------------------------------

export function analyzeHealth(project: Project, graph: Graph, root: string): HealthReport {
  const sourceFiles = project.getSourceFiles().filter((sf) => !sf.getFilePath().endsWith('.d.ts'));

  const allFunctions: FuncEntry[] = [];
  const godFiles: GodFileEntry[] = [];
  const allNPlusOne: NPlusOneEntry[] = [];

  for (const sf of sourceFiles) {
    try {
      const analysis = analyzeFile(sf, root);
      if (analysis.loc === 0 && analysis.functions.length === 0) continue;

      allFunctions.push(...analysis.functions);
      allNPlusOne.push(...analysis.nPlusOne);

      // God file: LOC > 300 OR > 15 functions/methods
      if (analysis.loc > 300 || analysis.functions.length > 15) {
        godFiles.push({
          file: analysis.file,
          loc: analysis.loc,
          functions: analysis.functions.length,
        });
      }
    } catch {
      // Be resilient: skip a file that causes analysis errors
    }
  }

  // Hotspots: complexity >= 10, sorted desc, top 25
  const hotspots: HotspotEntry[] = allFunctions
    .filter((f) => f.complexity >= 10)
    .sort((a, b) => b.complexity - a.complexity)
    .slice(0, 25)
    .map(({ file, line, name, complexity }) => ({ file, line, name, complexity }));

  // Orphans: nodes with no incoming AND no outgoing edges
  const sourcesWithEdges = new Set(graph.edges.map((e) => e.source));
  const targetsWithEdges = new Set(graph.edges.map((e) => e.target));
  const orphans = graph.nodes
    .filter((n) => !sourcesWithEdges.has(n.id) && !targetsWithEdges.has(n.id))
    .map((n) => n.id);

  // N+1: cap at 50
  const nPlusOne = allNPlusOne.slice(0, 50);

  // Summary
  const complexities = allFunctions.map((f) => f.complexity);
  const totalComplexity = complexities.reduce((s, c) => s + c, 0);
  const avgComplexity =
    complexities.length > 0 ? Math.round(totalComplexity / complexities.length) : 0;
  const maxComplexity = complexities.length > 0 ? Math.max(...complexities) : 0;

  const summary: HealthSummary = {
    fileCount: sourceFiles.length,
    functionCount: allFunctions.length,
    avgComplexity,
    maxComplexity,
    hotspotCount: hotspots.length,
    godFileCount: godFiles.length,
    orphanCount: orphans.length,
    nPlusOneCount: nPlusOne.length,
  };

  return { hotspots, godFiles, orphans, nPlusOne, summary };
}
