#!/usr/bin/env node
/**
 * Load-test runner (T-030). Not run in CI: needs a live API with a database.
 *
 *   node load/run.js [scenario ...]      scenarios: health login discovery chat (default: all runnable)
 *
 * Configuration is read from the environment, see load/README.md. No secrets are stored here.
 * Requires Node 18+ (global fetch) and the `autocannon` devDependency.
 */

'use strict';

const autocannon = require('autocannon');

const BASE_URL = (process.env.LOAD_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API = `${BASE_URL}/api/v1`;
const CONNECTIONS = Number(process.env.LOAD_CONNECTIONS || 10);
const DURATION = Number(process.env.LOAD_DURATION_SECONDS || 20);
const EMAIL = process.env.LOAD_EMAIL;
const PASSWORD = process.env.LOAD_PASSWORD;
const CONVERSATION_ID = process.env.LOAD_CONVERSATION_ID;

/** Nearest-rank percentile of an ascending-sorted array. */
function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

async function fetchToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login failed with HTTP ${res.status}`);
  const body = await res.json();
  const token = body.token;
  if (!token) throw new Error('login response has no token field');
  return token;
}

const needsCredentials = () => {
  if (!EMAIL || !PASSWORD) throw new Error('LOAD_EMAIL and LOAD_PASSWORD are required');
};

const SCENARIOS = {
  health: async () => ({ url: `${API}/health`, method: 'GET' }),
  login: async () => {
    needsCredentials();
    return {
      url: `${API}/auth/login`,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    };
  },
  discovery: async () => {
    needsCredentials();
    const token = await fetchToken();
    return { url: `${API}/discovery/feed`, method: 'GET', headers: { authorization: `Bearer ${token}` } };
  },
  chat: async () => {
    needsCredentials();
    if (!CONVERSATION_ID) throw new Error('LOAD_CONVERSATION_ID is required (a conversation the user belongs to)');
    const token = await fetchToken();
    return {
      url: `${API}/chat/conversations/${CONVERSATION_ID}/messages?limit=50`,
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
    };
  },
};

async function runScenario(name) {
  const request = await SCENARIOS[name]();
  const latencies = [];
  const statuses = {};
  const instance = autocannon({ ...request, connections: CONNECTIONS, duration: DURATION });
  instance.on('response', (_client, statusCode, _bytes, responseTime) => {
    latencies.push(responseTime);
    statuses[statusCode] = (statuses[statusCode] || 0) + 1;
  });
  const result = await new Promise((resolve, reject) => {
    instance.on('done', resolve);
    instance.on('error', reject);
  });
  latencies.sort((a, b) => a - b);
  return {
    scenario: name,
    requests: latencies.length,
    reqPerSec: result.requests.average,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: latencies.length ? latencies[latencies.length - 1] : null,
    statuses,
    errors: result.errors,
    timeouts: result.timeouts,
  };
}

async function main() {
  const requested = process.argv.slice(2);
  const names = requested.length > 0 ? requested : Object.keys(SCENARIOS);
  const unknown = names.filter((n) => !SCENARIOS[n]);
  if (unknown.length > 0) {
    console.error(`Unknown scenario: ${unknown.join(', ')}. Known: ${Object.keys(SCENARIOS).join(', ')}`);
    process.exit(2);
  }

  const results = [];
  let failed = false;
  for (const name of names) {
    try {
      console.log(`Running ${name} (${CONNECTIONS} connections, ${DURATION}s) against ${API} ...`);
      results.push(await runScenario(name));
    } catch (error) {
      failed = true;
      console.error(`Scenario ${name} failed: ${error.message}`);
    }
  }

  console.log('\nResults (record p95 in docs/operations once a database is available):');
  console.table(
    results.map((r) => ({
      scenario: r.scenario,
      requests: r.requests,
      'req/s': r.reqPerSec,
      'p50 ms': r.p50Ms,
      'p95 ms': r.p95Ms,
      'p99 ms': r.p99Ms,
      'max ms': r.maxMs,
      statuses: JSON.stringify(r.statuses),
      errors: r.errors + r.timeouts,
    })),
  );
  if (process.env.LOAD_JSON_OUT) {
    require('fs').writeFileSync(process.env.LOAD_JSON_OUT, JSON.stringify(results, null, 2));
  }
  process.exit(failed ? 1 : 0);
}

main();
