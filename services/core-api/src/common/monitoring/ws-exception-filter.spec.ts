import { NotFoundException } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import * as Sentry from '@sentry/node';
import { SentryWsExceptionFilter, shouldReportWsException } from './ws-exception-filter';
import { ChatGateway } from '../../domains/communication/gateways/chat.gateway';

jest.mock('@sentry/node', () => ({ captureException: jest.fn(), init: jest.fn() }));

describe('SentryWsExceptionFilter', () => {
  const makeHost = () => {
    const client = { emit: jest.fn() };
    const host = new ExecutionContextHost([client, { secret: 'payload' }]);
    host.setType('ws');
    return { client, host };
  };

  beforeEach(() => (Sentry.captureException as jest.Mock).mockClear());

  it('decides what is worth reporting', () => {
    expect(shouldReportWsException(new WsException('bad input'))).toBe(false);
    expect(shouldReportWsException(new NotFoundException())).toBe(false);
    expect(shouldReportWsException(new Error('boom'))).toBe(true);
  });

  it('reports a non-WsException error with the bare error, and still answers the client', () => {
    const { client, host } = makeHost();
    const error = new Error('boom');

    new SentryWsExceptionFilter().catch(error, host as never);

    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledWith(error); // no payload, no extra context
    expect(client.emit).toHaveBeenCalledWith(
      'exception',
      expect.objectContaining({ status: 'error' })
    );
  });

  it('does not report a WsException but still answers the client', () => {
    const { client, host } = makeHost();

    new SentryWsExceptionFilter().catch(new WsException('bad input'), host as never);

    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith(
      'exception',
      expect.objectContaining({ status: 'error', message: 'bad input' })
    );
  });

  it('is registered on the chat gateway class', () => {
    const filters = Reflect.getMetadata('__exceptionFilters__', ChatGateway) as unknown[];
    expect(filters).toContain(SentryWsExceptionFilter);
  });
});
