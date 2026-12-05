# SonarQube Cloud CI authentication

Runbook for the `SonarQube Cloud` job in `.github/workflows/ci.yml` (project `piwas-21_besync`, organization `piwas-21`, issue #10). Only an organization admin (Emre or Mahmut) performs these steps. Agents never create, read, print or store a token.

Vendor facts below were read on 2026-12-05. Check the linked page again before acting.

## The credential

| | |
| --- | --- |
| Name | `SONAR_TOKEN` |
| Set in | GitHub Actions secrets, expected under `piwas-21/besync` > Settings > Secrets and variables > Actions. Not yet verified whether it is a repository or organization secret |
| Used by | the scan step, `scripts/ci/sonar-pr.sh` and `scripts/ci/sonar-release.py` |
| Needs | run analysis on the project, and read its quality gate and issues |
| Rotated by | Emre (owner); Mahmut as backup |
| Expiry | bootstrap credential: **2026-12-08**. Record each new date on issue #10 and in both owners' calendars, with a reminder 14 days before |

An expired or revoked token fails the scan, so `CI required` fails and merges stop. It does not let unchecked code through.

## Options

| Option | Plan | Expiry | Notes |
| --- | --- | --- | --- |
| [Personal access token](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens.md) | any | 7, 30, 60, 90 days or custom up to 1 year; without a date it is removed after 60 days without use | Tied to a person; deleted with the user. The tab is shown only to users signed in with GitHub |
| [Scoped Organization Token](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-organization/scoped-organization-tokens.md) | Team, Enterprise | chosen at creation, cannot be changed | Limited to selected projects. Which web API endpoints accept it varies |
| [Secretless (OIDC)](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/ci-based-analysis/secretless-analysis.md) | not stated | ephemeral, 30 to 120 minutes | Needs a bound project and an organization-wide switch that applies to every bound project. Any workflow on any branch of the repository can get a token. The token has Execute analysis only |

Recommendation:

- **Now:** a personal token with a 90-day expiry. Prefer an account that has only Browse and Execute analysis on this project. An admin's own token carries all of that person's rights and workflow runs from branches of this repository can use it, so treat it as a stop-gap and replace it at the next rotation.
- **Durable, on a Team plan:** a Scoped Organization Token for this project only, with Browse and Execute analysis, 90-day expiry.
- **Later:** secretless analysis, after confirming that `scripts/ci/sonar-pr.sh` can still read the gate and issues with its Execute-analysis-only token.

## Plan, visibility and binding

- The [Free plan](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans.md) allows private projects up to 50k lines of code, analyzes only the main branch and pull requests that target it, and has no Scoped Organization Tokens. BeSync was about 75k lines on 2026-12-05.
- A public project [cannot be bound to a private repository](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/administering-your-projects/changing-binding.md).
- The project's visibility, the plan and the binding are therefore one owner decision (see issue #10).
- Binding: project > Administration > General Settings > Repository binding. It needs Administer on the project and Create projects in the organization.

## Rotation

1. Create the new token (SonarQube Cloud: My account > Access Tokens, or the organization's Scoped Organization Tokens page). Do not paste it anywhere except step 2.
2. Update the `SONAR_TOKEN` repository secret in GitHub.
3. Verify in the next public CI window (see [AI-WORKFLOW](../AI-WORKFLOW.md#temporary-public-ci)): the `SonarQube Cloud` job passes, and on a pull request the log shows `Unresolved Sonar findings: 0`. A re-run of a passed job in a private repository cannot start.
4. Revoke the old token.
5. Record the new expiry date on issue #10 (the date only).

If step 3 fails with an authorization error, do not revoke anything yet: a GitHub secret cannot be read back. Create a fresh token of the previous type, put it in `SONAR_TOKEN`, then check the failed token's permissions and revoke it.

## What the check proves

- `CI required` needs every job, including `SonarQube Cloud`, to succeed. A skipped job (fork pull request) or a failed scan fails it.
- On pull requests into `develop` the job waits for the quality gate, then `scripts/ci/sonar-pr.sh` requires an OK gate with at least one condition and zero unresolved issues for that pull request number.
- On pull requests into `main` the job does not scan; `scripts/ci/sonar-release.py` checks the `develop` branch analysis instead (next section).
- Push and branch-window runs check the quality gate only.

## Release pull requests

SonarQube Cloud's main branch for this project is `develop`, and the Free plan analyzes only that branch and pull requests into it, so a pull request into `main` gets no analysis of its own. For pull requests with base `main` the `SonarQube Cloud` job skips the scan and runs `scripts/ci/sonar-release.py` (T-281). It prints each value and fails unless all of these hold:

- the head branch is `develop` (any other pull request into `main`, such as a hotfix branch, fails with a message that release pull requests must come from `develop`);
- the newest `develop` analysis has exactly the pull request head SHA as its revision;
- the quality gate of that analysis is OK with more than zero conditions;
- unresolved issues on `branch=develop` total exactly 0, and no newer `develop` analysis arrived during the check.

The release flow is: merge every change to `develop`, run the owner-approved `develop` branch window on that exact head (`python3 scripts/ci/public-ci.py --branch develop --publish-approved`, see [AI-WORKFLOW](../AI-WORKFLOW.md#ci-after-a-merge-to-develop-or-main)), then open the release pull request. A later merge to `develop` moves the head, so it needs a new window before the release pull request can pass. Pull requests into `develop` keep the scan and `scripts/ci/sonar-pr.sh` unchanged.

Not covered yet:

- `main` branch-window analysis cannot run before the first release: `main` has no workflows to dispatch. After it, `public-ci.py --branch main` runs the scan on `main`, which is not the project's main branch; whether the plan accepts that analysis is unverified, so check the first `main` window's `SonarQube Cloud` job.
- `scripts/ci/sonar-pr.sh` does not compare the analyzed commit or target branch with the pull request; it relies on the scan earlier in the same job.
