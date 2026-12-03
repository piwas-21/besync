# AI and human contribution workflow

[AGENTS.md](../AGENTS.md) is the common entry point. The rules apply to every tool, model and contributor.

## First session in a checkout

1. Read the repo instructions, check the current branch and worktree, and preserve other contributors' changes. Use an owned work branch based on the latest `develop`.
2. Check the GitHub identity, repository access and hooks in the terminal the session will use, from the BeSync checkout. On Windows, use the available Python 3 executable for `python3`.

       gh auth status --hostname github.com
       gh api user --jq .login
       gh repo view piwas-21/besync --json nameWithOwner,viewerPermission,isPrivate
       python3 scripts/ci/agent-workflow.py bootstrap
       git config --get core.hooksPath

   Expect the login of the account you work for (`emredursun` on Emre's machine), `isPrivate` true, `viewerPermission` `ADMIN` for the public CI window operator, and the hooks path `.githooks`. A GitHub MCP sign-in does not create a local `gh` session; a stored `gh auth login --hostname github.com` credential does. If `GH_TOKEN` or `GITHUB_TOKEN` is set in the terminal, `gh` uses it instead of the stored credential, so trust only the effective login shown above. Never print, paste or log a token. If bootstrap or `record` fails on Windows, report the exact error.
3. If bootstrap reports a missing tool, install Git, GitHub CLI, Python 3.10+ and Gitleaks from their normal distribution channels before retrying. On macOS, Homebrew provides `gh`, `python` and `gitleaks`.
4. If an existing custom hook is detected, inspect and integrate it with the tracked hooks before replacing anything. Verify both existing behavior and the BeSync checks. Continue only after bootstrap succeeds.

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

Run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved`. It validates the reviewed head, scans fetched history, opens the public window, reapplies the public rulesets, reruns the PR workflows, waits for the CodeQL code-scanning check that GitHub runs on the uploaded results, and restores private visibility after reporting terminal results. GitHub applies a visibility change in the background and locks the repository meanwhile, so the command retries locked writes and waits for the visibility readback for up to three minutes. Keep the command running. If interrupted or if visibility readback fails, use the recovery command immediately and verify the result. Before handing back, confirm that the command printed `Verified PRIVATE visibility` or that the recovery check shows `PRIVATE`.

The CodeQL check only completes while the repository is public, and GitHub may add a new check or update an earlier one in place. The command therefore counts it only after both CodeQL languages have processed analyses uploaded by this window's Security run, on a merge commit of the current base and head. A result must also have changed since the check seen before publication. A pass that GitHub left unchanged counts only after three more polls, about a minute after those analyses appear.

The command finds the initial runs in GitHub's filtered run list and the PR's check records, because the list can omit a run, and takes the newest run of each workflow. It accepts a run only if the run itself names the workflow, the `pull_request` event, the PR number and the exact head and base. It stops before publication in two cases:

- "Wait for the initial PR-triggered workflow runs": a run on this head is still active. Wait for it to finish and run the command again.
- "No PR-triggered run of ... exists": GitHub has no such run on this head and base, for example because private Actions billing blocked it. Ask for explicit approval of this recovery as well, then run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved --trigger-missing-runs`. Inside the same window, after reapplying the rulesets, it edits the PR body once, adding or removing a `besync-public-ci` HTML comment and leaving the review receipt intact. That fires one `edited` PR event, which every PR workflow listens to. The command waits up to ten minutes for new runs of all three workflows on the same head and base and then continues as above, without rerunning older runs. It restores private visibility on every exit, including when no new runs appear. Unit tests cover this path; it has not yet run in a live window.

    gh repo edit piwas-21/besync --visibility private --accept-visibility-change-consequences
    gh repo view piwas-21/besync --json visibility

A visibility change cannot retract public forks, copies or previously exposed output. GitHub Free does not enforce private rulesets and CodeQL availability can also change. Do not merge while such protections are unavailable. Use the local gates during private work. Add `--merge-if-ready` only when authorized to merge after the checks. The command also requires independent GitHub approval and relies on the live rules for resolved threads and passing checks for the exact current commit. Otherwise the command reports the checks and returns to private without merging. See [GitHub visibility behavior](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
