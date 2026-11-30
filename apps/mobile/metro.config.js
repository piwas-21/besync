// Expo's default Metro config watches the whole monorepo. Agent worktrees under
// `.claude/worktrees/` hold full copies of the app (with junctioned node_modules) and
// `trash/` holds retired code; both confuse Metro's module map, so they are never crawled.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const repoRoot = path.resolve(__dirname, '../..');
const escapeForRegExp = (value) => value.replace(/[/\\^$.*+?()[\]{}|]/g, '\\$&');
const ignoredDirs = ['.claude', 'trash'].map(
  (dir) => new RegExp(`^${escapeForRegExp(path.join(repoRoot, dir))}[\\\\/].*`),
);

const existing = config.resolver.blockList;
const existingList = Array.isArray(existing) ? existing : existing ? [existing] : [];

module.exports = {
  ...config,
  resolver: {
    ...config.resolver,
    blockList: [...existingList, ...ignoredDirs],
  },
};
