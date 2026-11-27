#!/usr/bin/env node
/**
 * Cluster smoke test (T-058). Not part of CI: it needs TWO running core-api instances that share
 * one PostgreSQL database and one Redis, and proves that the state which must be shared between
 * instances really is.
 *
 *   pnpm smoke:cluster
 *
 * Each check prints PASS / FAIL / SKIP; the exit code is 1 when any check FAILs (SKIP never fails
 * the run) and 2 when the script could not start. Checks:
 *   1. chat: Socket.IO Redis adapter. User X is connected to instance A, user Y to instance B; a
 *      message sent by X arrives at Y, and one sent by Y arrives at X.
 *   2. rate limit: the per-IP throttler counts in Redis. Requests alternate A / B / A / B ...; the
 *      limit (3 per second) must trip at the 4th request, not at the 7th (which would mean each
 *      instance keeps its own counter).
 *   3. social nonce: a nonce issued on A (and one on B) exists in Redis under `social:nonce:*`.
 *      Consuming it needs a real Google / Apple ID token, so that part is SKIP.
 *   4. revoked refresh family: refresh rotation on A, replay of the old refresh token on B is
 *      refused, and the access token of the revoked family is then refused by BOTH instances
 *      (the revoked-family set in Redis).
 *   5. cron lease: SKIP, there is no HTTP way to trigger the daily jobs.
 *
 * NO OUTBOUND CALLS. Start both instances with SMTP_*, EMAIL_DEV_TRANSPORT, SENTRY_DSN,
 * POSTHOG_API_KEY, MESSAGEBIRD_API_KEY and AWS_* UNSET (mail disabled, no telemetry, no SMS), the
 * same JWT_SECRET and VAULT_ENCRYPTION_SECRET on both, and the same DATABASE_URL and REDIS_URL.
 * Registration FAILS when an instance reports `emailVerificationSent: true`, as in smoke-e2e.
 *
 * Configuration (environment):
 *   SMOKE_BASE_URL_A / SMOKE_BASE_URL_B   origins of the two instances (required, no /api/v1)
 *   SMOKE_DATABASE_URL    the database both instances use. Lets the script plant an email
 *                         verification token and remove its users at the end. Unset: verification
 *                         is SKIP and the users are only deactivated through POST /gdpr/delete.
 *   SMOKE_REDIS_URL       the Redis both instances use. Needed for check 3 (SKIP without it) and
 *                         for the Redis assertion of check 4; also used to delete the keys the
 *                         script created.
 *   SMOKE_PACE_MS         pause before each paced HTTP call, default 600 (the throttler allows
 *                         3 req/s and 20 req/10 s per IP, and both instances share that counter)
 *   SMOKE_ALLOW_REMOTE=1  allow non-local API URLs (creates users!)
 *   SMOKE_ALLOW_REMOTE_DATA=1  separately allow a non-local SMOKE_DATABASE_URL / SMOKE_REDIS_URL
 *                         (the cleanup DELETEs users in that database)
 *   SMOKE_KEEP=1          do not remove the smoke users at the end
 *   SMOKE_JSON_OUT        also write the results as JSON to this path
 *
 * Cleanup (end of the run, also after a failure, best effort): the two users are deleted from the
 * database (cascade removes profiles, matches, messages), as smoke-e2e does, and the Redis keys
 * created for check 3 and 4 are deleted. Rate-limit keys expire on their own (at most a minute).
 *
 * No secrets are stored here; passwords of the throw-away users are random per run and never
 * printed. Requires Node 18+ (global fetch), `pg`, `ioredis` and `socket.io-client` (already
 * dependencies of this package).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const strip = (value) => (value || '').replace(/\/+$/, '');
const INSTANCES = {
  A: { name: 'A', base: strip(process.env.SMOKE_BASE_URL_A) },
  B: { name: 'B', base: strip(process.env.SMOKE_BASE_URL_B) },
};
const DATABASE_URL = process.env.SMOKE_DATABASE_URL || '';
const REDIS_URL = process.env.SMOKE_REDIS_URL || '';
const PACE_MS = Number(process.env.SMOKE_PACE_MS ?? 600);
const ALLOW_REMOTE = process.env.SMOKE_ALLOW_REMOTE === '1';
const ALLOW_REMOTE_DATA = process.env.SMOKE_ALLOW_REMOTE_DATA === '1';
const KEEP_USERS = process.env.SMOKE_KEEP === '1';
const SOCKET_TIMEOUT_MS = 6000;

// The throttler's `short` bucket (app.module.ts): 3 requests per second per IP and route.
const SHORT_LIMIT = 3;
const HAMMER_REQUESTS = 2 * SHORT_LIMIT + 2;

// ---------------------------------------------------------------------------------------------
// Safety: this script registers users; refuse a non-local target unless explicitly allowed.
// ---------------------------------------------------------------------------------------------

// Exactly these names, no wildcard: `*.localhost` is not trusted (a resolver may map it elsewhere).
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', 'host.docker.internal']);

/**
 * `allowFlag` is the opt-in variable that permits a non-local target: SMOKE_ALLOW_REMOTE for the
 * API URLs, SMOKE_ALLOW_REMOTE_DATA for the database and Redis (cleanup deletes users there).
 */
