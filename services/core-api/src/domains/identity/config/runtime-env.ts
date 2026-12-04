/**
 * Runtime environment helpers shared by main.ts, the WebSocket gateway and the
 * identity services.
 *
 * Rule: anything that is not explicitly `development` or `test` behaves like
 * production. A missing or misspelt NODE_ENV must never turn Swagger on, drop the
 * CSP, open CORS or send mail through a throw-away SMTP account.
 *
 * @module Identity/Config
 */

const NON_PRODUCTION_ENVS = new Set(['development', 'test']);

const DEV_CORS_ORIGINS = [
  'http://localhost:3001',
  'http://localhost:8081',
  'http://localhost:8082',
  'http://localhost:19006',
];

const DEFAULT_PROD_CORS_ORIGINS = ['https://besync.app'];

/** True unless NODE_ENV is exactly `development` or `test` (case-insensitive). */
export function isProductionLike(nodeEnv: string | undefined): boolean {
  return !NON_PRODUCTION_ENVS.has((nodeEnv ?? '').trim().toLowerCase());
}

function parseOriginList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * Origins allowed by CORS, for REST and WebSocket alike.
 *
 * - Production-like: CORS_ORIGINS (comma separated), default https://besync.app.
 * - Development/test: the loopback origins of the local web builds, plus anything listed in
 *   CORS_ORIGINS (for example a LAN address of the dev machine). Native apps send no Origin
 *   header, so an Android emulator needs no entry.
 */
export function resolveCorsOrigins(env: NodeJS.ProcessEnv): string[] {
  const configured = parseOriginList(env.CORS_ORIGINS);
  if (!isProductionLike(env.NODE_ENV)) {
    return [...new Set([...DEV_CORS_ORIGINS, ...configured])];
  }
  return configured.length > 0 ? configured : DEFAULT_PROD_CORS_ORIGINS;
}

/**
 * Fastify `trustProxy` from the TRUST_PROXY env var.
 *
 *  - unset / empty / "false" / "0"  -> false (use the socket address; the safe default)
 *  - "true"                         -> true  (trust every hop; only behind a proxy you control)
 *  - "2"                            -> 2     (trust that many hops from the socket)
 *  - "10.0.0.0/8,172.16.0.0/12"     -> list of trusted proxy addresses / CIDRs
 *
 * Behind a load balancer without this, every request appears to come from the LB
 * and the per-IP throttler either blocks everybody or nobody.
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string[] {
  const raw = (value ?? '').trim();
  if (raw === '' || raw.toLowerCase() === 'false' || raw === '0') return false;
  if (raw.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** What Fastify accepts as `trustProxy` (a bare hop count is no longer part of it). */
export type FastifyTrustProxy = boolean | string[] | ((address: string, hop: number) => boolean);

/**
 * Value to hand to Fastify for a parsed TRUST_PROXY.
 *
 * Fastify >= 5.12 treats a bare number as "trust nothing" (fail closed), which would silently
 * make every request look like it comes from the load balancer. A hop count is therefore turned
 * into an explicit trust function with the same meaning as before: trust the first N hops
 * counted from the socket. Like the old behaviour, it only holds when the app cannot be reached
 * directly (bypassing the proxy); with a known proxy range prefer the CIDR-list form.
 */
export function toFastifyTrustProxy(value: boolean | number | string[]): FastifyTrustProxy {
  if (typeof value === 'number') {
    return (_address, hop) => hop < value;
  }
  return value;
}

/**
 * Startup warning text when production-like (NODE_ENV production, unset or unknown) runs with
 * TRUST_PROXY unset or false; null otherwise.
 */
export function trustProxyWarning(env: NodeJS.ProcessEnv): string | null {
  if (isProductionLike(env.NODE_ENV) && parseTrustProxy(env.TRUST_PROXY) === false) {
    return (
      'TRUST_PROXY is not set (or false) in production: the client IP is the socket address. ' +
      'Behind a load balancer or reverse proxy every request then looks like it comes from the ' +
      'proxy, so per-IP rate limiting and the per-IP login lockout act on ONE shared address. ' +
      'Set TRUST_PROXY to the number of proxy hops (e.g. 1) or the proxy addresses, or leave it ' +
      'unset only if the app is exposed directly.'
    );
  }
  return null;
}
