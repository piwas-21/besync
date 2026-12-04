#!/usr/bin/env python3
"""Run an explicitly approved public CI window and restore private visibility."""

import argparse
from contextlib import contextmanager
from datetime import datetime
import json
import os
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
# A PR check record links to the workflow run behind it: .../actions/runs/<run id>/job/<job id>.
RUN_URL = re.compile(rf"https://github\.com/{re.escape(REPO)}/actions/runs/(\d+)(?:/job/\d+)?")
# Toggled in the PR body to fire one `edited` event, which every PR workflow listens to; the receipt stays intact.
TRIGGER = "<!-- besync-public-ci: missing-run trigger -->"
NEW_RUN_SECONDS = 600
CODEQL_LANGUAGES = ("javascript-typescript", "python")  # the Security workflow's CodeQL matrix
GRACE_POLLS = 3  # polls (20 s apart) that an unchanged earlier pass must outlast once fresh analyses are in
BRANCHES = ("develop", "main")  # the branches a branch window may run CI on after a merge
WORKFLOW_FILES = {"CI": "ci.yml", "Security": "security.yml", "Browser quality": "browser-quality.yml"}
WINDOW_SECONDS = 40 * 60  # how long the workflows and the CodeQL result may take once the repository is public
# The annotation of a job that Actions refused to start because it still billed the repository as private.
REFUSAL = re.compile(r"job was not started because .*(payments have failed|spending limit)", re.IGNORECASE)
RETRY_WAITS = (15, 30, 60, 120)  # backoff before each rerun of a run's refused jobs; its length bounds the reruns


QUEUE_MINUTES = 120  # default bound on waiting for another window: its 30-minute initial-run wait, 40-minute run, settling
INITIAL_SECONDS = 30 * 60  # how long active initial PR runs may take to finish before publication
APPEAR_SECONDS = 180  # grace for the initial runs of a just-opened or just-updated PR to appear
LOCK_NAME = "besync-public-ci.lock"  # in the git common dir, so every worktree on this machine shares it
RECOVERY = "If a crashed window left it public, run the recovery command in docs/AI-WORKFLOW.md."

# GitHub applies a visibility change in the background and locks the repository meanwhile.
SETTLE_SECONDS = 180
BUSY = ("Repository has been locked", "visibility change is still in progress")
# A read that fails for a passing reason is retried after these waits; a lock gets SETTLE_SECONDS, anything else
# transient gets TRANSIENT_SECONDS. Counted in attempts, not on the clock, so a failing call cannot loop forever.
FIRST_RETRY_SECONDS, LAST_RETRY_SECONDS = 5, 60
TRANSIENT_SECONDS = 60
HTTP_STATUS = re.compile(r"\bHTTP (\d{3})\b")


class Unreadable(subprocess.SubprocessError):
    """gh exited 0 but its answer could not be read."""


