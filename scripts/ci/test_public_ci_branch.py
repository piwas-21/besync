"""Unit tests for public-ci.py --branch: CI on the exact develop or main head inside one public window."""

import contextlib
import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("public_ci_branch", Path(__file__).with_name("public-ci.py"))
public_ci = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(public_ci)

HEAD = "e" * 40
OTHER = "f" * 40
STARTED = "2026-12-04T10:00:00Z"
WORKFLOW_TEXT = "name: CI\n\non:\n  push:\n    branches: [develop, main]\n  workflow_dispatch:\n\njobs:\n"


def run(run_id, name, branch, conclusion="success", status="completed", sha=HEAD, event="workflow_dispatch"):
    return {"id": run_id, "name": name, "event": event, "head_branch": branch, "head_sha": sha, "status": status,
            "conclusion": conclusion, "run_started_at": STARTED, "run_attempt": 1}


def analysis(language, sha=HEAD, created="2026-12-04T10:10:00Z"):
    return {"category": f"/language:{language}", "created_at": created, "commit_sha": sha, "error": "",
            "tool": {"name": "CodeQL"}}


def check(conclusion="success", status="completed"):
    return {"id": 9, "app": {"slug": public_ci.SCANNER}, "status": status, "conclusion": conclusion,
            "completed_at": "2026-12-04T10:20:00Z"}


class FakeGitHub:
    """Answers the gh reads of a branch window; each attribute can be changed per test."""

    def __init__(self, branch):
        self.branch = branch
        self.heads = None  # an iterator of branch heads, one per read; None keeps HEAD
        self.runs = {name: run(200 + index, name, branch) for index, name in enumerate(sorted(public_ci.WORKFLOWS))}
        self.listed = list(self.runs.values()) + [run(50, "CI", branch, conclusion="failure")]
        self.analyses = [analysis(language) for language in public_ci.CODEQL_LANGUAGES]
        self.checks = [[], [check()]]  # the CodeQL check before publication, then during the window
        self.private = None  # an iterator of visibility readbacks; None keeps the repository private
        self.later = None  # runs that only appear in the listing after the first lookup
        self.calls = []

    def __call__(self, *args, payload=None):
        self.calls.append(args)
        route = args[1] if len(args) > 1 else ""
        if args[:2] == ("repo", "view"):
            return json.dumps({"isPrivate": next(self.private) if self.private else True})
        if route.endswith(f"git/ref/heads/{self.branch}"):
            return json.dumps({"object": {"sha": next(self.heads) if self.heads else HEAD}})
        if route.endswith("actions/runs?per_page=1"):
            return json.dumps({"workflow_runs": [{"id": 100}]})
        if "actions/runs?event=workflow_dispatch" in route:
            listed, self.listed = self.listed, self.later or self.listed
            return json.dumps({"workflow_runs": listed})
        if "/jobs?" in route:  # a genuine failure: it ran steps on a runner
            return json.dumps({"jobs": [{"id": 1, "name": "job", "conclusion": "failure", "runner_id": 7,
                                         "steps": [{"name": "test"}]}]})
        if "/actions/runs/" in route:
            run_id = int(route.rsplit("/", 1)[1])
            return json.dumps(next(item for item in self.runs.values() if item["id"] == run_id))
        if "code-scanning/analyses" in route:
            return json.dumps(self.analyses)
        if "/check-runs" in route:
            found = self.checks[0] if len(self.checks) == 1 else self.checks.pop(0)
            return json.dumps({"check_runs": found})
        raise AssertionError(args)


