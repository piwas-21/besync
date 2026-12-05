# AI and human contribution workflow

[AGENTS.md](../AGENTS.md) is the common entry point. The rules apply to every tool, model and contributor.

## First session in a checkout

1. Read the repo instructions, check the current branch and worktree, and preserve other contributors' changes. Use an owned work branch based on the latest `develop`.
2. Verify that both fetch and push URLs for `origin` identify `piwas-21/besync`. Then check the GitHub identity, repository access and hooks in the terminal the session will use, from the BeSync checkout. On Windows, see the setup below first.

       git remote get-url --all origin
       git remote get-url --push --all origin
       gh auth status --hostname github.com
       gh api user --jq .login
       gh repo view piwas-21/besync --json nameWithOwner,viewerPermission,isPrivate
       python3 scripts/ci/agent-workflow.py bootstrap
       git config --get core.hooksPath

   For a checkout from before the organization move, update its fetch URL with `git remote set-url origin https://github.com/piwas-21/besync.git`. Check for a separate push URL and correct it before using the checkout. The bootstrap check validates both URLs, and the pre-push hook checks the resolved destination. Use the reviewed PR command for all submissions.

   Expect the login of the account you work for (`emredursun` on Emre's machine), `isPrivate` true, `viewerPermission` `ADMIN` for the public CI window operator, and the hooks path `.githooks`. A GitHub MCP sign-in does not create a local `gh` session; a stored `gh auth login --hostname github.com` credential does. If `GH_TOKEN` or `GITHUB_TOKEN` is set in the terminal, `gh` uses it instead of the stored credential, so trust only the effective login shown above. Never print, paste or log a token. If bootstrap or `record` fails on Windows, report the exact error.

   **Windows.** Run every command in this workflow exactly as written, from Git Bash or PowerShell, with no wrapper script, prefix or replacement interpreter. `agent-workflow.py` runs the repository's shell scripts through Git for Windows' `bash.exe`, which it finds from `git --exec-path` or the `git` executable's location, never `C:\Windows\System32\bash.exe` (WSL). Do this setup once per Windows machine:

   - Install Python 3 so that `python3` starts the real interpreter. In Settings > Apps > Advanced app settings > App execution aliases, turn off the aliases for `python.exe` and `python3.exe`, which otherwise open the Microsoft Store.
   - Add these allow rules to your user Claude Code settings (`~/.claude/settings.json`, `permissions.allow`), so the approved public CI window can run from the canonical commands: `Bash(python3 scripts/ci/public-ci.py:*)` and `Bash(python3 scripts/ci/agent-workflow.py pr:*)`. A rule only matches the command as written here; a wrapper, `cd … &&` prefix or other interpreter does not match.
3. If bootstrap reports a missing tool, install Git, GitHub CLI, Python 3.10+ and Gitleaks from their normal distribution channels before retrying. On macOS, Homebrew provides `gh`, `python` and `gitleaks`.
4. If an existing custom hook is detected, inspect and integrate it with the tracked hooks before replacing anything. Verify both existing behavior and the BeSync checks. Continue only after bootstrap succeeds.

**Hooks path in Claude Code worktrees.** The tracked setting is the relative `core.hooksPath=.githooks`, which Git resolves inside whichever worktree runs the hook. Claude Code rewrites it when it sets up a worktree: it reads the value from the main checkout and writes it back as an absolute path to the **main checkout's** `.githooks`. The desktop app writes it to the worktree's `config.worktree`, again each time it hands a kept worktree to a new session; the CLI writes it with a plain `git config`, which changes the shared `.git/config`. Neither has a setting to turn this off. While it lasts, a worktree runs the hooks of whatever the main checkout has checked out, and `git worktree add` run inside it copies the override. `bootstrap` (which `pr` also runs) repairs it: an absolute path in the `local` or `worktree` scope that resolves to `.githooks` of this checkout or of the main checkout is set back to `.githooks`. Run it before the first commit and push of a session. Every other value still stops with "Existing hooks path needs manual integration"; inspect those with `git config --show-origin --show-scope --get-all core.hooksPath`.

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

   Add `--base main` to both workflow commands for a release promotion from `develop`. A release PR does not get its own SonarQube Cloud scan: its check requires the `develop` branch analysis of the exact PR head (see [SONAR](operations/SONAR.md#release-pull-requests)). The release order is therefore: merge every change to `develop`, run the `develop` branch window on that head (see "CI after a merge to develop or main"), then record, review and open the release PR. Any later merge to `develop` needs a new window before the release PR can pass. Skip the push for a release promotion if the reviewed `develop` commit is already on GitHub. After re-reviewing an existing PR, run the same PR command to refresh its receipt metadata. The PR command then runs the temporary public CI window (see below), so each run makes the repository public for about 10–40 minutes. Add `--no-public-ci` to only create or update the PR. GitHub checks the receipt metadata against the actual PR commits. The evidence is local and attested. GitHub's raw PR form and API can still create an unapproved PR, and ordinary client hooks can be bypassed deliberately. Treat any such PR as blocked.

### Receipt refresh and missing fresh checks

`Repository policy` reads the current PR body from the GitHub API (`verify-body --pr N`), not from the event payload, and still rejects a receipt whose head or base differs from the run's commit (and a PR whose live head moved after the run started). A run that started before `pr` refreshed the receipt can still have seen the old body and fail. Rerun only that job once the PR body shows the current head, without toggling draft/ready:

    gh run list --repo piwas-21/besync --workflow ci.yml --commit <head-sha> --event pull_request
    gh run view <run-id> --repo piwas-21/besync --json jobs --jq '.jobs[] | select(.name=="Repository policy") | .databaseId'
    gh run rerun <run-id> --repo piwas-21/besync --job <policy-job-id>

Rerun the newest run only; an older one is superseded by the per-PR concurrency group. If the check still fails, the receipt is stale: re-review the current head and rerun `pr`. Unit tests for this logic run in `Repository policy` (`python3 -m unittest discover -s scripts/ci -p 'test_*.py'`).

A rerun reads the live body but replays the original event payload, including its base SHA. The receipt update can start no new run (seen on PR #44), and the window then reruns the runs of the push. That passes while the base is unchanged. If the base moved after those runs were created, the receipt names the new base and a rerun could only fail as stale, so the window compares each run's creation time with the time the base branch moved to the reviewed commit, read from the repository activity log (a commit's own date can be much older). An older run counts as missing: the window stops before publication, and the recovery is `--trigger-missing-runs` (see below), which needs its own approval.

A push made while another window has the repository public starts checks that still see the previous head's receipt, so that early `Repository policy` job can fail. The `pr` command and its window then produce the result that counts for the new receipt.

Updating an existing PR (issue #17, T-275) therefore goes: push the reviewed head, whose runs may still see the previous receipt; `pr` refreshes the receipt; the window reruns the newest run of each workflow on that exact head and base, and every rerun reads the refreshed body. A receipt update usually starts no runs of its own (PRs #44 and #48: one run per head, created seconds after the push, then rerun as attempt 2). When `pr` reads its run-id floor while GitHub is still creating the push's runs, some of them are older than the floor; after the three-minute grace the window falls back to the newest run of each workflow, so those still count. `scripts/ci/test_pr_update_sequence.py` covers this sequence.

If the window still stops with "No usable PR-triggered run", or a PR check still shows the old receipt after the window, the fresh check is missing. Recover in this order:

1. Check that the receipt is current: `python3 scripts/ci/agent-workflow.py verify-body --pr <n> <head-sha> <base-sha>` with the PR's head and base SHAs. If it fails, the head or the base moved after review: merge develop if needed, get new QA and review for the new head, then `record`, push and `pr` again.
2. If the receipt is current and the window already ran, rerun only the failed `Repository policy` job as shown above, inside a public window (a private rerun is refused for billing).
3. If the window stopped before publication because a workflow has no usable run (for example its runs predate the reviewed base), ask for approval and run `python3 scripts/ci/public-ci.py <n> --publish-approved --trigger-missing-runs`. It fires one `edited` event and waits for new runs of every workflow.

Toggling draft/ready is not needed (it was the manual workaround in #17): a rerun reads the live body.

## Temporary public CI

Keep the repository private between tasks. Private Actions runs cannot start, so real CI only runs inside a temporary public window. The owner and the CI owner approved running this window automatically: `agent-workflow.py pr` runs `public-ci.py PR_NUMBER --publish-approved` with the same Python after it creates or updates the PR. This approved automation replaces the earlier manual publication approval for each window. It does not cover `--trigger-missing-runs` or `--merge-if-ready`, which still need their own explicit approval.

Each `pr` run makes the repository public for about 10–40 minutes, and the command blocks until the window ends. Run it in the background or with no time limit, and do not interrupt it. If you press Ctrl+C, the PR command keeps waiting while the window restores private visibility. The command prints the window result and exits with the window's exit code. Before handing back, confirm that it printed `Verified PRIVATE visibility`. Use `--no-public-ci` to skip the window, for example when the window owner wants to start it later by hand.

Only one window runs at a time. The command takes a lock file in the Git common directory, which every worktree on the same machine shares. It then waits until the repository is private, so it never takes over or closes another owner's window. Both waits together stop after 120 minutes (`--queue-minutes`) with a message, and the repository is left unchanged. A window opened on another machine is only seen through the visibility check, so coordinate across machines. The command also waits up to three minutes for the PR's initial runs to appear, and up to 30 minutes for active initial runs to finish, before it stops with the messages below. It runs the receipt checks and the history scan after this wait, and then looks up the runs once more without waiting, so it reruns the newest ones. Before creating or editing the PR, `pr` notes the newest Actions run id and passes it as `--runs-newer-than`. The window then waits for the runs that this PR event starts, not for completed runs of an earlier event on the same head and base. If the update starts no run of some workflow, for example because the PR body did not change, the window uses the newest run of that workflow on the same head and base once the three minutes have passed.

To run a window by hand, run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved`. It validates the reviewed head, scans the fetched history of every branch, tag and PR ref (publication exposes all of them), opens the public window, reapplies the public rulesets, reruns the PR workflows, waits for the CodeQL code-scanning check that GitHub runs on the uploaded results, and restores private visibility after reporting terminal results. GitHub applies a visibility change in the background and locks the repository meanwhile, so the command retries locked writes and waits for the visibility readback for up to three minutes. It also retries every read for up to three minutes while the repository is locked, and for about a minute after a timeout, rate limit, server or network error, or an unreadable answer. Then it stops with a clear message and restores private visibility. It reads GitHub's answers as UTF-8 on every platform. Keep the command running. If interrupted or if visibility readback fails, use the recovery command immediately and verify the result. Before handing back, confirm that the command printed `Verified PRIVATE visibility` or that the recovery check shows `PRIVATE`.

Right after publication Actions can still treat the repository as private and refuse jobs with "The job was not started because recent account payments have failed or your spending limit needs to be increased" (CI run 47361797899). Both the PR window and the branch window therefore check every failed run: a job that failed with no runner and no steps is looked up in its check-run annotations, and if one carries that message, the command reruns the run's failed jobs and their dependents (`gh run rerun --failed`). It waits 15, 30, 60 and 120 seconds before the four reruns a run may get, inside the same 40-minute limit: a rerun whose wait would reach past it is not made, and while the repository is locked no attempt to send a rerun starts after the limit. A run with no refused job is never rerun, a genuine failure rerun next to refused jobs fails again, and jobs still refused after the last rerun fail the window. CodeQL analyses of jobs that passed before such a rerun still count for this window.

The CodeQL check only completes while the repository is public, and GitHub may add a new check or update an earlier one in place. The command therefore counts it only after both CodeQL languages have processed analyses uploaded by this window's Security run, on a merge commit of the current base and head. A result must also have changed since the check seen before publication. A pass that GitHub left unchanged counts only after three more polls, about a minute after those analyses appear.

The command finds the initial runs in GitHub's filtered run list and the PR's check records, because the list can omit a run, and takes the newest run of each workflow. It accepts a run only if the run itself names the workflow, the `pull_request` event, the PR number and the exact head and base. It stops before publication in two cases:

- "Wait for the initial PR-triggered workflow runs": a run on this head is still active after the 30-minute wait. Wait for it to finish and run the command again.
- "No usable PR-triggered run of ... exists": GitHub has no such run on this head and base, for example because private Actions billing blocked it, or the existing runs predate the base branch's move to the reviewed commit. Ask for explicit approval of this recovery as well, then run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved --trigger-missing-runs`. Inside the same window, after reapplying the rulesets, it edits the PR body once, adding or removing a `besync-public-ci` HTML comment and leaving the review receipt intact. That fires one `edited` PR event, which every PR workflow listens to. The command waits up to ten minutes for new runs of all three workflows on the same head and base and then continues as above, without rerunning older runs. It restores private visibility on every exit, including when no new runs appear. Unit tests cover this path; it has not yet run in a live window.

    gh repo edit piwas-21/besync --visibility private --accept-visibility-change-consequences
    gh repo view piwas-21/besync --json visibility

### CI after a merge to develop or main

Push runs of CI, Security and Browser quality skip every job while the repository is private: each job runs only for `pull_request` or when the event's repository is public (`github.event.repository.visibility == 'public'`). A private push therefore shows a skipped run, not a billing failure, and is no evidence that the merged head passed. GitHub's loose equality turns a missing `private` field into a match for `false`, so the gate compares `visibility` with `'public'` and skips when the field is absent. `scripts/ci/test_workflow_gates.py` evaluates every job condition with those rules and checks that no `pull_request` run is skipped. The weekly Security schedule is gated the same way: GitHub documents no payload for `schedule`, so a scheduled run skips unless its payload shows a public repository, and a merge's branch window runs the same scans.

Real CI on a merged head, including the CodeQL default-branch analysis and the SonarCloud branch analysis, runs in a branch window after a merge to `develop` or `main`:

    python3 scripts/ci/public-ci.py --branch develop --publish-approved

The `develop` window is also the step before a release PR, whose SonarQube Cloud check needs a `develop` analysis of the exact release head. Use `--branch main` after a release promotion. Other branches are refused, and `--trigger-missing-runs`, `--merge-if-ready` and `--runs-newer-than` only apply to a PR window. This window option is not part of the approved automation and needs explicit approval for each run until the owner and the CI owner approve it. It uses the same lock, queue, history scan, rulesets and private restore as a PR window. Before publication it reads the branch head, scans history and checks that the scanned branch tip is that head and that each workflow there accepts `workflow_dispatch`. Inside the window it dispatches the three workflows on the branch and waits for runs newer than the window's start on that exact head. Then it waits for both CodeQL languages to have processed analyses of that head on `refs/heads/<branch>`, uploaded after the Security run started. If GitHub posts a CodeQL code-scanning check on the commit, its conclusion counts as in a PR window. Otherwise the processed analyses count after three more polls. The window fails if the branch head moves (a push also cancels the dispatched run through the workflow's concurrency group), if any run fails, or after 40 minutes, and restores private visibility on every exit. Check the result in the command's output, not with `gh run list --branch develop --limit 1`, whose newest run may be a skipped push run.

A visibility change cannot retract public forks, copies or previously exposed output. GitHub Free does not enforce private rulesets and CodeQL availability can also change. Do not merge while such protections are unavailable. Use the local gates during private work. Add `--merge-if-ready` only when authorized to merge after the checks. The command also requires independent GitHub approval and relies on the live rules for resolved threads and passing checks for the exact current commit. Otherwise the command reports the checks and returns to private without merging. See [GitHub visibility behavior](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
