import type { LoggerService, LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context';
import { redactValue } from './redact';

type Write = (line: string) => void;

const LEVEL_NAME: Record<LogLevel, string> = {
  verbose: 'trace',
  debug: 'debug',
  log: 'info',
  warn: 'warn',
  error: 'error',
  fatal: 'fatal',
};

/**
 * Single-line JSON logger for production-like mode. Installed globally with `app.useLogger`, so
 * every existing Nest `Logger` call site emits {level, time, context, msg, reqId?} without change.
 * Message and extra fields pass through the redaction rules (no emails, tokens, auth headers).
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly levels: readonly LogLevel[],
    private readonly write: Write = (line) => process.stdout.write(`${line}\n`),
  ) {}

  log(message: unknown, ...params: unknown[]): void {
    this.emit('log', message, params);
  }
  error(message: unknown, ...params: unknown[]): void {
    this.emit('error', message, params);
  }
  warn(message: unknown, ...params: unknown[]): void {
    this.emit('warn', message, params);
  }
  debug(message: unknown, ...params: unknown[]): void {
    this.emit('debug', message, params);
  }
  verbose(message: unknown, ...params: unknown[]): void {
    this.emit('verbose', message, params);
  }
  fatal(message: unknown, ...params: unknown[]): void {
    this.emit('fatal', message, params);
  }

  private emit(level: LogLevel, message: unknown, params: unknown[]): void {
    if (!this.levels.includes(level)) return;
    // Nest convention: the last string parameter is the context; for errors a string before it is the stack.
    const strings = params.filter((p): p is string => typeof p === 'string');
    const context = strings.length > 0 ? strings[strings.length - 1] : undefined;
    const isError = level === 'error' || level === 'fatal';
    const stack = isError && strings.length > 1 ? strings[0] : undefined;
    const extra = params.filter((p) => typeof p !== 'string');
    const msg = message instanceof Error ? message.message : message;
    const entry = {
      level: LEVEL_NAME[level],
      time: new Date().toISOString(),
      context,
      reqId: currentRequestId(),
      msg: redactValue(msg),
      ...(stack ? { stack: redactValue(stack) } : {}),
      ...(extra.length > 0 ? { data: redactValue(extra.length === 1 ? extra[0] : extra) } : {}),
    };
    this.write(JSON.stringify(entry));
  }
}
