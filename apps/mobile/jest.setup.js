/**
 * Global Jest setup.
 */
jest.mock('react-native-reanimated', () => require('./test/reanimated'));

// Native blur draws behind its children. The test renderer only needs that view boundary.
jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlurView: ({ children, intensity, tint, ...props }) => React.createElement(View, props, children),
  };
});

jest.mock('expo-image', () => {
  const React = require('react');
  const { Image: NativeImage } = require('react-native');
  const Image = (props) => React.createElement(NativeImage, props);
  Image.prefetch = jest.fn(async () => true);
  return { Image };
});

// The Jest renderer is not a physical device and has no notification response.
jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  setNotificationChannelAsync: jest.fn(async () => null),
  useLastNotificationResponse: () => null,
}));

// Native secure storage is unavailable in Jest. Retain the async key-value behavior in memory.
jest.mock('expo-secure-store', () => {
  const values = new Map();
  return {
    getItemAsync: jest.fn(async (key) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key, value) => { values.set(key, value); }),
    deleteItemAsync: jest.fn(async (key) => { values.delete(key); }),
  };
});

/**
 * expo-audio talks to native recording and playback. One shared recorder and player stand-in per
 * suite; tests reach them through `require('expo-audio').__mock` to set permissions and status.
 */
jest.mock('expo-audio', () => {
  const recorder = {
    uri: 'file:///cache/voice.m4a',
    isRecording: false,
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    pause: jest.fn(),
    stop: jest.fn(async () => undefined),
  };
  const player = {
    play: jest.fn(),
    pause: jest.fn(),
    release: jest.fn(),
    seekTo: jest.fn(async () => undefined),
  };
  const playerStatus = { playing: false, currentTime: 0, duration: 0, didJustFinish: false, isLoaded: true };
  // One entry per player created (a mount or a new source of useAudioPlayer), so a test can tell which
  // url a player was created for; `player.release` runs when that player goes away.
  const playerSources = [];
  const audioModule = {
    getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  };
  return {
    __mock: { recorder, player, playerStatus, playerSources, audioModule },
    AudioModule: audioModule,
    RecordingPresets: { HIGH_QUALITY: {} },
    setAudioModeAsync: jest.fn(async () => undefined),
    useAudioRecorder: () => recorder,
    useAudioPlayer: (source) => {
      // Like the real hook: a player per mount and per source, released on unmount or source change.
      require('react').useEffect(() => {
        playerSources.push(source);
        return () => player.release();
      }, [source]);
      return player;
    },
    useAudioPlayerStatus: () => playerStatus,
  };
});
