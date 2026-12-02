#!/usr/bin/env python3
"""Run an explicitly approved public CI window and restore private visibility."""

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

REPO = "piwas-21/besync"
WORKFLOWS = {"CI", "Security", "Browser quality"}
# SIGHUP does not exist on Windows; the window still restores private visibility there.
HANGUPS = tuple(getattr(signal, name) for name in ("SIGTERM", "SIGHUP") if hasattr(signal, name))
SCANNER = "github-advanced-security"  # the app behind the "CodeQL" code-scanning check of the rulesets
CODEQL_LANGUAGES = ("javascript-typescript", "python")  # the Security workflow's CodeQL matrix
RUN_LINK = re.compile(rf"https://github\.com/{re.escape(REPO)}/actions/runs/(\d+)(?:/|$)")
GRACE_POLLS = 3  # polls (20 s apart) that an unchanged earlier pass must outlast once fresh analyses are in
FIELDS = "state,isCrossRepository,isDraft,headRefName,headRefOid,baseRefName,baseRefOid,body"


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


def verified(run, number, pr):
    """A run of one of the PR workflows, started by a pull_request event on the exact head and base."""
    return (run.get("name") in WORKFLOWS and run.get("event") == "pull_request"
            and run.get("head_sha") == pr["headRefOid"] and belongs_to(run, number, pr))


def attempt(run_id):
    return json.loads(gh("api", f"repos/{REPO}/actions/runs/{run_id}"))


def listed_runs(pr):
    listing = gh("run", "list", "--repo", REPO, "--branch", pr["headRefName"],
                 "--commit", pr["headRefOid"], "--event", "pull_request", "--limit", "75",
                 "--json", "databaseId,workflowName")
    return [entry["databaseId"] for entry in json.loads(listing) if entry["workflowName"] in WORKFLOWS]


def linked_runs(pr):
    """Run ids behind the PR head's check records; GitHub's filtered run listing can omit a run."""
    data = json.loads(gh("api", f"repos/{REPO}/commits/{pr['headRefOid']}/check-runs?filter=all&per_page=100"))
    found = set()
    for record in (data.get("check_runs") if isinstance(data, dict) else None) or []:
        match = isinstance(record, dict) and RUN_LINK.match(str(record.get("details_url") or ""))
        if match:
            found.add(int(match.group(1)))
    return sorted(found, reverse=True)


def runs(number, pr, floor=0):
    """The newest verified run of each PR workflow with an id above `floor`."""
    selected = {}
    for run_id in sorted({*listed_runs(pr), *linked_runs(pr)}, reverse=True):
        if set(selected) == WORKFLOWS or run_id <= floor:
            break
        run = attempt(run_id)
        if verified(run, number, pr) and run["name"] not in selected:
            selected[run["name"]] = run
    return selected


def code_scanning(sha):
    """The newest CodeQL code-scanning check on `sha`, or None until one appears."""
    data = json.loads(gh("api", f"repos/{REPO}/commits/{sha}/check-runs?check_name=CodeQL&filter=all&per_page=100"))
    listed = data.get("check_runs") if isinstance(data, dict) else None
    found = [run for run in listed or [] if isinstance(run, dict)
             and (run.get("app") or {}).get("slug") == SCANNER and isinstance(run.get("id"), int)]
    return max(found, key=lambda run: run["id"], default=None)


def moment(text):
    return datetime.fromisoformat(str(text).replace("Z", "+00:00"))


def analyses(number):
    try:
        data = json.loads(gh("api", f"repos/{REPO}/code-scanning/analyses?ref=refs/pull/{number}/merge&per_page=100"))
    except subprocess.CalledProcessError as error:
        if "no analysis found" in (error.stderr or "").lower():
            return []
        raise
    return [item for item in data if isinstance(item, dict)] if isinstance(data, list) else []


def fresh_analyses(number, pr, started):
    """True once every CodeQL language has a processed analysis that this window's Security run uploaded.

    The analysis must be newer than the run's start and made on a merge commit of the current base and head,
    so a result left from an earlier window, head or base never counts.
    """
    parents, found = {}, set()
    for item in analyses(number):
        language = str(item.get("category") or "").removeprefix("/language:")
        if (language not in CODEQL_LANGUAGES or item.get("error") or (item.get("tool") or {}).get("name") != "CodeQL"
                or not item.get("created_at") or moment(item["created_at"]) < moment(started)):
            continue
        sha = item.get("commit_sha")
        if sha not in parents:
            commit = json.loads(gh("api", f"repos/{REPO}/commits/{sha}"))
            parents[sha] = [parent.get("sha") for parent in commit.get("parents") or []]
        if parents[sha] == [pr["baseRefOid"], pr["headRefOid"]]:
            found.add(language)
    return found == set(CODEQL_LANGUAGES)


def reportable(scan, before, fresh_polls, started):
    """A finished check counts once fresh analyses tie it to this window and it changed during the window.

    `fresh_polls` counts the consecutive polls that saw this window's analyses processed. GitHub may add a new
    check or update an earlier one in place, and may keep its timestamps, so a pass identical to the check seen
    before going public only counts after GRACE_POLLS further polls; a failure only counts if it changed.
    """
    if scan is None or scan.get("status") != "completed" or fresh_polls < 1:
        return False
    sign = ("id", "conclusion", "completed_at")
    changed = before is None or any(scan.get(key) != before.get(key) for key in sign)
    if scan.get("conclusion") != "success":
        return changed
    finished = scan.get("completed_at")
    return changed or bool(finished and moment(finished) >= moment(started)) or fresh_polls > GRACE_POLLS