def gh(*args, payload=None):
    """One gh call. gh speaks UTF-8; without an explicit encoding Windows decodes it with its ANSI code page and,
    on a byte that page lacks (the emoji in a diff, say), subprocess drops the whole answer and returns None."""
    try:
        output = subprocess.check_output(["gh", *args], input=payload, encoding="utf-8", errors="replace",
                                         timeout=30, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as error:
        sys.stderr.write(error.stderr or "")
        raise
    if output is None:
        raise Unreadable(f"gh {' '.join(args[:2])} returned no readable output.")
    return output.strip()


def busy(error):
    return isinstance(error, subprocess.CalledProcessError) and any(sign in (error.stderr or "") for sign in BUSY)


def transient(error):
    """A failure worth retrying: a lock, a timeout, an unreadable answer, a rate limit, a server or network error.
    Other client errors (a 4xx such as 404 Not Found) are answers and are never retried."""
    if isinstance(error, (subprocess.TimeoutExpired, Unreadable, json.JSONDecodeError)):
        return True
    if not isinstance(error, subprocess.CalledProcessError):
        return False
    text = error.stderr or ""
    status = HTTP_STATUS.search(text)
    return (busy(error) or "rate limit" in text.lower() or status is None
            or status.group(1) in ("408", "429") or status.group(1).startswith("5"))


def fetch(*args):
    """A gh read parsed as JSON, retried with a bounded backoff while it fails transiently.

    Raises the original error for a lasting failure, and ValueError once the retries are used up, so a failed read
    is never mistaken for an empty answer.
    """
    waited, pause = 0, FIRST_RETRY_SECONDS
    while True:
        try:
            return json.loads(gh(*args))
        except (subprocess.SubprocessError, json.JSONDecodeError) as error:
            if not transient(error):
                raise
            if waited >= (SETTLE_SECONDS if busy(error) else TRANSIENT_SECONDS):
                # Only gh's own refusal is text: a timeout keeps its partial output as bytes.
                told = error.stderr if isinstance(error, subprocess.CalledProcessError) and error.stderr else str(error)
                reason = told.strip().splitlines()[-1:] or ["no detail"]
                raise ValueError(f"GitHub kept failing gh {' '.join(args[:2])} for {waited} s: {reason[0]}") from error
        time.sleep(pause)
        waited, pause = waited + pause, min(pause * 2, LAST_RETRY_SECONDS)


def settled(*args, payload=None, deadline=None):
    """Run a gh write, retrying while GitHub still applies a visibility change; locked requests change nothing.

    With a `deadline` (the window's own), no attempt starts at or after it, so a locked repository cannot carry
    the write, and with it the private restore, past the window.
    """
    give_up = time.monotonic() + SETTLE_SECONDS
    while True:
        if deadline is not None and time.monotonic() >= deadline:
            raise ValueError(f"The window's deadline passed before gh {' '.join(args[:2])} could be sent.")
        try:
            return gh(*args, payload=payload)
        except subprocess.CalledProcessError as error:
            if not busy(error) or time.monotonic() >= give_up:
                raise
        time.sleep(5 if deadline is None else max(0, min(5, deadline - time.monotonic())))


def private():
    return fetch("repo", "view", REPO, "--json", "isPrivate")["isPrivate"]


def visibility(value):
    settled("repo", "edit", REPO, "--visibility", value, "--accept-visibility-change-consequences")
    deadline = time.monotonic() + SETTLE_SECONDS
    while private() != (value == "private"):
        if time.monotonic() >= deadline:
            raise ValueError(f"GitHub did not confirm {value} visibility.")
        time.sleep(5)


def activate_rules():
    route = f"repos/{REPO}/rulesets"
    current = {item["name"]: item["id"] for item in fetch("api", route)}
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
    return fetch("api", f"repos/{REPO}/actions/runs/{run_id}")


def matches(run, number, pr):
    """The run is one of our PR workflows, started by a `pull_request` event for this PR's exact head and base."""
    return (run.get("name") in WORKFLOWS and run.get("event") == "pull_request"
            and run.get("head_sha") == pr["headRefOid"] and belongs_to(run, number, pr))


def checked_runs(number):
    """Run ids the PR's check records point to; GitHub's filtered run list has omitted runs these still show."""
    data = fetch("pr", "view", str(number), "--repo", REPO, "--json", "statusCheckRollup")
    links = [item.get("detailsUrl") for item in data.get("statusCheckRollup") or [] if isinstance(item, dict)]
    return {int(found.group(1)) for found in (RUN_URL.fullmatch(link or "") for link in links) if found}


def runs(number, pr, newer_than=0):
    """The newest verified run of each workflow, from the filtered run list and the PR's check records."""
    listing = fetch("run", "list", "--repo", REPO, "--branch", pr["headRefName"],
                    "--commit", pr["headRefOid"], "--event", "pull_request", "--limit", "75",
                    "--json", "databaseId,workflowName")
    listed = {entry["databaseId"] for entry in listing if entry["workflowName"] in WORKFLOWS}
    selected = {}
    # Both sources, newest first: the filtered list can omit the newest run while still showing an older one.
    for run_id in sorted(listed | checked_runs(number), reverse=True):
        if set(selected) == WORKFLOWS or run_id <= newer_than:
            break
        run = attempt(run_id)
        if matches(run, number, pr) and run["name"] not in selected:
            selected[run["name"]] = run
    return selected


def newest_run_id():
    data = fetch("api", f"repos/{REPO}/actions/runs?per_page=1")
    return max((run["id"] for run in data.get("workflow_runs") or []), default=0)


def trigger(number, pr):
    """Fire one `edited` PR event and wait for the new runs it creates on the same head and base."""
    floor = newest_run_id()
    body = pr["body"]
    edited = f"{body.replace(TRIGGER, '').rstrip()}\n" if TRIGGER in body else f"{body.rstrip()}\n\n{TRIGGER}\n"
    settled("pr", "edit", str(number), "--repo", REPO, "--body-file", "-", payload=edited)
    deadline = time.monotonic() + NEW_RUN_SECONDS
    while time.monotonic() < deadline:
        found = runs(number, pr, newer_than=floor)
        if set(found) == WORKFLOWS:
            return found
        time.sleep(15)
    raise ValueError("GitHub created no new PR runs of every workflow on this head and base.")


def lock_path():
    common = subprocess.check_output(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True)
    return Path(common.strip()) / LOCK_NAME


def try_lock(stream):
    """Take an OS lock on the open file without blocking; the OS frees it if this process dies."""
    if os.name == "nt":
        import msvcrt
        stream.seek(0)
        msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl
        fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)


