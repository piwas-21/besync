# Alert rules: BeSync core API

Definitions only. No external service is configured by this repository. Pick the tools when the hosting target is chosen (T-032): Sentry for errors, the platform's uptime or load balancer checks for health, and a log or metrics backend for the rest. Thresholds are starting points for launch traffic; tune them after two weeks of real data. Related: [RUNBOOK.md](RUNBOOK.md), [ROLLBACK.md](ROLLBACK.md).

Severity: P1 pages someone immediately, P2 notifies within working hours or on call chat.

| # | Alert | Condition | Severity | Where to configure | First action |
| --- | --- | --- | --- | --- | --- |
| 1 | Sentry error-rate spike | More than 10 new events in 5 minutes, or event count more than 5 times the previous hour, or any new issue with level fatal | P2 (P1 if combined with alert 3) | Sentry project, Alerts: issue alert and metric alert on the EU project | RUNBOOK: Sentry noise; check the latest release |
| 2 | Health check failing | `GET /api/v1/health` (liveness) or `GET /api/v1/health/ready` (readiness; 503 names the failing dependency) not 200 for 3 consecutive checks at 30 second intervals | P1 | Hosting platform health or uptime monitor, plus the load balancer target health | RUNBOOK: Health check fails |
| 3 | 5xx rate | More than 2 percent of requests return 5xx over 5 minutes (minimum 50 requests) | P1 above 5 percent, otherwise P2 | Log or metrics backend using the Fastify request logs (`res.statusCode`), or the load balancer metrics | Check Sentry and the database; consider rollback |
| 4 | p95 latency | p95 request duration above 800 ms for 10 minutes (excluding WebSocket upgrades) | P2 | Load balancer metrics or the request logs (`responseTime`); compare with the baseline from T-030 | Check database load and Redis latency |
| 5 | RevenueCat webhook failures | 5 or more non-2xx responses on `POST /api/v1/webhooks/revenuecat` in 15 minutes; also configure the failure alert in the RevenueCat dashboard | P1 (users may have paid without Premium) | Log backend filter on the webhook route; RevenueCat integration alerts | RUNBOOK: RevenueCat webhook failures |
| 6 | Purge job failure | Any log line with `Account purge run failed`, or no `Account purge` completion line in 26 hours (the job runs daily at 03:00) | P2 (GDPR deadline risk if repeated) | Log backend: match on the message and on absence over 26 hours | RUNBOOK: Account purge job fails |
| 7 | Redis unreachable | Redis connection error lines for more than 5 minutes | P2 | Log backend, plus the Redis service's own monitor | RUNBOOK: Redis down |
| 8 | Device token cleanup failure | Error from the `device-token-cleanup` job (daily 04:00) | P3, daily review | Log backend | Check the database |

## Notes

- Logs are JSON, one object per line, so fields can be matched directly: `level` (`error`, `fatal`), `context`, `msg`, `reqId`. Request logs include the status code and response time.
- Never put user ids, emails or tokens into alert text or webhook payloads of the alerting tool.
- Review every alert once per month: if it never fires or fires without action, change the threshold or remove it.
- Metrics and tracing (for example OpenTelemetry) are out of scope for now; the p95 and 5xx rules use request logs or load balancer metrics.
