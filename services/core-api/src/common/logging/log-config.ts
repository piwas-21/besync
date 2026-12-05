import type { LogLevel } from '@nestjs/common';

export type AppLogLevel = 'verbose' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

const ORDER: readonly AppLogLevel[] = ['verbose', 'debug', 'info', 'warn', 'error', 'fatal'];

/**
 * LOG_LEVEL (verbose | debug | info | warn | error | fatal). Default: `info` in production-like
 * mode, `debug` in development. An unknown value falls back to the default.
 */
export function resolveLogLevel(raw: string | undefined, productionLike: boolean): AppLogLevel {
  const fallback: AppLogLevel = productionLike ? 'info' : 'debug';
  const value = raw?.trim().toLowerCase();
  return ORDER.find((level) => level === value) ?? fallback;
}

/** Nest level names enabled at or above `level` (Nest calls `info` "log"). */
export function nestLevelsFrom(level: AppLogLevel): LogLevel[] {
  const enabled = ORDER.slice(ORDER.indexOf(level));
  return enabled.map((l) => (l === 'info' ? 'log' : l)) as LogLevel[];
}

/** Level name understood by pino (Fastify's request logger). */
export function toPinoLevel(level: AppLogLevel): string {
  return level === 'verbose' ? 'trace' : level;
}