def unlock(stream):
    if os.name == "nt":
        import msvcrt
        stream.seek(0)
        msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
    else:
        import fcntl
        fcntl.flock(stream.fileno(), fcntl.LOCK_UN)


@contextmanager
def window_lock(deadline, path=None):
    """Hold the machine-wide window lock, waiting until `deadline` while another local window holds it."""
    path = path or lock_path()
    with open(path, "a+") as stream:
        told = False
        while True:
            try:
                try_lock(stream)
                break
            except OSError:
                if time.monotonic() >= deadline:
                    raise ValueError(f"Another local public CI window still holds {path}; timed out waiting.")
                if not told:
                    print(f"Another local public CI window holds {path}; waiting for it to finish.", flush=True)
                    told = True
                time.sleep(15)
        try:
            yield path
        finally:
            unlock(stream)


def wait_private(deadline):
    """Wait until the repository is private again; never changes visibility itself."""
    told = False
    while not private():
        if time.monotonic() >= deadline:
            raise ValueError(f"Repository stayed public; timed out waiting for its window owner. {RECOVERY}")
        if not told:
            print("Repository is public: another window is open. Waiting for it to return to private.", flush=True)
            told = True
        time.sleep(30)


@contextmanager
def queue(seconds):
    """One window at a time: hold the local lock, then wait for private visibility, both within `seconds`."""
    deadline = time.monotonic() + seconds
    with window_lock(deadline) as path:
        wait_private(deadline)
        yield path


def initial_runs(number, pr, newer_than=0):
    """The PR's initial runs and the run-id floor they were selected with, once each workflow has a completed
    run or after the bounded waits.

    `newer_than` is the newest run id seen before the PR was created or edited: only the runs that event
    started count, so completed runs of an earlier event on the same head and base are not taken while the
    new ones are still queued. If a workflow still has no newer run after the grace, the edit started none for it
    (or `pr` read the floor while GitHub was still creating a push's runs); the newest runs on this head and base
    are then used, which still keeps a newer run where there is one.
    """
    started = None
    while True:
        initial = runs(number, pr, newer_than=newer_than)
        active = any(entry["status"] != "completed" for entry in initial.values())
        if not active and set(initial) == WORKFLOWS:
            return initial, newer_than
        now = time.monotonic()
        started = now if started is None else started
        if newer_than and set(initial) != WORKFLOWS and now - started >= APPEAR_SECONDS:
            print("The PR update started no new run of every workflow; using the newest runs on this head and base.",
                  flush=True)
            newer_than = 0
            continue
        if now - started >= (INITIAL_SECONDS if active else APPEAR_SECONDS):
            return initial, newer_than  # publishable() then names what is still active or missing
        if started == now:
            print("Waiting for the PR's initial workflow runs to appear and settle.", flush=True)
        time.sleep(15)


def moved_to(branch, sha):
    """When `branch` was last updated to `sha`, from the repository's activity log. A commit's own date can be much
    older than the push or merge that made it the branch tip."""
    for entry in fetch("api", f"repos/{REPO}/activity?ref=refs/heads/{branch}&per_page=100"):
        if entry.get("after") == sha:
            return moment(entry["timestamp"])
    raise ValueError(f"GitHub's activity log does not show when {branch} moved to {sha}.")


def predating(initial, branch, sha):
    """The workflows whose run is older than the base branch's move to the reviewed base commit.

    A rerun replays the original event payload, so such a run still checks the receipt against the previous base
    and can only fail it. It happens when the base moved and the receipt update started no new run.
    """
    if not initial:
        return set()
    moved = moved_to(branch, sha)
    return {name for name, run in initial.items() if moment(run["created_at"]) < moved}


