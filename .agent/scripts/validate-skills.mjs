#!/usr/bin/env node
/**
 * Antigravity AI Kit — Skill Validation Script
 * 
 * Validates all skills have required structure and content.
 * Run: node .agent/scripts/validate-skills.mjs
 */

import { readdir, readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';

const SKILLS_DIR = resolve(process.cwd(), '.agent/skills');

const REQUIRED_ELEMENTS = {
  header: /^# .+ Skill/m,
  platform: /\*\*Platform\*\*: Antigravity AI Kit/,
  purpose: /\*\*Purpose\*\*/,
  overview: /## Overview/m,
};

const OPTIONAL_ELEMENTS = {
  besynSpecific: /BeSync-Specific|BeSync Adaptation|Trust-Grade/i,
  quickReference: /Quick Reference|Quick Start/i,
  codeExamples: /```(typescript|javascript|sql|bash)/,
};

class ValidationResult {
  constructor(skillName) {
    this.skillName = skillName;
    this.errors = [];
    this.warnings = [];
  }

  addError(message) {
    this.errors.push(message);
  }

  addWarning(message) {
    this.warnings.push(message);
  }

  get isValid() {
    return this.errors.length === 0;
  }
}

async function getSkillDirectories() {
  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  return entries
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name);
}

async function validateSkill(skillName) {
  const result = new ValidationResult(skillName);
  const skillPath = join(SKILLS_DIR, skillName);
  const skillMdPath = join(skillPath, 'SKILL.md');

  // Check SKILL.md exists
  try {
    await stat(skillMdPath);
  } catch {
    result.addError('Missing SKILL.md file');
    return result;
  }

  // Read and validate content
  const content = await readFile(skillMdPath, 'utf-8');

  // Check required elements
  for (const [name, pattern] of Object.entries(REQUIRED_ELEMENTS)) {
    if (!pattern.test(content)) {
      result.addError(`Missing required element: ${name}`);
    }
  }

  // Check optional but recommended elements
  for (const [name, pattern] of Object.entries(OPTIONAL_ELEMENTS)) {
    if (!pattern.test(content)) {
      result.addWarning(`Missing recommended element: ${name}`);
    }
  }

  // Check minimum content length
  if (content.length < 1000) {
    result.addWarning('SKILL.md seems too short (< 1000 chars)');
  }

  return result;
}

async function main() {
  console.log('🔍 Antigravity AI Kit — Skill Validation\n');
  console.log('━'.repeat(50));

  const skills = await getSkillDirectories();
  console.log(`\nFound ${skills.length} skills to validate\n`);

  let totalErrors = 0;
  let totalWarnings = 0;
  const results = [];

  for (const skill of skills) {
    const result = await validateSkill(skill);
    results.push(result);
    totalErrors += result.errors.length;
    totalWarnings += result.warnings.length;
  }

  // Print results
  for (const result of results) {
    const status = result.isValid ? '✅' : '❌';
    console.log(`${status} ${result.skillName}`);
    
    for (const error of result.errors) {
      console.log(`   ❌ ${error}`);
    }
    for (const warning of result.warnings) {
      console.log(`   ⚠️  ${warning}`);
    }
  }

  console.log('\n' + '━'.repeat(50));
  console.log(`\n📊 Summary:`);
  console.log(`   Skills: ${skills.length}`);
  console.log(`   Valid: ${results.filter(r => r.isValid).length}`);
  console.log(`   Errors: ${totalErrors}`);
  console.log(`   Warnings: ${totalWarnings}`);

  // Exit with error if any skills failed validation
  if (totalErrors > 0) {
    process.exit(1);
  }

  console.log('\n✅ All skills validated successfully!\n');
}

main().catch(err => {
  console.error('Validation failed:', err);
  process.exit(1);
});
