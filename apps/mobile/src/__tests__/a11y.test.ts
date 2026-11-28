/**
 * Static accessibility guard: every interactive element rendered in
 * apps/mobile/src must declare an accessibilityRole and a label
 * (Touchables with text children are labelled by that text).
 * Opt out with a `// a11y-ignore: <reason>` comment on the line above or the
 * same line as the opening tag.
 *
 * Rules:
 * - Touchable*, Pressable, Switch need accessibilityRole; a {...spread} does not
 *   satisfy the role check (use an explicit role or an a11y-ignore comment).
 * - Every Touchable/Pressable/Switch/TextInput needs a label, except Touchables
 *   with a direct visible <Text> descendant (not inside another interactive element).
 * - TextInput needs only a label (native text-field role must not be overridden).
 * - Custom button components: every file is scanned, so the Touchable/Pressable
 *   inside a component is checked where it is rendered. Usages of components named
 *   <...Button> must also carry an accessibilityLabel or a visible <Text> child.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as typeof import('fs');
const path = require('path') as typeof import('path');
import type * as ts from 'typescript';
const tsl = require('typescript') as typeof import('typescript');

const SRC = path.resolve(__dirname, '..');
const INTERACTIVE = new Set([
  'TouchableOpacity',
  'TouchableHighlight',
  'TouchableWithoutFeedback',
  'TouchableNativeFeedback',
  'Pressable',
  'PressableScale',
  'Switch',
  'TextInput',
]);

function listTsx(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : listTsx(p);
    return e.name.endsWith('.tsx') ? [p] : [];
  });
}

interface Finding {
  file: string;
  line: number;
  tag: string;
  problem: string;
}

/** True when the subtree renders a <Text> (visible text serves as the label). */
function containsText(nodes: ReadonlyArray<ts.Node>): boolean {
  return nodes.some((n) => {
    if (tsl.isJsxElement(n)) {
      const name = n.openingElement.tagName.getText();
      if (/^(Animated\.)?Text$/.test(name)) return true;
      // A nested interactive element is its own control; its text is not ours.
      if (INTERACTIVE.has(name)) return false;
    }
    let found = false;
    tsl.forEachChild(n, (c) => {
      if (!found && containsText([c])) found = true;
    });
    return found;
  });
}

function scan(file: string): Finding[] {
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  const sf = tsl.createSourceFile(file, text, tsl.ScriptTarget.Latest, true, tsl.ScriptKind.TSX);
  const out: Finding[] = [];
  const rel = path.relative(SRC, file).replace(/\\/g, '/');

  const check = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement): void => {
    const tag = node.tagName.getText(sf);
    const isCustomButton = /^[A-Z]\w*Button$/.test(tag);
    if (!INTERACTIVE.has(tag) && !isCustomButton) return;
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    const marker = /a11y-ignore:\s*\S+/;
    if (marker.test(lines[line] ?? '') || marker.test(lines[line - 1] ?? '')) return;

    const attrs = new Set<string>();
    let spread = false;
    node.attributes.properties.forEach((p) => {
      if (tsl.isJsxAttribute(p)) attrs.add(p.name.getText(sf));
      else spread = true;
    });

    // TextInput already reports a native text-field role; overriding it with
    // accessibilityRole would hide it from screen readers, so only a label is required.
    // Custom buttons carry their role internally. A spread never satisfies the role check.
    const hasRole =
      tag === 'TextInput' ||
      isCustomButton ||
      attrs.has('accessibilityRole') ||
      attrs.has('role');
    const hasTextChild =
      tsl.isJsxOpeningElement(node) &&
      tag !== 'TextInput' &&
      containsText((node.parent as ts.JsxElement).children);
    const hasLabel =
      attrs.has('accessibilityLabel') ||
      attrs.has('aria-label') ||
      attrs.has('accessibilityLabelledBy') ||
      hasTextChild;
    if (!hasRole) out.push({ file: rel, line: line + 1, tag, problem: 'missing accessibilityRole' });
    if (!hasLabel && !spread) out.push({ file: rel, line: line + 1, tag, problem: 'missing accessibilityLabel' });
  };

  const visit = (node: ts.Node): void => {
    if (tsl.isJsxOpeningElement(node) || tsl.isJsxSelfClosingElement(node)) check(node);
    tsl.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe('mobile accessibility (static scan)', () => {
  const files = listTsx(SRC);

  it('finds source files to scan', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('every Touchable/Pressable/Switch/TextInput has a role and a label', () => {
    const report = files.flatMap(scan).map((f) => `${f.file}:${f.line} <${f.tag}> ${f.problem}`);
    expect(report).toEqual([]);
  });
});
