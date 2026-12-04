import { Platform } from 'react-native';

const mockDevice = { isDevice: true };
const mockConstants: {
  expoConfig: { extra?: { eas?: { projectId?: unknown } } } | null;
  easConfig: { projectId?: string } | null;
  executionEnvironment: string;
} = { expoConfig: null, easConfig: null, executionEnvironment: 'standalone' };
const mockGetPermissions = jest.fn();
const mockRequestPermissions = jest.fn();

jest.mock('expo-device', () => ({
  get isDevice() {
    return mockDevice.isDevice;
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  ExecutionEnvironment: { StoreClient: 'storeClient', Standalone: 'standalone' },
  get default() {
    return mockConstants;
  },
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockGetPermissions(),
  requestPermissionsAsync: () => mockRequestPermissions(),
}));

import {
  getProjectId,
  getPushPermission,
  getPushUnsupportedReason,
  isPushSupported,
  requestPushPermission,
} from '../pushSupport';

const originalOS = Platform.OS;

beforeEach(() => {
  Platform.OS = 'ios';
  mockDevice.isDevice = true;
  mockConstants.expoConfig = { extra: { eas: { projectId: 'proj-1' } } };
  mockConstants.easConfig = null;
  mockConstants.executionEnvironment = 'standalone';
  mockGetPermissions.mockReset();
  mockRequestPermissions.mockReset();
});

afterAll(() => {
  Platform.OS = originalOS;
});

describe('getProjectId', () => {
  it('reads extra.eas.projectId, then easConfig', () => {
    expect(getProjectId()).toBe('proj-1');
    mockConstants.expoConfig = null;
    mockConstants.easConfig = { projectId: 'proj-2' };
    expect(getProjectId()).toBe('proj-2');
  });

  it('is null for a missing or empty id', () => {
    mockConstants.expoConfig = { extra: { eas: { projectId: '' } } };
    expect(getProjectId()).toBeNull();
  });
});

describe('getPushUnsupportedReason', () => {
  it('is null on a device with a project id', () => {
    expect(getPushUnsupportedReason()).toBeNull();
    expect(isPushSupported()).toBe(true);
  });

  it('names web, a simulator, Expo Go on Android and a missing project id', () => {
    Platform.OS = 'web';
    expect(getPushUnsupportedReason()).toMatch(/only available on iOS and Android/);
    Platform.OS = 'ios';
    mockDevice.isDevice = false;
    expect(getPushUnsupportedReason()).toMatch(/physical device/);
    mockDevice.isDevice = true;
    Platform.OS = 'android';
    mockConstants.executionEnvironment = 'storeClient';
    expect(getPushUnsupportedReason()).toMatch(/Expo Go on Android/);
    mockConstants.executionEnvironment = 'standalone';
    mockConstants.expoConfig = null;
    expect(getPushUnsupportedReason()).toMatch(/No EAS projectId/);
    expect(isPushSupported()).toBe(false);
  });
});

describe('permission', () => {
  it('maps the OS status and falls back to undetermined', async () => {
    mockGetPermissions.mockResolvedValueOnce({ status: 'granted' });
    await expect(getPushPermission()).resolves.toBe('granted');
    mockGetPermissions.mockResolvedValueOnce({ status: 'something' });
    await expect(getPushPermission()).resolves.toBe('undetermined');
    mockGetPermissions.mockRejectedValueOnce(new Error('x'));
    await expect(getPushPermission()).resolves.toBe('undetermined');
  });

  it('never prompts where push cannot work', async () => {
    mockDevice.isDevice = false;
    await expect(requestPushPermission()).resolves.toBe(false);
    expect(mockGetPermissions).not.toHaveBeenCalled();
  });

  it('does not prompt when granted or permanently denied, and prompts otherwise', async () => {
    mockGetPermissions.mockResolvedValueOnce({ status: 'granted' });
    await expect(requestPushPermission()).resolves.toBe(true);
    mockGetPermissions.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
    await expect(requestPushPermission()).resolves.toBe(false);
    expect(mockRequestPermissions).not.toHaveBeenCalled();
    mockGetPermissions.mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true });
    mockRequestPermissions.mockResolvedValueOnce({ status: 'granted' });
    await expect(requestPushPermission()).resolves.toBe(true);
  });
});
