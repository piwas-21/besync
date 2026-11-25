import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import * as Sentry from '@sentry/node';

/** Only unexpected errors and 5xx HttpExceptions are worth reporting; 4xx are client errors. */
export function shouldReportException(exception: unknown): boolean {
  if (exception instanceof HttpException) {
    return exception.getStatus() >= HttpStatus.INTERNAL_SERVER_ERROR;
  }
  return true;
}

/**
 * Reports to Sentry, then delegates to Nest's default handling so client
 * responses are unchanged.
 */
@Catch()
export class SentryExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (shouldReportException(exception)) {
      Sentry.captureException(exception);
    }
    super.catch(exception, host);
  }
}
