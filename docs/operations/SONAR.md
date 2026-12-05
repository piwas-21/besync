# SonarQube Cloud CI authentication

Runbook for the `SonarQube Cloud` job in `.github/workflows/ci.yml` for project `piwas-21_besync`. Emre or Mahmut performs the credential changes in the vendor and GitHub settings.

## The credential

| | |
| --- | --- |
| Name | `SONAR_TOKEN` |
| Set in | [BeSync's GitHub Actions repository secrets](https://github.com/piwas-21/besync/settings/secrets/actions) |
| Used by | the scan step, `scripts/ci/sonar-pr.sh` and `scripts/ci/sonar-release.py` |
| Needs | run analysis on the project, and read its quality gate and issues |
| Rotated by | Emre or Mahmut |
| Expiry | Use the longest dated personal token available. Record the date shown by SonarQube Cloud on [issue #10](https://github.com/piwas-21/besync/issues/10) and set a reminder 14 days before it. The original bootstrap expiry was 2026-12-08. |

An expired or revoked token fails the SonarQube Cloud job and `CI required`.

## Plan, visibility and binding

The owner approved keeping BeSync on [SonarQube Cloud Free](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) with the Sonar project public and the existing analysis scope. Analysis results and analyzed source can be viewed anonymously in SonarQube Cloud. The public Sonar project stays unbound because SonarSource [requires matching visibility for this binding](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/administering-your-projects/changing-binding) when the GitHub repository is private. The workflow uses the GitHub Actions personal token. Revisit the plan, Sonar visibility, analysis scope, binding or organization-wide OIDC only if the owner changes the policy.

GitHub stays private between [guarded public CI windows](../AI-WORKFLOW.md#temporary-public-ci). Run the full required suite in the window, then restore and verify private GitHub visibility. The Sonar project's visibility is independent of each window.

## Rotation

1. Sign in to SonarQube Cloud with GitHub and open [My Account → Access Tokens](https://sonarcloud.io/account/access-tokens). Create a [personal access token](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens) with the latest allowed expiration date under **Custom**. Use an account with Browse and Execute analysis access to BeSync. Record the actual expiry displayed in SonarQube Cloud.
2. Paste the value directly into the existing [`SONAR_TOKEN` repository secret](https://github.com/piwas-21/besync/settings/secrets/actions). Keep credential values out of chat, issue comments, repositories and logs.
3. Use a fresh run in the next [guarded public CI window](../AI-WORKFLOW.md#temporary-public-ci). Verify that the scanner and quality gate succeed and that a PR into `develop` logs `Unresolved Sonar findings: 0`. A release PR checks the existing analysis and cannot by itself prove scanner access for a new token. Verify that GitHub is private after the window.
4. Revoke the old credential in its owner's SonarQube Cloud account after the fresh scan passes.
5. Record the date on [issue #10](https://github.com/piwas-21/besync/issues/10) and set a reminder 14 days before expiry.

If step 3 fails with an authorization error, do not revoke anything yet: a GitHub secret cannot be read back. Create a fresh token of the previous type, put it in `SONAR_TOKEN`, then check the failed token's permissions and revoke it.

## Required Sonar check for pull requests

The base branch is where the PR will merge. BeSync's two PR bases are `develop` and `main`. In SonarQube Cloud, **main branch** is a label for the project's primary analyzed branch, which is named `develop` for BeSync. On Free, a native PR scan is available when the PR targets that branch. GitHub's `SonarQube Cloud` check is required through `CI required` for both PR bases.

| GitHub PR base | Required Sonar evidence |
| --- | --- |
| `develop` | CI waits for the native SonarCloud scan in the same job. `scripts/ci/sonar-pr.sh` then queries the PR number and requires an OK quality gate with at least one condition and zero unresolved findings. |
| `main` | `scripts/ci/sonar-release.py` requires the existing `develop` scan of the exact promotion head to have an OK gate with conditions and zero unresolved findings. |

The secret-backed job runs for same-repository PRs. A fork PR's skipped job fails `CI required`. Run the usual independent review and use a branch in BeSync for contributions that need the full required suite. On a supported branch-window scan the scanner waits for its quality gate.

## Release pull requests

For the `develop` → `main` release PR, `scripts/ci/sonar-release.py` prints each value and fails unless all of these hold:

- the head branch is `develop` (any other pull request into `main`, such as a hotfix branch, fails with a message that release pull requests must come from `develop`);
- the newest `develop` analysis has exactly the pull request head SHA as its revision;
- the quality gate of that analysis is OK with more than zero conditions;
- unresolved issues on `branch=develop` total exactly 0, and no newer `develop` analysis arrived during the check.

Merge the intended changes to `develop`, run the owner-approved [develop branch window](../AI-WORKFLOW.md#ci-after-a-merge-to-develop-or-main) on that exact head, then open the release PR. A later merge to `develop` moves the head and requires a fresh scan. The hosted check has passed on [release PR #63](https://github.com/piwas-21/besync/pull/63).

The first post-merge `main` branch window still needs verification. Its branch scan asks SonarQube Cloud to analyze `main`, which is outside the configured Free branch scope. Keep this check separate from the already verified release PR path.