def publishable(initial, may_trigger):
    """The workflows with no PR run on this head; raises while one is active, or when one is absent unapproved."""
    if any(entry["status"] != "completed" for entry in initial.values()):
        raise ValueError("Wait for the initial PR-triggered workflow runs to settle on this exact head.")
    missing = sorted(WORKFLOWS - set(initial))
    if missing and not may_trigger:
        raise ValueError(f"No usable PR-triggered run of {', '.join(missing)} exists on this exact head and base. "
                         "After approval, add --trigger-missing-runs (see docs/AI-WORKFLOW.md).")
    return missing


def start_runs(number, pr, initial, missing):
    """Rerun the initial runs, or, when a workflow has none, trigger new runs of all of them (never both:
    the workflows cancel an older run of the same PR). Returns each run id with the attempt to wait for."""
    if missing:
        return {name: (run["id"], 1) for name, run in trigger(number, pr).items()}
    for entry in initial.values():
        settled("run", "rerun", str(entry["id"]), "--repo", REPO)
    return {name: (entry["id"], entry["run_attempt"] + 1) for name, entry in initial.items()}


def refused(job):
    """True for a job Actions never started for billing: no runner, no steps, and the annotation that says so."""
    if job.get("conclusion") != "failure" or job.get("runner_id") or job.get("steps"):
        return False
    notes = fetch("api", f"repos/{REPO}/check-runs/{job['id']}/annotations")
    return any(REFUSAL.search(str(note.get("message") or "")) for note in notes)


class Attempts:
    """The attempt of each target run that the window waits for, and the bounded reruns of refused jobs.

    Right after publication Actions can still treat the repository as private and refuse jobs. Only the failed
    jobs (and their dependents) are rerun, so a genuine failure among them fails again and fails the window.
    """

    def __init__(self, targets, deadline):
        self.deadline = deadline  # the window's own: no backoff may reach past it
        self.targets = dict(targets)  # name -> (run id, attempt to wait for)
        self.retries = dict.fromkeys(self.targets, 0)
        self.first_started = {}

    def current(self):
        return {name: attempt(run_id) for name, (run_id, _) in self.targets.items()}

    def finished(self, name, run):
        return run["status"] == "completed" and run["run_attempt"] >= self.targets[name][1]

    def started(self, name, run):
        """When this window's first attempt started: a rerun resets `run_started_at`, while the jobs that already
        passed, and the CodeQL analyses they uploaded, are not run again."""
        return self.first_started.get(name, run["run_started_at"])

    def retry_refused(self, current):
        """Rerun the failed jobs of each finished run that holds a refused job; True if any was rerun."""
        retried = False
        for name, run in current.items():
            if not self.finished(name, run) or run["conclusion"] == "success" or self.retries[name] >= len(RETRY_WAITS):
                continue
            run_id = self.targets[name][0]
            jobs = fetch("api", f"repos/{REPO}/actions/runs/{run_id}/attempts/{run['run_attempt']}/jobs?per_page=100")
            names = [job["name"] for job in jobs["jobs"] if refused(job)]
            if not names:
                continue
            wait = RETRY_WAITS[self.retries[name]]
            if time.monotonic() + wait >= self.deadline:
                print(f"No time left in the window to rerun the refused jobs of {name}.", flush=True)
                continue
            print(f"Actions refused to start {', '.join(names)} in {name} (billing); rerunning the failed jobs "
                  f"in {wait} s (retry {self.retries[name] + 1} of {len(RETRY_WAITS)}).", flush=True)
            time.sleep(wait)
            settled("run", "rerun", str(run_id), "--failed", "--repo", REPO, deadline=self.deadline)
            self.first_started.setdefault(name, run["run_started_at"])
            self.targets[name] = (run_id, run["run_attempt"] + 1)
            self.retries[name] += 1
            retried = True
        return retried


def code_scanning(sha):
    """The newest CodeQL code-scanning check on `sha`, or None until one appears."""
    data = fetch("api", f"repos/{REPO}/commits/{sha}/check-runs?check_name=CodeQL&filter=all&per_page=100")
    listed = data.get("check_runs") if isinstance(data, dict) else None
    found = [run for run in listed or [] if isinstance(run, dict)
             and (run.get("app") or {}).get("slug") == SCANNER and isinstance(run.get("id"), int)]
    return max(found, key=lambda run: run["id"], default=None)


