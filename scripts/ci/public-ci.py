#!/usr/bin/env python3
"""Run an explicitly approved public CI window and restore private visibility."""

import argparse
import json
from pathlib import Path
import signal
import subprocess
import sys
import time

REPO = "piwas-21/besync"
WORKFLOWS = {"CI", "Security", "Browser quality"}
# SIGHUP does not exist on Windows; the window still restores private visibility there.
HANGUPS = tuple(getattr(signal, name) for name in ("SIGTERM", "SIGHUP") if hasattr(signal, name))
SCANNER = "github-advanced-security"  # the app behind the "CodeQL" code-scanning check of the rulesets


# GitHub applies a visibility change in the background and locks the repository meanwhile.
SETTLE_SECONDS = 180
BUSY = ("Repository has been locked", "visibility change is still in progress")


def gh(*args, payload=None):
    try:
        return subprocess.check_output(["gh", *args], input=payload, text=True, timeout=30,
                                       stderr=subprocess.PIPE).strip()
    except subprocess.CalledProcessError as error:
        sys.stderr.write(error.stderr or "")
        raise


def busy(error):
    return isinstance(error, subprocess.CalledProcessError) and any(sign in (error.stderr or "") for sign in BUSY)


def settled(*args, payload=None):
    """Run a gh write, retrying while GitHub still applies a visibility change; locked requests change nothing."""
    deadline = time.monotonic() + SETTLE_SECONDS
    while True:
        try:
            return gh(*args, payload=payload)
        except subprocess.CalledProcessError as error:
            if not busy(error) or time.monotonic() >= deadline:
                raise
        time.sleep(5)


def private():
    return json.loads(gh("repo", "view", REPO, "--json", "isPrivate"))["isPrivate"]


def visibility(value):
    settled("repo", "edit", REPO, "--visibility", value, "--accept-visibility-change-consequences")
    deadline = time.monotonic() + SETTLE_SECONDS
    while private() != (value == "private"):
        if time.monotonic() >= deadline:
            raise ValueError(f"GitHub did not confirm {value} visibility.")
        time.sleep(5)


def activate_rules():
    route = f"repos/{REPO}/rulesets"
    current = {item["name"]: item["id"] for item in json.loads(gh("api", route))}
    for rule in json.loads(Path("scripts/ci/public-rulesets.json").read_text()):
        existing = current.get(rule["name"])
        settled("api", "-X", "PUT" if existing else "POST", f"{route}/{existing}" if existing else route,
                "--input", "-", payload=json.dumps(rule))


def belongs_to(run, number, pr):
    return any(
        item["number"] == number and item["head"]["sha"] == pr["headRefOid"]
        and item["base"]["sha"] == pr["baseRefOid"]
        for item in run.get("pull_requests", [])
    )


def attempt(run_id):
    return json.loads(gh("api", f"repos/{REPO}/actions/runs/{run_id}"))


def runs(number, pr):
    listing = gh("run", "list", "--repo", REPO, "--branch", pr["headRefName"],
                 "--commit", pr["headRefOid"], "--event", "pull_request", "--limit", "75",
                 "--json", "databaseId,workflowName")
    selected = {}
    for entry in json.loads(listing):
        name = entry["workflowName"]
        if name in WORKFLOWS and name not in selected:
            run = attempt(entry["databaseId"])
            if belongs_to(run, number, pr):
                selected[name] = run
        if set(selected) == WORKFLOWS:
            break
    return selected


def code_scanning(sha):
    """The newest CodeQL code-scanning check on `sha`, or None until one appears."""
    data = json.loads(gh("api", f"repos/{REPO}/commits/{sha}/check-runs?check_name=CodeQL&filter=all&per_page=100"))
    listed = data.get("check_runs") if isinstance(data, dict) else None
    found = [run for run in listed or [] if isinstance(run, dict)
             and (run.get("app") or {}).get("slug") == SCANNER and isinstance(run.get("id"), int)]
    return max(found, key=lambda run: run["id"], default=None)


def reportable(scan, before):
    """A finished check counts if it passed or if GitHub set its result during this window.

    GitHub may add a new check or update an earlier one in place (keeping its timestamps), so a
    result left from an earlier window is told apart by comparing it with the check seen before going public.
    """
    if scan is None or scan.get("status") != "completed":
        return False
    if scan.get("conclusion") == "success":
        return True
    return before is None or (scan["id"], scan.get("conclusion")) != (before["id"], before.get("conclusion"))


