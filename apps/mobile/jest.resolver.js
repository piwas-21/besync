/**
 * Jest resolver for react-native-reanimated 4.x and react-native-worklets 0.x.
 *
 * Why this exists instead of `react-native-reanimated/jest/resolver`: that resolver, and the
 * react-native-worklets one it delegates to, decide "is this file inside react-native-worklets?" with
 * `options.basedir.includes('react-native-worklets')`, a substring test on the whole path. With pnpm,
 * reanimated lives in a folder named after its peers
 * (`.pnpm/react-native-reanimated@4.7.1_react-native-worklets@0.13.0_.../`), so on Linux (the
 * CI runner) every reanimated file counts as "inside worklets" and loses its `.native` extensions.
 * `ReducedMotion.js` (the web file, which calls `window.matchMedia`) is then loaded instead of
 * `ReducedMotion.native.js`, and 100+ suites fail to load. On Windows pnpm shortens the folder name
 * (`react-native-reanimated@4.7_<hash>`), which hides the problem.
 *
 * This file keeps the behaviour of the two upstream resolvers but matches package folders by path
 * segment. Keep WEB_ONLY_IN_JEST in sync with node_modules/react-native-reanimated/jest/resolver.js
 * when upgrading reanimated.
 */
const WEB_ONLY_IN_JEST = new Set([
  'initializers',
  'mutables',
  'mappers',
  'ConfigHelper',
  'UpdateLayoutAnimations',
  'useAnimatedRef',
  'useAnimatedStyle',
  'WorkletEventHandler',
  'JSPropsUpdater',
  'updateProps',
  'util',
  'css/component/AnimatedComponent',
]);

/** True when `basedir` is inside the installed package folder `node_modules/<name>/`. */
function isInsidePackage(basedir, name) {
  return `${basedir.replaceAll('\\', '/')}/`.includes(`/node_modules/${name}/`);
}

function withoutNativeExtensions(options) {
  return { ...options, extensions: options.extensions?.filter((ext) => !ext.includes('native')) };
}

/** Jest sync resolver: (request, options) => absolute path. */
module.exports = function jestResolver(request, options) {
  const inWorklets = isInsidePackage(options.basedir, 'react-native-worklets');
  const inReanimated = isInsidePackage(options.basedir, 'react-native-reanimated');

  if (request.startsWith('.') && inReanimated) {
    const basename = request.split('/').pop();
    const isWebOnly = [...WEB_ONLY_IN_JEST].some((entry) =>
      entry.includes('/') ? request.endsWith(entry) : basename === entry
    );
    if (isWebOnly) {
      return options.defaultResolver(request, withoutNativeExtensions(options));
    }
  }

  if (inWorklets || request.includes('react-native-worklets')) {
    return options.defaultResolver(request, withoutNativeExtensions(options));
  }

  return options.defaultResolver(request, options);
};
