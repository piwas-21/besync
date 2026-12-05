/**
 * SubscriptionController - delegates to the service with the authenticated user id.
 */

import { SubscriptionController } from './subscription.controller';

describe('SubscriptionController', () => {
  const status = { isPremium: false };
  const service = {
    getStatus: jest.fn().mockResolvedValue(status),
    sync: jest.fn().mockResolvedValue(status),
    pause: jest.fn().mockResolvedValue(status),
    resume: jest.fn().mockResolvedValue(status),
  };
  const controller = new SubscriptionController(service as any);

  it('GET /me', async () => {
    await expect(controller.getMe('u1')).resolves.toBe(status);
    expect(service.getStatus).toHaveBeenCalledWith('u1');
  });

  it('POST /sync, /pause, /resume', async () => {
    await controller.sync('u1');
    await controller.pause('u1');
    await controller.resume('u1');
    expect(service.sync).toHaveBeenCalledWith('u1');
    expect(service.pause).toHaveBeenCalledWith('u1');
    expect(service.resume).toHaveBeenCalledWith('u1');
  });
});
