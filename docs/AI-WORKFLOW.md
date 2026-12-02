# AI and human contribution workflow

[AGENTS.md](../AGENTS.md) is the common entry point. The rules apply to every tool, model and contributor.

## First session in a checkout

1. Read the repo instructions, check the current branch and worktree, and preserve other contributors' changes. Use an owned work branch based on the latest `develop`.
2. Run `python3 scripts/ci/agent-workflow.py bootstrap`. Install Git, GitHub CLI, Python 3.10+ and Gitleaks from their normal distribution channels before retrying. On macOS, Homebrew provides `gh`, `python` and `gitleaks`. Authenticate with `gh auth login --hostname github.com` if needed.
3. If an existing custom hook is detected, inspect and integrate it with the tracked hooks before replacing anything. Verify both existing behavior and the BeSync checks. Continue only after bootstrap succeeds.
4. Check the identity and repository in the terminal that will run the BeSync commands. Use the available Python 3 executable on Windows.

       gh auth status --hostname github.com
       gh api user --jq .login
       gh repo view piwas-21/besync --json nameWithOwner,viewerPermission,isPrivate
       git config --get core.hooksPath

   The login must be the expected contributor, a public CI window operator must see `ADMIN`, and the hooks path must be `.githooks`. A GitHub MCP sign-in does not establish a local `gh` session. `GH_TOKEN` or `GITHUB_TOKEN` in that terminal takes precedence over a stored `gh auth login` credential, so check the effective login. Never print or paste a token.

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

## Temporary public CI

Keep the repository private between tasks. After a reviewed PR is open and its initial PR runs have settled, a repository admin obtains explicit publication approval for this window. Review the whole repository, branches, tags, issues, PRs, Actions logs and artifacts before approval. An approved PR alone does not grant publication permission for the rest of the repository. Coordinate one window owner at a time.

Run `python3 scripts/ci/public-ci.py PR_NUMBER --publish-approved`. It validates the reviewed head, scans fetched history, opens the public window, reapplies the public rulesets, reruns the PR workflows, waits for the CodeQL code-scanning check that GitHub runs on the uploaded results, and restores private visibility after reporting terminal results. GitHub applies a visibility change in the background and locks the repository meanwhile, so the command retries locked writes and waits for the visibility readback for up to three minutes. Keep the command running. If interrupted or if visibility readback fails, use the recovery command immediately and verify the result.

The CodeQL check only completes while the repository is public, and GitHub may add a new check or update an earlier one in place. The command therefore counts it only after both CodeQL languages have processed analyses uploaded by this window's Security run, on a merge commit of the current base and head. A result must also have changed since the check seen before publication. A pass that GitHub left unchanged counts only after three more polls, about a minute after those analyses appear.

The command looks for the initial runs in both GitHub's filtered run listing and the PR head's check records, because the listing can omit a run, and takes the newest run of each workflow. It accepts only a run of the PR workflow started by a `pull_request` event for this PR on the exact head and base. A run that is still active stops the command before publication: wait and retry. If a workflow has no run at all, the command also stops before publication. With explicit approval for that path, add `--trigger-missing-runs`: inside the window it reapplies the rules, starts one `ready_for_review` event (converts a ready PR to draft and back) and waits for newly created runs on the same head and base. If the PR cannot be marked ready again, the command says so. Private visibility is restored on every exit of that path as well.

    gh repo edit piwas-21/besync --visibility private --accept-visibility-change-consequences
    gh repo view piwas-21/besync --json visibility

A visibility change cannot retract public forks, copies or previously exposed output. GitHub Free does not enforce private rulesets and CodeQL availability can also change. Do not merge while such protections are unavailable. Use the local gates during private work. Add `--merge-if-ready` only when authorized to merge after the checks. The command also requires independent GitHub approval and relies on the live rules for resolved threads and passing checks for the exact current commit. Otherwise the command reports the checks and returns to private without merging. See [GitHub visibility behavior](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
