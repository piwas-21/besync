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


def gh(*args, payload=None):
    return subprocess.check_output(["gh", *args], input=payload, text=True, timeout=30).strip()


def private():
    return json.loads(gh("repo", "view", REPO, "--json", "isPrivate"))["isPrivate"]


def visibility(value):
    gh("repo", "edit", REPO, "--visibility", value, "--accept-visibility-change-consequences")
    if private() != (value == "private"):
        raise ValueError(f"GitHub did not confirm {value} visibility.")


def activate_rules():
    route = f"repos/{REPO}/rulesets"
    current = {item["name"]: item["id"] for item in json.loads(gh("api", route))}
    for rule in json.loads(Path("scripts/ci/public-rulesets.json").read_text()):
        existing = current.get(rule["name"])
        gh("api", "-X", "PUT" if existing else "POST", f"{route}/{existing}" if existing else route,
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
    current = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO, "--json", fields))
    if current != pr or not private():
        raise ValueError("PR or repository visibility changed before publication.")
    initial = runs(args.pr, pr)
    if set(initial) != WORKFLOWS or any(entry["status"] != "completed" for entry in initial.values()):
        raise ValueError("Wait for the initial PR-triggered workflow runs to settle on this exact head.")
    previous = {name: entry["run_attempt"] for name, entry in initial.items()}
    signal.signal(signal.SIGTERM, terminate)
    signal.signal(signal.SIGHUP, terminate)
    try:
        visibility("public")
        activate_rules()
        for entry in initial.values():
            gh("run", "rerun", str(entry["id"]), "--repo", REPO)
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
                print(json.dumps({name: entry["conclusion"] for name, entry in current.items()}), flush=True)
                if any(item["conclusion"] != "success" for item in current.values()):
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
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        signal.signal(signal.SIGINT, signal.SIG_IGN)
        signal.signal(signal.SIGHUP, signal.SIG_IGN)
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