def moment(text):
    return datetime.fromisoformat(str(text).replace("Z", "+00:00"))


def analyses(ref):
    try:
        data = fetch("api", f"repos/{REPO}/code-scanning/analyses?ref={ref}&per_page=100")
    except subprocess.CalledProcessError as error:
        if "no analysis found" in (error.stderr or "").lower():
            return []
        raise
    return [item for item in data if isinstance(item, dict)] if isinstance(data, list) else []


def processed(ref, started, accept):
    """True once every CodeQL language has a processed analysis on `ref`, newer than `started`, whose commit
    `accept` takes, so a result left from an earlier window or commit never counts."""
    found = set()
    for item in analyses(ref):
        language = str(item.get("category") or "").removeprefix("/language:")
        if (language not in CODEQL_LANGUAGES or item.get("error") or (item.get("tool") or {}).get("name") != "CodeQL"
                or not item.get("created_at") or moment(item["created_at"]) < moment(started)):
            continue
        if accept(item.get("commit_sha")):
            found.add(language)
    return found == set(CODEQL_LANGUAGES)


def fresh_analyses(number, pr, started):
    """True once every CodeQL language has a processed analysis that this window's Security run uploaded.

    The analysis must be newer than the run's start and made on a merge commit of the current base and head,
    so a result left from an earlier window, head or base never counts.
    """
    parents = {}

    def merge_of_this_pr(sha):
        if sha not in parents:
            commit = fetch("api", f"repos/{REPO}/commits/{sha}")
            parents[sha] = [parent.get("sha") for parent in commit.get("parents") or []]
        return parents[sha] == [pr["baseRefOid"], pr["headRefOid"]]

    return processed(f"refs/pull/{number}/merge", started, merge_of_this_pr)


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pr", type=int, nargs="?", help="The PR whose workflows the window reruns.")
    parser.add_argument("--branch", choices=BRANCHES,
                        help="Instead of a PR: dispatch every workflow on this branch's head after a merge.")
    parser.add_argument("--publish-approved", action="store_true", required=True,
                        help="Attest approval to expose the entire repository and Actions history.")
    parser.add_argument("--trigger-missing-runs", action="store_true",
                        help="Attest approval to edit the PR body once in the window when a workflow has no PR run.")
    parser.add_argument("--merge-if-ready", action="store_true", help="Merge only after all hosted checks and GitHub review pass.")
    parser.add_argument("--runs-newer-than", type=int, default=0, metavar="RUN_ID",
                        help="Only take PR runs newer than this run id (agent-workflow pr passes the newest run id "
                             "seen before it created or edited the PR).")
    parser.add_argument("--queue-minutes", type=int, default=QUEUE_MINUTES,
                        help="How long to wait for another window (local lock or public repository) to end.")
    args = parser.parse_args()
    if args.queue_minutes < 0 or args.runs_newer_than < 0:
        raise ValueError("--queue-minutes and --runs-newer-than must not be negative.")
    if (args.pr is None) == (args.branch is None):
        raise ValueError("Give either a PR number or --branch, not both.")
    if args.branch and (args.trigger_missing_runs or args.merge_if_ready or args.runs_newer_than):
        raise ValueError("--trigger-missing-runs, --merge-if-ready and --runs-newer-than only apply to a PR window.")
    with queue(args.queue_minutes * 60):
        return window(args) if args.branch is None else branch_window(args.branch)


