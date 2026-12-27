import type * as TS from 'typescript';

export interface InstrumentedScript {
  code: string;
  /** Turns a place in the instrumented code into the place in the original. Lines never change. */
  back: (line: number, column: number) => [number, number];
}

/**
 * Adds calls to a recorder in front of every statement of a JavaScript or TypeScript program.
 *
 * Text is only inserted, never on a new line, so line numbers stay true. Every variable is handed over as an
 * arrow function: a name that has no value yet throws when it is read and is left out of that step.
 *
 * This function is sent to the worker as source text, because that is where the TypeScript parser is. It must
 * not use anything from outside its own body.
 */
export function instrumentScript(ts: typeof TS, code: string, typescript: boolean): InstrumentedScript {
  const MAX_NAMES = 40;
  const file = ts.createSourceFile(typescript ? 'a.ts' : 'a.js', code, ts.ScriptTarget.Latest, true);
  const K = ts.SyntaxKind;
  let mark = 0;
  while (code.includes('__kc' + (mark || '')) || code.includes('__kf' + (mark || ''))) mark++;
  const rec = '__kc' + (mark || '');
  const frame = '__kf' + (mark || '');

  interface Scope {
    names: string[];
    /** 0 for the program itself, then one more for every function around the code. */
    depth: number;
    parent?: Scope;
    /** A function that is not an arrow, so `this` of the code around it is out of reach. */
    ownThis?: boolean;
  }

  const inserts: { at: number; text: string }[] = [];
  const insert = (at: number, text: string) => {
    inserts.push({ at, text });
  };
  const start = (node: TS.Node) => node.getStart(file);
  const lineOf = (node: TS.Node) => file.getLineAndCharacterOfPosition(start(node)).line + 1;
  const isDeclared = (node: TS.Node) =>
    ts.canHaveModifiers(node) && !!ts.getModifiers(node)?.some((modifier) => modifier.kind === K.DeclareKeyword);

  function bindings(name: TS.BindingName, into: string[]) {
    if (ts.isIdentifier(name)) into.push(name.text);
    else for (const element of name.elements) if (ts.isBindingElement(element)) bindings(element.name, into);
  }

  /** Names a list of statements declares for itself: let, const, classes, enums and functions. */
  function blockNames(statements: readonly TS.Statement[], into: string[]) {
    for (const node of statements) {
      if (isDeclared(node)) continue;
      if (ts.isVariableStatement(node)) {
        if (node.declarationList.flags & ts.NodeFlags.BlockScoped)
          for (const item of node.declarationList.declarations) bindings(item.name, into);
      } else if ((ts.isFunctionDeclaration(node) && node.body) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) {
        if (node.name) into.push(node.name.text);
      }
    }
  }

  /** Every `var` below a node, without looking into other functions. */
  function varNames(node: TS.Node, into: string[]) {
    ts.forEachChild(node, (child) => {
      if (ts.isFunctionLike(child) || ts.isClassLike(child) || isDeclared(child)) return;
      if (ts.isVariableDeclarationList(child) && !(child.flags & ts.NodeFlags.BlockScoped))
        for (const item of child.declarations) bindings(item.name, into);
      varNames(child, into);
    });
  }

  const inner = (parent: Scope, names: string[]): Scope => ({ names, depth: parent.depth, parent });

  /** The three groups of readers: own function, functions around it, program. */
  function readers(scope: Scope): string {
    const groups: string[][] = [[], [], []];
    const seen: string[] = ['__proto__', 'arguments'];
    for (let at: Scope | undefined = scope; at; at = at.parent) {
      const group = at.depth === 0 ? 2 : at.depth === scope.depth ? 0 : 1;
      for (const name of at.names) {
        if (seen.includes(name) || groups[group].length >= MAX_NAMES) continue;
        seen.push(name);
        groups[group].push(name);
      }
      if (at.ownThis) seen.push('this');
    }
    return groups.map((names) => '{' + names.map((name) => name + ':()=>' + name).join(',') + '}').join(',');
  }
  const hook = (scope: Scope, line: number) => `${rec}.s(${frame},${line},${readers(scope)})`;

  /** Runs the hook just before an expression is worked out, wherever that expression stands. */
  function hookedExpression(node: TS.Expression, scope: Scope, line = lineOf(node)) {
    insert(start(node), `(${hook(scope, line)},(`);
    walk(node, scope);
    insert(node.getEnd(), '))');
  }

  function isStop(node: TS.Statement): boolean {
    if (isDeclared(node)) return false;
    if (ts.isLabeledStatement(node)) return isStop(node.statement);
    if (ts.isVariableStatement(node)) return node.declarationList.declarations.some((item) => item.initializer);
    return ![
      K.FunctionDeclaration, K.InterfaceDeclaration, K.TypeAliasDeclaration, K.EmptyStatement, K.Block, K.TryStatement,
      K.DoStatement, K.WhileStatement, K.ImportDeclaration, K.ExportDeclaration, K.ModuleDeclaration,
    ].includes(node.kind);
  }

  function statements(list: readonly TS.Statement[], scope: Scope) {
    for (const node of list) {
      if (isStop(node)) insert(start(node), `;${hook(scope, lineOf(node))};`);
      walk(node, scope);
    }
  }

  /** The body of if, else and loops. A single statement gets braces, so the hook belongs to it. */
  function body(node: TS.Statement, scope: Scope) {
    if (ts.isBlock(node) || !isStop(node)) return walk(node, scope);
    insert(start(node), `{${hook(scope, lineOf(node))};`);
    walk(node, scope);
    insert(node.getEnd(), '}');
  }

  function functionName(node: TS.SignatureDeclaration): string {
    const className = (member: TS.Node) => (ts.isClassLike(member.parent) && member.parent.name ? member.parent.name.text + '.' : '');
    if (ts.isConstructorDeclaration(node)) return (className(node) || 'class.') + 'constructor';
    const own = node.name;
    if (own) return className(node) + own.getText(file).slice(0, 60);
    const holder = node.parent;
    if (ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)) return holder.name.text;
    if (ts.isPropertyAssignment(holder) || ts.isPropertyDeclaration(holder)) return className(holder) + holder.name.getText(file).slice(0, 60);
    return '(anonymous)';
  }

  function functionLike(node: TS.FunctionLikeDeclaration, outer: Scope) {
    const names: string[] = [];
    for (const parameter of node.parameters) {
      bindings(parameter.name, names);
      if (parameter.initializer) walk(parameter.initializer, outer);
      if (!ts.isIdentifier(parameter.name)) walk(parameter.name, outer);
    }
    const block = node.body;
    if (!block) return;
    const enter = `const ${frame}=${rec}.f(${JSON.stringify(functionName(node))},${lineOf(node)});try{`;
    const leave = `}finally{${rec}.x(${frame})}`;
    if (!ts.isBlock(block)) {
      const scope: Scope = { names, depth: outer.depth + 1, parent: outer };
      insert(start(block), `{${enter}${hook(scope, lineOf(block))};return ${rec}.r(${frame},(`);
      walk(block, scope);
      insert(block.getEnd(), `))${leave}}`);
      return;
    }
    varNames(block, names);
    blockNames(block.statements, names);
    const isMember = !ts.isFunctionDeclaration(node) && !ts.isFunctionExpression(node) && !ts.isArrowFunction(node);
    const known = names.filter((name) => name !== 'this');
    const scope: Scope = { names: isMember ? ['this', ...known] : known, depth: outer.depth + 1, parent: outer, ownThis: !ts.isArrowFunction(node) };
    const directives = block.statements.findIndex((item) => !ts.isExpressionStatement(item) || !ts.isStringLiteral(item.expression));
    const rest = directives < 0 ? [] : block.statements.slice(directives);
    if (!rest.length) return;
    insert(directives ? block.statements[directives - 1].getEnd() : start(block) + 1, (directives ? ';' : '') + enter);
    statements(rest, scope);
    insert(block.getEnd() - 1, `;${rec}.d(${frame})${leave}`);
  }

  function walk(node: TS.Node, scope: Scope): void {
    if (ts.isFunctionLike(node)) {
      if ('body' in node) functionLike(node as TS.FunctionLikeDeclaration, scope);
      return;
    }
    if (ts.isTypeNode(node) || ts.isModuleDeclaration(node) || isDeclared(node)) return;
    if (ts.isBlock(node)) {
      const names: string[] = [];
      blockNames(node.statements, names);
      return statements(node.statements, inner(scope, names));
    }
    if (ts.isIfStatement(node)) {
      walk(node.expression, scope);
      body(node.thenStatement, scope);
      if (node.elseStatement) elseBranch(node.elseStatement, scope);
      return;
    }
    if (ts.isWhileStatement(node)) {
      hookedExpression(node.expression, scope, lineOf(node));
      return body(node.statement, scope);
    }
    if (ts.isDoStatement(node)) {
      body(node.statement, scope);
      return hookedExpression(node.expression, scope);
    }
    if (ts.isForStatement(node)) {
      const names: string[] = [];
      if (node.initializer && ts.isVariableDeclarationList(node.initializer) && node.initializer.flags & ts.NodeFlags.BlockScoped)
        for (const item of node.initializer.declarations) bindings(item.name, names);
      const loop = inner(scope, names);
      if (node.initializer) walk(node.initializer, loop);
      if (node.condition) walk(node.condition, loop);
      if (node.incrementor) hookedExpression(node.incrementor, loop, lineOf(node));
      else {
        const close = node.getChildren(file).find((child) => child.kind === K.CloseParenToken);
        if (close) insert(start(close), hook(loop, lineOf(node)));
      }
      return body(node.statement, loop);
    }
    if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
      const names: string[] = [];
      if (ts.isVariableDeclarationList(node.initializer) && node.initializer.flags & ts.NodeFlags.BlockScoped)
        for (const item of node.initializer.declarations) bindings(item.name, names);
      walk(node.initializer, scope);
      if (ts.isForOfStatement(node) && !node.awaitModifier) {
        insert(start(node.expression), `${rec}.i(()=>${hook(scope, lineOf(node))},${JSON.stringify(node.expression.getText(file).slice(0, 80))},(`);
        walk(node.expression, scope);
        insert(node.expression.getEnd(), '))');
      } else walk(node.expression, scope);
      return body(node.statement, inner(scope, names));
    }
    if (ts.isSwitchStatement(node)) {
      walk(node.expression, scope);
      const names: string[] = [];
      for (const clause of node.caseBlock.clauses) blockNames(clause.statements, names);
      const cases = inner(scope, names);
      for (const clause of node.caseBlock.clauses) {
        if (ts.isCaseClause(clause)) walk(clause.expression, cases);
        statements(clause.statements, cases);
      }
      return;
    }
    if (ts.isCatchClause(node)) {
      const names: string[] = [];
      if (node.variableDeclaration) bindings(node.variableDeclaration.name, names);
      return walk(node.block, inner(scope, names));
    }
    if (ts.isReturnStatement(node)) {
      if (!node.expression) {
        insert(start(node) + 'return'.length, ` ${rec}.d(${frame})`);
        return;
      }
      insert(start(node.expression), `${rec}.r(${frame},(`);
      walk(node.expression, scope);
      insert(node.expression.getEnd(), '))');
      return;
    }
    if ((ts.isAwaitExpression(node) || (ts.isYieldExpression(node) && !node.asteriskToken)) && node.expression && scope.depth) {
      // The caller goes on while this call waits.
      insert(start(node.expression), `${rec}.w(${frame},(`);
      walk(node.expression, scope);
      insert(node.expression.getEnd(), '))');
      return;
    }
    if (ts.isClassStaticBlockDeclaration(node)) return;
    ts.forEachChild(node, (child) => walk(child, scope));
  }

  function elseBranch(node: TS.Statement, scope: Scope) {
    if (!ts.isIfStatement(node)) return body(node, scope);
    // "else if" has no room for a statement, so the hook goes into its condition.
    hookedExpression(node.expression, scope);
    body(node.thenStatement, scope);
    if (node.elseStatement) elseBranch(node.elseStatement, scope);
  }

  const names: string[] = [];
  varNames(file, names);
  blockNames(file.statements, names);
  const program: Scope = { names, depth: 0 };
  const list = file.statements;
  if (list.length) {
    insert(start(list[0]), `;const ${rec}=globalThis.__kc_recorder,${frame}=${rec}.m;`);
    statements(list, program);
    insert(list[list.length - 1].getEnd(), `;${rec}.e(${readers(program)});`);
  }

  // Array.sort is stable, so texts at one place keep the order in which they were added.
  inserts.sort((a, b) => a.at - b.at);
  const starts = file.getLineStarts();
  const byLine: Record<number, { column: number; length: number }[]> = {};
  let result = '';
  let from = 0;
  for (const { at, text } of inserts) {
    result += code.slice(from, at) + text;
    from = at;
    const line = file.getLineAndCharacterOfPosition(at).line;
    (byLine[line] || (byLine[line] = [])).push({ column: at - starts[line], length: text.length });
  }
  return {
    code: result + code.slice(from),
    back(line, column) {
      let shift = 0;
      for (const item of byLine[line - 1] || []) {
        const begin = item.column + shift;
        if (column - 1 < begin) break;
        if (column - 1 < begin + item.length) return [line, item.column + 1];
        shift += item.length;
      }
      return [line, column - shift];
    },
  };
}
