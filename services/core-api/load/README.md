# Load test (autocannon)

Repeatable p95 baseline for four hot paths: `health`, `login`, `discovery` (feed), `chat` (message history).
It needs a running API **with a database** (T-029), so it is not part of CI. `autocannon` is a devDependency:
no global install.

## Run against a local stack

1. Start the API with a seeded database (`pnpm start:dev` or the Docker stack) and create a test user that has
   a conversation with at least one other user. Use throw-away test credentials, never real ones.
2. The default rate limits (3 req/s, 100 req/min per IP) will answer 429 to a load test. Start the API under test
   with `NODE_ENV=test` (permissive limits), or accept that the `statuses` column shows 429s and the numbers are
   meaningless.
3. In another shell, in `services/core-api`:

```bash
LOAD_EMAIL=loadtest@example.com LOAD_PASSWORD='<test password>' \
LOAD_CONVERSATION_ID=<conversation uuid> \
pnpm load:test              # all scenarios
pnpm load:test health       # or pick some: health login discovery chat
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `LOAD_BASE_URL` | `http://localhost:3000` | API origin (the `/api/v1` prefix is added) |
| `LOAD_EMAIL`, `LOAD_PASSWORD` | none | test account for `login`, `discovery`, `chat` (the token is fetched once per scenario) |
| `LOAD_CONVERSATION_ID` | none | conversation the test user belongs to, for `chat` |
| `LOAD_CONNECTIONS` | `10` | concurrent connections |
| `LOAD_DURATION_SECONDS` | `20` | duration per scenario |
| `LOAD_JSON_OUT` | none | also write the results as JSON to this path |

## Record p95

The runner prints a table with req/s, p50, **p95**, p99, max and the HTTP status counts per scenario (p95 is
computed from every response time, not taken from autocannon's histogram, which has no p95). Copy the p95 column
and the date, commit and connection count into your notes; check that `statuses` is all 2xx before trusting a row.
Exit code is 1 when a scenario could not run (for example login failed), 2 for an unknown scenario name.
