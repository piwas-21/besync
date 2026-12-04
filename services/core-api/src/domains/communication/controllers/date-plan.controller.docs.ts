/**
 * Swagger decorator bundles of the date plan controller (documentation only: no routes, guards or
 * pipes).
 *
 * @module Communication/DatePlanner
 */

import { applyDecorators, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

export const docSetAvailability = () =>
  applyDecorators(
    ApiOperation({ summary: 'Replace my free evenings (1-7 days, today .. today + 14)' }),
    ApiResponse({ status: 200, description: '{ myDates, overlap }; never the other set' })
  );

export const docGetAvailability = () =>
  applyDecorators(
    ApiOperation({ summary: 'My free evenings and the days we are both free' }),
    ApiResponse({ status: 200, description: '{ myDates, overlap }' })
  );

export const docGetPlan = () =>
  applyDecorators(
    ApiOperation({ summary: 'The current date plan (last 14 days), with my own check-in only' }),
    ApiResponse({ status: 200, description: '{ plan } (plan is null when there is none)' })
  );

export const docPropose = () =>
  applyDecorators(
    ApiOperation({ summary: 'Propose a date on a day we are both free; replaces an open plan' }),
    ApiResponse({ status: 201, description: '{ plan, message }' })
  );

export const docAccept = () =>
  applyDecorators(
    HttpCode(HttpStatus.OK),
    ApiOperation({ summary: 'Accept a proposal (only the other person)' })
  );

export const docDecline = () =>
  applyDecorators(
    HttpCode(HttpStatus.OK),
    ApiOperation({ summary: 'Decline a proposal (only the other person)' })
  );

export const docCancel = () =>
  applyDecorators(
    HttpCode(HttpStatus.OK),
    ApiOperation({ summary: 'Cancel a proposed or confirmed plan (either person)' })
  );

export const docSetCheckIn = () =>
  ApiOperation({ summary: 'Ask for one "how is your date going?" push at this time (mine only)' });

export const docRemoveCheckIn = () => ApiOperation({ summary: 'Remove my check-in' });
