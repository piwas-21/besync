/**
 * ProfilePauseController (T-075): routes, body validation, user scoping.
 */

import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { ProfilePauseController } from './profile-pause.controller';
import { SetProfilePauseDto } from '../dto/profile-pause.dto';

const service = { get: jest.fn(), set: jest.fn() };
const req = { user: { sub: 'user-1' } };

describe('ProfilePauseController', () => {
  const controller = new ProfilePauseController(service as never);

  beforeEach(() => jest.clearAllMocks());

  it('is mounted at /profile/pause with GET and PUT', () => {
    expect(Reflect.getMetadata(PATH_METADATA, ProfilePauseController)).toBe('profile');
    const proto = ProfilePauseController.prototype;
    expect(Reflect.getMetadata(PATH_METADATA, proto.get)).toBe('pause');
    expect(Reflect.getMetadata(METHOD_METADATA, proto.get)).toBe(RequestMethod.GET);
    expect(Reflect.getMetadata(PATH_METADATA, proto.set)).toBe('pause');
    expect(Reflect.getMetadata(METHOD_METADATA, proto.set)).toBe(RequestMethod.PUT);
  });

  it('GET reads the state of the authenticated user', async () => {
    service.get.mockResolvedValue({ paused: false, pausedAt: null });
    await expect(controller.get(req)).resolves.toEqual({ paused: false, pausedAt: null });
    expect(service.get).toHaveBeenCalledWith('user-1');
  });

  it('PUT sets the state of the authenticated user', async () => {
    const at = new Date();
    service.set.mockResolvedValue({ paused: true, pausedAt: at });
    await expect(controller.set(req, { paused: true })).resolves.toEqual({
      paused: true,
      pausedAt: at,
    });
    expect(service.set).toHaveBeenCalledWith('user-1', true);
  });

  it('the body must be a boolean', async () => {
    expect(await validate(plainToInstance(SetProfilePauseDto, { paused: true }))).toHaveLength(0);
    expect(await validate(plainToInstance(SetProfilePauseDto, { paused: 'yes' }))).not.toHaveLength(
      0
    );
    expect(await validate(plainToInstance(SetProfilePauseDto, {}))).not.toHaveLength(0);
  });
});
