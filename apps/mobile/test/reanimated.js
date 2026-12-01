/**
 * Load Reanimated's Jest adapter without React Native's synthetic browser global.
 * Its adapter imports the real module, which otherwise tries to initialize a DOM.
 */
const nativeWindow = global.window;
const hasSyntheticWindow = nativeWindow === globalThis && typeof global.document === 'undefined';

if (hasSyntheticWindow) {
  delete global.window;
}
try {
  const animationMock = require('react-native-reanimated/mock');
  const { FadeIn, SlideInRight } = jest.requireActual('react-native-reanimated');
  // Keep the real builders for tests that assert the selected animation and spring settings.
  module.exports = { ...animationMock, FadeIn, SlideInRight };
} finally {
  if (hasSyntheticWindow) {
    global.window = nativeWindow;
  }
}
