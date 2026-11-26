import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';
import * as Sentry from '@sentry/node';
import { shouldReportException } from './exception-filter';

/** A WsException is the handler's deliberate answer to the client, not a bug. */
export function shouldReportWsException(exception: unknown): boolean {
  return !(exception instanceof WsException) && shouldReportException(exception);
}

/**
 * WebSocket counterpart of SentryExceptionFilter (the global filter only sees HTTP).
 * Reports unexpected errors from gateway handlers, then delegates to Nest's default WS handling
 * so the client gets the same `exception` event as before. Nothing is attached to the report:
 * no message payload, no socket handshake; user data is stripped by the Sentry `beforeSend`
 * scrubber (scrubEvent), and Sentry.captureException is a no-op when monitoring is off.
 */
@Catch()
export class SentryWsExceptionFilter extends BaseWsExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (shouldReportWsException(exception)) {
      Sentry.captureException(exception);
    }
    super.catch(exception, host);
  }
}
