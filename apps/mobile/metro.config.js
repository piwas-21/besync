// Expo's default Metro config watches the whole monorepo. Agent worktrees under
// `.claude/worktrees/` hold full copies of the app (with junctioned node_modules) and
// `trash/` holds retired code; both confuse Metro's module map, so they are never crawled.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const repoRoot = path.resolve(__dirname, '../..');
const escapeForRegExp = (value) => value.replace(/[/\\^$.*+?()[\]{}|]/g, String.raw`\$&`);
const ignoredDirs = ['.claude', 'trash'].map(
  (dir) => new RegExp(String.raw`^${escapeForRegExp(path.join(repoRoot, dir))}[\\/].*`),
);

const existing = config.resolver.blockList;
const toList = (value) => {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
};
const existingList = toList(existing);

module.exports = {
  ...config,
  resolver: {
    ...config.resolver,
    blockList: [...existingList, ...ignoredDirs],
  },
};
