import { enqueueDetailsPatch, resetDetailsQueueForTests } from '../detailsQueue';
import { setDetailsQueueOwner } from '../detailsQueueOwner';

const mockUpdateProfile = jest.fn();
jest.mock('../../../../api/profile', () => ({
  profileApi: { updateProfile: (...a: unknown[]) => mockUpdateProfile(...a) },
}));

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('details queue (T-150)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDetailsQueueForTests();
    mockUpdateProfile.mockResolvedValue({});
  });

  it('sends a PATCH for the signed-in user', async () => {
    setDetailsQueueOwner('A');
    enqueueDetailsPatch('A', { interests: ['hiking'] });
    await flush();
    expect(mockUpdateProfile).toHaveBeenCalledWith({ interests: ['hiking'] });
  });

  it('drops a queued PATCH for A after an account switch to B', async () => {
    setDetailsQueueOwner('A');
    let release: () => void = () => undefined;
    mockUpdateProfile.mockReturnValueOnce(new Promise<void>((resolve) => { release = resolve; }));
    enqueueDetailsPatch('A', { interests: ['first'] });
    enqueueDetailsPatch('A', { interests: ['second'] });
    await flush();
    setDetailsQueueOwner('B');
    release();
    await flush();
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).not.toHaveBeenCalledWith({ interests: ['second'] });
  });

  it('drops a queued PATCH after logout', async () => {
    setDetailsQueueOwner('A');
    enqueueDetailsPatch('A', { interests: ['hiking'] });
    setDetailsQueueOwner(null);
    await flush();
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('still sends B its own PATCH', async () => {
    setDetailsQueueOwner('A');
    enqueueDetailsPatch('A', { interests: ['a'] });
    setDetailsQueueOwner('B');
    enqueueDetailsPatch('B', { interests: ['b'] });
    await flush();
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ interests: ['b'] });
  });

  it('swallows a failed request so the next one still runs', async () => {
    setDetailsQueueOwner('A');
    mockUpdateProfile.mockRejectedValueOnce(new Error('boom'));
    enqueueDetailsPatch('A', { interests: ['x'] });
    enqueueDetailsPatch('A', { interests: ['y'] });
    await flush();
    expect(mockUpdateProfile).toHaveBeenCalledTimes(2);
  });
});
