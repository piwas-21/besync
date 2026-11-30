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