function assertLocal(label, raw, allowFlag = 'SMOKE_ALLOW_REMOTE') {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${label} is not a valid URL`);
  }
  // libpq-style `?host=` / `?hostaddr=` overrides the host part of the URL: refused outright.
  for (const key of ['host', 'hostaddr']) {
    if (url.searchParams.has(key)) {
      throw new Error(`${label} has a "${key}" query parameter, which can redirect the connection; remove it`);
    }
  }
  const allowed = allowFlag === 'SMOKE_ALLOW_REMOTE_DATA' ? ALLOW_REMOTE_DATA : ALLOW_REMOTE;
  if (!LOCAL_HOSTS.has(url.hostname) && !allowed) {
    throw new Error(
      `${label} points at "${url.hostname}", which is not a local host. Set ${allowFlag}=1 to ` +
        'run against it anyway (the smoke creates users and conversations, and deletes them again).',
    );
  }
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Identity of an instance for the "two different instances" guard: every loopback spelling
 * (localhost, 127.0.0.1, ::1) is one host, the port defaults by protocol, path and case are ignored.
 */
function instanceIdentity(raw) {
  const url = new URL(raw);
  const host = LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) ? 'loopback' : url.hostname.toLowerCase();
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  return `${url.protocol}//${host}:${port}`;
}

// ---------------------------------------------------------------------------------------------
// Result bookkeeping
// ---------------------------------------------------------------------------------------------

const results = [];

class Skip extends Error {}
const skip = (reason) => {
  throw new Skip(reason);
};

/** Removes anything token-shaped (JWTs, long base64url / hex strings) before text is printed. */
function redact(text) {
  return String(text)
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]')
    .replace(/[A-Za-z0-9_-]{40,}/g, '[token]')
    .slice(0, 400);
}

function record(outcome, name, status, detail) {
  results.push({ outcome, name, status: status ?? null, detail: detail ?? '' });
  const code = status ? ` [${status}]` : '';
  const text = detail ? `  ${detail}` : '';
  console.log(`${outcome.padEnd(4)}  ${name}${code}${text}`);
}

/** Runs one step. `fn` returns { status, detail } (or nothing) on success. */
async function step(name, fn) {
  try {
    const out = (await fn()) || {};
    record('PASS', name, out.status, out.detail);
    return true;
  } catch (error) {
    if (error instanceof Skip) {
      record('SKIP', name, undefined, error.message);
    } else {
      record('FAIL', name, error.status, redact(error.message));
    }
    return false;
  }
}

/** Throws a Skip when a value an earlier step should have produced is missing. */
function need(value, what) {
  if (!value) skip(`needs ${what} (an earlier step did not produce it)`);
  return value;
}

function assert(condition, message, status) {
  if (!condition) {
    const error = new Error(message);
    error.status = status;
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------

let lastCallAt = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pace() {
  const wait = lastCallAt + PACE_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCallAt = Date.now();
}

/**
 * One API call to `instance`. Paced (both instances share one per-IP rate limit, so one clock for
 * both); a 429 is retried up to three times honouring Retry-After unless `raw` is set.
 */
async function http(instance, method, path, { token, body, raw = false } = {}) {
  const url = `${instance.base}/api/v1${path}`;
  let res;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!raw) await pace();
    res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (raw || res.status !== 429 || attempt === 3) break;
    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2) * 1000);
  }
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, body: json, text };
}

