/**
 * Global Jest setup. The real Feather icon sets state after its font loads, which logs
 * "An update to Icon inside a test was not wrapped in act(...)" in every suite that renders an
 * icon. Tests never look at the glyph, so every suite gets a plain stand-in that still passes the
 * accessibility props through (an Icon with a label stays findable by that label).
 */
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return {
    Feather: ({ name: _name, size: _size, color: _color, ...a11y }) => <Text {...a11y}>icon</Text>,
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
    stop: jest.fn(async () => undefined),
  };
  const player = {
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => undefined),
  };
  const playerStatus = { playing: false, currentTime: 0, duration: 0, didJustFinish: false, isLoaded: true };
  // Sources handed to useAudioPlayer, so a test can tell which url a player was created for.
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
      playerSources.push(source);
      return player;
    },
    useAudioPlayerStatus: () => playerStatus,
  };
});

/**
 * Worklets has no native half under Jest. Its own mock runs worklets inline on the JS thread, which
 * is what Reanimated (and the suites that load the real Reanimated) need to import.
 */
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
