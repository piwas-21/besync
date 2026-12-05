/**
 * Boot-time reading of MIN_SUPPORTED_APP_VERSION and its per-platform overrides.
 */

import { resolveAppVersionConfig } from './app-version.config';

const env = (values: Record<string, string | undefined>) => values as NodeJS.ProcessEnv;
const logger = () => ({ warn: jest.fn() });

describe('resolveAppVersionConfig', () => {
  it.each([undefined, '', '   '])('leaves enforcement off when unset (%j)', (value) => {
    const log = logger();
    expect(
      resolveAppVersionConfig(
        env({ NODE_ENV: 'production', MIN_SUPPORTED_APP_VERSION: value }),
        log
      )
    ).toEqual({});
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('reads the default and both platform overrides', () => {
    const config = resolveAppVersionConfig(
      env({
        NODE_ENV: 'production',
        MIN_SUPPORTED_APP_VERSION: ' 1.4.0 ',
        MIN_SUPPORTED_APP_VERSION_IOS: '1.5.0',
        MIN_SUPPORTED_APP_VERSION_ANDROID: '1.3',
      }),
      logger()
    );
    expect(config.default).toEqual({ text: '1.4.0', parsed: [1, 4, 0] });
    expect(config.ios).toEqual({ text: '1.5.0', parsed: [1, 5, 0] });
    expect(config.android).toEqual({ text: '1.3', parsed: [1, 3, 0] });
  });

  it.each(['production', undefined, 'staging', ''])(
    'fails the boot on an invalid value when production-like (NODE_ENV=%j)',
    (nodeEnv) => {
      expect(() =>
        resolveAppVersionConfig(
          env({ NODE_ENV: nodeEnv, MIN_SUPPORTED_APP_VERSION: 'not-a-version' }),
          logger()
        )
      ).toThrow(/MIN_SUPPORTED_APP_VERSION must be a version like 1\.4\.0/);
    }
  );

  it.each(['MIN_SUPPORTED_APP_VERSION_IOS', 'MIN_SUPPORTED_APP_VERSION_ANDROID'])(
    'fails the boot on an invalid %s when production-like',
    (name) => {
      expect(() =>
        resolveAppVersionConfig(env({ NODE_ENV: 'production', [name]: '1.x' }), logger())
      ).toThrow(new RegExp(name));
    }
  );

  it.each(['development', 'test'])(
    'warns and disables the invalid value in NODE_ENV=%s, keeping the valid ones',
    (nodeEnv) => {
      const log = logger();
      const config = resolveAppVersionConfig(
        env({
          NODE_ENV: nodeEnv,
          MIN_SUPPORTED_APP_VERSION: 'oops',
          MIN_SUPPORTED_APP_VERSION_IOS: '2.0.0',
        }),
        log
      );
      expect(config.default).toBeUndefined();
      expect(config.ios?.text).toBe('2.0.0');
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(log.warn.mock.calls[0][0]).toMatch(/MIN_SUPPORTED_APP_VERSION must be/);
    }
  );
});
