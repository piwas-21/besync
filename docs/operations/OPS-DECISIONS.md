# RFC: production operations decisions (T-276)

**Status:** draft, waiting for Mahmut's review and decision. **Author:** Emre (with Claude). **Decider:** Mahmut and Emre together. **Date:** 2026-12-04.

The [operations plan](OPS-PLAN.md) (T-259..T-268) was written from an external plan and evaluated against the repository. Some choices in it were made by Emre's side alone. Before any T-259..T-268 work starts, Mahmut should check each choice, propose other services or approaches, and approve the roadmap. Nothing in this RFC is implemented.

**How to respond:** comment on the PR per section, or edit this file directly. Tick a box only when we both agree. When a section is decided, we write the decision in its "Decision" line and update [OPS-PLAN.md](OPS-PLAN.md) and the [ledger](../tasks/LEDGER.md).

**Notes on the facts below:**
- Prices were read from vendor pages on 2026-12-04. They are list prices, rounded and in the vendor's currency, and they change often.
- "Unverified" means we could not confirm a fact on the vendor's own page. Confirm it before signing up.
- "2 responders" means Emre and Mahmut.
- No personal details (phone numbers, emails, billing data) go into this file: the repository becomes public during CI windows.

## Summary of decisions

| # | Decision | Current recommendation | Phase |
|---|---|---|---|
| D1 | Secrets management, rotation owner | Keep Scaleway Secret Manager + External Secrets Operator | Already designed (T-040) |
| D2 | Uptime monitoring, on-call paging, status page | Better Stack, if its EU data region is confirmed; else PagerDuty EU + UptimeRobot | Launch (T-263) |
| D3 | Kill switch design and which features get one | Own DB table + Redis + admin endpoint | Pre-launch P0 (T-261) |
| D4 | Dependency check endpoint: scope and auth | Separate `/health/dependencies`, ops token, cached | Pre-launch P0 (T-260) |
| D5 | Synthetic user-flow checks, test-account policy | API-level checks first; tool open (Checkly vs Better Stack vs CronJob) | Launch (T-264) |
| D6 | Billing/quota alarm thresholds and recipients | 50/80/100 % of monthly budget, both of us | Pre-launch (T-262) |
| D7 | On-call rotation and SEV levels | Weekly rotation, 3 SEV levels | Launch (T-263, T-265) |
| D8 | SLO targets | 99.5 % availability for the first 3 months | Growth (T-266) |
| D9 | GDPR breach-notification ownership | One named decider plus a deputy | Launch (T-265) |
| D10 | Ops panel | None before launch | Growth (T-267) |
| D11 | Pentest vendor and timing | One fixed-scope NL/EU pentest before public launch or at growth | Growth (T-268) |
| D12 | Phase order and P0 items before launch | T-259 → T-260 + T-261 → T-262 → T-263..T-265 | All |

---

## D1. Secrets management and key-rotation owner

**Context.** Secrets are declared in Terraform with no values (`infra/scaleway/secrets.tf`) and copied into the cluster by External Secrets Operator (`deploy/k8s/base/externalsecrets.yaml`). Gitleaks runs in pre-commit and CI. Nobody owns key rotation yet: the plan only says rotation dates go into the service catalog (T-259).

| Option | EU data | Rough price (2 people) | Lock-in |
|---|---|---|---|
| **A. Scaleway Secret Manager + ESO** (current) | Yes: fr-par, nl-ams, pl-waw; same provider as the cluster | ~€0.04 per secret version per month + €0.03 per 10k API calls; ~€2/month for ~20 secrets. No free tier | Proprietary API, but ESO abstracts it: switching backend means changing the `SecretStore`, not the app |
| **B. Infisical Cloud (EU region) or self-hosted** | EU region available; self-host possible | Free: 5 identities, 3 environments. Pro: $20–23 per identity per month | Core open source (MIT); has its own k8s operator |
| **C. Doppler** | Unverified (pricing page says nothing; a third-party blog says EU only on enterprise) | Free: 3 users. Team: $21 per user per month | Closed SaaS |
| ~~HCP Vault Secrets~~ | — | End of sale 2025-06-30; shut down by 2026-07-01 at the latest | Not an option |

**Recommendation: A.** It is already designed, costs about €2 per month, adds no new vendor or sub-processor, and keeps secrets in the same EU provider as the data. Infisical's main extra is a nicer UI and secret syncs. ESO lets us switch later without app changes.

