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
  const originalVersion = Platform.Version;
  beforeEach(() => {
    Platform.OS = 'android';
    Object.defineProperty(Platform, 'Version', { value: 34, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'Version', { value: originalVersion, configurable: true });
  });

  it('API 30 to 33 plays Confirm and Reject only; the rest use the generic calls', () => {
    Object.defineProperty(Platform, 'Version', { value: 31, configurable: true });
    haptics.success();
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('confirm');
    haptics.error();
    expect(mocked.performAndroidHapticsAsync).toHaveBeenLastCalledWith('reject');
    mocked.performAndroidHapticsAsync.mockClear();
    haptics.toggle(true);
    haptics.toggle(false);
    haptics.tick();
    expect(mocked.performAndroidHapticsAsync).not.toHaveBeenCalled();
    expect(mocked.impactAsync).toHaveBeenCalledTimes(2);
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('below API 30 nothing native is used', () => {
    Object.defineProperty(Platform, 'Version', { value: 29, configurable: true });
    haptics.success();
    haptics.error();
    expect(mocked.performAndroidHapticsAsync).not.toHaveBeenCalled();
    expect(mocked.notificationAsync).toHaveBeenCalledTimes(2);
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

  it('falls back to the selection tick when the effect throws synchronously', async () => {
    mocked.performAndroidHapticsAsync.mockImplementationOnce(() => {
      throw new Error('no native effect');
    });
    expect(() => haptics.success()).not.toThrow();
    await flush();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('plays no fallback when the effect played, and swallows a failing fallback', async () => {
    haptics.tick();
    await flush();
    expect(mocked.selectionAsync).not.toHaveBeenCalled();

    mocked.performAndroidHapticsAsync.mockRejectedValueOnce(new Error('unsupported'));
    mocked.selectionAsync.mockRejectedValueOnce(new Error('also unsupported'));
    expect(() => haptics.tick()).not.toThrow();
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