class BranchWindowTest(unittest.TestCase):
    def open(self, branch="develop", argv=None, workflow_text=WORKFLOW_TEXT, scanned=HEAD, scan_error=None,
             clock=None):
        self.github = FakeGitHub(branch)
        self.writes = []

        def output(command, **_):
            return scanned + "\n" if command[1] == "rev-parse" else workflow_text

        def scan(command, **_):
            if scan_error and command[0] == "gitleaks":
                raise scan_error

        patches = [
            mock.patch.object(public_ci, "gh", side_effect=self.github),
            mock.patch.object(public_ci, "settled", side_effect=lambda *args, payload=None: self.writes.append(args)),
            mock.patch.object(public_ci, "queue", return_value=contextlib.nullcontext()),
            mock.patch.object(public_ci, "activate_rules"),
            mock.patch.object(public_ci.subprocess, "run", side_effect=scan),
            mock.patch.object(public_ci.subprocess, "check_output", side_effect=output),
            mock.patch.object(public_ci.signal, "signal"),
            mock.patch.object(public_ci.time, "sleep"),
            mock.patch.object(public_ci.time, "monotonic", side_effect=clock or (lambda: 0.0)),
            mock.patch("sys.argv", argv or ["public-ci.py", "--branch", branch, "--publish-approved"]),
            mock.patch("builtins.print"),
        ]
        for item in patches:
            item.start()
        self.addCleanup(mock.patch.stopall)
        self.seen = mock.patch.object(public_ci, "visibility").start()

    def window(self):
        return public_ci.main()

    def switches(self):
        return [call.args[0] for call in self.seen.call_args_list]

    def test_develop_and_main_dispatch_every_workflow_on_the_exact_head_and_pass(self):
        for branch in public_ci.BRANCHES:
            with self.subTest(branch=branch):
                self.open(branch)
                self.assertEqual(self.window(), 0)
                dispatched = sorted(args[2] for args in self.writes)
                self.assertEqual(dispatched, sorted(public_ci.WORKFLOW_FILES.values()))
                self.assertTrue(all(args[:2] == ("workflow", "run") and args[-2:] == ("--ref", branch)
                                    for args in self.writes))
                self.assertIn(f"ref=refs/heads/{branch}&", next(
                    args[1] for args in self.github.calls if "code-scanning/analyses" in args[1]))
                self.assertEqual(self.switches(), ["public", "private"])
                mock.patch.stopall()

    def test_other_branches_are_refused(self):
        with mock.patch("sys.argv", ["public-ci.py", "--branch", "feature/x", "--publish-approved"]), \
                mock.patch("sys.stderr"), self.assertRaises(SystemExit):
            public_ci.main()

    def test_needs_exactly_one_of_a_pr_or_a_branch(self):
        for argv in (["20", "--branch", "develop"], []):
            with self.subTest(argv=argv), mock.patch("sys.argv", ["public-ci.py", *argv, "--publish-approved"]), \
                    self.assertRaisesRegex(ValueError, "either a PR number or --branch"):
                public_ci.main()

    def test_pr_only_options_are_refused_for_a_branch(self):
        for flag in (["--merge-if-ready"], ["--trigger-missing-runs"], ["--runs-newer-than", "5"]):
            argv = ["public-ci.py", "--branch", "main", "--publish-approved", *flag]
            with self.subTest(flag=flag), mock.patch("sys.argv", argv), \
                    self.assertRaisesRegex(ValueError, "only apply to a PR window"):
                public_ci.main()

    def test_only_develop_and_main_have_branch_windows(self):
        self.assertEqual(public_ci.BRANCHES, ("develop", "main"))

    def test_bootstraps_before_the_history_scan_and_reapplies_the_rulesets_once_public(self):
        self.open()
        order = []
        public_ci.subprocess.run.side_effect = lambda command, **_: order.append(command[1] if command[0] != "gitleaks"
                                                                                 else "gitleaks")
        rules = mock.patch.object(public_ci, "activate_rules", side_effect=lambda: order.append("rules")).start()
        self.seen.side_effect = lambda value: order.append(value)
        self.assertEqual(self.window(), 0)
        self.assertEqual(order, ["scripts/ci/agent-workflow.py", "fetch", "gitleaks", "public", "rules", "private"])
        self.assertEqual(public_ci.subprocess.run.call_args_list[0].args[0][-1], "bootstrap")
        rules.assert_called_once_with()

    def test_a_repository_made_public_before_publication_never_opens_the_window(self):
        self.open()
        self.github.private = iter([False])
        with self.assertRaisesRegex(ValueError, "changed before publication"):
            self.window()
        self.assertEqual(self.switches(), [])

    def test_runs_of_an_earlier_window_on_the_same_head_are_never_taken(self):
        self.open()
        earlier = [run(60 + index, name, "develop", conclusion="failure")
                   for index, name in enumerate(sorted(public_ci.WORKFLOWS))]
        self.github.later = list(self.github.listed)
        self.github.listed = earlier
        self.assertEqual(self.window(), 0)
        watched = {int(args[1].rsplit("/", 1)[1]) for args in self.github.calls if "/actions/runs/" in args[1]}
        self.assertEqual(watched, {item["id"] for item in self.github.runs.values()})

    def test_waits_until_every_workflow_has_a_new_run(self):
        ticks = iter([0.0] * 4 + [11 * 60.0] * 3)
        self.open(clock=lambda: next(ticks))
        self.github.listed = [item for item in self.github.listed if item["name"] != "Browser quality"]
        with self.assertRaisesRegex(ValueError, "no workflow_dispatch run of every workflow"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_failed_workflow_returns_1_and_restores_private(self):
        self.open()
        self.github.runs["Security"]["conclusion"] = "failure"
        self.assertEqual(self.window(), 1)
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_failed_code_scanning_check_returns_1(self):
        self.open()
        self.github.checks = [[], [check("failure")]]
        self.assertEqual(self.window(), 1)
        self.assertEqual(self.switches(), ["public", "private"])

    def test_without_a_check_the_processed_analyses_count_after_the_grace_polls(self):
        self.open()
        self.github.checks = [[]]
        self.assertEqual(self.window(), 0)
        scans = [args for args in self.github.calls if "code-scanning/analyses" in args[1]]
        self.assertEqual(len(scans), public_ci.GRACE_POLLS + 1)

    def test_analyses_older_than_the_dispatched_run_never_count(self):
        ticks = iter([0.0] * 12 + [41 * 60.0] * 5)
        self.open(clock=lambda: next(ticks))
        self.github.checks = [[]]
        self.github.analyses = [analysis(language, created="2026-12-04T09:00:00Z")
                                for language in public_ci.CODEQL_LANGUAGES]
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])

    def test_analyses_of_another_commit_never_count(self):
        ticks = iter([0.0] * 12 + [41 * 60.0] * 5)
        self.open(clock=lambda: next(ticks))
        self.github.checks = [[]]
        self.github.analyses = [analysis(language, sha=OTHER) for language in public_ci.CODEQL_LANGUAGES]
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_head_that_moves_during_the_window_ends_it_and_restores_private(self):
        self.open()
        self.github.heads = iter([HEAD, HEAD, OTHER])
        with self.assertRaisesRegex(ValueError, "develop moved during the window"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_dispatched_run_on_another_head_ends_the_window(self):
        self.open()
        self.github.runs["CI"]["head_sha"] = OTHER
        with self.assertRaisesRegex(ValueError, "develop moved before CI started"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_head_that_moves_before_publication_never_opens_the_window(self):
        self.open()
        self.github.heads = iter([HEAD, OTHER])
        with self.assertRaisesRegex(ValueError, "changed before publication"):
            self.window()
        self.assertEqual(self.switches(), [])

    def test_a_scanned_history_without_the_head_never_opens_the_window(self):
        self.open(scanned=OTHER)
        with self.assertRaisesRegex(ValueError, "moved during the history scan"):
            self.window()
        self.assertEqual(self.switches(), [])

    def test_a_workflow_without_dispatch_never_opens_the_window(self):
        self.open(workflow_text=WORKFLOW_TEXT.replace("  workflow_dispatch:\n", ""))
        with self.assertRaisesRegex(ValueError, "no workflow_dispatch trigger"):
            self.window()
        self.assertEqual(self.switches(), [])

    def test_a_secret_in_the_history_never_opens_the_window(self):
        self.open(scan_error=subprocess.CalledProcessError(1, ["gitleaks"]))
        with self.assertRaises(subprocess.CalledProcessError):
            self.window()
        self.assertEqual(self.switches(), [])

    def test_no_dispatched_runs_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, 11 * 60.0])
        self.open(clock=lambda: next(ticks))
        self.github.listed = [run(50, "CI", "develop")]
        with self.assertRaisesRegex(ValueError, "no workflow_dispatch run of every workflow"):
            self.window()
        self.assertEqual(self.switches(), ["public", "private"])


