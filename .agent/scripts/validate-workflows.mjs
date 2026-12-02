#!/usr/bin/env node
/**
 * Antigravity AI Kit — Workflow Validation Script
 * 
 * Validates all workflows have required structure and YAML frontmatter.
 * Run: node .agent/scripts/validate-workflows.mjs
 */

import { readdir, readFile } from 'fs/promises';
import { join, resolve } from 'path';

const WORKFLOWS_DIR = resolve(process.cwd(), '.agent/workflows');

const REQUIRED_ELEMENTS = {
  yamlFrontmatter: /^---\r?\n[\s\S]*?description:[\s\S]*?---/m,
  workflowTitle: /^# \/?\w+/m,
  purpose: /\*\*Purpose\*\*/,
  workflowSteps: /## (Workflow Steps|Step 1)/m,
};

class ValidationResult {
  constructor(workflowName) {
    this.workflowName = workflowName;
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

async function getWorkflowFiles() {
  const entries = await readdir(WORKFLOWS_DIR, { withFileTypes: true });
  return entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name);
}

async function validateWorkflow(workflowFile) {
  const result = new ValidationResult(workflowFile);
  const workflowPath = join(WORKFLOWS_DIR, workflowFile);

  // Read and validate content
  const content = await readFile(workflowPath, 'utf-8');

  // Check required elements
  for (const [name, pattern] of Object.entries(REQUIRED_ELEMENTS)) {
    if (!pattern.test(content)) {
      result.addError(`Missing required element: ${name}`);
    }
  }

  // Extract and validate YAML frontmatter
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)---/);
  if (frontmatterMatch) {
    const frontmatter = frontmatterMatch[1];
    if (!frontmatter.includes('description:')) {
      result.addError('YAML frontmatter missing "description" field');
    }
  }

  // Check minimum content length
  if (content.length < 500) {
    result.addWarning('Workflow seems too short (< 500 chars)');
  }

  // Check for checklist items
  if (!/- \[ \]/.test(content) && !/\[ \]/.test(content)) {
    result.addWarning('No checklist items found');
  }

  return result;
}

async function main() {
  console.log('🔍 Antigravity AI Kit — Workflow Validation\n');
  console.log('━'.repeat(50));

  const workflows = await getWorkflowFiles();
  console.log(`\nFound ${workflows.length} workflows to validate\n`);

  let totalErrors = 0;
  let totalWarnings = 0;
  const results = [];

  for (const workflow of workflows) {
    const result = await validateWorkflow(workflow);
    results.push(result);
    totalErrors += result.errors.length;
    totalWarnings += result.warnings.length;
  }

  // Print results
  for (const result of results) {
    const status = result.isValid ? '✅' : '❌';
    console.log(`${status} ${result.workflowName}`);
    
    for (const error of result.errors) {
      console.log(`   ❌ ${error}`);
    }
    for (const warning of result.warnings) {
      console.log(`   ⚠️  ${warning}`);
    }
  }

  console.log('\n' + '━'.repeat(50));
  console.log(`\n📊 Summary:`);
  console.log(`   Workflows: ${workflows.length}`);
  console.log(`   Valid: ${results.filter(r => r.isValid).length}`);
  console.log(`   Errors: ${totalErrors}`);
  console.log(`   Warnings: ${totalWarnings}`);

  // Exit with error if any workflows failed validation
  if (totalErrors > 0) {
    process.exit(1);
  }

  console.log('\n✅ All workflows validated successfully!\n');
}

main().catch(err => {
  console.error('Validation failed:', err);
  process.exit(1);
});