def window(args):
    """The approved window itself; the caller holds the machine lock and has seen private visibility."""
    fields = "state,isCrossRepository,headRefName,headRefOid,baseRefName,baseRefOid,body"
    pr = fetch("pr", "view", str(args.pr), "--repo", REPO, "--json", fields)
    if pr["state"] != "OPEN" or pr["isCrossRepository"]:
        raise ValueError("The public window requires an open same-repository PR.")
    # Wait for the initial runs before the receipt checks and the history scan, so both are fresh at publication.
    _, floor = initial_runs(args.pr, pr, args.runs_newer_than)
    workflow = [sys.executable, "scripts/ci/agent-workflow.py"]
    subprocess.run([*workflow, "bootstrap"], check=True)
    subprocess.run([*workflow, "check", pr["headRefOid"], pr["headRefName"], "--base", pr["baseRefName"]],
                   check=True)
    subprocess.run([*workflow, "verify-body", pr["headRefOid"], pr["baseRefOid"]],
                   input=pr["body"], encoding="utf-8", check=True)
    audit_history()
    # Look up again with the same floor, without waiting, so the newest runs are the ones rerun.
    initial = runs(args.pr, pr, newer_than=floor)
    outdated = predating(initial, pr["baseRefName"], pr["baseRefOid"])
    if outdated:
        print(f"The runs of {', '.join(sorted(outdated))} predate the move of the base branch to the reviewed commit: a rerun would reject "
              "the receipt as stale, so they count as missing.", flush=True)
    missing = publishable({name: run for name, run in initial.items() if name not in outdated},
                          args.trigger_missing_runs)
    current = fetch("pr", "view", str(args.pr), "--repo", REPO, "--json", fields)
    if current != pr or not private():
        raise ValueError("PR or repository visibility changed before publication.")
    for hangup in HANGUPS:
        signal.signal(hangup, terminate)
    before = code_scanning(pr["headRefOid"])
    try:
        visibility("public")
        activate_rules()
        targets = start_runs(args.pr, pr, initial, missing)
        fresh_polls = 0
        deadline = time.monotonic() + WINDOW_SECONDS
        tracked = Attempts(targets, deadline)
        while time.monotonic() < deadline:
            current = tracked.current()
            live = fetch("pr", "view", str(args.pr), "--repo", REPO,
                         "--json", "headRefOid,baseRefOid,state,reviewDecision")
            if live["state"] != "OPEN":
                raise ValueError(f"PR is {live['state'].lower()}; ending the public window.")
            if (live["headRefOid"] != pr["headRefOid"] or live["baseRefOid"] != pr["baseRefOid"]
                    or not all(matches(item, args.pr, pr) for item in current.values())):
                raise ValueError("PR head or base changed during the window.")
            if tracked.retry_refused(current):
                continue
            if all(tracked.finished(name, item) for name, item in current.items()):
                results = {name: entry["conclusion"] for name, entry in current.items()}
                if any(item["conclusion"] != "success" for item in current.values()):
                    print(json.dumps(results), flush=True)
                    return 1
                # GitHub processes the uploaded CodeQL results after the workflows end, and only while the
                # repository is public: keep the window open until this window's code-scanning result is in.
                scan = code_scanning(pr["headRefOid"])
                started = tracked.started("Security", current["Security"])
                fresh_polls = fresh_polls + 1 if fresh_analyses(args.pr, pr, started) else 0
                if not reportable(scan, before, fresh_polls, started):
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
                    merged = fetch("pr", "view", str(args.pr), "--repo", REPO, "--json", "state")
                    if merged["state"] != "MERGED":
                        raise ValueError("GitHub did not confirm the PR was merged.")
                return 0
            time.sleep(20)
        raise ValueError("Timed out waiting for exact-head public CI.")
    finally:
        for stop in (*HANGUPS, signal.SIGINT):
            signal.signal(stop, signal.SIG_IGN)
        restore_private()


def audit_history():
    """Fetch everything publication exposes, every branch, tag and PR ref, and scan the whole history for secrets."""
    subprocess.run(["git", "fetch", f"https://github.com/{REPO}.git", "--tags",
                    "+refs/heads/*:refs/remotes/besync-public-audit/*",
                    "+refs/pull/*/head:refs/remotes/besync-public-audit-pr/*"], check=True)
    subprocess.run(["gitleaks", "git", "--log-opts=--all", "--redact=100", "--no-banner"], check=True)


def branch_head(branch):
    return fetch("api", f"repos/{REPO}/git/ref/heads/{branch}")["object"]["sha"]


def dispatchable(branch, head):
    """The scanned history holds `head` as the branch tip, and each workflow there accepts workflow_dispatch."""
    fetched = subprocess.check_output(["git", "rev-parse", f"refs/remotes/besync-public-audit/{branch}"], text=True)
    if fetched.strip() != head:
        raise ValueError(f"{branch} moved during the history scan; run the window again.")
    for name, file in WORKFLOW_FILES.items():
        text = subprocess.check_output(["git", "show", f"{head}:.github/workflows/{file}"], encoding="utf-8")
        if "\n  workflow_dispatch:" not in text:
            raise ValueError(f"{name} on {branch} has no workflow_dispatch trigger.")


