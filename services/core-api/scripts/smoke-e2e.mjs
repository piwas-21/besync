#!/usr/bin/env node
/**
 * Real-stack smoke test (T-029). Not part of CI: it needs a running API with a database and Redis.
 *
 *   pnpm smoke:e2e
 *
 * Two fresh users are created on every run. Each step prints PASS / FAIL / SKIP with the HTTP
 * status; the exit code is 1 when any step FAILs (SKIP never fails the run). At the end the two
 * users are removed again (see SMOKE_KEEP and "Cleanup" below).
 *
 * NO OUTBOUND MAIL. For a local run leave SMTP_HOST / SMTP_USER / SMTP_PASS / SMTP_PORT and
 * EMAIL_DEV_TRANSPORT UNSET: the API then has mail disabled (it logs a warning and registration
 * answers `emailVerificationSent: false`). Do not set EMAIL_DEV_TRANSPORT=ethereal: that sends real
 * mail to ethereal.email. The script cannot see the API's environment, but it FAILS the
 * registration step when the API reports `emailVerificationSent: true`, unless SMOKE_EXPECT_EMAIL=1
 * says a real mail server is intended (then set SMTP_HOST, SMTP_USER and SMTP_PASS on the API).
 *
 * Configuration (environment, see load/README.md for the load test counterpart):
 *   SMOKE_BASE_URL          API origin, default http://localhost:3000 (the /api/v1 prefix is added)
 *   SMOKE_DATABASE_URL      optional, LOCAL-ONLY helper: lets the script plant a known email
 *                           verification token (the API stores only its SHA-256 hash and email
 *                           delivery is off in a local stack). Unset: the verification step is SKIP.
 *   SMOKE_PACE_MS           pause before each HTTP call, default 600 (stays under the default
 *                           throttle of 3 req/s and 20 req/10 s); use 0 against NODE_ENV=test
 *   SMOKE_STORAGE_CONFIGURED=1  also exercise photo upload (needs real R2 storage, off by default)
 *   SMOKE_ALLOW_REMOTE=1    allow a non-local SMOKE_BASE_URL / SMOKE_DATABASE_URL (creates users!)
 *   SMOKE_EXPECT_EMAIL=1    the API is meant to send real mail: accept emailVerificationSent=true
 *   SMOKE_SKIP_REPORT=1     skip the "report B" step. Reports are real moderation records: against
 *                           a shared or production API they land in the moderation queue
 *   SMOKE_KEEP=1            do not remove the smoke users at the end
 *   SMOKE_JSON_OUT          also write the results as JSON to this path
 *
 * Cleanup (end of the run, also after a failure, best effort): with SMOKE_DATABASE_URL the two
 * users are deleted from the database (cascade removes their profiles, matches, messages, blocks
 * and reports). Without it, each user is asked to delete the account through POST /gdpr/delete,
 * which only DEACTIVATES it (personal data is purged after ACCOUNT_PURGE_AFTER_DAYS, default 30),
 * and the script says so. Redis keys (rate limits) expire on their own.
 *
 * No secrets are stored here; the passwords of the throw-away users are random per run and never
 * printed. Requires Node 18+ (global fetch), `pg` and `socket.io-client` (already dependencies of
 * this package).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const BASE_URL = (process.env.SMOKE_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API = `${BASE_URL}/api/v1`;
const DATABASE_URL = process.env.SMOKE_DATABASE_URL || '';
const PACE_MS = Number(process.env.SMOKE_PACE_MS ?? 600);
const STORAGE_CONFIGURED = process.env.SMOKE_STORAGE_CONFIGURED === '1';
const ALLOW_REMOTE = process.env.SMOKE_ALLOW_REMOTE === '1';
const EXPECT_EMAIL = process.env.SMOKE_EXPECT_EMAIL === '1';
const SKIP_REPORT = process.env.SMOKE_SKIP_REPORT === '1';
const KEEP_USERS = process.env.SMOKE_KEEP === '1';
const SOCKET_TIMEOUT_MS = 6000;

// ---------------------------------------------------------------------------------------------
// Safety: this script registers users; refuse a non-local target unless explicitly allowed.
// ---------------------------------------------------------------------------------------------

// Exactly these names, no wildcard: `*.localhost` is not trusted (a resolver may map it elsewhere).
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', 'host.docker.internal']);

function assertLocal(label, raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${label} is not a valid URL`);
  }
  // libpq-style `?host=` / `?hostaddr=` overrides the host part of the URL: the check below would
  // be meaningless, so such URLs are refused outright (even with SMOKE_ALLOW_REMOTE).
  for (const key of ['host', 'hostaddr']) {
    if (url.searchParams.has(key)) {
      throw new Error(`${label} has a "${key}" query parameter, which can redirect the connection; remove it`);
    }
  }
  const host = url.hostname;
  if (!LOCAL_HOSTS.has(host) && !ALLOW_REMOTE) {
    throw new Error(
      `${label} points at "${host}", which is not a local host. Set SMOKE_ALLOW_REMOTE=1 to run ` +
        'against it anyway (the smoke creates users and conversations).',
    );
  }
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
    .slice(0, 300);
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

/** One API call. Retries a 429 (rate limit) up to three times, honouring Retry-After. */
async function http(method, path, { token, body, headers } = {}) {
  const url = path.startsWith('http') ? path : `${API}${path}`;
  let res;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pace();
    res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status !== 429 || attempt === 3) break;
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

