/**
 * Static design-token guard: screens built on the design system must take colours, type
 * sizes and spacing from the theme, never from literals.
 *
 * Scanned: every .ts/.tsx under src/features/** (except __tests__) and every other file in
 * src whose FIRST line is the marker `// design: tokens-only` (screens being migrated opt in).
 *
 * Flagged:
 * - a colour literal in a string: #rgb, #rgba, #rrggbb, #rrggbbaa, or rgb()/rgba()/hsl()/hsla()
 * - a numeric literal as fontSize or lineHeight (use `type.<role>` from useTheme or <Text variant>)
 *
 * Comments are ignored (the scan reads the syntax tree, not raw text).
 * Built like a11y.test.ts; the rule itself is unit-tested on fixture strings below.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as typeof import('fs');
const path = require('path') as typeof import('path');
import type * as ts from 'typescript';
const tsl = require('typescript') as typeof import('typescript');

const SRC = path.resolve(__dirname, '..');
const FEATURES = path.join(SRC, 'features');
const MARKER = '// design: tokens-only';
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTIONAL_COLOR = /\b(?:rgb|rgba|hsl|hsla)\s*\(/i;
/** A hex colour anywhere in a template's static text (`border: 1px solid #fff`). */
const EMBEDDED_HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i;
/** `fontSize: 14` written inside a string or template. */
const EMBEDDED_TYPE_SIZE = /\b(?:fontSize|lineHeight)\s*:\s*-?\d/;
const TYPE_SIZE_PROPS =new Set(['fontSize', 'lineHeight']);

interface Violation {
  line: number;
  problem: string;
}

/** Rule: the token violations in one source text. */
function findTokenViolations(text: string, fileName = 'file.tsx'): Violation[] {
  const kind = fileName.endsWith('.tsx') ? tsl.ScriptKind.TSX : tsl.ScriptKind.TS;
  const sf = tsl.createSourceFile(fileName, text, tsl.ScriptTarget.Latest, true, kind);
  const out: Violation[] = [];
  const at = (node: ts.Node, problem: string): void => {
    out.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, problem });
  };

  const isNumeric = (node: ts.Expression): boolean =>
    tsl.isNumericLiteral(node) ||
    (tsl.isPrefixUnaryExpression(node) && tsl.isNumericLiteral(node.operand));

  const visit = (node: ts.Node): void => {
    if (tsl.isStringLiteral(node)) {
      // A plain string is a colour only as a whole ("#fff"): "see #123" is copy, not a style.
      const value = node.text.trim();
      if (HEX_COLOR.test(value) || FUNCTIONAL_COLOR.test(value)) {
        at(node, `colour literal "${value}": use a colour role from useTheme()`);
      }
      if (EMBEDDED_TYPE_SIZE.test(value)) at(node, 'type size inside a string: use a type role');
    }
    // A template is built to be a style string, so its static parts are searched as a whole.
    if (tsl.isNoSubstitutionTemplateLiteral(node) || tsl.isTemplateExpression(node)) {
      const parts = tsl.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
        : [node.text];
      const text = parts.join(' ');
      const colour = EMBEDDED_HEX.exec(text)?.[0] ?? FUNCTIONAL_COLOR.exec(text)?.[0];
      if (colour) {
        at(node, `colour literal "${colour}" in a template: use a colour role from useTheme()`);
      }
      if (EMBEDDED_TYPE_SIZE.test(text)) at(node, 'type size inside a template: use a type role');
    }
    if (
      tsl.isPropertyAssignment(node) &&
      (tsl.isIdentifier(node.name) || tsl.isStringLiteral(node.name)) &&
      TYPE_SIZE_PROPS.has(node.name.text) &&
      isNumeric(node.initializer)
    ) {
      at(node, `${node.name.text} literal: use a type role (useTheme().type or <Text variant>)`);
    }
    // JSX attribute form: <Foo fontSize={14} />
    if (
      tsl.isJsxAttribute(node) &&
      TYPE_SIZE_PROPS.has(node.name.getText(sf)) &&
      node.initializer &&
      tsl.isJsxExpression(node.initializer) &&
      node.initializer.expression &&
      isNumeric(node.initializer.expression)
    ) {
      at(node, `${node.name.getText(sf)} literal: use a type role`);
    }
    tsl.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** True when the text opts into the guard through the first-line marker. */
function hasTokensMarker(text: string): boolean {
  return (text.split(/\r?\n/, 1)[0] ?? '').trim() === MARKER;
}

function listSource(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : listSource(p);
    return /\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name) ? [p] : [];
  });
}

