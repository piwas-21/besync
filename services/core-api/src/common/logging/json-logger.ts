import type { LoggerService, LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context';
import { describeError, redactValue } from './redact';

function looksLikeStack(text: string): boolean {
  return text.includes('\n') || /^\s*at\s/.test(text);
}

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
    private readonly write: Write = (line) => process.stdout.write(`${line}\n`)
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
    const strings = params.filter((p): p is string => typeof p === 'string');
    const isError = level === 'error' || level === 'fatal';
    // Nest convention: the last string is the context; for errors an earlier string is the stack.
    // A stack-looking string (multi-line or "at ...") is never taken as the context.
    const stackText = isError ? strings.find(looksLikeStack) : undefined;
    const plain = strings.filter((s) => s !== stackText);
    const context = plain.at(-1);
    // Without a stack-looking string, the first of several strings is taken as the stack.
    const fallbackStack = strings.length > 1 ? strings[0] : undefined;
    const stack = isError ? (stackText ?? fallbackStack) : undefined;
    const extra = params.filter((p) => typeof p !== 'string');
    const errorInfo = message instanceof Error ? describeError(message) : undefined;
    const entry = {
      level: LEVEL_NAME[level],
      time: new Date().toISOString(),
      context,
      reqId: currentRequestId(),
      msg: errorInfo ? errorInfo.message : redactValue(message),
      ...(errorInfo?.stack ? { stack: errorInfo.stack } : {}),
      ...(errorInfo?.code !== undefined ? { code: errorInfo.code } : {}),
      ...(stack && !errorInfo?.stack ? { stack: redactValue(stack) } : {}),
      ...(extra.length > 0 ? { data: redactValue(extra.length === 1 ? extra[0] : extra) } : {}),
    };
    this.write(JSON.stringify(entry));
  }
}
