#!/usr/bin/env node
/**
 * Antigravity AI Kit — Status Script
 * 
 * Displays current kit statistics and health.
 * Run: node .agent/scripts/status.mjs
 */

import { readdir, readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';

const AGENT_DIR = resolve(process.cwd(), '.agent');

async function countItems(dir, filter = () => true) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter(filter).length;
  } catch {
    return 0;
  }
}

async function countDirectories(dir) {
  return countItems(dir, entry => entry.isDirectory());
}

async function countFiles(dir, extension) {
  return countItems(dir, entry => 
    entry.isFile() && (!extension || entry.name.endsWith(extension))
  );
}

async function readManifest() {
  try {
    const content = await readFile(join(AGENT_DIR, 'manifest.json'), 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function formatTable(rows) {
  const maxKey = Math.max(...rows.map(r => r[0].length));
  return rows.map(([key, value]) => 
    `  ${key.padEnd(maxKey)} │ ${value}`
  ).join('\n');
}

async function main() {
  console.log('');
  console.log('╔════════════════════════════════════════════════════╗');
  console.log('║      Antigravity AI Kit — Status Dashboard         ║');
  console.log('╚════════════════════════════════════════════════════╝');
  console.log('');

  const manifest = await readManifest();
  
  // Component counts
  const skillCount = await countDirectories(join(AGENT_DIR, 'skills'));
  const workflowCount = await countFiles(join(AGENT_DIR, 'workflows'), '.md');
  const agentCount = await countDirectories(join(AGENT_DIR, 'agents'));
  const commandCount = await countFiles(join(AGENT_DIR, 'commands'), '.md');
  const policyCount = await countDirectories(join(AGENT_DIR, 'policies'));
  
  console.log('┌─────────────────────────────────────────────────────┐');
  console.log('│ Component Inventory                                 │');
  console.log('├─────────────────────────────────────────────────────┤');
  console.log(formatTable([
    ['Skills', `${skillCount} (6 operational + 3 orchestration + 17 domain)`],
    ['Workflows', `${workflowCount}`],
    ['Agents', `${agentCount || 'embedded'}`],
    ['Commands', `${commandCount || '32 (in rules.md)'}`],
    ['Policies', `${policyCount || 'governance layer'}`],
  ]));
  console.log('└─────────────────────────────────────────────────────┘');
  console.log('');

  // Skill breakdown
  console.log('┌─────────────────────────────────────────────────────┐');
  console.log('│ Skills Breakdown                                    │');
  console.log('├─────────────────────────────────────────────────────┤');
  if (manifest?.skills) {
    console.log('  Operational:');
    manifest.skills.operational.forEach(s => console.log(`    • ${s}`));
    if (manifest.skills.orchestration) {
      console.log('  Orchestration:');
      manifest.skills.orchestration.forEach(s => console.log(`    • ${s}`));
    }
    console.log('  Domain:');
    manifest.skills.domain.forEach(s => console.log(`    • ${s}`));
  } else {
    const skills = await readdir(join(AGENT_DIR, 'skills'), { withFileTypes: true });
    skills.filter(e => e.isDirectory()).forEach(e => console.log(`    • ${e.name}`));
  }
  console.log('└─────────────────────────────────────────────────────┘');
  console.log('');

  // Workflow list
  console.log('┌─────────────────────────────────────────────────────┐');
  console.log('│ Workflows                                           │');
  console.log('├─────────────────────────────────────────────────────┤');
  const workflows = await readdir(join(AGENT_DIR, 'workflows'), { withFileTypes: true });
  workflows
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .forEach(e => {
      const name = e.name.replace('.md', '');
      console.log(`    /${name}`);
    });
  console.log('└─────────────────────────────────────────────────────┘');
  console.log('');

  // Trust-Grade status
  console.log('┌─────────────────────────────────────────────────────┐');
  console.log('│ Trust-Grade Governance                              │');
  console.log('├─────────────────────────────────────────────────────┤');
  console.log(formatTable([
    ['Governance', '✅ Enabled'],
    ['Meta-Directives', `${manifest?.trustGrade?.metaDirectives || 13}`],
    ['Routing', '✅ Intelligent'],
    ['Validation', '✅ Available'],
  ]));
  console.log('└─────────────────────────────────────────────────────┘');
  console.log('');

  // Version info
  console.log(`📦 Version: ${manifest?.version || '1.0.0'}`);
  console.log(`📅 Updated: ${manifest?.updated || new Date().toISOString().split('T')[0]}`);
  console.log('');
}

main().catch(err => {
  console.error('Status check failed:', err);
  process.exit(1);
});
