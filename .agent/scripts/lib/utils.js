/**
 * BeSync Cross-Platform Utilities
 * @version 11.0
 * @description File, path, and system utilities for cross-platform compatibility
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Read a file with cross-platform path handling
 * @param {string} filePath - Relative or absolute path
 * @returns {Promise<string>} File contents
 */
async function readFile(filePath) {
  const normalizedPath = normalizePath(filePath);
  return fs.promises.readFile(normalizedPath, 'utf-8');
}

/**
 * Write a file atomically (write to temp, then rename)
 * @param {string} filePath - Target path
 * @param {string} content - File contents
 */
async function writeFileAtomic(filePath, content) {
  const normalizedPath = normalizePath(filePath);
  const tempPath = `${normalizedPath}.tmp.${Date.now()}`;
  
  await fs.promises.mkdir(path.dirname(normalizedPath), { recursive: true });
  await fs.promises.writeFile(tempPath, content, 'utf-8');
  await fs.promises.rename(tempPath, normalizedPath);
}

/**
 * Read JSON file
 * @param {string} filePath - Path to JSON file
 * @returns {Promise<object>} Parsed JSON
 */
async function readJSON(filePath) {
  const content = await readFile(filePath);
  return JSON.parse(content);
}

/**
 * Write JSON file atomically
 * @param {string} filePath - Target path
 * @param {object} data - Data to write
 */
async function writeJSON(filePath, data) {
  const content = JSON.stringify(data, null, 2);
  await writeFileAtomic(filePath, content);
}

/**
 * Check if file exists
 * @param {string} filePath - Path to check
 * @returns {Promise<boolean>}
 */
async function fileExists(filePath) {
  try {
    await fs.promises.access(normalizePath(filePath));
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalize path for current OS
 * @param {string} inputPath - Path to normalize
 * @returns {string} Normalized path
 */
function normalizePath(inputPath) {
  // Handle both forward and back slashes
  const normalized = inputPath.replace(/[/\\]/g, path.sep);
  return path.normalize(normalized);
}

/**
 * Get project root directory
 * @returns {string} Project root path
 */
function getProjectRoot() {
  // Walk up from .agent/scripts/lib to project root
  return path.resolve(__dirname, '..', '..', '..');
}

/**
 * Get agent directory path
 * @returns {string} .agent directory path
 */
function getAgentDir() {
  return path.join(getProjectRoot(), '.agent');
}

/**
 * Format date for logging
 * @param {Date} date - Date to format
 * @returns {string} Formatted date
 */
function formatDate(date = new Date()) {
  return date.toISOString().replace('T', ' ').substring(0, 19);
}

/**
 * Log message with timestamp
 * @param {string} level - Log level (INFO, WARN, ERROR)
 * @param {string} message - Log message
 */
function log(level, message) {
  console.log(`[${formatDate()}] [${level}] ${message}`);
}

module.exports = {
  readFile,
  writeFileAtomic,
  readJSON,
  writeJSON,
  fileExists,
  normalizePath,
  getProjectRoot,
  getAgentDir,
  formatDate,
  log
};
