/**
 * Swagger metadata for the profile controller routes that carry long descriptions.
 *
 * @module Identity/Profile
 */

import { applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

export const ApiGetMyProfileDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get my profile',
      description:
        'Owner view. Includes `completeness`: { score: integer 0-100, items: all 11 checklist ' +
        'items in fixed order, each { key, done, weight, keyField } }. Derived on read; religion, ' +
        'politics and star sign are never counted.',
    }),
    ApiResponse({ status: 200, description: 'Profile retrieved successfully' }),
    ApiResponse({ status: 401, description: 'Unauthorized' }),
    ApiResponse({ status: 404, description: 'Profile not found' })
  );

export const ApiUpdateMyProfileDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Update my profile',
      description:
        'Partial update. Includes the profile details (height, job, city, lifestyle, languages, ' +
        'interests, looking for, star sign): null clears a scalar, null or [] clears a list. ' +
        'religion and politics are rejected here (400): use PUT /profiles/me/sensitive/:field. ' +
        'Moving your own position (latitude/longitude, on the ~1 km distance grid) is limited to 20 ' +
        'changes per 24 h: 429 with code LOCATION_RATE_LIMITED, nothing is written.',
    }),
    ApiResponse({ status: 200, description: 'Profile updated successfully' }),
    ApiResponse({ status: 400, description: 'Validation error' }),
    ApiResponse({ status: 401, description: 'Unauthorized' }),
    ApiResponse({ status: 404, description: 'Profile not found' }),
    ApiResponse({ status: 429, description: 'Too many position changes (LOCATION_RATE_LIMITED)' })
  );
