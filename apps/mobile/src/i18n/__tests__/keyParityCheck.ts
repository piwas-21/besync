/**
 * Pure checks for the TS-aware i18n parity test (T-200). Everything reads TypeScript sources
 * through the compiler API (no regex over source lines) and returns human-readable failures that
 * name the file and the key; an empty list means the rule holds.
 */
import * as ts from 'typescript';

const parse = (fileName: string, source: string): ts.SourceFile =>
  ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const unwrap = (node: ts.Expression): ts.Expression => {
  let current = node;
  while (ts.isAsExpression(current) || ts.isSatisfiesExpression(current) || ts.isParenthesizedExpression(current)) {
    current = current.expression;
  }
  return current;
};

/**
 * The object literals assigned by the file's top-level variable declarations (through `as`,
 * `satisfies` and parentheses), in source order; with `name`, only those of the variable so named.
 */
const declaredObjectLiterals = (file: ts.SourceFile, name?: string): ts.ObjectLiteralExpression[] =>
  file.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => statement.declarationList.declarations)
    .filter((declaration) => name === undefined || (ts.isIdentifier(declaration.name) && declaration.name.text === name))
    .flatMap((declaration) => (declaration.initializer ? [unwrap(declaration.initializer)] : []))
    .filter(ts.isObjectLiteralExpression);

/** The key of a property written as a string literal or an identifier; none for computed or spread entries. */
const propertyKeys = (property: ts.ObjectLiteralElementLike): string[] => {
  const { name } = property;
  return name && (ts.isStringLiteralLike(name) || ts.isIdentifier(name)) ? [name.text] : [];
};

/** The keys of the object literal a namespace file exports (string-literal or identifier names). */
export function namespaceKeys(fileName: string, source: string): string[] {
  return declaredObjectLiterals(parse(fileName, source)).flatMap((literal) => literal.properties.flatMap(propertyKeys));
}

/** Rule 1: a key defined in two namespaces of one language (the dictionary spread keeps the last). */
export function findDuplicateKeys(language: string, namespaces: Record<string, string[]>): string[] {
  const owners = new Map<string, string[]>();
  for (const [file, keys] of Object.entries(namespaces)) {
    for (const key of new Set(keys)) owners.set(key, [...(owners.get(key) ?? []), file]);
  }
  return [...owners.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([key, files]) => `[${language}] key "${key}" is defined in more than one namespace: ${files.join(', ')}`);
}

/** Rule 2a: every EN namespace file has an NL twin and the reverse (names without extension). */
export function findMissingTwins(enNames: string[], nlNames: string[]): string[] {
  const en = new Set(enNames);
  const nl = new Set(nlNames);
  return [
    ...enNames.filter((name) => !nl.has(name)).map((name) => `en/${name}.ts has no nl/${name}.ts twin`),
    ...nlNames.filter((name) => !en.has(name)).map((name) => `nl/${name}.ts has no en/${name}.ts twin`),
  ];
}

/** The namespace names (`./en/<name>`) whose imported binding is spread into `const <exportName> = {...}`. */
export function spreadNamespaces(source: string, language: 'en' | 'nl'): string[] {
  const file = parse('dictionary.ts', source);
  const bindingToName = new Map(file.statements.flatMap((statement) => namespaceBindings(statement, language)));
  return declaredObjectLiterals(file, language)
    .flatMap((literal) => literal.properties.filter(ts.isSpreadAssignment))
    .flatMap((property) => {
      const name = ts.isIdentifier(property.expression) ? bindingToName.get(property.expression.text) : undefined;
      return name ? [name] : [];
    });
}

/** `import { a, b } from './<language>/<name>'` gives `[a, name]` and `[b, name]`; any other statement nothing. */
function namespaceBindings(statement: ts.Statement, language: 'en' | 'nl'): [string, string][] {
  if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return [];
  const segments = statement.moduleSpecifier.text.split('/');
  if (segments.length !== 3 || segments[1] !== language) return [];
  const bindings = statement.importClause?.namedBindings;
  if (!bindings || !ts.isNamedImports(bindings)) return [];
  return bindings.elements.map((element) => [element.name.text, segments[2]]);
}

/** Rule 2b: every namespace file is spread into the dictionary of its language. */
export function findUnspreadNamespaces(dictionarySource: string, names: { en: string[]; nl: string[] }): string[] {
  const failures: string[] = [];
  for (const language of ['en', 'nl'] as const) {
    const spread = new Set(spreadNamespaces(dictionarySource, language));
    for (const name of names[language]) {
      if (!spread.has(name)) failures.push(`dictionary.ts does not spread ${language}/${name}.ts into ${language}`);
    }
  }
  return failures;
}

export interface DynamicKey {
  file: string;
  line: number;
  head: string;
}

const isTranslationKeyType = (type: ts.TypeNode): boolean =>
  ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === 'TranslationKey';

/**
 * Template literals with a substitution used as a key: `` `a.${x}` as TranslationKey `` or the
 * first argument of `t(...)` / `tp(...)`. `head` is the static text before the first `${`.
 */
export function findDynamicKeys(fileName: string, source: string): DynamicKey[] {
  const file = parse(fileName, source);
  const found: DynamicKey[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isTemplateExpression(node)) {
      let parent: ts.Node = node.parent;
      while (ts.isParenthesizedExpression(parent)) parent = parent.parent;
      const castToKey = ts.isAsExpression(parent) && isTranslationKeyType(parent.type);
      const keyArgument =
        ts.isCallExpression(parent) &&
        ts.isIdentifier(parent.expression) &&
        (parent.expression.text === 't' || parent.expression.text === 'tp') &&
        parent.arguments[0] === node;
      if (castToKey || keyArgument) {
        const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
        found.push({ file: fileName, line, head: node.head.text });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/**
 * Rule 3: the static head must be the prefix of at least one EN key and one NL key. A template
 * that starts with a substitution has no head to check and is skipped.
 */
export function findUnmatchedDynamicKeys(dynamicKeys: DynamicKey[], enKeys: string[], nlKeys: string[]): string[] {
  const failures: string[] = [];
  for (const { file, line, head } of dynamicKeys) {
    if (head.length === 0) continue;
    if (!enKeys.some((key) => key.startsWith(head))) failures.push(`${file}:${line} dynamic key "${head}\${...}" matches no EN key`);
    if (!nlKeys.some((key) => key.startsWith(head))) failures.push(`${file}:${line} dynamic key "${head}\${...}" matches no NL key`);
  }
  return failures;
}
