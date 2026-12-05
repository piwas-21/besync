#!/usr/bin/env python3
"""Bootstrap hooks, validate independent QA and review, and open reviewed pull requests."""

import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import subprocess
import sys

REPO = "piwas-21/besync"
MARKER = re.compile(r"<!-- besync-agent-review:v1 (\{[^\n]*\}) -->")
SHA = re.compile(r"[0-9a-f]{40}")
WINDOWS = os.name == "nt"


def run(*args):
    # git and gh speak UTF-8; Windows would otherwise decode with its ANSI code page.
    return subprocess.check_output(args, encoding="utf-8", errors="replace").strip()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def hook_executable(name):
    if os.name != "nt":
        return bool(Path(".githooks", name).stat().st_mode & 0o111)
    # Windows file systems report no executable bits: use the mode Git checks out instead.
    return run("git", "ls-files", "--stage", "--", f".githooks/{name}").split(" ")[0] == "100755"


def git_root(path, depth):
    """The folder `depth` levels above `path`, or None when the path is too short."""
    parents = PureWindowsPath(path).parents if path else ()
    return parents[depth] if len(parents) > depth else None


def git_bash():
    """Git for Windows' bash.exe, found from Git itself: System32's bash.exe is WSL, so PATH lookup is unsafe."""
    # git --exec-path is <Git>/mingw64/libexec/git-core (or clangarm64, mingw32); git.exe is <Git>/cmd or <Git>/bin.
    roots = [git_root(run("git", "--exec-path"), 2), git_root(shutil.which("git"), 1)]
    for root in filter(None, roots):
        for candidate in (root / "bin" / "bash.exe", root / "usr" / "bin" / "bash.exe"):
            if os.path.isfile(candidate):
                return str(candidate)
    raise ValueError("Git for Windows' bash.exe was not found. Install Git for Windows; see docs/AI-WORKFLOW.md.")


def bash():
    """The bash that runs the repository's shell scripts, so no platform has to execute a .sh file itself."""
    return git_bash() if WINDOWS else "bash"


def hooks_settings():
    """Every core.hooksPath setting Git sees, as (scope, value) pairs in precedence order."""
    result = subprocess.run(["git", "config", "--show-scope", "-z", "--get-all", "core.hooksPath"],
                            encoding="utf-8", capture_output=True, check=False)
    require(result.returncode in (0, 1), "Could not read the Git hooks configuration.")
    fields = result.stdout.split("\0")[:-1]
    return list(zip(fields[::2], fields[1::2]))


def resolved(path):
    return os.path.normcase(os.path.realpath(path))


def tracked_hooks_folders():
    """`.githooks` of this checkout and of the repository's main checkout, which `git worktree list` shows first."""
    main_checkout = run("git", "worktree", "list", "--porcelain").splitlines()[0].removeprefix("worktree ")
    return {resolved(os.path.join(root, ".githooks"))
            for root in (run("git", "rev-parse", "--show-toplevel"), main_checkout)}


def repair_hooks_path():
    """Turn an absolute spelling of this repository's `.githooks` back into the relative one.

    Claude Code and its desktop app write that spelling into each worktree they set up (docs/AI-WORKFLOW.md).
    Any other value, or one from outside this repository's own configuration, is left for a person to integrate.
    """
    foreign = [(scope, value) for scope, value in hooks_settings() if value != ".githooks"]
    if not foreign:
        return
    ours = tracked_hooks_folders()
    require(all(scope in ("local", "worktree") and os.path.isabs(value) and resolved(value) in ours
                for scope, value in foreign),
            "Existing hooks path needs manual integration. See docs/AI-WORKFLOW.md.")
    for scope in sorted({scope for scope, _ in foreign}):
        subprocess.run(["git", "config", f"--{scope}", "--replace-all", "core.hooksPath", ".githooks"], check=True)
        print(f"Restored the relative hooks path in the {scope} Git configuration.")


def verify_remote(url):
    normalized = url.lower().rstrip("/").removesuffix(".git")
    prefixes = ("https://github.com/", "git@github.com:", "ssh://git@github.com/",
                "ssh://git@ssh.github.com:443/")
    require(any(normalized == f"{prefix}{REPO}" for prefix in prefixes),
            f"Use the canonical GitHub repository {REPO}. See docs/AI-WORKFLOW.md.")


def verify_origin():
    for options in (("--all",), ("--push", "--all")):
        urls = run("git", "remote", "get-url", *options, "origin").splitlines()
        require(urls, f"Configure origin to point to {REPO}. See docs/AI-WORKFLOW.md.")
        for url in urls:
            verify_remote(url)