function expectStatus(res, ...codes) {
  if (!codes.includes(res.status)) {
    const error = new Error(`expected HTTP ${codes.join(' or ')}, got ${res.status}: ${res.text}`);
    error.status = res.status;
    throw error;
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
// Socket.IO, Redis and database helpers (all optional dependencies of this package)
// ---------------------------------------------------------------------------------------------

function load(moduleName) {
  try {
    return require(moduleName);
  } catch {
    return null;
  }
}

/** Connects to the /chat namespace of `instance` with a Bearer header (never a query token). */
function connectSocket(instance, token) {
  const lib = load('socket.io-client');
  if (!lib) skip('socket.io-client is not installed');
  return new Promise((resolve, reject) => {
    const socket = lib.io(`${instance.base}/chat`, {
      transports: ['websocket'],
      extraHeaders: { authorization: `Bearer ${token}` },
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error(`socket did not connect to ${instance.name} within ${SOCKET_TIMEOUT_MS} ms`));
    }, SOCKET_TIMEOUT_MS);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(new Error(`socket connect_error on ${instance.name}: ${error.message}`));
    });
  });
}

/** Resolves with the first payload of `event`, or rejects after the timeout. */
function waitForEvent(socket, event, timeoutMs = SOCKET_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`no "${event}" event within ${timeoutMs} ms`));
    }, timeoutMs);
    function onEvent(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(event, onEvent);
  });
}

