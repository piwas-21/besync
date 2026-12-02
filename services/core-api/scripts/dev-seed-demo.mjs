#!/usr/bin/env node
/**
 * Local demo data for previewing the app (web or simulator) against a LOCAL core-api + Postgres.
 *
 *   DATABASE_URL=postgresql://...@127.0.0.1:55432/besync node scripts/dev-seed-demo.mjs
 *
 * Creates (idempotent: existing demo users are reused):
 * - a demo account to sign in with (email/password below — test values for local use only),
 * - four verified-email demo profiles with photos and prompts so Discover has content,
 * - a match with a short chat where it is the demo account's turn.
 *
 * Photos point at public placeholder images (picsum.photos). Refuses any non-local API or DB.
 * Never run against staging or production; these accounts have a known password.
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');

const API = process.env.DEMO_API_URL ?? 'http://localhost:3000/api/v1';
const DATABASE_URL = process.env.DATABASE_URL ?? '';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** Test credentials for the LOCAL demo only. */
export const DEMO_ACCOUNT = { email: 'demo@besync.test', password: 'BeSync-Demo-2026!' };
const OTHERS_PASSWORD = 'BeSync-Demo-Other-2026!';

const PEOPLE = [
  { key: 'demo', email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password, name: 'Alex', dob: '1993-03-02', gender: 'man', bio: 'Product designer. Weekend market runs and long dinners.', lat: 52.3584, lng: 4.8811 },
  { key: 'lotte', email: 'lotte@besync.test', password: OTHERS_PASSWORD, name: 'Lotte', dob: '1995-06-14', gender: 'woman', bio: 'Architect. Cycles everywhere. Wants kids someday.', lat: 52.3546, lng: 4.8936 },
  { key: 'noor', email: 'noor@besync.test', password: OTHERS_PASSWORD, name: 'Noor', dob: '1992-11-03', gender: 'woman', bio: 'Paediatric nurse, amateur baker, terrible at karaoke.', lat: 52.3702, lng: 4.8952 },
  { key: 'eva', email: 'eva@besync.test', password: OTHERS_PASSWORD, name: 'Eva', dob: '1990-01-21', gender: 'woman', bio: 'Teacher in Oost. Sunday swims, Saturday museums.', lat: 52.3625, lng: 4.9258 },
  { key: 'mira', email: 'mira@besync.test', password: OTHERS_PASSWORD, name: 'Mira', dob: '1994-08-09', gender: 'woman', bio: 'Data scientist who reads poetry on the ferry.', lat: 52.3889, lng: 4.9021 },
];

const PROMPTS = [
  { text: 'The way to win me over is…', category: 'LIGHT_FUN' },
  { text: 'A perfect Sunday looks like…', category: 'LIFESTYLE' },
  { text: 'In five years I hope to…', category: 'INTENTIONS' },
];

const ANSWERS = {
  lotte: ['Cook something you grew up eating and tell me the story behind it.', 'Slow coffee, a long bike ride along the Amstel, dinner with friends.', 'Have a home with a garden and a little one learning to ride a bike.'],
  noor: ['Make me laugh at my own bad jokes.', 'Bakery run, a long walk in Vondelpark, an early night.', 'Run my own small practice and start a family.'],
  eva: ['Ask what I am reading and actually want to know.', 'Open-water swim, then pancakes. Non-negotiable.', 'Live somewhere greener, still close to Amsterdam.'],
  mira: ['Send me a song that changed your mind about something.', 'Ferry to Noord, a book, and nowhere to be.', 'Be building something meaningful with someone kind.'],
  demo: ['Plan a picnic and remember the forks.', 'Market, cooking for friends, a film I have seen ten times.', 'Be settled, with a dog and a partner who likes long dinners.'],
};

function assertLocal(label, raw) {
  const url = new URL(raw);
  if (url.searchParams.has('host') || url.searchParams.has('hostaddr')) throw new Error(`${label} has a host override`);
  if (!LOCAL_HOSTS.has(url.hostname)) throw new Error(`${label} must point at a local host, got "${url.hostname}"`);
}

async function http(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, body: json };
}

async function verifyEmail(db, email) {
  const user = await db.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id;
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  await db.query('DELETE FROM email_verification_tokens WHERE user_id = $1', [userId]);
  await db.query(
    "INSERT INTO email_verification_tokens (user_id, token, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
    [userId, hash],
  );
  const res = await http('POST', '/auth/verify-email', { body: { token: raw } });
  if (res.status !== 200) throw new Error(`verify-email for ${email} returned ${res.status}`);
}

async function signIn(db, person) {
  let res = await http('POST', '/auth/register', { body: { email: person.email, password: person.password } });
  if (res.status === 201 || res.status === 200) {
    await verifyEmail(db, person.email);
  }
  res = await http('POST', '/auth/login', { body: { email: person.email, password: person.password } });
  if (res.status !== 200 && res.status !== 201) throw new Error(`login for ${person.email} returned ${res.status}`);
  const me = await http('GET', '/auth/me', { token: res.body.token });
  return { token: res.body.token, userId: me.body?.id ?? me.body?.user?.id };
}

