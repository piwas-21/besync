#!/usr/bin/env node
/**
 * BeSync colour token audit. No dependencies, no network.
 *
 *   node audit.mjs            audit themes.json (final set) + baselines; exit 1 if any final gate fails
 *   node audit.mjs --build    regenerate themes.json `themes` from `source`, then audit
 *   node audit.mjs --report   also rewrite the generated block of report.md
 *   node audit.mjs --verbose  print every failing baseline record too
 *
 * Gates (final set only decide the exit code): completeness, WCAG text 4.5:1, WCAG non-text 3:1,
 * APCA Lc >= 75 for body text, soft-contrast band, CVD Delta E OK, chroma budget, neutral temperature,
 * ground band + dark elevation, dark-mode shift, no vibration on dark, red reserved for danger, sRGB gamut,
 * photo scrim, theme parity, source consistency, app role coverage, ramp monotonicity.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAll } from './lib/build.mjs';
import { BASELINES } from './lib/baselines.mjs';
import { runSuite } from './lib/suite.mjs';
import { renderReportBlock } from './lib/render.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const themesPath = join(here, 'themes.json');
const reportPath = join(here, 'report.md');
const colorsTsPath = join(here, '..', '..', '..', 'apps', 'mobile', 'src', 'design', 'tokens', 'colors.ts');
const args = new Set(process.argv.slice(2));

function loadDoc() {
  try {
    return JSON.parse(readFileSync(themesPath, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${themesPath}: ${error.message}`);
  }
}

function build(doc) {
  const next = { ...doc, themes: buildAll(doc.source) };
  writeFileSync(themesPath, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function summarise(records) {
  const byGate = new Map();
  for (const r of records) {
    const g = byGate.get(r.gate) ?? { checks: 0, fails: 0, advisory: 0 };
    byGate.set(r.gate, {
      checks: g.checks + 1,
      fails: g.fails + (!r.pass && !r.advisory ? 1 : 0),
      advisory: g.advisory + (!r.pass && r.advisory ? 1 : 0),
    });
  }
  return byGate;
}

function printSummary(title, records, verbose) {
  const fails = records.filter((r) => !r.pass && !r.advisory);
  console.log(`\n== ${title}: ${records.length} checks, ${fails.length} gate failures`);
  for (const [gate, s] of summarise(records)) {
    console.log(`  ${gate.padEnd(16)} ${String(s.checks).padStart(4)} checks  ${String(s.fails).padStart(3)} fail  ${String(s.advisory).padStart(3)} advisory`);
  }
  if (verbose) {
    for (const r of fails) {
      const v = typeof r.value === 'number' ? r.value.toFixed(3) : r.value;
      console.log(`  FAIL [${r.palette}/${r.mode}] ${r.gate}: ${r.subject} = ${v} (need ${r.need})`);
    }
  }
  return fails.length;
}

function main() {
  let doc = loadDoc();
  if (args.has('--build')) doc = build(doc);
  const result = runSuite(doc, { colorsTsPath, baselines: BASELINES });
  const finalFails = printSummary('FINAL SET (gates)', result.finalRecords, true);
  printSummary('BASELINES (informational)', result.baselineRecords, args.has('--verbose'));
  const exitCode = finalFails > 0 ? 1 : 0;
  if (args.has('--report')) {
    const report = readFileSync(reportPath, 'utf8');
    const block = renderReportBlock(doc, result, exitCode);
    const re = /<!-- BEGIN GENERATED -->[\s\S]*<!-- END GENERATED -->/;
    if (!re.test(report)) throw new Error('report.md has no GENERATED markers');
    writeFileSync(reportPath, report.replace(re, `<!-- BEGIN GENERATED -->\n${block}\n<!-- END GENERATED -->`));
    console.log('\nreport.md generated block updated');
  }
  console.log(`\nexit code: ${exitCode}`);
  process.exitCode = exitCode;
}

try {
  main();
} catch (error) {
  console.error(`audit failed to run: ${error.message}`);
  process.exitCode = 2;
}