def terminate(_signum, _frame):
    raise SystemExit(143)


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pr", type=int)
    parser.add_argument("--publish-approved", action="store_true", required=True,
                        help="Attest approval to expose the entire repository and Actions history.")
    parser.add_argument("--trigger-missing-runs", action="store_true",
                        help="Attest approval to start one ready_for_review event in the window when a PR workflow "
                             "has no run on the exact head and base.")
    parser.add_argument("--merge-if-ready", action="store_true", help="Merge only after all hosted checks and GitHub review pass.")
    return parser.parse_args()


def view(number):
    return json.loads(gh("pr", "view", str(number), "--repo", REPO, "--json", FIELDS))


def preflight(args):
    """Validate the PR and its initial runs while private; returns the PR, its runs and the workflows with none."""
    if not private():
        raise ValueError("Repository is already public. The existing window owner must restore it.")
    pr = view(args.pr)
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
    if any(entry["status"] != "completed" for entry in initial.values()):
        raise ValueError("Wait for the initial PR-triggered workflow runs to settle on this exact head.")
    missing = sorted(WORKFLOWS - set(initial))
    if missing and not args.trigger_missing_runs:
        raise ValueError(f"No PR run for {missing} on this exact head and base. With explicit approval, run again "
                         "with --trigger-missing-runs to start one PR event inside the window.")
    if missing and pr["isDraft"]:
        raise ValueError("--trigger-missing-runs needs a PR that is ready for review.")
    if view(args.pr) != pr or not private():
        raise ValueError("PR or repository visibility changed before publication.")
    return pr, initial, missing


def toggle_ready(number):
    """Start one ready_for_review event; whatever interrupts it, try to leave the PR ready for review."""
    ready = ("pr", "ready", str(number), "--repo", REPO)
    try:
        settled(*ready, "--undo")
        settled(*ready)
    except BaseException as error:
        try:
            settled(*ready)
        except (OSError, subprocess.SubprocessError):
            raise RuntimeError(f"PR {number} was left as a draft; run gh pr ready {number} --repo {REPO}.") from error
        if not isinstance(error, Exception):
            raise


def start_runs(number, initial, missing):
    """Rerun the initial runs, or start one ready_for_review event when a workflow has no run at all."""
    if missing:
        toggle_ready(number)
        return {}, max((entry["id"] for entry in initial.values()), default=0)
    for entry in initial.values():
        settled("run", "rerun", str(entry["id"]), "--repo", REPO)
    return {name: entry["run_attempt"] for name, entry in initial.items()}, None


def merge(args, pr, live):
    if live["state"] != "OPEN" or live["reviewDecision"] != "APPROVED":
        raise ValueError("An open PR and independent GitHub review are required to merge.")
    method = "--merge" if pr["baseRefName"] == "main" or pr["headRefName"] == "main" else "--squash"
    gh("pr", "merge", str(args.pr), "--repo", REPO, method, "--match-head-commit", pr["headRefOid"])
    merged = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO, "--json", "state"))
    if merged["state"] != "MERGED":
        raise ValueError("GitHub did not confirm the PR was merged.")


def watch(args, pr, initial, missing, before):
    """Wait for the window's runs and CodeQL check; returns the exit code."""
    previous, floor = start_runs(args.pr, initial, missing)
    tracked = {} if missing else initial
    fresh_polls = 0
    deadline = time.monotonic() + 40 * 60
    while time.monotonic() < deadline:
        if set(tracked) != WORKFLOWS:
            tracked = runs(args.pr, pr, floor)
            previous = {name: 0 for name in tracked}
        current = {name: attempt(entry["id"]) for name, entry in tracked.items()}
        live = json.loads(gh("pr", "view", str(args.pr), "--repo", REPO,
                             "--json", "headRefOid,baseRefOid,state,reviewDecision"))
        if live["state"] != "OPEN":
            raise ValueError(f"PR is {live['state'].lower()}; ending the public window.")
        if (live["headRefOid"] != pr["headRefOid"] or live["baseRefOid"] != pr["baseRefOid"]
                or not all(belongs_to(item, args.pr, pr) for item in current.values())):
            raise ValueError("PR head or base changed during the window.")
        if set(current) == WORKFLOWS and all(item["status"] == "completed" and item["run_attempt"] > previous[name]
                                             for name, item in current.items()):
            results = {name: entry["conclusion"] for name, entry in current.items()}
            if any(item["conclusion"] != "success" for item in current.values()):
                print(json.dumps(results), flush=True)
                return 1
            # GitHub processes the uploaded CodeQL results after the workflows end, and only while the
            # repository is public: keep the window open until this window's code-scanning result is in.
            scan = code_scanning(pr["headRefOid"])
            started = current["Security"]["run_started_at"]
            fresh_polls = fresh_polls + 1 if fresh_analyses(args.pr, pr, started) else 0
            if not reportable(scan, before, fresh_polls, started):
                time.sleep(20)
                continue
            results["CodeQL code scanning"] = scan["conclusion"]
            print(json.dumps(results), flush=True)
            if scan["conclusion"] != "success":
                return 1
            if args.merge_if_ready:
                merge(args, pr, live)
            return 0
        time.sleep(20)
    raise ValueError("Timed out waiting for exact-head public CI.")


def main():
    args = arguments()
    pr, initial, missing = preflight(args)
    for hangup in HANGUPS:
        signal.signal(hangup, terminate)
    before = code_scanning(pr["headRefOid"])
    try:
        visibility("public")
        activate_rules()
        return watch(args, pr, initial, missing, before)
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