async function ensureProfile(db, person, session) {
  const existing = await http('GET', '/profiles/me', { token: session.token });
  if (existing.status !== 200) {
    const res = await http('POST', '/profiles', {
      token: session.token,
      body: { displayName: person.name, dateOfBirth: person.dob, gender: person.gender, bio: person.bio, latitude: person.lat, longitude: person.lng, datingMode: 'LONG_TERM_PARTNER' },
    });
    if (res.status !== 201) throw new Error(`profile create for ${person.email} returned ${res.status}`);
  }
  const profile = await db.query('SELECT id FROM profiles WHERE user_id = $1', [session.userId]);
  return profile.rows[0].id;
}

async function ensurePhotos(db, profileId, key) {
  const count = await db.query('SELECT count(*)::int AS n FROM photos WHERE profile_id = $1', [profileId]);
  if (count.rows[0].n > 0) return;
  for (let i = 0; i < 3; i += 1) {
    await db.query('INSERT INTO photos (profile_id, url, is_primary, "order") VALUES ($1, $2, $3, $4)', [
      profileId,
      `https://picsum.photos/seed/besync-${key}-${i}/800/1000`,
      i === 0,
      i,
    ]);
  }
}

async function ensurePromptCatalog(db) {
  const ids = [];
  for (const [i, p] of PROMPTS.entries()) {
    const found = await db.query('SELECT id FROM prompts WHERE text = $1', [p.text]);
    if (found.rowCount > 0) {
      ids.push(found.rows[0].id);
    } else {
      const ins = await db.query('INSERT INTO prompts (text, category, sort_order) VALUES ($1, $2, $3) RETURNING id', [p.text, p.category, i]);
      ids.push(ins.rows[0].id);
    }
  }
  return ids;
}

async function ensurePrompts(db, profileId, key, promptIds) {
  const count = await db.query('SELECT count(*)::int AS n FROM profile_prompts WHERE profile_id = $1', [profileId]);
  if (count.rows[0].n > 0) return;
  for (const [i, promptId] of promptIds.entries()) {
    await db.query(
      'INSERT INTO profile_prompts (profile_id, prompt_id, answer, "order", updated_at) VALUES ($1, $2, $3, $4, now())',
      [profileId, promptId, ANSWERS[key][i], i],
    );
  }
}

async function ensureDemoChat(db, demo, lotte) {
  // Mutual like creates the match and conversation through the API (Lotte likes first, with a note).
  await http('POST', '/discovery/like', { token: lotte.token, body: { toUserId: demo.userId } });
  await http('POST', '/discovery/like', { token: demo.token, body: { toUserId: lotte.userId } });
  const match = await db.query(
    `SELECT id FROM matches WHERE (user1_id = $1 AND user2_id = $2) OR (user1_id = $2 AND user2_id = $1)`,
    [demo.userId, lotte.userId],
  );
  if (match.rowCount === 0) return 'no match (likes refused?)';
  // The app opens the conversation for a match on demand; do the same through the API.
  await http('POST', `/chat/conversations/${match.rows[0].id}`, { token: demo.token });
  const conv = await db.query('SELECT id FROM conversations WHERE match_id = $1', [match.rows[0].id]);
  if (conv.rowCount === 0) return 'no conversation (match not created)';
  const conversationId = conv.rows[0].id;
  const msgs = await db.query('SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1', [conversationId]);
  if (msgs.rows[0].n > 0) return 'chat already seeded';
  const lines = [
    [demo.userId, 'My grandmother’s börek. It takes an afternoon and a lot of patience. Fair warning.', 180],
    [lotte.userId, 'Patience is exactly the test. Which part does she never let anyone else do?', 120],
  ];
  for (const [sender, content, minutesAgo] of lines) {
    await db.query(
      `INSERT INTO messages (conversation_id, sender_id, content, expires_at, created_at)
       VALUES ($1, $2, $3, now() + interval '30 days', now() - ($4 || ' minutes')::interval)`,
      [conversationId, sender, content, String(minutesAgo)],
    );
  }
  return 'chat seeded (your turn)';
}

async function main() {
  if (!DATABASE_URL) throw new Error('Set DATABASE_URL to the LOCAL database');
  assertLocal('DEMO_API_URL', API);
  assertLocal('DATABASE_URL', DATABASE_URL);
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const promptIds = await ensurePromptCatalog(db);
    const sessions = {};
    for (const person of PEOPLE) {
      const session = await signIn(db, person);
      const profileId = await ensureProfile(db, person, session);
      await ensurePhotos(db, profileId, person.key);
      await ensurePrompts(db, profileId, person.key, promptIds);
      sessions[person.key] = session;
      process.stdout.write(`ok: ${person.name}\n`);
    }
    const chat = await ensureDemoChat(db, sessions.demo, sessions.lotte);
    process.stdout.write(`${chat}\nDemo sign-in: see DEMO_ACCOUNT in scripts/dev-seed-demo.mjs\n`);
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  process.stderr.write(`dev-seed-demo failed: ${err.message}\n`);
  process.exit(1);
});