class DispatchedTest(unittest.TestCase):
    def found(self, listed):
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"workflow_runs": listed})):
            return public_ci.dispatched("develop", HEAD, 100)

    def test_takes_the_newest_dispatch_run_of_each_workflow_above_the_floor(self):
        found = self.found([run(101, "CI", "develop"), run(105, "CI", "develop"), run(99, "Security", "develop"),
                            run(110, "Security", "develop", event="push"), run(111, "Security", "main"),
                            run(112, "Deploy", "develop")])
        self.assertEqual({name: item["id"] for name, item in found.items()}, {"CI": 105})


class AuditHistoryTest(unittest.TestCase):
    def test_scans_every_branch_tag_and_pr_ref_that_publication_exposes(self):
        with mock.patch.object(public_ci.subprocess, "run") as ran:
            public_ci.audit_history()
        fetch, scan = (call.args[0] for call in ran.call_args_list)
        self.assertIn("+refs/heads/*:refs/remotes/besync-public-audit/*", fetch)
        self.assertIn("+refs/pull/*/head:refs/remotes/besync-public-audit-pr/*", fetch)
        self.assertIn("--tags", fetch)
        self.assertEqual(scan[:3], ["gitleaks", "git", "--log-opts=--all"])


class BranchResultTest(unittest.TestCase):
    def test_waits_until_this_windows_analyses_are_processed(self):
        self.assertIsNone(public_ci.branch_result(check(), None, 0, STARTED))

    def test_a_completed_check_counts_with_its_conclusion(self):
        self.assertEqual(public_ci.branch_result(check(), None, 1, STARTED), "success")
        self.assertEqual(public_ci.branch_result(check("failure"), None, 1, STARTED), "failure")

    def test_an_unchanged_earlier_check_waits_like_a_pr_window(self):
        old = dict(check(), completed_at="2026-12-04T09:00:00Z")
        self.assertIsNone(public_ci.branch_result(dict(old), old, 1, STARTED))
        self.assertEqual(public_ci.branch_result(dict(old), old, public_ci.GRACE_POLLS + 1, STARTED), "success")

    def test_an_unfinished_check_keeps_waiting(self):
        self.assertIsNone(public_ci.branch_result(check(None, "in_progress"), None, 9, STARTED))

    def test_no_check_counts_the_analyses_only_after_the_grace_polls(self):
        self.assertIsNone(public_ci.branch_result(None, None, public_ci.GRACE_POLLS, STARTED))
        self.assertEqual(public_ci.branch_result(None, None, public_ci.GRACE_POLLS + 1, STARTED),
                         "analyses processed")


if __name__ == "__main__":
    unittest.main()
