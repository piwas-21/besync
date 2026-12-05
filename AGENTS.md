# BeSync agent instructions

Read [docs/AI-WORKFLOW.md](docs/AI-WORKFLOW.md) before changing files. This is the contribution policy for humans, Codex/ChatGPT, Claude, Gemini, and other agents.

Every new checkout or agent session starts with the GitHub identity and repository check in the workflow, including `python3 scripts/ci/agent-workflow.py bootstrap`. Install missing prerequisites and resolve hook conflicts before starting work. Preserve other sessions' changes.

Branch from `develop`. Before pushing or opening any PR, obtain separate independent QA and code-review reports for the committed head and current target SHA. Use the reviewed PR command in the workflow. Stop before push/PR if either reviewer is unavailable or has unresolved findings.

The reviewed PR command runs the documented temporary public CI window automatically, as approved by the owner and the CI owner. Each run makes the repository public for about 10–40 minutes. Do not run it under a short timeout or kill it, or the repository can stay public. Add `--no-public-ci` to skip it. Other public CI options still need explicit approval. Verify private visibility at the end of the task.

The owner policy is settled in [issue #10](https://github.com/piwas-21/besync/issues/10). Keep BeSync on SonarQube Cloud Free with a public Sonar project and its existing analysis scope. Keep GitHub private outside temporary windows for the full CI suite. Require the SonarQube Cloud check on PRs into both `develop` and `main`. Follow the [Sonar runbook](docs/operations/SONAR.md) for credential rotation and the evidence expected for each PR target.
