/**
 * Regression test for the Jest resolver (apps/mobile/jest.resolver.js).
 *
 * The upstream resolvers from react-native-reanimated and react-native-worklets tested
 * `basedir.includes('react-native-worklets')`. On Linux, pnpm names the folders of reanimated and
 * expo-modules-core after their peers (`.../react-native-reanimated@4.7.1_react-native-worklets@0.13.0_.../`),
 * so those packages lost their `.native` files in Jest: the web `ReducedMotion.js` threw
 * `window.matchMedia is not a function` and `requireNativeModule` could not find any native module.
 * Windows shortens the folder names, which hid the problem there. These cases use the long Linux names
 * on purpose so they fail on any OS if the matching goes back to a substring test.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
type ResolveOptions = {
  basedir: string;
  extensions: string[];
  defaultResolver: (request: string, options: ResolveOptions) => string[];
};
const resolve = require('../../../jest.resolver') as (request: string, options: ResolveOptions) => string[];

const EXTENSIONS = ['.ios.js', '.ios.ts', '.native.js', '.native.ts', '.js', '.ts'];
const WEB_EXTENSIONS = ['.ios.js', '.ios.ts', '.js', '.ts'];

const STORE = '/app/node_modules/.pnpm';
const REANIMATED = `${STORE}/react-native-reanimated@4.7.1_react-native-worklets@0.13.0_@babel+core@7.29.13_@react-native+_zsk7jztx2epm4sfn2iywh2hwgq/node_modules/react-native-reanimated`;
const WORKLETS = `${STORE}/react-native-worklets@0.13.0_@babel+core@7.29.13_@react-native+metro-config@0.88.1_4zneq62r4zm6qngkz2ord5cltu/node_modules/react-native-worklets`;
const EXPO_MODULES_CORE = `${STORE}/expo-modules-core@58.2.0_react-native-worklets@0.13.0_@babel+core@7.29.13_@react-native+metro_qlmh7ojnevxx4ionpamsk5bxsu/node_modules/expo-modules-core`;

/** Runs the resolver and returns the extensions it handed to the default resolver. */
function extensionsUsed(request: string, basedir: string): string[] {
  return resolve(request, {
    basedir,
    extensions: EXTENSIONS,
    // Echo the extensions back so the test can read them.
    defaultResolver: (_request, options) => options.extensions,
  });
}

describe('jest resolver', () => {
  it('keeps .native files for reanimated modules that are not web-only', () => {
    expect(extensionsUsed('../ReducedMotion', `${REANIMATED}/lib/module/animation`)).toEqual(EXTENSIONS);
  });

  it('keeps .native files for packages whose pnpm folder name only mentions worklets as a peer', () => {
    expect(extensionsUsed('./requireNativeModule', `${EXPO_MODULES_CORE}/src`)).toEqual(EXTENSIONS);
  });

  it('drops .native files for the reanimated modules Jest must load as web code', () => {
    expect(extensionsUsed('./util', `${REANIMATED}/lib/module/animation`)).toEqual(WEB_EXTENSIONS);
    expect(extensionsUsed('../css/component/AnimatedComponent', `${REANIMATED}/lib/module/component`)).toEqual(
      WEB_EXTENSIONS
    );
  });

  it('drops .native files inside the react-native-worklets package', () => {
    expect(extensionsUsed('./initializers', `${WORKLETS}/lib/module`)).toEqual(WEB_EXTENSIONS);
  });

  it('drops .native files for imports of react-native-worklets', () => {
    expect(extensionsUsed('react-native-worklets', `${REANIMATED}/lib/module`)).toEqual(WEB_EXTENSIONS);
  });

  it('handles Windows path separators', () => {
    const windows = (path: string) => `D:${path.replace(/\//g, '\\')}`;
    expect(extensionsUsed('../ReducedMotion', windows(`${REANIMATED}/lib/module/animation`))).toEqual(EXTENSIONS);
    expect(extensionsUsed('./initializers', windows(`${WORKLETS}/lib/module`))).toEqual(WEB_EXTENSIONS);
  });

  it('leaves app code alone', () => {
    expect(extensionsUsed('./storage', '/app/src/utils')).toEqual(EXTENSIONS);
  });
});
