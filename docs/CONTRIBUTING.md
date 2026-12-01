# Contributing to BeSync

Follow the [AI and human contribution workflow](AI-WORKFLOW.md) for local setup, independent reviews and the temporary public CI window.

- Branch from `develop` using `feature/`, `fix/`, `chore/`, or `docs/`. Open the PR against `develop`.
- Get an independent review of the current head. Require a fresh approval after changes, resolve review threads, and wait for every required check. Squash work PRs and delete their work branches after merge.
- Promote through a release PR from this repository's `develop` into `main`. Use a merge commit to retain ancestry and keep `develop`. A back-merge from this repository's `main` into `develop` also uses a merge commit. The deploy workflow is manual.
- Run `python3 scripts/ci/agent-workflow.py bootstrap` in your clone after installing Python 3, GitHub CLI and Gitleaks. Check any existing hooks path before replacing it. The pre-commit hook checks the staged snapshot for whitespace, size and leaked secrets. The pre-push hook rejects pushes to the two protected branches.
- In CI, TypeScript and Python run with their own lockfile or requirements. SonarQube Cloud checks the gate and unresolved findings scoped to the current PR. Fork PRs run without Sonar credentials. A maintainer can bring a reviewed fork commit onto a same-repository work branch to run the full gate.
- File existing baseline findings as GitHub issues with evidence and acceptance criteria. The file-size ledger records existing maximums. It must shrink as the corresponding files shrink and cannot gain or increase allowances on a PR. After shortening a legacy file, regenerate the ledger with `python3 scripts/ci/file-length.py --inventory > scripts/ci/file-length-baseline.json`.
