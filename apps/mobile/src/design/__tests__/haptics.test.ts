import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { haptics } from '../haptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Soft: 'soft', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  AndroidHaptics: {
    Toggle_On: 'toggle-on',
    Toggle_Off: 'toggle-off',
    Confirm: 'confirm',
    Reject: 'reject',
    Segment_Tick: 'segment-tick',
  },
}));

const mocked = Haptics as jest.Mocked<typeof Haptics>;
const original = Platform.OS;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  Platform.OS = original;
});

describe('haptics on iOS', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it('follows the map: selection, toggle, light impact, success, error, tick', () => {
    haptics.selection();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
    haptics.toggle(true);
    expect(mocked.impactAsync).toHaveBeenLastCalledWith('light');
    haptics.toggle(false);
    expect(mocked.impactAsync).toHaveBeenLastCalledWith('soft');
    haptics.lightImpact();
    expect(mocked.impactAsync).toHaveBeenLastCalledWith('light');
    haptics.success();
    expect(mocked.notificationAsync).toHaveBeenLastCalledWith('success');
    haptics.error();
    expect(mocked.notificationAsync).toHaveBeenLastCalledWith('error');
    haptics.tick();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(2);
    expect(mocked.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });
});

describe('haptics on Android', () => {
  beforeEach(() => {
    Platform.OS = 'android';
  });

  it('plays the native Android effects', () => {
    haptics.toggle(true);
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('toggle-on');
    haptics.toggle(false);
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('toggle-off');
    haptics.success();
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('confirm');
    haptics.error();
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('reject');
    haptics.tick();
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('segment-tick');
    expect(mocked.notificationAsync).not.toHaveBeenCalled();
  });

  it('selection and light impact use the generic calls', () => {
    haptics.selection();
    haptics.lightImpact();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
    expect(mocked.impactAsync).toHaveBeenCalledWith('light');
  });

  it('falls back to the selection tick when the effect is rejected', async () => {
    mocked.performAndroidHapticsAsync.mockRejectedValueOnce(new Error('unsupported'));
    haptics.tick();
    await flush();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
  });
});

describe('haptics never break the caller', () => {
  it('swallows a synchronous throw and a rejected promise', async () => {
    Platform.OS = 'ios';
    mocked.selectionAsync.mockImplementationOnce(() => {
      throw new Error('no native module');
    });
    mocked.impactAsync.mockRejectedValueOnce(new Error('nope'));
    expect(() => haptics.selection()).not.toThrow();
    expect(() => haptics.lightImpact()).not.toThrow();
    await flush();
  });
});