def terminate(_signum, _frame):
    raise SystemExit(143)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pr", type=int)
    parser.add_argument("--publish-approved", action="store_true", required=True,
                        help="Attest approval to expose the entire repository and Actions history.")
    parser.add_argument("--merge-if-ready", action="store_true", help="Merge only after all hosted checks and GitHub review pass.")
    args = parser.parse_args()
    if not private():
        raise ValueError("Repository is already public. The existing window owner must restore it.")
    fields = "state,isCrossRepository,headRefName,headRefOid,baseRefName,baseRefOid,body"
    pr = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO, "--json", fields))
    if pr["state"] != "OPEN" or pr["isCrossRepository"]:
        raise ValueError("The public window requires an open same-repository PR.")
    workflow = [sys.executable, "scripts/ci/agent-workflow.py"]
    subprocess.run([*workflow, "bootstrap"], check=True)
    subprocess.run([*workflow, "check", pr["headRefOid"], pr["headRefName"], "--base", pr["baseRefName"]],
                   check=True)
    subprocess.run([*workflow, "verify-body", pr["headRefOid"], pr["baseRefOid"]],
                   input=pr["body"], text=True, check=True)
    subprocess.run(["git", "fetch", f"https://github.com/{REPO}.git", "--tags",
                    "+refs/heads/*:refs/remotes/besync-public-audit/*"], check=True)
    subprocess.run(["gitleaks", "git", "--log-opts=--all", "--redact=100", "--no-banner"], check=True)
    initial = runs(args.pr, pr)
    if set(initial) != WORKFLOWS or any(entry["status"] != "completed" for entry in initial.values()):
        raise ValueError("Wait for the initial PR-triggered workflow runs to settle on this exact head.")
    previous = {name: entry["run_attempt"] for name, entry in initial.items()}
    current = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO, "--json", fields))
    if current != pr or not private():
        raise ValueError("PR or repository visibility changed before publication.")
    for hangup in HANGUPS:
        signal.signal(hangup, terminate)
    before = code_scanning(pr["headRefOid"])
    try:
        visibility("public")
        activate_rules()
        for entry in initial.values():
            settled("run", "rerun", str(entry["id"]), "--repo", REPO)
        deadline = time.monotonic() + 40 * 60
        while time.monotonic() < deadline:
            current = {name: attempt(entry["id"]) for name, entry in initial.items()}
            live = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO,
                                 "--json", "headRefOid,baseRefOid,state,reviewDecision"))
            if live["state"] != "OPEN":
                raise ValueError(f"PR is {live['state'].lower()}; ending the public window.")
            if (live["headRefOid"] != pr["headRefOid"] or live["baseRefOid"] != pr["baseRefOid"]
                    or not all(belongs_to(item, args.pr, pr) for item in current.values())):
                raise ValueError("PR head or base changed during the window.")
            if all(item["status"] == "completed" and item["run_attempt"] > previous[name]
                   for name, item in current.items()):
                results = {name: entry["conclusion"] for name, entry in current.items()}
                if any(item["conclusion"] != "success" for item in current.values()):
                    print(json.dumps(results), flush=True)
                    return 1
                # GitHub processes the uploaded CodeQL results after the workflows end, and only while the
                # repository is public: keep the window open until its code-scanning check has finished.
                scan = code_scanning(pr["headRefOid"])
                if not reportable(scan, before):
                    time.sleep(20)
                    continue
                results["CodeQL code scanning"] = scan["conclusion"]
                print(json.dumps(results), flush=True)
                if scan["conclusion"] != "success":
                    return 1
                if args.merge_if_ready:
                    if live["state"] != "OPEN" or live["reviewDecision"] != "APPROVED":
                        raise ValueError("An open PR and independent GitHub review are required to merge.")
                    method = "--merge" if pr["baseRefName"] == "main" or pr["headRefName"] == "main" else "--squash"
                    gh("pr", "merge", str(args.pr), "--repo", REPO, method, "--match-head-commit", pr["headRefOid"])
                    merged = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO, "--json", "state"))
                    if merged["state"] != "MERGED":
                        raise ValueError("GitHub did not confirm the PR was merged.")
                return 0
            time.sleep(20)
        raise ValueError("Timed out waiting for exact-head public CI.")
    finally:
        for stop in (*HANGUPS, signal.SIGINT):
            signal.signal(stop, signal.SIG_IGN)
        try:
            visibility("private")
        except (ValueError, KeyError, OSError, subprocess.SubprocessError):
            try:
                visibility("private")
            except (ValueError, KeyError, OSError, subprocess.SubprocessError) as error:
                raise RuntimeError("Run the private-visibility recovery command in docs/AI-WORKFLOW.md now.") from error
        print(f"Verified PRIVATE visibility for {REPO}.", flush=True)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, OSError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit(f"BeSync public CI blocked: {error}")