/** Emits with an acknowledgement callback. */
function emitWithAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no acknowledgement for "${event}"`)), SOCKET_TIMEOUT_MS);
    socket.emit(event, payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

let redisClient;
/** One shared ioredis connection, or null when SMOKE_REDIS_URL is unset or ioredis is missing. */
function redis() {
  if (redisClient !== undefined) return redisClient;
  const lib = REDIS_URL ? load('ioredis') : null;
  const Redis = lib?.default ?? lib?.Redis ?? lib;
  redisClient = Redis ? new Redis(REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: false }) : null;
  redisClient?.on('error', () => {
    // surfaced through the failing command, not as an unhandled event
  });
  return redisClient;
}

/**
 * Plants a known verification token for `email` (the API stores only the SHA-256 hash of the token
 * it mails out and mail is off locally). Local databases only (see assertLocal).
 */
async function plantVerificationToken(email) {
  const pg = load('pg');
  if (!pg) skip('the "pg" package is not installed');
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const user = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    assert(user.rowCount === 1, 'smoke user not found in the database (is SMOKE_DATABASE_URL the API database?)');
    const raw = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    await client.query('DELETE FROM email_verification_tokens WHERE user_id = $1', [user.rows[0].id]);
    await client.query(
      "INSERT INTO email_verification_tokens (user_id, token, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [user.rows[0].id, hash],
    );
    return raw;
  } finally {
    await client.end();
  }
}

// ---------------------------------------------------------------------------------------------
// Scenario state
// ---------------------------------------------------------------------------------------------

const runId = crypto.randomBytes(4).toString('hex');

function newUser(label) {
  return {
    label,
    email: `smoke-cluster-${runId}-${label}@smoke.example.test`,
    // satisfies the password policy; random per run, never printed
    password: `Sm0ke-${crypto.randomBytes(9).toString('base64url')}`,
  };
}

const X = newUser('x');
const Y = newUser('y');
const sockets = {};
const redisKeysToDelete = [];
const sha256Hex = (value) => crypto.createHash('sha256').update(value).digest('hex');

const bearer = (user) => need(user.token, `a login token for user ${user.label.toUpperCase()}`);

/** Claims of a JWT payload (no verification: only used to read the `fid` claim back). */
function jwtClaims(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

// ---------------------------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------------------------

async function setupMatchedUsers() {
  const { A, B } = INSTANCES;

  // Register through both instances, so the shared database is exercised from the start.
  for (const [user, instance] of [[X, A], [Y, B]]) {
    await step(`setup: register user ${user.label.toUpperCase()} on ${instance.name}`, async () => {
      const res = expectStatus(
        await http(instance, 'POST', '/auth/register', { body: { email: user.email, password: user.password } }),
        201,
      );
      user.id = res.body?.user?.id;
      assert(user.id, 'register response has no user id', res.status);
      assert(
        res.body.emailVerificationSent !== true,
        `instance ${instance.name} reports emailVerificationSent=true: it has a working mail transport and ` +
          'just sent a real mail. Start it without SMTP_* and EMAIL_DEV_TRANSPORT',
        res.status,
      );
      return { status: res.status, detail: `emailVerificationSent=${res.body.emailVerificationSent}` };
    });
  }

  for (const [user, instance] of [[X, B], [Y, A]]) {
    await step(`setup: verify email of user ${user.label.toUpperCase()} on ${instance.name}`, async () => {
      if (!DATABASE_URL) skip('set SMOKE_DATABASE_URL (local DB) to plant a known verification token');
      need(user.id, 'a registered user');
      const raw = await plantVerificationToken(user.email);
      const res = expectStatus(await http(instance, 'POST', '/auth/verify-email', { body: { token: raw } }), 200);
      return { status: res.status, detail: 'token planted through SMOKE_DATABASE_URL' };
    });
  }

  // Log in on the instance that did NOT register the user: the account lives in the shared DB.
  for (const [user, instance] of [[X, B], [Y, A]]) {
    await step(`setup: login user ${user.label.toUpperCase()} on ${instance.name}`, async () => {
      const res = expectStatus(
        await http(instance, 'POST', '/auth/login', { body: { email: user.email, password: user.password } }),
        200,
      );
      assert(res.body?.token, 'login response has no access token', res.status);
      user.token = res.body.token;
      return { status: res.status, detail: 'registered on the other instance' };
    });
  }

  const profiles = [
    [X, A, { displayName: `Cluster X ${runId}`, dateOfBirth: '1992-04-12', gender: 'woman', bio: 'cluster smoke X', latitude: 52.3676, longitude: 4.9041, datingMode: 'LONG_TERM_PARTNER' }],
    [Y, B, { displayName: `Cluster Y ${runId}`, dateOfBirth: '1990-09-30', gender: 'man', bio: 'cluster smoke Y', latitude: 52.0907, longitude: 5.1214, datingMode: 'LONG_TERM_PARTNER' }],
  ];
  for (const [user, instance, body] of profiles) {
    await step(`setup: profile create user ${user.label.toUpperCase()} on ${instance.name}`, async () => {
      const res = expectStatus(await http(instance, 'POST', '/profiles', { token: bearer(user), body }), 201);
      return { status: res.status };
    });
  }

  await step('setup: like X -> Y on A, Y -> X on B makes a match', async () => {
    const first = expectStatus(
      await http(A, 'POST', '/discovery/like', { token: bearer(X), body: { toUserId: need(Y.id, 'user Y') } }),
      200,
      201,
    );
    assert(first.body?.isMatch === false, 'first like should not match', first.status);
    const second = expectStatus(
      await http(B, 'POST', '/discovery/like', { token: bearer(Y), body: { toUserId: need(X.id, 'user X') } }),
      200,
      201,
    );
    assert(second.body?.isMatch === true && second.body.matchId, 'mutual like should create a match', second.status);
    X.matchId = second.body.matchId;
    return { status: second.status, detail: 'match created' };
  });

  await step('setup: create conversation on A (X), fetch the same one on B (Y)', async () => {
    const matchId = need(X.matchId, 'a match id');
    const first = expectStatus(await http(A, 'POST', `/chat/conversations/${matchId}`, { token: bearer(X) }), 201);
    assert(first.body?.conversationId, 'no conversationId returned', first.status);
    X.conversationId = first.body.conversationId;
    const second = expectStatus(await http(B, 'POST', `/chat/conversations/${matchId}`, { token: bearer(Y) }), 200, 201);
    assert(second.body?.conversationId === X.conversationId, 'instance B returned a different conversation', second.status);
    return { status: first.status };
  });
}

async function checkChat() {
  const { A, B } = INSTANCES;
  await step('1. chat: socket X connects to A', async () => {
    sockets.x = await connectSocket(A, bearer(X));
    await sleep(400); // the gateway authenticates asynchronously after the connect event
    return { detail: `${A.base}/chat` };
  });
  await step('1. chat: socket Y connects to B', async () => {
    sockets.y = await connectSocket(B, bearer(Y));
    await sleep(400);
    return { detail: `${B.base}/chat` };
  });
  for (const label of ['x', 'y']) {
    await step(`1. chat: socket ${label.toUpperCase()} joins the conversation`, async () => {
      const socket = need(sockets[label], 'a connected socket');
      let ack;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        ack = await emitWithAck(socket, 'join_conversation', { conversationId: need(X.conversationId, 'a conversation'), foreground: true });
        if (ack?.success) break;
        await sleep(300);
      }
      assert(ack?.success === true, `join refused: ${JSON.stringify(ack)}`);
      return { detail: 'joined room' };
    });
  }

  const directions = [
    ['x', 'y', X, A, B],
    ['y', 'x', Y, B, A],
  ];
  for (const [from, to, sender, fromInstance, toInstance] of directions) {
    await step(`1. chat: ${from.toUpperCase()} sends on ${fromInstance.name}, ${to.toUpperCase()} receives on ${toInstance.name}`, async () => {
      const content = `cluster hello ${from} ${runId}`;
      const sendSocket = need(sockets[from], `a connected socket for ${from.toUpperCase()}`);
      const receiveSocket = need(sockets[to], `a connected socket for ${to.toUpperCase()}`);
      const received = waitForEvent(receiveSocket, 'new_message');
      const ack = await emitWithAck(sendSocket, 'send_message', { conversationId: X.conversationId, content });
      assert(ack?.success === true, `send_message refused: ${JSON.stringify(ack)}`);
      const message = await received;
      assert(message.content === content, 'the receiver got a different message body');
      assert(message.senderId === sender.id, 'the receiver got a message from the wrong sender');
      return { detail: `new_message crossed ${fromInstance.name} -> Redis adapter -> ${toInstance.name}` };
    });
  }
}

async function checkSocialNonce() {
  const { A, B } = INSTANCES;
  const name = '3. social nonce: issued on one instance is in the shared Redis';
  await step(name, async () => {
    const client = redis();
    if (!client) skip('set SMOKE_REDIS_URL (and have ioredis installed) to look into Redis');
    const lines = [];
    for (const instance of [A, B]) {
      const res = expectStatus(await http(instance, 'POST', '/auth/social/nonce', { body: { purpose: 'login' } }), 200, 201);
      const nonce = res.body?.nonce;
      assert(typeof nonce === 'string' && nonce.length >= 32, `instance ${instance.name} returned no nonce`, res.status);
      // The key holds only the SHA-256 of the nonce (the raw value is the secret)
      const key = `social:nonce:${sha256Hex(nonce)}`;
      redisKeysToDelete.push(key);
      const ttl = await client.pttl(key);
      assert(ttl > 0, `key social:nonce:* from instance ${instance.name} is not in Redis (pttl ${ttl})`, res.status);
      assert(ttl <= res.body.expiresIn * 1000, `ttl ${ttl} ms is longer than expiresIn ${res.body.expiresIn}s`, res.status);
      lines.push(`${instance.name}: key exists, ttl ${Math.round(ttl / 1000)}s`);
    }
    return { status: 200, detail: lines.join('; ') };
  });
  record(
    'SKIP',
    '3. social nonce: consume on the other instance',
    undefined,
    'consuming a nonce needs a real Google / Apple ID token (the nonce is only read after the token verifies)',
  );
}

async function checkRefreshFamily() {
  const { A, B } = INSTANCES;
  await step('4. refresh family: rotate on A, replay on B is refused, access token dead on A and B', async () => {
    need(X.id, 'a registered user');
    // Own login session so the session behind the sockets stays intact
    const login = expectStatus(await http(A, 'POST', '/auth/login', { body: { email: X.email, password: X.password } }), 200);
    const rt1 = login.body?.refreshToken;
    assert(rt1, 'login on A returned no refreshToken (is this the expected API version?)', login.status);
    const r2 = expectStatus(await http(A, 'POST', '/auth/refresh', { body: { refreshToken: rt1 } }), 200);
    const rt2 = r2.body.refreshToken;
    assert(rt2 && rt2 !== rt1, 'rotation on A did not return a new refresh token', r2.status);
    // rt2 is USED: replaying rt1 is then reuse (an unused successor would be a lost-response retry)
    const r3 = expectStatus(await http(A, 'POST', '/auth/refresh', { body: { refreshToken: rt2 } }), 200);
    const rt3 = r3.body.refreshToken;
    const at3 = r3.body.token;
    const fid = jwtClaims(at3).fid;
    assert(fid, 'the access token has no fid (family id) claim');

    expectStatus(await http(A, 'GET', '/auth/me', { token: at3 }), 200);
    expectStatus(await http(B, 'GET', '/auth/me', { token: at3 }), 200); // an A-issued token works on B

    expectStatus(await http(B, 'POST', '/auth/refresh', { body: { refreshToken: rt1 } }), 401);
    expectStatus(await http(B, 'POST', '/auth/refresh', { body: { refreshToken: rt3 } }), 401);
    // The access token B's reuse detection killed is refused on B and, through Redis, on A
    expectStatus(await http(B, 'GET', '/auth/me', { token: at3 }), 401);
    expectStatus(await http(A, 'GET', '/auth/me', { token: at3 }), 401);

    let redisDetail = 'SMOKE_REDIS_URL unset, Redis key not inspected';
    const client = redis();
    if (client) {
      const key = `token:revoked-family:${fid}`;
      redisKeysToDelete.push(key);
      assert((await client.exists(key)) === 1, 'the revoked-family key is not in Redis', 401);
      redisDetail = 'token:revoked-family:* exists in Redis';
    }
    return { status: 401, detail: `rt1 replay on B 401, successor rt3 401, access token 401 on A and B; ${redisDetail}` };
  });
}

/**
 * The per-IP throttler (3 req/s per route) counts in Redis. One round sends requests alternately
 * to A and B without pacing. Shared counter: the 4th request is the first 429. Per-instance
 * counters would let 6 through and trip at the 7th. A round that straddles a window boundary
 * shows neither and is repeated after the window has passed.
 */
async function checkRateLimit() {
  const { A, B } = INSTANCES;
  await step('2. rate limit: the limit trips at the shared count when alternating A / B', async () => {
    // The medium bucket (20 req / 10 s) must be empty, or it would trip earlier than the short one
    await sleep(10500);
    const rounds = [];
    for (let round = 1; round <= 3; round += 1) {
      const statuses = [];
      for (let i = 0; i < HAMMER_REQUESTS; i += 1) {
        const instance = i % 2 === 0 ? A : B;
        statuses.push((await http(instance, 'GET', '/health', { raw: true })).status);
      }
      const first429 = statuses.indexOf(429) + 1; // 1-based, 0 = never
      rounds.push(`[${statuses.join(' ')}]`);
      if (first429 === SHORT_LIMIT + 1) {
        return {
          status: 429,
          detail: `request ${first429} was the first 429 (limit ${SHORT_LIMIT}, shared across A and B); statuses ${statuses.join(' ')}`,
        };
      }
      await sleep(1500); // let the 1 s window and block end
    }
    const perInstance = SHORT_LIMIT * 2 + 1;
    throw new Error(
      `the limit did not trip at request ${SHORT_LIMIT + 1} in 3 rounds (a per-instance counter would trip at ` +
        `${perInstance}): ${rounds.join(' ')}`,
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Cleanup (best effort, runs once, also after a failure)
// ---------------------------------------------------------------------------------------------

let cleanedUp = false;
// Set once the target guards passed: an aborted start (refused URL) must never touch anything.
let armed = false;

async function cleanup() {
  if (cleanedUp || !armed) return;
  cleanedUp = true;
  for (const socket of Object.values(sockets)) socket.close();

  const client = redis();
  if (client && redisKeysToDelete.length > 0) {
    try {
      await client.del(...redisKeysToDelete);
    } catch {
      // keys expire on their own
    }
  }

  const emails = [X.email, Y.email];
  if (KEEP_USERS) {
    record('SKIP', 'cleanup', undefined, `SMOKE_KEEP=1: users remain (${emails.join(', ')})`);
    return;
  }
  if (DATABASE_URL) {
    try {
      const pg = load('pg');
      const db = new pg.Client({ connectionString: DATABASE_URL });
      await db.connect();
      try {
        const res = await db.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
        record('PASS', 'cleanup: smoke users deleted from the database', undefined, `${res.rowCount} user(s) removed`);
      } finally {
        await db.end();
      }
    } catch (error) {
      record('SKIP', 'cleanup', undefined, `incomplete (${redact(error.message)}); users may remain: ${emails.join(', ')}`);
    }
    return;
  }
  const deactivated = [];
  const remaining = [];
  for (const user of [X, Y]) {
    try {
      const login = await http(INSTANCES.A, 'POST', '/auth/login', { body: { email: user.email, password: user.password } });
      if (login.status !== 200) throw new Error(`login ${login.status}`);
      const del = await http(INSTANCES.A, 'POST', '/gdpr/delete', { token: login.body.token, body: { password: user.password } });
      if (![200, 201].includes(del.status)) throw new Error(`delete ${del.status}`);
      deactivated.push(user.email);
    } catch {
      remaining.push(user.email);
    }
  }
  record(
    remaining.length ? 'SKIP' : 'PASS',
    'cleanup: smoke users deactivated through the API',
    undefined,
    `${deactivated.length} account(s) deactivated through POST /gdpr/delete (purged after ACCOUNT_PURGE_AFTER_DAYS)` +
      (remaining.length ? `; NOT removed: ${remaining.join(', ')}` : ''),
  );
}

async function summarize() {
  const count = (outcome) => results.filter((r) => r.outcome === outcome).length;
  const summary = { pass: count('PASS'), fail: count('FAIL'), skip: count('SKIP') };
  console.log(`\nSummary: ${summary.pass} PASS, ${summary.fail} FAIL, ${summary.skip} SKIP`);
  if (process.env.SMOKE_JSON_OUT) {
    fs.writeFileSync(
      process.env.SMOKE_JSON_OUT,
      JSON.stringify({ runId, instances: [INSTANCES.A.base, INSTANCES.B.base], summary, results }, null, 2),
    );
  }
  redisClient?.disconnect();
  process.exit(summary.fail > 0 ? 1 : 0);
}

async function main() {
  for (const [label, instance] of Object.entries(INSTANCES)) {
    if (!instance.base) throw new Error(`SMOKE_BASE_URL_${label} is required (origin of instance ${label})`);
    assertLocal(`SMOKE_BASE_URL_${label}`, instance.base);
  }
  // No endpoint tells two processes apart cheaply, so the guard is the normalised host + port
  assert(
    instanceIdentity(INSTANCES.A.base) !== instanceIdentity(INSTANCES.B.base),
    'SMOKE_BASE_URL_A and SMOKE_BASE_URL_B point at the same instance (localhost, 127.0.0.1 and ::1 are one host); ' +
      'a run against one instance would prove nothing about sharing',
  );
  if (DATABASE_URL) assertLocal('SMOKE_DATABASE_URL', DATABASE_URL, 'SMOKE_ALLOW_REMOTE_DATA');
  if (REDIS_URL) assertLocal('SMOKE_REDIS_URL', REDIS_URL, 'SMOKE_ALLOW_REMOTE_DATA');
  armed = true;

  console.log(
    `BeSync cluster smoke test: A=${INSTANCES.A.base} B=${INSTANCES.B.base} (run ${runId}, pace ${PACE_MS} ms)\n`,
  );

  await step('health: both instances answer', async () => {
    for (const instance of Object.values(INSTANCES)) {
      expectStatus(await http(instance, 'GET', '/health'), 200);
    }
    return { status: 200 };
  });

  await setupMatchedUsers();
  await checkChat();
  await checkSocialNonce();
  await checkRefreshFamily();
  record('SKIP', '5. cron lease', undefined, 'no HTTP way to trigger the daily jobs; covered by cron-lock.service.spec.ts');
  for (const socket of Object.values(sockets)) socket.close();
  await checkRateLimit();

  await cleanup();
  await summarize();
}

main().catch(async (error) => {
  console.error(`Smoke test aborted: ${redact(error.message)}`);
  try {
    await cleanup();
  } catch {
    // best effort
  }
  process.exit(2);
});