/** Files under guard: all of features/** plus any file carrying the marker. */
function guardedFiles(): string[] {
  const features = new Set(listSource(FEATURES));
  const marked = listSource(SRC).filter(
    (f) => !features.has(f) && hasTokensMarker(fs.readFileSync(f, 'utf8'))
  );
  return [...features, ...marked];
}

describe('design token guard: rule', () => {
  it('flags a numeric fontSize and lineHeight', () => {
    const found = findTokenViolations('const s = { fontSize: 14, lineHeight: 20 };');
    expect(found.map((v) => v.problem)).toEqual([
      expect.stringContaining('fontSize literal'),
      expect.stringContaining('lineHeight literal'),
    ]);
  });

  it('flags fontSize as a quoted key and as a JSX attribute', () => {
    expect(findTokenViolations("const s = { 'fontSize': 12 };")).toHaveLength(1);
    expect(findTokenViolations('const x = <Foo fontSize={12} />;')).toHaveLength(1);
  });

  it.each(['#fff', '#FFFFFF', '#ffffff80', '#abcd'])('flags the hex colour %s', (hex) => {
    expect(findTokenViolations(`const c = { color: '${hex}' };`)).toHaveLength(1);
  });

  it.each(['rgba(0, 0, 0, 0.5)', 'rgb(1,2,3)', 'hsl(10 20% 30%)'])('flags %s', (value) => {
    expect(findTokenViolations(`const c = { backgroundColor: "${value}" };`)).toHaveLength(1);
  });

  it.each([
    'const a = `#ff0000`;',
    'const a = `border: 1px solid #FFF`;',
    'const a = `color: ${c}; background: #FF00FF80`;',
    'const a = `rgba(0, 0, 0, ${alpha})`;',
    'const a = `rgb(${r}, 0, 0)`;',
    'const a = `fontSize: 14`;',
    'const a = `font: ${x}; lineHeight: 20`;',
  ])('flags a template literal: %s', (code) => {
    expect(findTokenViolations(code)).toHaveLength(1);
  });

  it('flags a type size written inside a plain string', () => {
    expect(findTokenViolations("const a = 'fontSize: 14';")).toHaveLength(1);
  });

  it('accepts templates without colour or type-size literals', () => {
    const ok = 'const a = `Hello ${name}`; const b = `item ${id} of ${n}`; const c = `${x}px`;';
    expect(findTokenViolations(ok)).toEqual([]);
  });

  it('reports the line of the violation', () => {
    expect(findTokenViolations('const a = 1;\nconst b = { fontSize: 14 };')[0]?.line).toBe(2);
  });

  it('accepts values that come from the theme', () => {
    const ok = `
      const { colors, type } = useTheme();
      const s = { fontSize: type.body.fontSize, color: colors.text, lineHeight: type.body.lineHeight };
      const id = 'item-#1';
      const url = 'https://example.com/#section';
    `;
    expect(findTokenViolations(ok)).toEqual([]);
  });

  it('ignores colour-looking text in comments and non-colour strings', () => {
    const ok = `
      // fontSize: 14 and color '#fff' would be flagged in code
      /* rgba(0,0,0,.5) */
      const label = 'Call 555 #1';
    `;
    expect(findTokenViolations(ok)).toEqual([]);
  });

  it('detects the first-line opt-in marker', () => {
    expect(hasTokensMarker('// design: tokens-only\nexport const a = 1;')).toBe(true);
    expect(hasTokensMarker('// design: tokens-only\r\nexport const a = 1;')).toBe(true);
    expect(hasTokensMarker('export const a = 1;\n// design: tokens-only')).toBe(false);
    expect(hasTokensMarker('')).toBe(false);
  });
});

describe('design token guard: source tree', () => {
  const files = guardedFiles();

  it('scans the new design-system screen folders', () => {
    // features/ gains files in later parts; the guard must at least resolve its roots.
    expect(Array.isArray(files)).toBe(true);
    expect(path.relative(SRC, FEATURES)).toBe('features');
  });

  it('has no colour or type-size literals in guarded files', () => {
    const report = files.flatMap((file) =>
      findTokenViolations(fs.readFileSync(file, 'utf8'), file).map(
        (v) => `${path.relative(SRC, file).replace(/\\/g, '/')}:${v.line} ${v.problem}`
      )
    );
    expect(report).toEqual([]);
  });
});