**Rotation owner (sub-decision).**
- Option 1: Emre owns all rotations; Mahmut is deputy.
- Option 2: split by area (for example Emre: infrastructure and database; Mahmut: third-party API keys).

In both options, the service catalog (T-259) holds each key's rotation interval and next date. There is also a quarterly reminder, and an immediate rotation after any leak or offboarding.

Sources: [Scaleway Secret Manager FAQ](https://www.scaleway.com/en/docs/secret-manager/faq/), [ESO Scaleway provider](https://external-secrets.io/latest/provider/scaleway/), [Infisical pricing](https://infisical.com/pricing), [Doppler pricing](https://www.doppler.com/pricing), [HCP Vault Secrets end of life](https://support.hashicorp.com/hc/en-us/articles/41802449287955-HCP-Vault-Secrets-End-Of-Life).

- [ ] Mahmut: secrets backend (A / B / C / other), and the rotation owner (1 / 2).
- Decision: _open_

## D2. Uptime monitoring, on-call paging and status page

**Context.** [ALERTS.md](ALERTS.md) defines the alerts, and Sentry covers errors (T-034). We still need three things: an external uptime check on `/health/ready`, a phone call for P1 alerts, and a public status page. The monitoring tool stores the responders' names, phone numbers and emails, so it is a GDPR processor.

| Option | EU data | Rough price (2 responders) | Phone calls | Lock-in |
|---|---|---|---|---|
| **A. Better Stack** (uptime + on-call + status page in one) | FAQ says EU by default; DPA and sub-processor regions **unverified** | Free: 10 monitors, 1 status page, no calls. Responder licence $29–34 per person per month → ~$58–68 | Unlimited calls/SMS with a responder licence | Low: monitors are simple to recreate |
| **B. PagerDuty (EU service region) + UptimeRobot + Instatus** | PagerDuty: EU region (Frankfurt/Ireland) chosen at sign-up, documented. UptimeRobot/Instatus: unverified | PagerDuty Free: 5 users, 100 call/SMS notifications per month. UptimeRobot Free: 50 monitors at 5 min (Solo €9 for 60 s). Instatus Free: 1 page | Within the 100 per month | Three tools to keep in sync |
| **C. Grafana Cloud IRM** | Unverified for IRM | Free for up to 3 active users; above that ~$19 platform fee + ~$20 per user | Included (limits unverified) | Low. Note: Grafana OnCall OSS was archived on 2026-03-24, so only the cloud version is an option |
| **D. incident.io On-call** | EU accounts: primary in Belgium, standby in the Netherlands, per incident.io's own blog; region is chosen at onboarding; confirm in writing | Free Basic: 1 team, 1 schedule; On-call $20 per user per month | Unverified | Medium; strongest for incident workflow, more than we need now |

**Recommendation: A, if Better Stack confirms its EU data region in writing before we sign up; otherwise B.** A gives one tool, one bill and one alarm drill. B is free and its EU region is the best documented, but it means three tools. C is a good free alternative if we later move metrics to Grafana.

Sources: [Better Stack pricing](https://betterstack.com/pricing), [Better Stack DPA](https://betterstack.com/dpa), [PagerDuty pricing](https://www.pagerduty.com/pricing/incident-management/), [PagerDuty service regions](https://support.pagerduty.com/docs/service-regions), [UptimeRobot pricing](https://uptimerobot.com/pricing/), [Instatus pricing](https://instatus.com/pricing), [Grafana OnCall maintenance mode](https://grafana.com/blog/grafana-oncall-maintenance-mode/), [Grafana Cloud IRM](https://grafana.com/products/cloud/irm), [incident.io pricing](https://incident.io/pricing), [incident.io GDPR guide](https://incident.io/blog/incident-io-gdpr-compliance-guide).

- [ ] Mahmut: tool (A / B / C / D / other); paid phone paging from launch, or free plans until we have users?
- Decision: _open_

## D3. Kill switch design and which features get a switch

**Context.** During an incident (abuse wave, provider outage, cost spike) we must be able to turn one feature off without a deploy. PostHog *client* flags cannot do this because mobile PostHog only runs after analytics consent (T-011). PostHog *server-side* flags with local evaluation in Node are not consent-gated, so they are a real option.

| Option | EU data | Rough price | Lock-in / risk |
|---|---|---|---|
| **A. Own table + Redis cache + admin endpoint** (current plan) | Our own database | Development time only (M-L task) | None. We build the audit log and an admin guard (`ADMIN_USER_IDS` already exists). Can run behind an OpenFeature interface |
| **B. PostHog server-side flags (local evaluation)** | PostHog EU cloud (already a sub-processor) | 1M flag requests per month free; local evaluation polls cost 1 (unchanged) or 10 (changed) requests | Turning a switch off depends on PostHog being reachable; the last definitions stay cached in memory, but by default a restarted pod has none (an external cache can be configured). Audit and access live in PostHog |
| **C. Unleash or Flagsmith, self-hosted in our cluster** | Our cluster | Unleash OSS free but limited to 1 project, 2 environments, no RBAC (paid $75 per seat); Flagsmith: self-host listed under Enterprise on its pricing page | Open source, OpenFeature providers; one more service to run and secure |
| D. GrowthBook (self-host or cloud) | Self-host yes; cloud EU unverified | Free self-host; Pro $40 per seat | Open source; built for experiments more than kill switches |

**Recommendation: A**, wrapped in a small interface so we can move to B or C later. A switch is a safety control: it must work when a third party is down, its changes must be audited in our own logs, and only our admins should be able to use it. Six boolean switches do not justify running another service.

**Failure behaviour (sub-decision).** Settle these in the architect pass of T-261:
- Read path: the API reads a switch from Redis with a short TTL (proposal: 10 s), falls back to the database, and then to the last value held in memory. A change takes effect within that TTL.
- If both Redis and the database are down, every switch keeps its last known value. With no known value, it stays "on" (fail open), because the API cannot serve these features without the database anyway.
- Break glass: a switch must be flippable at night without a working user login. Two candidates: (1) the ops token from D4 on a separate admin route, or (2) a documented SQL `UPDATE` through the database console, which the audit log records afterwards.

**Switch list (sub-decision).** The proposed switches are: new sign-ups, photo upload, voice/chat media, Premium purchase, AI alignment, and Sync Signals. When a switch is off, the API returns a stable error code and the app shows a short message and hides the entry point. Candidates to add or remove:
- phone verification (SMS cost);
- selfie verification;
- push notifications;
- new conversations (with existing chats kept).

Sources: [PostHog pricing](https://posthog.com/pricing), [PostHog local evaluation](https://posthog.com/docs/feature-flags/local-evaluation), [Unleash pricing](https://www.getunleash.io/pricing), [Flagsmith pricing](https://www.flagsmith.com/pricing), [GrowthBook pricing](https://www.growthbook.io/pricing), [OpenFeature ecosystem](https://openfeature.dev/ecosystem).

- [ ] Mahmut: design (A / B / C / D), the failure behaviour and break-glass path, and the final switch list.
- Decision: _open_

## D4. Dependency check endpoint: scope and auth

**Context.** `/health/ready` checks only PostgreSQL and Redis on purpose: if a third-party outage failed readiness, Kubernetes would take healthy pods out of service. We still want one place that shows whether R2, the AI service, RevenueCat, MessageBird, SMTP and Expo push work (T-260).

**Options:**
- A. A separate `GET /health/dependencies`, protected by an ops token (a static secret in Secret Manager, sent as a header), cached for 60 s or more and rate-limited. It returns status and latency per dependency, never values. Not used by Kubernetes probes.
- B. The same endpoint, but behind admin JWT (`ADMIN_USER_IDS`) instead of a token. Better Stack and the synthetic checks could then not call it without a user session.
- C. No endpoint: check each provider's status page plus Sentry errors only. Simpler, but slower to diagnose, and nothing to monitor.

**Recommendation: A.** Scope: the checks listed in T-260. MessageBird balance and RevenueCat key validity count as "degraded", not "down". Rotate the token with the other secrets.

- [ ] Mahmut: option (A / B / C), the list of dependencies, and whether a low SMS balance should page or only notify.
- Decision: _open_

## D5. Synthetic user-flow checks and test-account policy

**Context.** `/health/ready` can be green while login or messaging is broken. T-264 proposes a scenario every 10 minutes: test-account login → profile → discover → send a message. GitHub Actions cron is not an option: the repository is private with a $0 Actions budget.

| Option | EU | Rough price | Notes |
|---|---|---|---|
| A. Checkly (Playwright/API checks) | Frankfurt and London check locations; data residency unverified (a us-east-1 fallback is mentioned) | Hobby free: 1,000 browser + 10,000 API runs per month, hard stop at the limit; Starter $24 | An API check every 10 min from one location ≈ 4,300 runs per month fits in Hobby; a browser check does not |
| B. Better Stack Playwright monitors | Region unverified | $1 per 100 Playwright minutes, no free allowance | Same tool as D2-A |
| C. Own Playwright/API script as a Kubernetes CronJob | Our cluster (EU) | Cluster resources only | Cannot see an outage of the whole cluster or ingress; needs its own alert path (heartbeat to the uptime tool) |

**Recommendation:** start with **API-level** checks rather than a browser, because the client is a native app and the API is what breaks. Use A (Checkly Hobby) or B, decided together with D2. Add C only if we need more steps than the free tier allows.

**Test-account policy (sub-decision).**
- Two fixed test accounts per environment, flagged in the database (for example `isSyntheticTest`).
- These accounts are excluded from matching, Discover, analytics, metrics and emails, and they only message each other.
- Their credentials are stored in Secret Manager, and they are not admins.
- In production, the check sends at most one message per run, and the purge job keeps these accounts.

- [ ] Mahmut: tool (A / B / C), whether checks run in production or staging only, and the test-account rules.
- Decision: _open_

## D6. Billing and quota alarm thresholds, and who receives them

**Context.** T-262 covers budget alerts at Scaleway, OpenAI/Gemini, MessageBird (balance and auto top-up), Sentry and PostHog. No thresholds or recipients are set yet.

**Options for thresholds:**
- A. Each provider at 50 %, 80 % and 100 % of a monthly budget we set per provider. Hard spend caps where the provider supports them (Sentry and PostHog have spend limits; whether OpenAI and Gemini offer a hard cap or only alerts is unverified). MessageBird auto top-up with a low-balance alert.
- B. Only 80 % and 100 %, and no hard caps (risk of a surprise bill).
- C. Hard caps only (risk that a feature stops at a bad moment; the kill switches from D3 are then the controlled way to stop it).

**Options for recipients:**
- 1. Both of us, by email.
- 2. Both by email, and the 100 % alert also pages the on-call phone.
- 3. The account owner only.

**Recommendation: A with recipients 2.** The money is shared, so both of us should see it. A 100 % alert can mean abuse (SMS pumping, scraping), so it should page.

- [ ] Mahmut: thresholds (A / B / C), the monthly budget per provider, and the recipients (1 / 2 / 3).
- Decision: _open_

## D7. On-call rotation and SEV levels

**Context.** We are two people. [ALERTS.md](ALERTS.md) uses P1–P3, and the plan (T-263/T-265) uses SEV1–3. We should keep one scheme.

**Rotation options:**
- A. Weekly rotation, primary + secondary. A SEV1 escalates to the secondary after 15 minutes without acknowledgement.
- B. Both phones ring for every SEV1 (no rotation). Simple, but both of us are woken every time.
- C. Business hours only until we have paying users, and best effort at night.

**SEV levels (proposal):**
- SEV1: users cannot log in or chat, data is exposed, or payments are broken. Page now. Ack within 15 min. Status page update within 30 min.
- SEV2: a feature is degraded or a provider is down with a workaround. Notify. Look at it the same day.
- SEV3: minor or cosmetic. Next working day.

**Recommendation:** A after launch, C during a closed beta. Rename ALERTS.md's P1–P3 to SEV1–SEV3 so there is one scheme.

- [ ] Mahmut: rotation (A / B / C), the SEV definitions, and agreement to unify on SEV.
- Decision: _open_

## D8. SLO targets

**Context.** T-266 adds SLOs for login, message delivery and payments. We have no traffic data yet. Downtime allowed per 30 days (about the 4-week window): 99.0 % ≈ 7.2 h; 99.5 % ≈ 3.6 h; 99.9 % ≈ 43 min.

**Options:**
- A. 99.5 % availability, and 99 % of requests under 1 s (login, send message), over a 4-week rolling window, for the first 3 months. Then review.
- B. 99.9 % from the start (hard to keep with two people and no night rotation).
- C. No SLOs until we have 3 months of traffic; only the alerts in ALERTS.md.

The Google SRE workbook advises starting with a few SLIs, using current performance as the baseline, using a 4-week window, and writing an error-budget policy both sides agree to (for example: freeze features when the budget is used up).

**Recommendation: A**, plus a one-paragraph error-budget policy: when the budget is gone, we freeze feature work and spend on reliability until it recovers.

Sources: [Implementing SLOs](https://sre.google/workbook/implementing-slos/), [Example error budget policy](https://sre.google/workbook/error-budget-policy/).

- [ ] Mahmut: targets (A / B / C) and the error-budget policy.
- Decision: _open_

## D9. GDPR breach-notification ownership

**Context.** The order of steps is in [OPS-PLAN.md](OPS-PLAN.md#breach-notification-t-265). The controller must notify the Autoriteit Persoonsgegevens (AP) within 72 hours of becoming aware, unless the breach is unlikely to result in a risk. Users must be told without undue delay if the risk is high. The AP takes notifications through an online form on its website (confirm the current link there before we need it). GDPR does not name a person; the controller decides. We must decide who acts for the controller, including at night or during a holiday.

**Options:**
- A. One named decider (for example Emre) and a named deputy (Mahmut). Either one may notify alone if the other is unreachable for 12 hours.
- B. Both must agree before notifying, with the 72-hour clock in mind (risk of delay).
- C. An external privacy lawyer or DPO-as-a-service advises and files.

**Linked open question: do we need a DPO?** Art. 37 requires a DPO when the core activity is large-scale processing of special-category data. The Norwegian authority (Datatilsynet) has held that being a user of a dating app can reveal sexual orientation (Grindr decision). Whether BeSync is "large scale" at launch is a legal judgement we have not made. We should get legal advice and document the assessment.

**Recommendation: A**, plus a template notification and a breach register (Art. 33(5)) in the T-265 runbook. Ask a privacy lawyer about the DPO question before public launch.

Sources: [EDPB SME guide: data breaches](https://www.edpb.europa.eu/sme-data-protection-guide/data-breaches_en), [EDPB Guidelines 9/2022](https://www.edpb.europa.eu/system/files/2023-04/edpb_guidelines_202209_personal_data_breach_notification_v2.0_en.pdf), [EDPB: notify a data breach (NL)](https://www.edpb.europa.eu/contact/notify-a-data-breach_nl), [GDPR text (Art. 37)](https://eur-lex.europa.eu/eli/reg/2016/679/oj), [EDPB news: Norwegian DPA fines Grindr](https://www.edpb.europa.eu/news/national-news/2021/norwegian-dpa-imposes-fine-against-grindr-llc_en).

- [ ] Mahmut: owner model (A / B / C), who is decider and who is deputy, and whether we ask a lawyer about the DPO before launch.
- Decision: _open_

## D10. Ops panel

**Context.** An internal panel to view users, reports and switches. A panel that can take actions is a high-value attack target. The moderation queue already has admin endpoints (`ADMIN_USER_IDS`).

| Option | EU | Rough price | Lock-in |
|---|---|---|---|
| A. None before launch: Sentry + uptime tool + existing admin endpoints | — | €0 | — |
| B. Build our own later (T-267): read-only first, behind Cloudflare Access + passkey, audit log, actions limited to D3 switches | Our cluster | Development time | None |
| C. Low-code tool self-hosted in our cluster: Appsmith CE / ToolJet CE / Budibase | Our cluster | Free (open source community editions) | Low–medium |
| D. Retool cloud (EU) | EU cloud listed on pricing page | Free up to 5 users; Team ~€5–11 per user | Closed source; our DB credentials in a third party |

**Recommendation: A now, and revisit at growth (B or C).** We are two people, so the admin endpoints and the moderation queue are enough. If we need a UI, C is cheaper than B, but it puts a new internet-facing service next to production data. It must sit behind Cloudflare Access and use a read-only database role.

Sources: [Retool pricing](https://retool.com/pricing), [Appsmith pricing](https://www.appsmith.com/pricing), [Budibase pricing](https://budibase.com/pricing/), [ToolJet pricing](https://www.tooljet.com/pricing).

- [ ] Mahmut: option (A / B / C / D), and the trigger for revisiting it.
- Decision: _open_

## D11. Pentest vendor and timing

**Context.** T-268 is an external pentest covering API trilateration of location, presigned URL scope, and the auth/nonce flows. Test standards: OWASP ASVS for the API and OWASP MASVS/MASTG for the app.

**Options for vendor type:**
- A. A fixed-scope pentest by an NL/EU firm (for example Securify, Computest, Secura, Radically Open Security, Cure53). Prices are on request. Published NL benchmarks suggest roughly €6–9k for a web app with an API, plus €3–6k for a mobile app. Expect about €6–15k in total. This is an estimate, not a quote.
- B. A crowdsourced bug bounty (Intigriti, an EU company; YesWeHack; HackerOne). The platform fee is typically tens of thousands of euros per year, plus bounties. It fits a later stage, after a first pentest.
- C. Our own review only (OWASP checklists plus automated scanners), with no external test yet.

**Options for timing:**
- 1. Before public launch (after the closed beta).
- 2. At growth, once paying users exist (current plan).
- 3. After the first significant security change.

**Recommendation: A, at timing 1 if the budget allows, otherwise 2.** A dating app holds location and sensitive data, and a breach before the first external test would be hard to explain. Ask 2–3 firms for quotes with the same scope document.

Sources: [OWASP Mobile Application Security](https://owasp.org/www-project-mobile-app-security/), [Kolonell: pentest cost in Amsterdam (vendor blog)](https://kolonell.com/en/blog/web-application-penetration-test-cost-amsterdam-2026), [Intigriti: pentest vs bug bounty](https://www.intigriti.com/blog/business-insights/penetration-testing-vs-bug-bounty-programs), [HackerOne pricing](https://www.hackerone.com/pricing), [Radically Open Security FAQ](https://radicallyopensecurity.com/faq/).

- [ ] Mahmut: vendor type (A / B / C), timing (1 / 2 / 3), a budget ceiling, and any firms you know or prefer.
- Decision: _open_

## D12. Phase order and roadmap

**Current plan** (see [OPS-PLAN.md](OPS-PLAN.md)):

| Order | Phase | Tasks |
|---|---|---|
| 1 | Pre-launch P0 | T-259 service catalog → T-260 dependency endpoint, T-261 kill switches (in parallel) |
| 2 | Pre-launch | T-262 billing/quota alarms and status subscriptions |
| 3 | Launch (needs T-040 staging) | T-263 monitoring + on-call + status page + alarm drill (with T-034's Sentry rules), T-264 synthetic checks, T-265 incident + breach runbooks |
| 4 | Growth | T-266 SLOs, T-267 ops panel (deferred), T-268 pentest |

**Options:**
- A. Keep this order.
- B. Move T-265 (breach runbook) and the breach-owner part of D9 into pre-launch P0. They are cheap docs, and the 72-hour clock applies from the first real user.
- C. Move T-262 (billing alarms) into P0. A cost runaway can happen during the beta.

**Recommendation: A + B + C.**
- P0 before launch: T-259, T-260, T-261, T-262, and T-265.
- Launch: T-263 and T-264.
- Growth: T-266, T-267 and T-268, with T-268 earlier if D11 picks timing 1.

- [ ] Mahmut: order (A / with B / with C / your own), and the final P0 list.
- Decision: _open_

---

## What we deliberately did not adopt (challenge these)

- **Infisical** (or Doppler). It duplicates Scaleway Secret Manager + ESO, which is EU-hosted, defined in code and already designed. Its extra UI does not pay for one more vendor.
- **PostHog flags as kill switches.**
  - Client flags are consent-gated on mobile, so users who decline analytics would never get them.
  - Server-side local evaluation does work, but it puts a safety control in a third-party tool. By default, a restarted pod has no definitions while PostHog is unreachable, and the audit trail would live in PostHog. See D3-B.
- **Deep dependency checks in the Kubernetes readiness probe.** A third-party outage would take healthy pods out of service. We use a separate endpoint instead (D4).
- **Our own ops panel before launch.** The uptime tool, Sentry and the admin endpoints cover two people. A panel with actions is the most valuable attack target (D10).
- **A bug bounty programme now.** It is too expensive and too noisy before a first pentest (D11).
- **Grafana OnCall OSS (self-hosted).** It was archived on 2026-03-24, and phone and SMS delivery for self-hosted installs ended with it.
- **HCP Vault Secrets.** End of sale 2025-06-30; the service shut down by 2026-07-01 at the latest.
- **GitHub Actions cron for synthetic checks.** The repository is private with a $0 Actions budget.

## Open questions for Mahmut

1. Do you prefer a different tool for any of D1, D2, D3, D5 or D10? Do you have experience with one that we should weigh?
2. Paid phone paging (about $60–70 per month for Better Stack) from launch, or free tiers until there are paying users?
3. Are you willing to be on call every other week? What hours work for you?
4. Who is the breach decider and who is the deputy (D9)? Should we pay for a privacy lawyer now to settle the DPO question?
5. What is the monthly budget per provider (D6), and the total ops budget per month?
6. Should synthetic checks run in production with test accounts, or only in staging?
7. Pentest: before public launch or at growth? Do you have a budget ceiling or a firm you would like us to ask?
8. Do you agree to the P0 list in D12, or do you want to add or remove items?
9. Is anything missing from this RFC, for example backups/restore drills, log retention, or a DDoS/WAF choice?