function assert(condition, message, status) {
  if (!condition) {
    const error = new Error(message);
    error.status = status;
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------
// Socket.IO helpers
// ---------------------------------------------------------------------------------------------

let ioClient;
function loadSocketClient() {
  if (ioClient !== undefined) return ioClient;
  try {
    ioClient = require('socket.io-client').io;
  } catch {
    ioClient = null;
  }
  return ioClient;
}

/** Connects to the /chat namespace with a Bearer header (never a query-string token). */
function connectSocket(token) {
  const io = loadSocketClient();
  if (!io) skip('socket.io-client is not installed');
  return new Promise((resolve, reject) => {
    const socket = io(`${BASE_URL}/chat`, {
      transports: ['websocket'],
      extraHeaders: { authorization: `Bearer ${token}` },
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error(`socket did not connect within ${SOCKET_TIMEOUT_MS} ms`));
    }, SOCKET_TIMEOUT_MS);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(new Error(`socket connect_error: ${error.message}`));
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

// ---------------------------------------------------------------------------------------------
// Local-only database helper (email verification token)
// ---------------------------------------------------------------------------------------------

/**
 * Plants a known verification token for `email`. The API stores only the SHA-256 hash of the
 * token it mails out, so with email delivery off the only way to complete the flow is to write a
 * token we know. Local databases only (see assertLocal); never part of production code paths.
 */
async function plantVerificationToken(email) {
  let Client;
  try {
    ({ Client } = require('pg'));
  } catch {
    skip('the "pg" package is not installed');
  }
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const user = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    assert(user.rowCount === 1, 'smoke user not found in the database (is SMOKE_DATABASE_URL the API database?)');
    const userId = user.rows[0].id;
    const raw = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    await client.query('DELETE FROM email_verification_tokens WHERE user_id = $1', [userId]);
    await client.query(
      "INSERT INTO email_verification_tokens (user_id, token, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [userId, hash],
    );
    return raw;
  } finally {
    await client.end();
  }
}

// ---------------------------------------------------------------------------------------------
// Scenario
// ---------------------------------------------------------------------------------------------

const runId = crypto.randomBytes(4).toString('hex');

function newUser(label) {
  return {
    label,
    email: `smoke-${runId}-${label}@smoke.example.test`,
    // satisfies the password policy; random per run, never printed
    password: `Sm0ke-${crypto.randomBytes(9).toString('base64url')}`,
    name: `Smoke ${label.toUpperCase()} ${runId}`,
  };
}

const A = newUser('a');
const B = newUser('b');
const sockets = {};

function bearer(user) {
  return need(user.token, `a login token for user ${user.label.toUpperCase()}`);
}

async function main() {
  assertLocal('SMOKE_BASE_URL', BASE_URL);
  if (DATABASE_URL) assertLocal('SMOKE_DATABASE_URL', DATABASE_URL);
  armed = true;

  console.log(`BeSync smoke test against ${API} (run ${runId}, pace ${PACE_MS} ms)\n`);

  // -- 1. Health
  await step('health', async () => {
    const res = expectStatus(await http('GET', '/health'), 200);
    return { status: res.status, detail: `status=${res.body?.status ?? '?'}` };
  });

  // -- 2. Register
  for (const user of [A, B]) {
    await step(`register user ${user.label.toUpperCase()}`, async () => {
      const res = expectStatus(
        await http('POST', '/auth/register', { body: { email: user.email, password: user.password } }),
        201,
      );
      assert(res.body?.token && res.body?.refreshToken, 'register response has no token pair', res.status);
      assert(!JSON.stringify(res.body).includes('passwordHash'), 'register response leaks passwordHash', res.status);
      user.id = res.body.user?.id;
      assert(user.id, 'register response has no user id', res.status);
      assert(
        res.body.emailVerificationSent !== true || EXPECT_EMAIL,
        'the API reports emailVerificationSent=true: it has a working mail transport and just sent a real ' +
          'mail. Start it without SMTP_* and EMAIL_DEV_TRANSPORT (mail disabled), or set SMOKE_EXPECT_EMAIL=1 on purpose',
        res.status,
      );
      return { status: res.status, detail: `emailVerificationSent=${res.body.emailVerificationSent}` };
    });
  }

  await step('register duplicate email is refused generically', async () => {
    const res = expectStatus(
      await http('POST', '/auth/register', { body: { email: A.email, password: A.password } }),
      400,
    );
    return { status: res.status };
  });

  // -- 3. Email verification
  for (const user of [A, B]) {
    await step(`email verification user ${user.label.toUpperCase()}`, async () => {
      if (!DATABASE_URL) {
        skip(
          'email delivery is off locally and the token is stored hashed; set SMOKE_DATABASE_URL ' +
            '(local DB) to plant a known token',
        );
      }
      need(user.id, 'a registered user');
      const raw = await plantVerificationToken(user.email);
      const res = expectStatus(await http('POST', '/auth/verify-email', { body: { token: raw } }), 200);
      return { status: res.status, detail: 'token planted through SMOKE_DATABASE_URL' };
    });
  }

  // -- 4. Login (wrong password first)
  await step('login with a wrong password is refused', async () => {
    const res = expectStatus(
      await http('POST', '/auth/login', { body: { email: A.email, password: `${A.password}x` } }),
      401,
    );
    return { status: res.status };
  });
  for (const user of [A, B]) {
    await step(`login user ${user.label.toUpperCase()}`, async () => {
      const res = expectStatus(
        await http('POST', '/auth/login', { body: { email: user.email, password: user.password } }),
        200,
      );
      assert(res.body?.token && res.body?.refreshToken, 'login response has no token pair', res.status);
      assert(res.body.expiresIn > 0, 'login response has no expiresIn', res.status);
      user.token = res.body.token;
      user.refreshToken = res.body.refreshToken;
      return { status: res.status, detail: `expiresIn=${res.body.expiresIn}s` };
    });
  }

  // -- 5. /auth/me
  await step('GET /auth/me without a token is 401', async () => {
    const res = expectStatus(await http('GET', '/auth/me'), 401);
    return { status: res.status };
  });
  for (const user of [A, B]) {
    await step(`GET /auth/me user ${user.label.toUpperCase()}`, async () => {
      const res = expectStatus(await http('GET', '/auth/me', { token: bearer(user) }), 200);
      assert(res.body?.email === user.email, 'me returned a different email', res.status);
      assert(!JSON.stringify(res.body).includes('passwordHash'), 'me leaks passwordHash', res.status);
      const verified = res.body.emailVerified === true;
      return { status: res.status, detail: `emailVerified=${verified}` };
    });
  }

  // -- 6. Profile create / update
  const profiles = [
    { user: A, body: { displayName: A.name, dateOfBirth: '1992-04-12', gender: 'woman', bio: 'smoke profile A', latitude: 52.3676, longitude: 4.9041, datingMode: 'LONG_TERM_PARTNER' } },
    { user: B, body: { displayName: B.name, dateOfBirth: '1990-09-30', gender: 'man', bio: 'smoke profile B', latitude: 52.0907, longitude: 5.1214, datingMode: 'LONG_TERM_PARTNER' } },
  ];
  for (const { user, body } of profiles) {
    await step(`profile create user ${user.label.toUpperCase()}`, async () => {
      const res = expectStatus(await http('POST', '/profiles', { token: bearer(user), body }), 201);
      return { status: res.status };
    });
    await step(`profile update + read back user ${user.label.toUpperCase()}`, async () => {
      const bio = `updated by smoke ${runId}`;
      expectStatus(await http('PATCH', '/profiles/me', { token: bearer(user), body: { bio } }), 200);
      const res = expectStatus(await http('GET', '/profiles/me', { token: bearer(user) }), 200);
      assert(res.body?.bio === bio, 'GET /profiles/me did not return the updated bio', res.status);
      return { status: res.status };
    });
  }
  await step('profile create twice is a conflict', async () => {
    const res = expectStatus(await http('POST', '/profiles', { token: bearer(A), body: profiles[0].body }), 409);
    return { status: res.status };
  });

  // -- 7. Photos
  await step('photo list (empty)', async () => {
    const res = expectStatus(await http('GET', '/photos', { token: bearer(A) }), 200);
    assert(Array.isArray(res.body), 'GET /photos did not return an array', res.status);
    return { status: res.status, detail: `${res.body.length} photos` };
  });
  await step('photo upload (presigned URL, PUT, confirm)', async () => {
    if (!STORAGE_CONFIGURED) {
      skip('needs Cloudflare R2 storage (set SMOKE_STORAGE_CONFIGURED=1 against a stack that has it)');
    }
    const upload = expectStatus(
      await http('POST', '/photos/upload', { token: bearer(A), body: { contentType: 'image/jpeg' } }),
      201,
    );
    const { url: uploadUrl, photoId } = upload.body ?? {};
    assert(uploadUrl && photoId, 'upload response has no url / photoId', upload.status);
    // Minimal valid JPEG (SOI + EOI): enough for the storage object to exist.
    const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    assert(put.ok, `PUT to the presigned URL failed with HTTP ${put.status}`, put.status);
    const confirm = expectStatus(
      await http('POST', `/photos/${photoId}/confirm`, { token: bearer(A), body: { isPrimary: true } }),
      201,
    );
    return { status: confirm.status };
  });

  // -- 8. Discovery
  await step('discovery feed user A', async () => {
    const res = expectStatus(await http('GET', '/discovery/feed', { token: bearer(A) }), 200);
    assert(Array.isArray(res.body?.profiles), 'feed has no profiles array', res.status);
    assert(typeof res.body.remainingPicks === 'number', 'feed has no remainingPicks', res.status);
    assert(!res.body.profiles.some((p) => p.id === A.id), 'feed contains the requesting user', res.status);
    const sawB = res.body.profiles.some((p) => p.id === B.id);
    return { status: res.status, detail: `${res.body.profiles.length} profiles, user B in first page: ${sawB}` };
  });
  await step('discovery pass', async () => {
    const res = expectStatus(await http('POST', '/discovery/pass', { token: bearer(A), body: { toUserId: need(B.id, 'user B') } }), 200, 201);
    return { status: res.status };
  });

  // -- 9. Like / match
  await step('like A -> B (no match yet)', async () => {
    const res = expectStatus(await http('POST', '/discovery/like', { token: bearer(A), body: { toUserId: need(B.id, 'user B') } }), 200, 201);
    assert(res.body?.success === true && res.body.isMatch === false, 'first like should not match', res.status);
    return { status: res.status };
  });
  await step('like B -> A (mutual, match)', async () => {
    const res = expectStatus(await http('POST', '/discovery/like', { token: bearer(B), body: { toUserId: need(A.id, 'user A') } }), 200, 201);
    assert(res.body?.isMatch === true && res.body.matchId, 'mutual like should create a match', res.status);
    A.matchId = res.body.matchId;
    return { status: res.status, detail: 'match created' };
  });

  // -- 10. Conversation
  await step('create conversation (A) and fetch the same one (B)', async () => {
    const matchId = need(A.matchId, 'a match id');
    const first = expectStatus(await http('POST', `/chat/conversations/${matchId}`, { token: bearer(A) }), 201);
    assert(first.body?.conversationId, 'no conversationId returned', first.status);
    A.conversationId = first.body.conversationId;
    const second = expectStatus(await http('POST', `/chat/conversations/${matchId}`, { token: bearer(B) }), 200, 201);
    assert(second.body?.conversationId === A.conversationId, 'the second participant got a different conversation', second.status);
    return { status: first.status };
  });
  await step('conversation list for B has no email addresses', async () => {
    const conversationId = need(A.conversationId, 'a conversation');
    const res = expectStatus(await http('GET', '/chat/conversations', { token: bearer(B) }), 200);
    const list = Array.isArray(res.body) ? res.body : res.body?.conversations;
    assert(Array.isArray(list), 'conversation list is not an array', res.status);
    assert(list.some((c) => c.id === conversationId), 'conversation missing from the list', res.status);
    assert(!JSON.stringify(list).includes(A.email), 'conversation list leaks an email address', res.status);
    return { status: res.status };
  });

  // -- 11. Socket.IO realtime + chat
  for (const user of [A, B]) {
    await step(`socket connect user ${user.label.toUpperCase()}`, async () => {
      sockets[user.label] = await connectSocket(bearer(user));
      // The gateway authenticates asynchronously after the connect event.
      await sleep(400);
      return { detail: '/chat namespace' };
    });
  }
  for (const user of [A, B]) {
    await step(`socket join conversation user ${user.label.toUpperCase()}`, async () => {
      const socket = need(sockets[user.label], 'a connected socket');
      let ack;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        ack = await emitWithAck(socket, 'join_conversation', { conversationId: need(A.conversationId, 'a conversation'), foreground: true });
        if (ack?.success) break;
        await sleep(300);
      }
      assert(ack?.success === true, `join refused: ${JSON.stringify(ack)}`);
      return { detail: 'joined room' };
    });
  }
  const content = `hello from smoke ${runId}`;
  await step('chat: A sends, B receives over the socket', async () => {
    const socketA = need(sockets.a, 'a connected socket for A');
    const socketB = need(sockets.b, 'a connected socket for B');
    const received = waitForEvent(socketB, 'new_message');
    const ack = await emitWithAck(socketA, 'send_message', { conversationId: A.conversationId, content });
    assert(ack?.success === true, `send_message refused: ${JSON.stringify(ack)}`);
    const message = await received;
    assert(message.content === content, 'B received a different message body');
    assert(message.senderId === A.id, 'B received a message from the wrong sender');
    A.messageId = message.id;
    return { detail: 'new_message delivered to B' };
  });
  await step('chat: B reads the message over REST', async () => {
    const res = expectStatus(await http('GET', `/chat/conversations/${need(A.conversationId, 'a conversation')}/messages?limit=20`, { token: bearer(B) }), 200);
    const list = Array.isArray(res.body) ? res.body : res.body?.messages;
    assert(Array.isArray(list), 'message history is not an array', res.status);
    assert(list.some((m) => m.id === A.messageId && m.content === content), 'sent message not in the history', res.status);
    return { status: res.status, detail: `${list.length} message(s)` };
  });
  await step('chat: B marks it read, A gets the receipt', async () => {
    const socketA = need(sockets.a, 'a connected socket for A');
    const socketB = need(sockets.b, 'a connected socket for B');
    const receipt = waitForEvent(socketA, 'message_read');
    const ack = await emitWithAck(socketB, 'mark_read', { messageId: need(A.messageId, 'a message') });
    assert(ack?.success === true, `mark_read refused: ${JSON.stringify(ack)}`);
    const payload = await receipt;
    assert(payload.messageId === A.messageId && payload.readerId === B.id, 'receipt has the wrong ids');
    return { detail: 'message_read delivered to A' };
  });

  // -- 12. Vault
  const dealbreakers = {
    physical: { minAge: 25, maxAge: 40 },
    lifestyle: { acceptSmokers: false, acceptDrinkers: true },
    values: { relationshipGoals: ['LONG_TERM', 'LONG_TERM_PARTNER'] },
  };
  await step('vault: write then read back', async () => {
    const put = expectStatus(await http('PUT', '/vault', { token: bearer(A), body: { dealbreakers } }), 200);
    assert(put.body?.dealbreakers, 'PUT /vault returned no dealbreakers', put.status);
    const get = expectStatus(await http('GET', '/vault', { token: bearer(A) }), 200);
    assert(JSON.stringify(get.body?.dealbreakers) === JSON.stringify(dealbreakers), 'vault read does not match what was written', get.status);
    return { status: get.status, detail: 'round trip equals input' };
  });
  await step('vault: users are isolated (own data only, auth required)', async () => {
    expectStatus(await http('GET', '/vault'), 401);
    const before = expectStatus(await http('GET', '/vault', { token: bearer(B) }), 200, 204);
    assert(!before.body?.dealbreakers, "user B sees a vault before writing one (user A's?)", before.status);
    const own = { physical: { minAge: 30, maxAge: 50 }, lifestyle: { acceptSmokers: true } };
    expectStatus(await http('PUT', '/vault', { token: bearer(B), body: { dealbreakers: own } }), 200);
    const readB = expectStatus(await http('GET', '/vault', { token: bearer(B) }), 200);
    assert(JSON.stringify(readB.body?.dealbreakers) === JSON.stringify(own), "user B does not read back B's own vault", readB.status);
    const readA = expectStatus(await http('GET', '/vault', { token: bearer(A) }), 200);
    assert(JSON.stringify(readA.body?.dealbreakers) === JSON.stringify(dealbreakers), "user A's vault changed after B wrote theirs", readA.status);
    return { status: readA.status, detail: 'B starts empty, B writes and reads only B, A unchanged' };
  });

  // -- 13. Block and report
  await step('block B (A) and the conversation closes', async () => {
    // Listen before blocking: the eviction event can arrive before the HTTP answer
    const evicted = waitForEvent(need(sockets.b, 'a connected socket for B'), 'error');
    const block = expectStatus(await http('POST', '/safety/blocks', { token: bearer(A), body: { blockedUserId: need(B.id, 'user B') } }), 200, 201);
    const eviction = await evicted;
    assert(eviction?.code === 'CONVERSATION_UNAVAILABLE', `B's socket got an unexpected error event: ${JSON.stringify(eviction)}`);
    const list = expectStatus(await http('GET', '/safety/blocks', { token: bearer(A) }), 200);
    const entries = Array.isArray(list.body) ? list.body : list.body?.blocks;
    assert(JSON.stringify(entries).includes(B.id), 'block list does not contain user B', list.status);
    const history = await http('GET', `/chat/conversations/${A.conversationId}/messages`, { token: bearer(A) });
    assert([403, 404].includes(history.status), `history of a blocked conversation answered ${history.status}`, history.status);
    const ack = await emitWithAck(sockets.b, 'send_message', { conversationId: A.conversationId, content: 'after block' });
    assert(ack?.error, 'B could still send a message after the block');
    return { status: block.status, detail: `B evicted (${eviction.code}), history ${history.status}, send refused (${ack.code ?? 'no code'})` };
  });
  await step('discovery feed excludes the blocked user', async () => {
    const res = expectStatus(await http('GET', '/discovery/feed', { token: bearer(A) }), 200);
    assert(!res.body.profiles.some((p) => p.id === B.id), 'the blocked user is still in the feed', res.status);
    return { status: res.status };
  });
  await step('unblock B', async () => {
    const res = expectStatus(await http('DELETE', `/safety/blocks/${need(B.id, 'user B')}`, { token: bearer(A) }), 204);
    return { status: res.status };
  });
  await step('report B (also blocks)', async () => {
    if (SKIP_REPORT) skip('SMOKE_SKIP_REPORT=1: a report is a real moderation record');
    const res = expectStatus(
      await http('POST', '/safety/reports', { token: bearer(A), body: { reportedUserId: need(B.id, 'user B'), reason: 'OTHER', description: `smoke ${runId}` } }),
      201,
    );
    assert(res.body?.id && res.body.status === 'PENDING', 'report has no id / PENDING status', res.status);
    const list = expectStatus(await http('GET', '/safety/blocks', { token: bearer(A) }), 200);
    assert(JSON.stringify(list.body).includes(B.id), 'reporting did not block the reported user', list.status);
    return { status: res.status, detail: 'report PENDING, user blocked' };
  });

  // -- 14. Refresh token rotation (own login session, so A's main session stays intact)
  await step('refresh rotation, reuse detection and family revocation', async () => {
    const login = expectStatus(await http('POST', '/auth/login', { body: { email: A.email, password: A.password } }), 200);
    const rt1 = login.body.refreshToken;
    const r2 = expectStatus(await http('POST', '/auth/refresh', { body: { refreshToken: rt1 } }), 200);
    assert(r2.body?.refreshToken && r2.body.refreshToken !== rt1 && r2.body.token, 'rotation did not return a new pair', r2.status);
    const rt2 = r2.body.refreshToken;
    const r3 = expectStatus(await http('POST', '/auth/refresh', { body: { refreshToken: rt2 } }), 200);
    const rt3 = r3.body.refreshToken;
    const me = expectStatus(await http('GET', '/auth/me', { token: r3.body.token }), 200);
    assert(me.body?.email === A.email, 'refreshed access token does not work', me.status);
    // rt1 was rotated twice ago: replaying it is reuse and must kill the family
    expectStatus(await http('POST', '/auth/refresh', { body: { refreshToken: rt1 } }), 401);
    expectStatus(await http('POST', '/auth/refresh', { body: { refreshToken: rt3 } }), 401);
    return { status: 401, detail: 'rt1->rt2->rt3 ok; replay of rt1 is 401 and revokes rt3' };
  });

  // -- 15. Logout
  await step('logout A: tokens die and the socket is closed', async () => {
    const socketA = need(sockets.a, 'a connected socket for A');
    const closed = new Promise((resolve) => socketA.once('disconnect', resolve));
    const res = expectStatus(await http('POST', '/auth/logout', { token: bearer(A), body: { refreshToken: A.refreshToken } }), 200);
    expectStatus(await http('GET', '/auth/me', { token: A.token }), 401);
    expectStatus(await http('POST', '/auth/refresh', { body: { refreshToken: A.refreshToken } }), 401);
    const reason = await Promise.race([closed, sleep(4000).then(() => 'timeout')]);
    assert(reason !== 'timeout', 'the socket of the logged-out session stayed open', res.status);
    return { status: res.status, detail: 'access token 401, refresh token 401, socket disconnected' };
  });
  await step('logout everywhere B', async () => {
    const res = expectStatus(await http('POST', '/auth/logout-all', { token: bearer(B) }), 200);
    expectStatus(await http('GET', '/auth/me', { token: B.token }), 401);
    return { status: res.status };
  });

  for (const socket of Object.values(sockets)) socket.close();

  await cleanup();

  // -- Steps that need an external service never run in this smoke
  const external = [
    ['email delivery', 'not exercised: needs a real SMTP server. run the API without SMTP_* / EMAIL_DEV_TRANSPORT; registration only checks that it did not report a sent mail'],
    ['phone verification (SMS)', 'needs MessageBird'],
    ['selfie verification', 'needs AWS Rekognition'],
    ['Premium purchase / webhook', 'needs RevenueCat'],
    ['push notifications', 'needs Expo push'],
    ['social login (Google / Apple)', 'needs the provider token endpoints'],
    ['alignment (AI service)', 'needs the Python ai-service, not part of this smoke'],
  ];
  for (const [name, reason] of external) record('SKIP', name, undefined, reason);

  summarize();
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
  const emails = [A.email, B.email];
  if (KEEP_USERS) {
    record('SKIP', 'cleanup', undefined, `SMOKE_KEEP=1: users remain (${emails.join(', ')})`);
    return;
  }
  if (DATABASE_URL) {
    try {
      const { Client } = require('pg');
      const client = new Client({ connectionString: DATABASE_URL });
      await client.connect();
      try {
        const res = await client.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
        record('PASS', 'cleanup: smoke users deleted from the database', undefined, `${res.rowCount} user(s) removed, nothing remains (Redis rate-limit keys expire on their own)`);
      } finally {
        await client.end();
      }
    } catch (error) {
      record('SKIP', 'cleanup', undefined, `incomplete (${redact(error.message)}); users may remain: ${emails.join(', ')}`);
    }
    return;
  }
  // No database access: ask the API (soft delete: the account is deactivated, purged later)
  const deactivated = [];
  const remaining = [];
  for (const user of [A, B]) {
    try {
      const login = await http('POST', '/auth/login', { body: { email: user.email, password: user.password } });
      if (login.status !== 200) throw new Error(`login ${login.status}`);
      const del = await http('POST', '/gdpr/delete', { token: login.body.token, body: { password: user.password } });
      if (![200, 201].includes(del.status)) throw new Error(`delete ${del.status}`);
      deactivated.push(user.email);
    } catch {
      remaining.push(user.email);
    }
  }
  const detail =
    `${deactivated.length} account(s) deactivated through POST /gdpr/delete (rows remain until the purge job runs, ` +
    'ACCOUNT_PURGE_AFTER_DAYS)' + (remaining.length ? `; NOT removed: ${remaining.join(', ')}` : '');
  record(remaining.length ? 'SKIP' : 'PASS', 'cleanup: smoke users deactivated through the API', undefined, detail);
}

function summarize() {
  const count = (outcome) => results.filter((r) => r.outcome === outcome).length;
  const summary = { pass: count('PASS'), fail: count('FAIL'), skip: count('SKIP') };
  console.log(`\nSummary: ${summary.pass} PASS, ${summary.fail} FAIL, ${summary.skip} SKIP`);
  if (process.env.SMOKE_JSON_OUT) {
    fs.writeFileSync(process.env.SMOKE_JSON_OUT, JSON.stringify({ runId, base: API, summary, results }, null, 2));
  }
  for (const socket of Object.values(sockets)) socket.close();
  process.exit(summary.fail > 0 ? 1 : 0);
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
