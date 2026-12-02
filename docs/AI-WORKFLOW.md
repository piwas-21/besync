# AI and human contribution workflow

[AGENTS.md](../AGENTS.md) is the common entry point. The rules apply to every tool, model and contributor.

## First session in a checkout

1. Read the repo instructions, check the current branch and worktree, and preserve other contributors' changes. Use an owned work branch based on the latest `develop`.
2. Run `python3 scripts/ci/agent-workflow.py bootstrap`. Install Git, GitHub CLI, Python 3.10+ and Gitleaks from their normal distribution channels before retrying. On macOS, Homebrew provides `gh`, `python` and `gitleaks`. Authenticate with `gh auth login --hostname github.com` if needed.
3. If an existing custom hook is detected, inspect and integrate it with the tracked hooks before replacing anything. Verify both existing behavior and the BeSync checks. Continue only after bootstrap succeeds.

## Before any push or PR

1. Run the affected local checks. Commit the proposed changes so the QA agent and a separate code-review agent can inspect the exact head and current target. Record the test commands and results. Neither reviewer may author the change or act as the other reviewer. Give reviewers the full diff and context without secrets or customer data. If the current host cannot delegate, use another configured tool or a separate agent session for each role. If two independent agents are unavailable, stop before push or PR.
2. Each reviewer writes their own JSON report outside the tracked worktree. Use this shape with real values.

       {
         "schemaVersion": 1,
         "repository": "piwas-21/besync",
         "role": "qa",
         "reviewer": "unique-reviewer-identity",
         "author": "implementation-author-identity",
         "head": "full-commit-SHA",
         "base": "full-target-SHA",
         "reviewedAt": "UTC ISO-8601 timestamp",
         "independent": true,
         "verdict": "approved",
         "summary": "Substantive summary of scope, evidence and residual risk.",
         "checks": ["Commands and outcomes or concrete code-review evidence"],
         "findings": []
       }

3. Use `review` for the code-review report. If either reviewer finds a defect, fix it and ask both to review the new committed head and target. Approvals expire within 24 hours and are invalidated by a changed head or base. Store reports and push through the hook.

       python3 scripts/ci/agent-workflow.py record /path/to/qa.json /path/to/review.json
       git push -u origin chore/your-branch
       python3 scripts/ci/agent-workflow.py pr --title "Your title" --body-file /path/to/pr.md

   Add `--base main` to both workflow commands for a release promotion from `develop`. Skip the push for a release promotion if the reviewed `develop` commit is already on GitHub. After re-reviewing an existing PR, run the same PR command to refresh its receipt metadata. GitHub checks the receipt metadata against the actual PR commits. The evidence is local and attested. GitHub's raw PR form and API can still create an unapproved PR, and ordinary client hooks can be bypassed deliberately. Treat any such PR as blocked.

### Receipt refresh and missing fresh checks

`Repository policy` reads the current PR body from the GitHub API (`verify-body --pr N`), not from the event payload, and still rejects a receipt whose head or base differs from the run's commit (and a PR whose live head moved after the run started). A run that started before `pr` refreshed the receipt can still have seen the old body and fail. Rerun only that job once the PR body shows the current head, without toggling draft/ready:

    gh run list --repo piwas-21/besync --workflow ci.yml --commit <head-sha> --event pull_request
    gh run view <run-id> --repo piwas-21/besync --json jobs --jq '.jobs[] | select(.name=="Repository policy") | .databaseId'
    gh run rerun <run-id> --repo piwas-21/besync --job <policy-job-id>

Rerun the newest run only; an older one is superseded by the per-PR concurrency group. If the check still fails, the receipt is stale: re-review the current head and rerun `pr`. Unit tests for this logic run in `Repository policy` (`python3 -m unittest discover -s scripts/ci -p 'test_*.py'`).

## Temporary public CI

Keep the repository private between tasks. After a reviewed PR is open and its initial PR runs have settled, a repository admin obtains explicit publication approval for this window. Review the whole repository, branches, tags, issues, PRs, Actions logs and artifacts before approval. An approved PR alone does not grant publication permission for the rest of the repository. Coordinate one window owner at a time.

Run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved`. It validates the reviewed head, scans fetched history, opens the public window, reapplies the public rulesets, reruns the PR workflows and restores private visibility after reporting terminal results. Keep the command running. If interrupted or if visibility readback fails, use the recovery command immediately and verify the result.

    gh repo edit piwas-21/besync --visibility private --accept-visibility-change-consequences
    gh repo view piwas-21/besync --json visibility

A visibility change cannot retract public forks, copies or previously exposed output. GitHub Free does not enforce private rulesets and CodeQL availability can also change. Do not merge while such protections are unavailable. Use the local gates during private work. Add `--merge-if-ready` only when authorized to merge after the checks. The command also requires independent GitHub approval and relies on the live rules for resolved threads and passing checks for the exact current commit. Otherwise the command reports the checks and returns to private without merging. See [GitHub visibility behavior](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
