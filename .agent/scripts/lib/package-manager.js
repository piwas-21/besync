/**
 * BeSync Package Manager Detection
 * @version 11.0
 * @description Detect and work with different package managers
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { getProjectRoot, fileExists } = require('./utils');

/**
 * Detect installed package manager
 * @returns {Promise<string>} Package manager name (npm, yarn, pnpm, bun)
 */
async function detectPackageManager() {
  const root = getProjectRoot();
  
  // Check lock files in order of preference
  const lockFiles = [
    { file: 'bun.lockb', pm: 'bun' },
    { file: 'pnpm-lock.yaml', pm: 'pnpm' },
    { file: 'yarn.lock', pm: 'yarn' },
    { file: 'package-lock.json', pm: 'npm' }
  ];
  
  for (const { file, pm } of lockFiles) {
    if (await fileExists(path.join(root, file))) {
      return pm;
    }
  }
  
  // Default to npm
  return 'npm';
}

/**
 * Check if a package manager is installed
 * @param {string} pm - Package manager to check
 * @returns {boolean}
 */
function isInstalled(pm) {
  try {
    execSync(`${pm} --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get the run command for the package manager
 * @param {string} pm - Package manager
 * @param {string} script - Script to run
 * @returns {string} Full command
 */
function getRunCommand(pm, script) {
  switch (pm) {
    case 'bun':
      return `bun run ${script}`;
    case 'pnpm':
      return `pnpm run ${script}`;
    case 'yarn':
      return `yarn ${script}`;
    case 'npm':
    default:
      return `npm run ${script}`;
  }
}

/**
 * Get the install command for the package manager
 * @param {string} pm - Package manager
 * @returns {string} Install command
 */
function getInstallCommand(pm) {
  switch (pm) {
    case 'bun':
      return 'bun install';
    case 'pnpm':
      return 'pnpm install';
    case 'yarn':
      return 'yarn';
    case 'npm':
    default:
      return 'npm install';
  }
}

/**
 * Get package manager info
 * @returns {Promise<object>} Package manager details
 */
async function getPackageManagerInfo() {
  const detected = await detectPackageManager();
  const installed = isInstalled(detected);
  
  return {
    name: detected,
    installed,
    runCommand: (script) => getRunCommand(detected, script),
    installCommand: getInstallCommand(detected)
  };
}

module.exports = {
  detectPackageManager,
  isInstalled,
  getRunCommand,
  getInstallCommand,
  getPackageManagerInfo
};
