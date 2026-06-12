import { Project, SyntaxKind, type Node, type SourceFile } from 'ts-morph';

export interface FlowchartResult {
  name: string;
  mermaid: string;
}

// Max label length to keep diagrams readable
const MAX_LABEL = 48;

// Function-like node kinds we want to find
const FUNC_KINDS = new Set([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
]);

/** Truncate a string to MAX_LABEL chars, appending ellipsis if truncated. */
function truncate(text: string, max = MAX_LABEL): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
}

/** Escape double-quotes and special Mermaid chars inside a node label. */
function escapeLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/[#{}[\]()]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function safeLabel(text: string, max = MAX_LABEL): string {
  return escapeLabel(truncate(text, max));
}

/** Get function/method name from a function-like node. */
function getFuncName(node: Node): string {
  const kind = node.getKind();
  if (kind === SyntaxKind.FunctionDeclaration) {
    return (node as import('ts-morph').FunctionDeclaration).getName() ?? '(anonymous)';
  }
  if (kind === SyntaxKind.MethodDeclaration) {
    return (node as import('ts-morph').MethodDeclaration).getName();
  }
  // ArrowFunction / FunctionExpression: check assignment context
  const parent = node.getParent();
  if (parent?.getKind() === SyntaxKind.VariableDeclaration) {
    return (parent as import('ts-morph').VariableDeclaration).getName() ?? '(anonymous)';
  }
  if (parent?.getKind() === SyntaxKind.PropertyAssignment) {
    return (parent as import('ts-morph').PropertyAssignment).getName() ?? '(anonymous)';
  }
  return '(anonymous)';
}

/**
 * Find the innermost function-like node that contains `line`.
 * Falls back to the first function starting at or after `line`.
 * Returns null if no function found.
 */
function findTargetFunction(sf: SourceFile, line: number): Node | null {
  const funcs: Node[] = [];

  sf.forEachDescendant((node) => {
    if (FUNC_KINDS.has(node.getKind())) funcs.push(node);
  });

  if (funcs.length === 0) return null;

  // Find all functions containing the line; pick innermost (smallest range)
  const containing = funcs.filter(
    (fn) => fn.getStartLineNumber() <= line && line <= fn.getEndLineNumber(),
  );

  if (containing.length > 0) {
    // Innermost = smallest line span
    containing.sort(
      (a, b) =>
        a.getEndLineNumber() - a.getStartLineNumber() - (b.getEndLineNumber() - b.getStartLineNumber()),
    );
    return containing[0];
  }

  // Fallback: first function starting at or after `line`
  const after = funcs.filter((fn) => fn.getStartLineNumber() >= line);
  if (after.length > 0) {
    after.sort((a, b) => a.getStartLineNumber() - b.getStartLineNumber());
    return after[0];
  }

  return null;
}

// ---- Flowchart builder -----------------------------------------------------

class FlowchartBuilder {
  private lines: string[] = [];
  private counter = 0;

  private nextId(): string {
    return `n${this.counter++}`;
  }

  private node(id: string, label: string): void {
    this.lines.push(`  ${id}["${label}"]`);
  }

  private decisionNode(id: string, label: string): void {
    this.lines.push(`  ${id}{"${label}"}`);
  }

  private loopNode(id: string, label: string): void {
    this.lines.push(`  ${id}[["${label}"]]`);
  }

  private terminalNode(id: string, label: string): void {
    this.lines.push(`  ${id}(["${label}"])`);
  }

  private startNode(id: string, label: string): void {
    this.lines.push(`  ${id}(["${label}"])`);
  }

  private edge(from: string, to: string, label?: string): void {
    if (label) {
      this.lines.push(`  ${from} -->|${label}| ${to}`);
    } else {
      this.lines.push(`  ${from} --> ${to}`);
    }
  }

  /**
   * Walk a list of statements, chaining them. Returns the exit node id (the
   * last node produced), or null if the segment always terminates (return/throw).
   */
  private walkStatements(statements: Node[], entryId: string): string | null {
    let current: string | null = entryId;

    for (const stmt of statements) {
      if (current === null) break; // unreachable — previous stmt terminated flow

      const kind = stmt.getKind();

      if (kind === SyntaxKind.IfStatement) {
        current = this.walkIf(stmt as import('ts-morph').IfStatement, current);
      } else if (
        kind === SyntaxKind.ForStatement ||
        kind === SyntaxKind.ForOfStatement ||
        kind === SyntaxKind.ForInStatement ||
        kind === SyntaxKind.WhileStatement ||
        kind === SyntaxKind.DoStatement
      ) {
        current = this.walkLoop(stmt, current);
      } else if (kind === SyntaxKind.SwitchStatement) {
        current = this.walkSwitch(stmt as import('ts-morph').SwitchStatement, current);
      } else if (kind === SyntaxKind.ReturnStatement || kind === SyntaxKind.ThrowStatement) {
        current = this.walkTerminal(stmt, current);
        current = null; // segment terminates
      } else if (kind === SyntaxKind.TryStatement) {
        current = this.walkTry(stmt as import('ts-morph').TryStatement, current);
      } else if (kind === SyntaxKind.Block) {
        // Bare block: recurse
        const block = stmt as import('ts-morph').Block;
        current = this.walkStatements(block.getStatements(), current);
      } else {
        // Generic statement: a process box
        const text = safeLabel(stmt.getText());
        if (text.trim().length > 0) {
          const id = this.nextId();
          this.node(id, text);
          this.edge(current, id);
          current = id;
        }
      }
    }

    return current;
  }

