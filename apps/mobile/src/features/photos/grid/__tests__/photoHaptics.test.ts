import * as Haptics from 'expo-haptics';
import { photoHaptics } from '../photoHaptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mocked = Haptics as jest.Mocked<typeof Haptics>;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => jest.clearAllMocks());

describe('photoHaptics', () => {
  it('plays a medium impact on lift, a selection tick per slot and a success on drop', () => {
    photoHaptics.lift();
    photoHaptics.slotChange();
    photoHaptics.drop();
    expect(mocked.impactAsync).toHaveBeenCalledWith('medium');
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
    expect(mocked.notificationAsync).toHaveBeenCalledWith('success');
  });

  it('never breaks a drag: a synchronous throw and a rejection are swallowed', async () => {
    mocked.impactAsync.mockImplementationOnce(() => {
      throw new Error('no native module');
    });
    mocked.selectionAsync.mockRejectedValueOnce(new Error('unsupported'));
    expect(() => photoHaptics.lift()).not.toThrow();
    expect(() => photoHaptics.slotChange()).not.toThrow();
    await flush();
    expect(mocked.selectionAsync).toHaveBeenCalledTimes(1);
  });
});