def dispatched(branch, head, newer_than):
    """The newest workflow_dispatch run of each workflow on the branch, newer than the run-id floor."""
    data = fetch("api", f"repos/{REPO}/actions/runs?event=workflow_dispatch&branch={branch}&per_page=30")
    selected = {}
    for run in sorted(data.get("workflow_runs") or [], key=lambda item: item.get("id", 0), reverse=True):
        if (run.get("id", 0) > newer_than and run.get("name") in WORKFLOWS and run["name"] not in selected
                and run.get("event") == "workflow_dispatch" and run.get("head_branch") == branch):
            selected[run["name"]] = run
    moved = sorted(name for name, run in selected.items() if run.get("head_sha") != head)
    if moved:
        raise ValueError(f"{branch} moved before {', '.join(moved)} started; run the window again.")
    return selected


def dispatch(branch, head):
    """Start every workflow on the branch and return the new runs once all of them exist."""
    floor = newest_run_id()
    for file in WORKFLOW_FILES.values():
        settled("workflow", "run", file, "--repo", REPO, "--ref", branch)
    deadline = time.monotonic() + NEW_RUN_SECONDS
    while time.monotonic() < deadline:
        found = dispatched(branch, head, floor)
        if set(found) == WORKFLOWS:
            return {name: run["id"] for name, run in found.items()}
        time.sleep(15)
    raise ValueError(f"GitHub started no workflow_dispatch run of every workflow on {branch}.")


def branch_result(scan, before, fresh_polls, started):
    """The CodeQL result once this window's analyses of the branch head are processed, or None while still waiting.

    The code-scanning check counts as in a PR window. If GitHub posts no such check on a branch commit, the
    processed analyses are the result once GRACE_POLLS further polls have passed.
    """
    if fresh_polls < 1:
        return None
    if scan is not None and scan.get("status") == "completed":
        return scan["conclusion"] if reportable(scan, before, fresh_polls, started) else None
    return "analyses processed" if scan is None and fresh_polls > GRACE_POLLS else None


def watch_branch(branch, head, targets, before):
    """Wait for the dispatched runs and this window's CodeQL result; 0 only if everything passed."""
    fresh_polls = 0
    deadline = time.monotonic() + WINDOW_SECONDS
    tracked = Attempts({name: (run_id, 1) for name, run_id in targets.items()}, deadline)
    while time.monotonic() < deadline:
        current = tracked.current()
        if branch_head(branch) != head or any(run.get("head_sha") != head for run in current.values()):
            raise ValueError(f"{branch} moved during the window; run the window again.")
        if tracked.retry_refused(current):
            continue
        if all(tracked.finished(name, run) for name, run in current.items()):
            results = {name: run["conclusion"] for name, run in current.items()}
            if any(conclusion != "success" for conclusion in results.values()):
                print(json.dumps(results), flush=True)
                return 1
            started = tracked.started("Security", current["Security"])
            fresh = processed(f"refs/heads/{branch}", started, lambda sha: sha == head)
            fresh_polls = fresh_polls + 1 if fresh else 0
            outcome = branch_result(code_scanning(head), before, fresh_polls, started)
            if outcome is not None:
                results["CodeQL code scanning"] = outcome
                print(json.dumps(results), flush=True)
                return 0 if outcome in ("success", "analyses processed") else 1
        time.sleep(20)
    raise ValueError(f"Timed out waiting for {branch} CI.")


def branch_window(branch):
    """CI on a branch's exact head after a merge: dispatch every workflow inside one public window."""
    head = branch_head(branch)
    subprocess.run([sys.executable, "scripts/ci/agent-workflow.py", "bootstrap"], check=True)
    audit_history()
    dispatchable(branch, head)
    if branch_head(branch) != head or not private():
        raise ValueError(f"{branch} or repository visibility changed before publication.")
    for hangup in HANGUPS:
        signal.signal(hangup, terminate)
    before = code_scanning(head)
    try:
        visibility("public")
        activate_rules()
        return watch_branch(branch, head, dispatch(branch, head), before)
    finally:
        for stop in (*HANGUPS, signal.SIGINT):
            signal.signal(stop, signal.SIG_IGN)
        restore_private()


def restore_private():
    """Make the repository private and confirm it, with one full second attempt; raises only if both fail."""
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