  private walkIf(stmt: import('ts-morph').IfStatement, entryId: string): string | null {
    const condText = safeLabel(stmt.getExpression().getText());
    const decId = this.nextId();
    this.decisionNode(decId, condText);
    this.edge(entryId, decId);

    // Merge node (created upfront so branches can target it)
    const mergeId = this.nextId();
    this.node(mergeId, '(merge)');

    // Then branch
    const thenBlock = stmt.getThenStatement();
    const thenStatements = getStatements(thenBlock);
    const thenEntryId = this.nextId();
    this.node(thenEntryId, 'then');
    this.edge(decId, thenEntryId, 'yes');
    const thenExit = this.walkStatements(thenStatements, thenEntryId);
    if (thenExit !== null) this.edge(thenExit, mergeId);

    // Else branch
    const elseStmt = stmt.getElseStatement();
    if (elseStmt) {
      const elseStatements = getStatements(elseStmt);
      const elseEntryId = this.nextId();
      this.node(elseEntryId, 'else');
      this.edge(decId, elseEntryId, 'no');
      const elseExit = this.walkStatements(elseStatements, elseEntryId);
      if (elseExit !== null) this.edge(elseExit, mergeId);
    } else {
      // No else: decision node directly connects to merge on 'no'
      this.edge(decId, mergeId, 'no');
    }

    return mergeId;
  }

  private walkLoop(stmt: Node, entryId: string): string {
    const header = getLoopHeader(stmt);
    const loopId = this.nextId();
    this.loopNode(loopId, `loop: ${safeLabel(header)}`);
    this.edge(entryId, loopId);

    // Walk body
    const body = getLoopBody(stmt);
    if (body) {
      const bodyStatements = getStatements(body);
      const bodyEntryId = this.nextId();
      this.node(bodyEntryId, 'body');
      this.edge(loopId, bodyEntryId);
      const bodyExit = this.walkStatements(bodyStatements, bodyEntryId);
      if (bodyExit !== null) this.edge(bodyExit, loopId); // back-edge
    }

    // Loop continues after (control exits when condition false)
    return loopId;
  }

  private walkSwitch(stmt: import('ts-morph').SwitchStatement, entryId: string): string | null {
    const exprText = safeLabel(stmt.getExpression().getText());
    const switchId = this.nextId();
    this.decisionNode(switchId, `switch ${exprText}`);
    this.edge(entryId, switchId);

    const mergeId = this.nextId();
    this.node(mergeId, '(merge)');

    const clauses = stmt.getCaseBlock().getClauses();
    for (const clause of clauses) {
      const clauseLabel =
        clause.getKind() === SyntaxKind.CaseClause
          ? safeLabel((clause as import('ts-morph').CaseClause).getExpression().getText())
          : 'default';

      const clauseEntryId = this.nextId();
      this.node(clauseEntryId, clauseLabel);
      this.edge(switchId, clauseEntryId, clauseLabel);

      const clauseStatements = clause.getStatements();
      const clauseExit = this.walkStatements(clauseStatements, clauseEntryId);
      if (clauseExit !== null) this.edge(clauseExit, mergeId);
    }

    return mergeId;
  }

  private walkTerminal(stmt: Node, entryId: string): string {
    const text =
      stmt.getKind() === SyntaxKind.ReturnStatement
        ? `return ${safeLabel(stmt.getText().replace(/^return\s*/, '').replace(/;$/, ''))}`
        : `throw ${safeLabel(stmt.getText().replace(/^throw\s*/, '').replace(/;$/, ''))}`;
    const id = this.nextId();
    this.terminalNode(id, text);
    this.edge(entryId, id);
    return id;
  }

