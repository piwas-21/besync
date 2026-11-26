/**
 * Forced-update enforcement. Global so the chat gateway can inject the policy.
 * The configuration is read once, when the module is created (a bad value stops a production boot).
 *
 * @module Common/AppVersion
 */

import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { resolveAppVersionConfig } from './app-version.config';
import { AppVersionGuard } from './app-version.guard';
import { AppVersionPolicy } from './app-version.policy';

@Global()
@Module({
  providers: [
    {
      provide: AppVersionPolicy,
      useFactory: () => new AppVersionPolicy(resolveAppVersionConfig(process.env)),
    },
    { provide: APP_GUARD, useClass: AppVersionGuard },
  ],
  exports: [AppVersionPolicy],
})
export class AppVersionModule {}