def bootstrap():
    for tool in ("git", "gh", "gitleaks"):
        require(shutil.which(tool), f"Install {tool} before starting work.")
    subprocess.run(["gh", "auth", "status", "--hostname", "github.com"], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    verify_origin()
    repair_hooks_path()
    if not hooks_settings():
        legacy = Path(run("git", "rev-parse", "--path-format=absolute", "--git-path", "hooks"))
        require(not any((legacy / name).exists() for name in ("pre-commit", "pre-push")),
                "Existing Git hooks need manual integration. See docs/AI-WORKFLOW.md.")
        subprocess.run(["git", "config", "--local", "core.hooksPath", ".githooks"], check=True)
    require({value for _, value in hooks_settings()} == {".githooks"}, "BeSync hooks are inactive.")
    for name in ("pre-commit", "pre-push"):
        require(Path(".githooks", name).is_file() and hook_executable(name), f"Missing executable hook {name}.")
    print("BeSync canonical remote, hooks, and GitHub authentication verified.")


def ref(branch):
    result = run("git", "ls-remote", "--refs", f"https://github.com/{REPO}.git", f"refs/heads/{branch}").split()
    require(len(result) == 2 and SHA.fullmatch(result[0]), f"Could not resolve {branch} on {REPO}.")
    return result[0]


def validate(reports, head, base):
    require(len(reports) == 2 and {report.get("role") for report in reports} == {"qa", "review"},
            "Separate QA and code-review reports are required.")
    people = set()
    authors = set()
    for report in reports:
        require(report.get("schemaVersion") == 1 and report.get("repository") == REPO,
                "Invalid repository or review schema.")
        require(report.get("head") == head and report.get("base") == base, "QA/review head or base changed.")
        require(report.get("independent") is True and report.get("verdict") == "approved"
                and report.get("findings") == [], "QA/review must independently approve with no unresolved findings.")
        require(len(report.get("summary", "").strip()) >= 40, "QA/review needs a substantive summary.")
        checks = report.get("checks")
        require(isinstance(checks, list) and checks and all(isinstance(item, str) and item.strip() for item in checks),
                "Include commands and their outcomes or concrete review evidence.")
        reviewer = report.get("reviewer", "").strip().casefold()
        author = report.get("author", "").strip().casefold()
        require(len(reviewer) >= 3 and len(author) >= 3 and reviewer != author, "Review must be independent of the author.")
        people.add(reviewer)
        authors.add(author)
        timestamp = datetime.fromisoformat(report.get("reviewedAt", "").replace("Z", "+00:00"))
        require(timestamp.tzinfo is not None, "A zoned review timestamp is required.")
        require(timedelta(0) <= datetime.now(timezone.utc) - timestamp <= timedelta(hours=24),
                "QA/review expired or is future-dated.")
    require(len(people) == 2 and len(authors) == 1, "Use two independent reviewers and one consistent author.")


def verify_marker(body, expected_head, expected_base):
    matches = MARKER.findall(body)
    require(len(matches) == 1, "Missing or ambiguous BeSync QA/review metadata.")
    marker = json.loads(matches[0])
    require(marker.get("head") == expected_head and marker.get("base") == expected_base,
            "PR has stale QA/review metadata.")
    hashes = marker.get("reports", {})
    require(set(hashes) == {"qa", "review"} and all(re.fullmatch(r"[a-f0-9]{64}", value) for value in hashes.values())
            and len(set(hashes.values())) == 2, "PR does not identify separate QA/review reports.")


def live_body(number, head):
    """Read the current PR body through the API: an event payload can predate a receipt refresh."""
    pr = json.loads(run("gh", "api", f"repos/{REPO}/pulls/{number}"))
    require(pr["head"]["sha"] == head, "The PR head moved after this run started; a newer run covers it.")
    return pr["body"] or ""


def recorded(head, branch, expected_base=None):
    target = Path(run("git", "rev-parse", "--git-path", f"besync-agent-review-{head}.json"))
    require(target.is_file(), "No recorded QA/review for this commit. See docs/AI-WORKFLOW.md.")
    data = json.loads(target.read_text(encoding="utf-8"))
    require(data["branch"] == branch, "QA/review was recorded for a different source branch.")
    require(expected_base is None or expected_base == data["baseBranch"], "PR targets a different base branch.")
    base = ref(data["baseBranch"])
    validate(data["reports"], head, base)
    return data, base


def open_pr(branch, base):
    """The number of the one open same-repository PR from `branch` into `base`, or None."""
    numbers = [item["number"] for item in json.loads(run(
        "gh", "pr", "list", "--repo", REPO, "--state", "open", "--head", branch, "--base", base,
        "--json", "number,isCrossRepository")) if not item["isCrossRepository"]]
    require(len(numbers) <= 1, "Multiple matching PRs; resolve ambiguity first.")
    return numbers[0] if numbers else None


def newest_run_id():
    """The newest Actions run id in the repository; runs started by a later PR event have larger ids."""
    return int(run("gh", "api", f"repos/{REPO}/actions/runs?per_page=1",
                   "--jq", "[.workflow_runs[].id] | max // 0") or 0)


def public_window(number, newer_than):
    """Run the approved public CI window for the PR and return its exit code.

    The window restores private visibility in its own `finally`, so it must never be killed: Ctrl+C reaches it
    too, and subprocess.run would kill it after a fraction of a second. Keep waiting until it exits instead.
    """
    child = subprocess.Popen([sys.executable, "scripts/ci/public-ci.py", str(number), "--publish-approved",
                              "--runs-newer-than", str(newer_than)])
    while True:
        try:
            code = child.wait()
            break
        except KeyboardInterrupt:
            print("Waiting for the public CI window to restore private visibility.", file=sys.stderr, flush=True)
    code = code if code >= 0 else 1  # a signal-killed window reports a negative code
    outcome = "passed" if code == 0 else f"failed with exit code {code}"
    print(f"Public CI window for PR #{number} {outcome}.", flush=True)
    return code


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("bootstrap")
    remote = commands.add_parser("remote")
    remote.add_argument("url")
    record = commands.add_parser("record")
    record.add_argument("--base", choices=["main", "develop"], default="develop")
    record.add_argument("reports", nargs=2)
    check = commands.add_parser("check")
    check.add_argument("head")
    check.add_argument("branch")
    check.add_argument("--base", choices=["main", "develop"])
    create = commands.add_parser("pr")
    create.add_argument("--base", choices=["main", "develop"], default="develop")
    create.add_argument("--title", required=True)
    create.add_argument("--body-file", required=True)
    create.add_argument("--no-public-ci", action="store_true",
                        help="Only create or update the PR; skip the approved public CI window that runs afterwards.")
    verify = commands.add_parser("verify-body")
    verify.add_argument("head")
    verify.add_argument("base")
    verify.add_argument("--pr", type=int, help="Read the live body of this PR instead of stdin.")
    args = parser.parse_args()
    if args.command == "remote":
        verify_remote(args.url)
        return
    if args.command == "verify-body":
        # Piped bodies come as UTF-8 (GitHub, public-ci.py); Windows would decode stdin with its ANSI code page.
        body = live_body(args.pr, args.head) if args.pr else sys.stdin.buffer.read().decode("utf-8", errors="replace")
        verify_marker(body, args.head, args.base)
        return
    if args.command == "bootstrap":
        bootstrap()
        return
    if args.command == "check":
        require(SHA.fullmatch(args.head), "Invalid head SHA.")
        recorded(args.head, args.branch, args.base)
        return
    head = run("git", "rev-parse", "HEAD")
    branch = run("git", "branch", "--show-current")
    require(not run("git", "status", "--porcelain"), "Commit the reviewed snapshot in a clean worktree.")
    subprocess.run([bash(), "scripts/ci/check-branch.sh", branch, args.base, REPO, REPO], check=True)
    if args.command == "record":
        reports = [json.loads(Path(file).read_text(encoding="utf-8")) for file in args.reports]
        base = ref(args.base)
        validate(reports, head, base)
        path = Path(run("git", "rev-parse", "--git-path", f"besync-agent-review-{head}.json"))
        with open(path, "w", opener=lambda name, flags: os.open(name, flags, 0o600)) as stream:
            json.dump({"branch": branch, "baseBranch": args.base, "reports": reports}, stream)
        print(f"Recorded two independent reports for {head} against {base}.")
        return
    bootstrap()
    data, base = recorded(head, branch, args.base)
    require(ref(branch) == head, "Push the reviewed commit through the installed hooks first.")
    body = Path(args.body_file).read_text(encoding="utf-8")
    require(not MARKER.search(body), "Provide a PR body without review metadata.")
    hashes = {item["role"]: hashlib.sha256(json.dumps(item, sort_keys=True).encode()).hexdigest()
              for item in data["reports"]}
    marker = json.dumps({"head": head, "base": base, "reports": hashes}, separators=(",", ":"))
    number = open_pr(branch, args.base)
    # Taken before the PR event, so the window waits for the runs that event starts, not older ones.
    floor = None if args.no_public_ci else newest_run_id()
    if number:
        action = ["edit", str(number)]
    else:
        action = ["create", "--head", branch, "--base", args.base]
    subprocess.run(["gh", "pr", *action, "--repo", REPO, "--title", args.title, "--body-file", "-"],
                   input=f"{body.rstrip()}\n\n<!-- besync-agent-review:v1 {marker} -->\n", encoding="utf-8", check=True)
    print("Receipt updated. If a check still shows the old receipt, rerun it (docs/AI-WORKFLOW.md, "
          "'Receipt refresh and missing fresh checks').")
    if args.no_public_ci:
        return 0
    number = number or open_pr(branch, args.base)
    require(number, "Could not find the PR that was just created.")
    return public_window(number, floor)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"BeSync workflow blocked: {error}")