  private walkTry(stmt: import('ts-morph').TryStatement, entryId: string): string | null {
    const tryId = this.nextId();
    this.node(tryId, 'try');
    this.edge(entryId, tryId);

    const mergeId = this.nextId();
    this.node(mergeId, '(merge)');

    // Try block
    const tryExit = this.walkStatements(stmt.getTryBlock().getStatements(), tryId);
    if (tryExit !== null) this.edge(tryExit, mergeId);

    // Catch block
    const catchClause = stmt.getCatchClause();
    if (catchClause) {
      const catchId = this.nextId();
      this.node(catchId, 'catch');
      this.edge(tryId, catchId, 'catch');
      const catchExit = this.walkStatements(catchClause.getBlock().getStatements(), catchId);
      if (catchExit !== null) this.edge(catchExit, mergeId);
    }

    return mergeId;
  }

  build(funcNode: Node, name: string): string {
    this.lines = [`flowchart TD`];
    this.counter = 0;

    const startId = this.nextId();
    this.startNode(startId, `▶ ${escapeLabel(name)}`);

    // Get function body statements
    const body = getFuncBody(funcNode);
    const statements = body ? getStatements(body) : [];

    const exit = this.walkStatements(statements, startId);

    if (exit !== null) {
      const endId = this.nextId();
      this.terminalNode(endId, '■ end');
      this.edge(exit, endId);
    }

    return this.lines.join('\n') + '\n';
  }
}

// ---- Node helpers ----------------------------------------------------------

function getStatements(node: Node): Node[] {
  const kind = node.getKind();
  if (kind === SyntaxKind.Block) {
    return (node as import('ts-morph').Block).getStatements();
  }
  // Single-statement (e.g. if without braces)
  return [node];
}

function getFuncBody(node: Node): Node | null {
  const kind = node.getKind();
  if (kind === SyntaxKind.FunctionDeclaration || kind === SyntaxKind.MethodDeclaration) {
    return (
      (node as import('ts-morph').FunctionDeclaration | import('ts-morph').MethodDeclaration).getBody() ?? null
    );
  }
  if (kind === SyntaxKind.ArrowFunction) {
    const body = (node as import('ts-morph').ArrowFunction).getBody();
    return body ?? null;
  }
  if (kind === SyntaxKind.FunctionExpression) {
    return (node as import('ts-morph').FunctionExpression).getBody() ?? null;
  }
  return null;
}

function getLoopHeader(node: Node): string {
  const kind = node.getKind();
  if (kind === SyntaxKind.ForOfStatement) {
    const s = node as import('ts-morph').ForOfStatement;
    return `for (${truncate(s.getInitializer().getText())} of ${truncate(s.getExpression().getText())})`;
  }
  if (kind === SyntaxKind.ForInStatement) {
    const s = node as import('ts-morph').ForInStatement;
    return `for (${truncate(s.getInitializer().getText())} in ${truncate(s.getExpression().getText())})`;
  }
  if (kind === SyntaxKind.ForStatement) {
    const s = node as import('ts-morph').ForStatement;
    const init = s.getInitializer()?.getText() ?? '';
    const cond = s.getCondition()?.getText() ?? '';
    const incr = s.getIncrementor()?.getText() ?? '';
    return truncate(`for (${init}; ${cond}; ${incr})`);
  }
  if (kind === SyntaxKind.WhileStatement) {
    const s = node as import('ts-morph').WhileStatement;
    return truncate(`while (${s.getExpression().getText()})`);
  }
  if (kind === SyntaxKind.DoStatement) {
    const s = node as import('ts-morph').DoStatement;
    return truncate(`do...while (${s.getExpression().getText()})`);
  }
  return truncate(node.getText());
}

function getLoopBody(node: Node): Node | null {
  const kind = node.getKind();
  if (
    kind === SyntaxKind.ForStatement ||
    kind === SyntaxKind.ForOfStatement ||
    kind === SyntaxKind.ForInStatement ||
    kind === SyntaxKind.WhileStatement
  ) {
    return (node as import('ts-morph').ForStatement).getStatement() ?? null;
  }
  if (kind === SyntaxKind.DoStatement) {
    return (node as import('ts-morph').DoStatement).getStatement() ?? null;
  }
  return null;
}

// ---- Public API ------------------------------------------------------------

/**
 * Given an absolute file path and a 1-based line number, finds the function or
 * method enclosing that line (innermost match) and returns its name + a Mermaid
 * `flowchart TD` string representing its control flow.
 *
 * Returns null if the file can't be loaded, has no functions, or no function
 * contains or follows the given line.
 */
export function functionFlowchart(filePath: string, line: number): FlowchartResult | null {
  let sf: SourceFile;
  try {
    const project = new Project({
      useInMemoryFileSystem: false,
      skipAddingFilesFromTsConfig: true,
    });
    sf = project.addSourceFileAtPath(filePath);
  } catch {
    return null;
  }

  const funcNode = findTargetFunction(sf, line);
  if (funcNode === null) return null;

  const name = getFuncName(funcNode);
  const builder = new FlowchartBuilder();
  const mermaid = builder.build(funcNode, name);

  return { name, mermaid };
}
