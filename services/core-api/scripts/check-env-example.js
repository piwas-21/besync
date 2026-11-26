#!/usr/bin/env node
/**
 * Fails (exit 1) if an environment variable read in src/ is missing from .env.example.
 *
 * Detected reads (non-spec files only):
 *   - configService.get / getOrThrow ('X')   (also this.config.get<T>(\n 'X'), any ConfigService variable)
 *   - process.env.X / process.env['X']
 *   - env.X  (a NodeJS.ProcessEnv parameter, e.g. resolveCorsOrigins(env))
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
  /process\.env\[\s*['"]([A-Z][A-Z0-9_]*)['"]\s*\]/g,
  /\benv\.([A-Z][A-Z0-9_]*)\b/g,
];

const used = new Map();
for (const file of listSourceFiles(srcDir)) {
  const text = fs.readFileSync(file, 'utf8');
  for (const pattern of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const files = used.get(match[1]) ?? new Set();
      files.add(path.relative(root, file).split(path.sep).join('/'));
      used.set(match[1], files);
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
