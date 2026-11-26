#!/usr/bin/env node
/**
 * Fails (exit 1) if an environment variable read in src/ is missing from .env.example.
 *
 * Detected reads (non-spec files only):
 *   - configService.get / getOrThrow ('X')   (also this.config.get<T>(\n 'X'), any ConfigService variable)
 *   - process.env.X / process.env['X']
 *   - env.X  (a NodeJS.ProcessEnv parameter, e.g. resolveCorsOrigins(env))
 *   - const { X, Y: alias } = process.env  (destructuring)
 *   - process.env[`X`]  (literal template key)
 *   - `// env-example: X, Y` marker comments, for variables read through a non-literal key
 *     (for example a variable name held in a const); the listed names must be documented too.
 * A variable counts as documented when .env.example has `X=` or a commented `# X=`.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const examplePath = path.join(root, '.env.example');

function listSourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    return /\.ts$/.test(entry.name) && !/\.(spec|e2e-spec)\.ts$/.test(entry.name) ? [full] : [];
  });
}

const PATTERNS = [
  /\.(?:get|getOrThrow)\s*(?:<[^>()]*>)?\s*\(\s*['"]([A-Z][A-Z0-9_]*)['"]/g,
  /process\.env\.([A-Z][A-Z0-9_]*)/g,
  /process\.env\[\s*['"`]([A-Z][A-Z0-9_]*)['"`]\s*\]/g,
  /\benv\.([A-Z][A-Z0-9_]*)\b/g,
];

const used = new Map();
function record(name, file) {
  const files = used.get(name) ?? new Set();
  files.add(path.relative(root, file).split(path.sep).join('/'));
  used.set(name, files);
}

for (const file of listSourceFiles(srcDir)) {
  const text = fs.readFileSync(file, 'utf8');
  for (const pattern of PATTERNS) {
    for (const match of text.matchAll(pattern)) record(match[1], file);
  }
  for (const match of text.matchAll(/const\s*\{([^}]*)\}\s*=\s*process\.env\b/g)) {
    for (const part of match[1].split(',')) {
      const name = part.split(':')[0].split('=')[0].trim();
      if (/^[A-Z][A-Z0-9_]*$/.test(name)) record(name, file);
    }
  }
  for (const match of text.matchAll(/\/\/\s*env-example:\s*([A-Z0-9_,\s]+)/g)) {
    for (const name of match[1].split(',')) {
      if (/^[A-Z][A-Z0-9_]*$/.test(name.trim())) record(name.trim(), file);
    }
  }
}

const documented = new Set(
  [...fs.readFileSync(examplePath, 'utf8').matchAll(/^\s*#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]),
);

const missing = [...used.keys()].filter((name) => !documented.has(name)).sort();
if (missing.length > 0) {
  console.error('Env vars read in src/ but missing from .env.example:');
  for (const name of missing) console.error(`  ${name}  (${[...used.get(name)].join(', ')})`);
  process.exit(1);
}
console.log(`check-env-example: ${used.size} env vars read in src/, all documented in .env.example.`);
