/**
 * Forced-update policy. Global so the chat gateway can inject it. The HTTP guard is not registered
 * here: AppModule registers it through APP_GLOBAL_GUARDS (src/app.guards.ts) so that it runs before
 * the rate limiter.
 * The configuration is read once, when the module is created (a bad value stops a production boot).
 *
 * @module Common/AppVersion
 */

import { Global, Module } from '@nestjs/common';
import { resolveAppVersionConfig } from './app-version.config';
import { AppVersionPolicy } from './app-version.policy';

@Global()
@Module({
  providers: [
    {
      provide: AppVersionPolicy,
      useFactory: () => new AppVersionPolicy(resolveAppVersionConfig(process.env)),
    },
  ],
  exports: [AppVersionPolicy],
})
export class AppVersionModule {}
