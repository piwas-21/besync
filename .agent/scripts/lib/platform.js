/**
 * BeSync Platform Detection
 * @version 11.0
 * @description OS and platform detection utilities
 */

const os = require('os');
const path = require('path');

/**
 * Get platform info
 * @returns {object} Platform details
 */
function getPlatformInfo() {
  const platform = os.platform();
  const arch = os.arch();
  
  return {
    platform,
    arch,
    isWindows: platform === 'win32',
    isMacOS: platform === 'darwin',
    isLinux: platform === 'linux',
    pathSeparator: path.sep,
    homeDir: os.homedir(),
    tempDir: os.tmpdir()
  };
}

/**
 * Get shell for current platform
 * @returns {string} Shell command
 */
function getShell() {
  const info = getPlatformInfo();
  
  if (info.isWindows) {
    return process.env.COMSPEC || 'cmd.exe';
  }
  
  return process.env.SHELL || '/bin/sh';
}

/**
 * Get shell arguments for executing a command
 * @param {string} command - Command to execute
 * @returns {object} Shell and args
 */
function getShellArgs(command) {
  const info = getPlatformInfo();
  
  if (info.isWindows) {
    return {
      shell: process.env.COMSPEC || 'cmd.exe',
      args: ['/c', command]
    };
  }
  
  return {
    shell: process.env.SHELL || '/bin/sh',
    args: ['-c', command]
  };
}

/**
 * Normalize line endings for current platform
 * @param {string} text - Text to normalize
 * @returns {string} Normalized text
 */
function normalizeLineEndings(text) {
  const info = getPlatformInfo();
  const lineEnding = info.isWindows ? '\r\n' : '\n';
  
  return text.replace(/\r\n|\r|\n/g, lineEnding);
}

/**
 * Get config directory for current platform
 * @returns {string} Config directory path
 */
function getConfigDir() {
  const info = getPlatformInfo();
  
  if (info.isWindows) {
    return process.env.APPDATA || path.join(info.homeDir, 'AppData', 'Roaming');
  }
  
  if (info.isMacOS) {
    return path.join(info.homeDir, 'Library', 'Application Support');
  }
  
  // Linux or other Unix-like
  return process.env.XDG_CONFIG_HOME || path.join(info.homeDir, '.config');
}

module.exports = {
  getPlatformInfo,
  getShell,
  getShellArgs,
  normalizeLineEndings,
  getConfigDir
};
