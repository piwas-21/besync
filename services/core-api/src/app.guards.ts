/**
 * Global HTTP guards of the API, in the order they run. Nest runs APP_GUARD providers in
 * registration order, so the order lives in one list that AppModule spreads into its providers.
 *
 * The forced-update check comes first: an outdated build must get 426 (and update), not 429 from
 * an exhausted throttle bucket that it would only meet again after updating.
 */

import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppVersionGuard } from './common/app-version/app-version.guard';

export const APP_GLOBAL_GUARDS = [
  { provide: APP_GUARD, useClass: AppVersionGuard },
  // Global rate limiting: OWASP A07 brute force protection
  { provide: APP_GUARD, useClass: ThrottlerGuard },
] as const;
