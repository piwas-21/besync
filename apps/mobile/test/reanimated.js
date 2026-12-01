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
  module.exports = require('react-native-reanimated/mock');
} finally {
  if (hasSyntheticWindow) {
    global.window = nativeWindow;
  }
}
