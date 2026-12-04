"""Unit tests for public-ci.py: run discovery, the missing-run trigger, settled visibility and a CodeQL result of the window's own."""

import contextlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("public_ci", Path(__file__).with_name("public-ci.py"))
public_ci = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(public_ci)

HEAD = "a" * 40
BASE = "b" * 40


def check(run_id, app="github-advanced-security", status="completed", conclusion="success", completed=None):
    return {"id": run_id, "app": {"slug": app}, "status": status, "conclusion": conclusion, "completed_at": completed}


class CodeScanningTest(unittest.TestCase):
    def scan(self, runs):
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"check_runs": runs})) as gh:
            found = public_ci.code_scanning(HEAD)
        self.assertIn(f"commits/{HEAD}/check-runs?check_name=CodeQL", gh.call_args.args[1])
        return found

    def test_none_until_the_check_appears(self):
        self.assertIsNone(self.scan([]))

    def test_ignores_other_apps(self):
        self.assertIsNone(self.scan([check(7, app="other")]))

    def test_ignores_malformed_answers(self):
        self.assertIsNone(self.scan([None, {"app": None, "id": 3}, check(None)]))
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"check_runs": None})):
            self.assertIsNone(public_ci.code_scanning(HEAD))
        with mock.patch.object(public_ci, "gh", return_value="[]"):
            self.assertIsNone(public_ci.code_scanning(HEAD))

    def test_takes_the_newest_check(self):
        self.assertEqual(self.scan([check(5, conclusion="failure"), check(9), check(7)])["id"], 9)


class ReportableTest(unittest.TestCase):
    GRACE = public_ci.GRACE_POLLS

    def counts(self, scan, before, fresh_polls=1):
        return public_ci.reportable(scan, before, fresh_polls, STARTED)

    def test_a_new_pass_counts_once_fresh_analyses_tie_it_to_this_window(self):
        self.assertTrue(self.counts(check(6), check(5)))
        self.assertTrue(self.counts(check(6), None))

    def test_a_pass_completed_during_this_window_counts(self):
        self.assertTrue(self.counts(check(5, completed="2026-12-02T14:20:00Z"),
                                    check(5, completed="2026-12-02T13:00:00Z")))

    def test_an_unchanged_earlier_pass_does_not_count_without_fresh_analyses(self):
        self.assertFalse(self.counts(check(5), check(5), 0))
        self.assertFalse(self.counts(check(6), None, 0))

    def test_an_unchanged_earlier_pass_waits_for_the_grace_polls_after_fresh_analyses(self):
        old = check(5, completed="2026-12-02T13:00:00Z")
        self.assertFalse(self.counts(dict(old), old, 1))
        self.assertFalse(self.counts(dict(old), old, self.GRACE))
        self.assertTrue(self.counts(dict(old), old, self.GRACE + 1))

    def test_an_unfinished_or_missing_check_does_not_count(self):
        self.assertFalse(self.counts(None, None))
        self.assertFalse(self.counts(check(5, status="in_progress", conclusion=None), None))

    def test_a_failure_left_from_an_earlier_window_does_not_count(self):
        old = check(5, conclusion="failure")
        self.assertFalse(self.counts(dict(old), old, self.GRACE + 1))

    def test_a_failure_set_during_this_window_counts(self):
        self.assertTrue(self.counts(check(6, conclusion="failure"), check(5, conclusion="failure")))
        self.assertTrue(self.counts(check(5, conclusion="failure"), check(5, status="in_progress", conclusion=None)))
        self.assertTrue(self.counts(check(5, conclusion="failure"), None))
        self.assertTrue(self.counts(check(5, conclusion="failure", completed="2026-12-02T14:20:00Z"),
                                    check(5, conclusion="failure", completed="2026-12-02T13:00:00Z")))

    def test_an_earlier_failure_updated_in_place_to_success_counts(self):
        self.assertTrue(self.counts(check(5), check(5, conclusion="failure")))


STARTED = "2026-12-02T14:00:00Z"
MERGE = "c" * 40


def analysis(analysis_id, language, created="2026-12-02T14:10:00Z", sha=MERGE, error="", tool="CodeQL"):
    return {"id": analysis_id, "category": f"/language:{language}", "created_at": created,
            "commit_sha": sha, "error": error, "tool": {"name": tool}}


def scanning(listed, parents=(BASE, HEAD)):
    def fake(*args, payload=None):
        if "code-scanning/analyses" in args[1]:
            if isinstance(listed, Exception):
                raise listed
            return json.dumps(listed)
        if args[1].startswith(f"repos/{public_ci.REPO}/commits/"):
            return json.dumps({"parents": [{"sha": sha} for sha in parents]})
        raise AssertionError(args)
    return fake


class FreshAnalysesTest(unittest.TestCase):
    def fresh(self, listed, parents=(BASE, HEAD)):
        with mock.patch.object(public_ci, "gh", side_effect=scanning(listed, parents)) as gh:
            found = public_ci.fresh_analyses(20, PR, STARTED)
        if not isinstance(listed, Exception):
            self.assertIn("code-scanning/analyses?ref=refs/pull/20/merge", gh.call_args_list[0].args[1])
        return found

    def test_both_languages_processed_after_the_window_run_started_on_this_head_and_base(self):
        self.assertTrue(self.fresh([analysis(1, "javascript-typescript"), analysis(2, "python")]))

    def test_one_language_is_not_enough(self):
        self.assertFalse(self.fresh([analysis(2, "python")]))

    def test_analyses_from_before_the_window_run_do_not_count(self):
        old = "2026-12-02T13:59:59Z"
        self.assertFalse(self.fresh([analysis(1, "javascript-typescript", created=old), analysis(2, "python")]))

    def test_a_merge_commit_of_another_base_or_head_does_not_count(self):
        listed = [analysis(1, "javascript-typescript"), analysis(2, "python")]
        self.assertFalse(self.fresh(listed, parents=("d" * 40, HEAD)))
        self.assertFalse(self.fresh(listed, parents=(BASE, "d" * 40)))

    def test_failed_or_foreign_analyses_do_not_count(self):
        self.assertFalse(self.fresh([analysis(1, "javascript-typescript", error="upload failed"), analysis(2, "python")]))
        self.assertFalse(self.fresh([analysis(1, "javascript-typescript", tool="Other"), analysis(2, "python")]))
        self.assertFalse(self.fresh([None, {"id": "x"}, analysis(2, "python")]))

    def test_no_analysis_yet_means_keep_waiting(self):
        with mock.patch("sys.stderr"):
            self.assertFalse(self.fresh(refused("HTTP 404: no analysis found")))

    def test_other_api_failures_end_the_window(self):
        with mock.patch("sys.stderr"), self.assertRaises(public_ci.subprocess.CalledProcessError):
            self.fresh(refused("HTTP 403: Code scanning is not enabled"))


LOCKED = "gh: Repository has been locked. (HTTP 403)"
IN_PROGRESS = "HTTP 422: Failed to update visibility. A previous visibility change is still in progress."


def refused(message):
    return public_ci.subprocess.CalledProcessError(1, ["gh"], stderr=message)


class SettleTest(unittest.TestCase):
    def setUp(self):
        for item in (mock.patch.object(public_ci.time, "sleep"), mock.patch("sys.stderr")):
            item.start()
        self.addCleanup(mock.patch.stopall)

    def test_retries_a_write_while_the_repository_is_locked(self):
        with mock.patch.object(public_ci, "gh", side_effect=[refused(LOCKED), refused(IN_PROGRESS), "ok"]) as gh:
            self.assertEqual(public_ci.settled("api", "-X", "PUT", "route", payload="{}"), "ok")
        self.assertEqual(gh.call_count, 3)
        self.assertEqual(gh.call_args.kwargs["payload"], "{}")

    def test_other_failures_are_not_retried(self):
        with mock.patch.object(public_ci, "gh", side_effect=refused("HTTP 404: Not Found")) as gh:
            with self.assertRaises(public_ci.subprocess.CalledProcessError):
                public_ci.settled("run", "rerun", "1")
        self.assertEqual(gh.call_count, 1)

    def test_gives_up_when_the_lock_outlasts_the_settle_time(self):
        ticks = iter([0.0, 10.0, public_ci.SETTLE_SECONDS + 1.0])
        with mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(ticks)),                 mock.patch.object(public_ci, "gh", side_effect=refused(LOCKED)) as gh:
            with self.assertRaises(public_ci.subprocess.CalledProcessError):
                public_ci.settled("repo", "edit")
        self.assertEqual(gh.call_count, 2)

    def test_visibility_retries_the_edit_and_waits_for_the_readback(self):
        with mock.patch.object(public_ci, "gh", side_effect=[refused(IN_PROGRESS), ""]) as gh,                 mock.patch.object(public_ci, "private", side_effect=[False, False, True]) as readback:
            public_ci.visibility("private")
        self.assertEqual(gh.call_count, 2)
        self.assertEqual(readback.call_count, 3)

    def test_visibility_fails_when_github_never_confirms(self):
        ticks = iter([0.0, 0.0, 0.0, public_ci.SETTLE_SECONDS + 1.0])
        with mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(ticks)),                 mock.patch.object(public_ci, "gh", return_value=""),                 mock.patch.object(public_ci, "private", return_value=True):
            with self.assertRaisesRegex(ValueError, "did not confirm public"):
                public_ci.visibility("public")

    def test_gh_reports_the_refusal_and_keeps_its_text_for_the_retry(self):
        with mock.patch.object(public_ci.subprocess, "check_output", side_effect=refused(LOCKED)):
            with self.assertRaises(public_ci.subprocess.CalledProcessError) as caught:
                public_ci.gh("api", "route")
        self.assertTrue(public_ci.busy(caught.exception))
        public_ci.sys.stderr.write.assert_called_with(LOCKED)


PR = {"state": "OPEN", "isCrossRepository": False, "headRefName": "feature/x", "headRefOid": HEAD,
      "baseRefName": "develop", "baseRefOid": BASE, "body": "receipt"}
LIVE = {"headRefOid": HEAD, "baseRefOid": BASE, "state": "OPEN", "reviewDecision": "APPROVED"}


def workflow_run(attempt, conclusion="success", run_id=1, name="CI", status="completed"):
    return {"id": run_id, "name": name, "event": "pull_request", "head_sha": HEAD, "run_attempt": attempt,
            "status": status, "conclusion": conclusion, "run_started_at": STARTED,
            "created_at": STARTED, "pull_requests": [{"number": 20, "head": {"sha": HEAD}, "base": {"sha": BASE}}]}


def link(run_id, repo=public_ci.REPO):
    return {"detailsUrl": f"https://github.com/{repo}/actions/runs/{run_id}/job/9{run_id}"}


def answers(listing=(), rollup=()):
    """A gh stand-in: the filtered run list, the PR's check records, and the PR itself."""
    def answer(*args, payload=None):
        if args[0] == "api" and "/activity?ref=refs/heads/develop" in args[1]:
            return json.dumps([{"after": BASE, "timestamp": "2026-12-01T00:00:00Z"}])
        if args[0] == "api" and "/jobs?" in args[1]:  # a genuine failure: it ran steps on a runner
            return json.dumps({"jobs": [{"id": 1, "name": "job", "conclusion": "failure", "runner_id": 7,
                                         "steps": [{"name": "test"}]}]})
        if args[:2] == ("run", "list"):
            return json.dumps([{"databaseId": run_id, "workflowName": name} for run_id, name in listing])
        if args[:2] == ("pr", "view") and args[-1] == "statusCheckRollup":
            return json.dumps({"statusCheckRollup": list(rollup)})
        if args[:2] == ("pr", "view"):
            return json.dumps(LIVE if "reviewDecision" in args[-1] else PR)
        return ""
    return answer


fake_gh = answers()


class WindowTest(unittest.TestCase):
    def run_window(self, scans, conclusion="success", clock=None, before=None, flags=(), discover=None, gh=fake_gh,
                   attempt=None, fresh=None, waits=0):
        """`discover` lists what each runs() call finds; None finds every initial run, and "live" runs the real one."""
        initial = {name: workflow_run(1, name=name) for name in public_ci.WORKFLOWS}
        self.writes = mock.patch.object(public_ci, "settled", side_effect=gh)
        patches = [
            mock.patch.object(public_ci, "private", return_value=True),
            mock.patch.object(public_ci, "queue", return_value=contextlib.nullcontext()),
            mock.patch.object(public_ci, "APPEAR_SECONDS", waits),
            mock.patch.object(public_ci, "INITIAL_SECONDS", waits),
            mock.patch.object(public_ci, "gh", side_effect=gh),
            mock.patch.object(public_ci, "runs", wraps=public_ci.runs) if discover == "live" else
            mock.patch.object(public_ci, "runs", side_effect=discover, return_value=initial),
            mock.patch.object(public_ci, "newest_run_id", return_value=100),
            mock.patch.object(public_ci, "attempt", side_effect=attempt or (lambda run_id: workflow_run(
                1 if run_id > 100 else 2, conclusion, run_id))),
            mock.patch.object(public_ci, "activate_rules"),
            mock.patch.object(public_ci.subprocess, "run"),
            mock.patch.object(public_ci.signal, "signal"),
            mock.patch.object(public_ci.time, "sleep"),
            mock.patch.object(public_ci.time, "monotonic", side_effect=clock or (lambda: 0.0)),
            mock.patch("sys.argv", ["public-ci.py", "20", "--publish-approved", *flags]),
        ]
        for item in patches:
            item.start()
            self.addCleanup(item.stop)
        self.writes = self.writes.start()
        scan = mock.patch.object(public_ci, "code_scanning", side_effect=[before, *scans]).start()
        self.addCleanup(mock.patch.stopall)
        self.fresh = mock.patch.object(public_ci, "fresh_analyses", side_effect=fresh or (lambda *_: True)).start()
        self.seen = mock.patch.object(public_ci, "visibility").start()
        with mock.patch("builtins.print"):
            result = public_ci.main()
        return result, scan, self.switches()

    def switches(self):
        return [call.args[0] for call in self.seen.call_args_list]

    def test_keeps_the_window_open_until_code_scanning_completes(self):
        scans = [None, check(5, status="in_progress", conclusion=None), check(5)]
        result, scan, seen = self.run_window(scans)
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, 4)
        self.assertEqual(seen, ["public", "private"])

    def test_an_unchanged_earlier_pass_waits_for_fresh_analyses_of_this_window(self):
        old = check(5)
        polls = public_ci.GRACE_POLLS + 2
        result, scan, seen = self.run_window([dict(old)] * polls, before=old, fresh=[False] + [True] * (polls - 1))
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, polls + 1)
        self.assertEqual(self.fresh.call_args.args, (20, PR, STARTED))
        self.assertEqual(seen, ["public", "private"])

    def test_an_unchanged_earlier_pass_without_fresh_analyses_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, 0.0, 41 * 60.0])
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.run_window([check(5), check(5)], before=check(5), fresh=lambda *_: False, clock=lambda: next(ticks))
        self.assertEqual(self.switches(), ["public", "private"])

    def test_waits_while_an_earlier_failure_is_updated_in_place(self):
        old = check(5, conclusion="failure")
        result, scan, seen = self.run_window([dict(old), dict(old), check(5)], before=old)
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, 4)
        self.assertEqual(seen, ["public", "private"])

    def test_a_failed_code_scanning_check_fails_the_window_and_restores_private(self):
        result, _, seen = self.run_window([check(6, conclusion="failure")], before=check(5, conclusion="failure"))
        self.assertEqual(result, 1)
        self.assertEqual(seen, ["public", "private"])

    def test_a_failed_workflow_ends_the_window_without_waiting_for_code_scanning(self):
        result, scan, seen = self.run_window([], conclusion="failure")
        self.assertEqual(result, 1)
        self.assertEqual(scan.call_count, 1)
        self.assertEqual(seen, ["public", "private"])

    def test_a_code_scanning_check_that_never_finishes_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, 41 * 60.0])
        pending = check(5, status="in_progress", conclusion=None)
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.run_window([pending], clock=lambda: next(ticks))
        self.assertEqual(self.switches(), ["public", "private"])

    def test_registers_only_the_hangup_signals_this_platform_has(self):
        names = {getattr(public_ci.signal, name, None) for name in ("SIGTERM", "SIGHUP")} - {None}
        self.assertEqual(set(public_ci.HANGUPS), names)


    def test_reruns_initial_runs_that_only_the_pr_check_records_show(self):
        listing = [(11, "CI"), (12, "Security")]
        gh = answers(listing, [link(13), link(12)])
        known = {11: "CI", 12: "Security", 13: "Browser quality"}
        rerun = set()

        def write(*args, payload=None):
            rerun.update(int(arg) for arg in args[2:3] if args[:2] == ("run", "rerun"))
            return gh(*args, payload=payload)
        result, _, seen = self.run_window([check(5)], discover="live", gh=write, attempt=lambda run_id: workflow_run(
            2 if run_id in rerun else 1, run_id=run_id, name=known[run_id]))
        self.assertEqual(result, 0)
        self.assertEqual(rerun, {11, 12, 13})
        self.assertEqual(seen, ["public", "private"])

    def test_an_absent_workflow_without_approval_stops_before_publication(self):
        partial = {"CI": workflow_run(1, run_id=11, name="CI")}
        with self.assertRaisesRegex(ValueError, "No usable PR-triggered run of Browser quality, Security exists"):
            self.run_window([], discover=[partial, partial])
        self.assertEqual(self.switches(), [])
        self.writes.assert_not_called()

    def test_an_absent_workflow_with_approval_triggers_one_edit_and_waits_for_the_new_runs(self):
        partial = {"CI": workflow_run(1, run_id=11, name="CI")}
        fresh = {name: workflow_run(1, run_id=101 + index, name=name)
                 for index, name in enumerate(sorted(public_ci.WORKFLOWS))}
        result, _, seen = self.run_window([check(5)], flags=["--trigger-missing-runs"],
                                          discover=[partial, partial, {}, fresh])
        self.assertEqual(result, 0)
        self.assertEqual(seen, ["public", "private"])
        writes = [call.args[:2] for call in self.writes.call_args_list]
        self.assertEqual(writes, [("pr", "edit")])
        self.assertIn(public_ci.TRIGGER, self.writes.call_args.kwargs["payload"])
        self.assertEqual(public_ci.runs.call_args.kwargs, {"newer_than": 100})

    def test_no_new_runs_after_the_trigger_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, public_ci.NEW_RUN_SECONDS + 1.0])
        partial = {"CI": workflow_run(1, run_id=11, name="CI")}
        with self.assertRaisesRegex(ValueError, "created no new PR runs"):
            self.run_window([], flags=["--trigger-missing-runs"], discover=[partial, partial, {}],
                            clock=lambda: next(ticks))
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_run_still_active_after_the_initial_wait_stops_before_publication(self):
        active = {"CI": workflow_run(1, run_id=11, name="CI", status="in_progress")}
        with self.assertRaisesRegex(ValueError, "Wait for the initial"):
            self.run_window([], flags=["--trigger-missing-runs"], discover=[active, active])
        self.assertEqual(self.switches(), [])

    def initial(self, **change):
        return {name: workflow_run(1, run_id=11 + index, name=name, **change)
                for index, name in enumerate(sorted(public_ci.WORKFLOWS))}

    def test_waits_for_just_opened_runs_to_appear_and_settle_then_publishes(self):
        discover = [{}, self.initial(status="in_progress"), self.initial(), self.initial()]
        result, _, seen = self.run_window([check(5)], discover=discover, waits=1800)
        self.assertEqual(result, 0)
        self.assertEqual(public_ci.runs.call_count, 4)
        self.assertEqual(seen, ["public", "private"])

    def test_waits_before_the_receipt_checks_and_scan_and_looks_up_again_without_waiting(self):
        answers = iter([{}, self.initial(), self.initial()])
        seen_commands = []

        def discover(*_args, **_kwargs):
            seen_commands.append(public_ci.subprocess.run.call_count)
            return next(answers)
        result, _, _ = self.run_window([check(5)], discover=discover, waits=1800)
        self.assertEqual(result, 0)
        commands = [call.args[0] for call in public_ci.subprocess.run.call_args_list]
        self.assertIn("bootstrap", commands[0])
        self.assertEqual(commands[-1][0], "gitleaks")
        # Both waiting lookups come before any receipt check; the last lookup follows the scan directly.
        self.assertEqual(seen_commands, [0, 0, len(commands)])
        public_ci.time.sleep.assert_called_once_with(15)

    def test_the_window_waits_for_the_runs_of_the_pr_edit_and_reruns_those(self):
        edited = {name: workflow_run(1, run_id=run_id, name=name) for run_id, name in EDITED.items()}
        queued = {name: {**run, "status": "queued"} for name, run in edited.items()}
        answers = iter([{}, queued, edited, edited])
        floors = []

        def discover(*_args, newer_than=0):
            floors.append(newer_than)
            return next(answers)
        rerun = []

        def write(*args, payload=None):
            rerun.extend(int(arg) for arg in args[2:3] if args[:2] == ("run", "rerun"))
            return fake_gh(*args, payload=payload)
        result, _, seen = self.run_window([check(5)], discover=discover, gh=write, waits=1800,
                                          flags=["--runs-newer-than", "100"], attempt=lambda run_id: workflow_run(
                                              2, run_id=run_id, name=EDITED[run_id]))
        self.assertEqual(result, 0)
        self.assertEqual(floors, [100, 100, 100, 100])
        self.assertEqual(sorted(rerun), sorted(EDITED))
        self.assertEqual(seen, ["public", "private"])

    def test_reruns_the_newest_runs_found_again_after_the_history_scan(self):
        newer = {name: workflow_run(1, run_id=run_id + 20, name=name) for name, run_id in
                 ((name, entry["id"]) for name, entry in self.initial().items())}
        rerun = []

        def write(*args, payload=None):
            rerun.extend(int(arg) for arg in args[2:3] if args[:2] == ("run", "rerun"))
            return fake_gh(*args, payload=payload)
        result, _, seen = self.run_window([check(5)], discover=[self.initial(), newer], gh=write)
        self.assertEqual(result, 0)
        self.assertEqual(sorted(rerun), [31, 32, 33])
        self.assertEqual(seen, ["public", "private"])


class InitialRunsTest(unittest.TestCase):
    def wait(self, discovered, ticks):
        clock = iter(ticks)
        with mock.patch.object(public_ci, "runs", side_effect=discovered) as found, \
                mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(clock)), \
                mock.patch.object(public_ci.time, "sleep"), mock.patch("builtins.print"):
            result, floor = public_ci.initial_runs(20, PR)
        self.assertEqual(floor, 0)
        return result, found.call_count

    def test_returns_at_once_when_every_workflow_has_a_completed_run(self):
        done = {name: workflow_run(1, name=name) for name in public_ci.WORKFLOWS}
        self.assertEqual(self.wait([done], []), (done, 1))

    def test_a_missing_workflow_gets_the_appear_grace_then_falls_through(self):
        partial = {"CI": workflow_run(1, name="CI")}
        result, polls = self.wait([partial] * 3, [0.0, 60.0, public_ci.APPEAR_SECONDS])
        self.assertEqual((result, polls), (partial, 3))
        with self.assertRaisesRegex(ValueError, "No usable PR-triggered run"):
            public_ci.publishable(result, False)

    def test_an_active_run_gets_the_longer_initial_wait(self):
        active = {name: workflow_run(1, name=name, status="in_progress") for name in public_ci.WORKFLOWS}
        result, polls = self.wait([active] * 3, [0.0, public_ci.APPEAR_SECONDS + 1.0, public_ci.INITIAL_SECONDS])
        self.assertEqual(polls, 3)
        with self.assertRaisesRegex(ValueError, "Wait for the initial"):
            public_ci.publishable(result, True)


def run_of(run_id, name, status="completed"):
    return workflow_run(1, run_id=run_id, name=name, status=status)


EARLIER = {11: "CI", 12: "Security", 13: "Browser quality"}  # completed runs of an earlier event on this head
EDITED = {101: "CI", 102: "Security", 103: "Browser quality"}  # the runs the PR edit starts


class EditedRunsTest(unittest.TestCase):
    """Regression: after `pr` edits a PR, the window waits for the runs of that edit, not earlier ones."""

    def wait(self, steps, ticks, newer_than=100):
        """Each step is one poll: {run id: status} for the runs GitHub lists then. Uses the real runs()."""
        polls = iter(steps)
        state = {}

        def gh(*args, payload=None):
            if args[:2] == ("run", "list"):
                state.clear()
                state.update(next(polls))
                names = {**EARLIER, **EDITED}
                return json.dumps([{"databaseId": run_id, "workflowName": names[run_id]} for run_id in state])
            if args[:2] == ("pr", "view"):
                return json.dumps({"statusCheckRollup": []})
            raise AssertionError(args)
        clock = iter(ticks)
        with mock.patch.object(public_ci, "gh", side_effect=gh), \
                mock.patch.object(public_ci, "attempt", side_effect=lambda run_id: run_of(
                    run_id, {**EARLIER, **EDITED}[run_id], state[run_id])), \
                mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(clock)), \
                mock.patch.object(public_ci.time, "sleep"), mock.patch("builtins.print"):
            initial, floor = public_ci.initial_runs(20, PR, newer_than)
        return {name: run["id"] for name, run in initial.items()}, floor

    def test_waits_for_an_edited_run_that_appears_only_after_the_first_lookup(self):
        earlier = {run_id: "completed" for run_id in EARLIER}
        steps = [earlier, {**earlier, **{run_id: "queued" for run_id in EDITED}},
                 {**earlier, **{run_id: "completed" for run_id in EDITED}}]
        found, floor = self.wait(steps, [0.0, 15.0])
        self.assertEqual(found, {"CI": 101, "Security": 102, "Browser quality": 103})
        self.assertEqual(floor, 100)
        self.assertEqual(public_ci.publishable({name: run_of(run_id, name) for name, run_id in found.items()},
                                               False), [])

    def test_completed_earlier_runs_are_not_taken_while_edited_runs_are_queued(self):
        earlier = {run_id: "completed" for run_id in EARLIER}
        steps = [{**earlier, 101: "queued"}, {**earlier, 101: "in_progress", 102: "queued", 103: "queued"},
                 {**earlier, **{run_id: "completed" for run_id in EDITED}}]
        found, _ = self.wait(steps, [0.0, public_ci.APPEAR_SECONDS + 1.0])
        self.assertEqual(found, {"CI": 101, "Security": 102, "Browser quality": 103})

    def test_without_a_floor_the_earlier_runs_would_be_taken(self):
        found, floor = self.wait([{run_id: "completed" for run_id in EARLIER}], [], newer_than=0)
        self.assertEqual(found, {"CI": 11, "Security": 12, "Browser quality": 13})
        self.assertEqual(floor, 0)

    def test_an_update_that_started_no_runs_falls_back_to_the_newest_runs_after_the_grace(self):
        earlier = {run_id: "completed" for run_id in EARLIER}
        found, floor = self.wait([earlier] * 4, [0.0, 60.0, public_ci.APPEAR_SECONDS])  # 4th: the fallback lookup
        self.assertEqual(found, {"CI": 11, "Security": 12, "Browser quality": 13})
        self.assertEqual(floor, 0)

    def test_still_queued_edited_runs_stop_before_publication_after_the_initial_wait(self):
        queued = {**{run_id: "completed" for run_id in EARLIER}, **{run_id: "queued" for run_id in EDITED}}
        found, floor = self.wait([queued] * 3, [0.0, 60.0, public_ci.INITIAL_SECONDS])
        self.assertEqual((set(found.values()), floor), (set(EDITED), 100))


HOLDER = """
import importlib.util, sys
spec = importlib.util.spec_from_file_location("public_ci", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
with module.window_lock(0, sys.argv[2]):
    print("held", flush=True)
    sys.stdin.read()
"""


class QueueTest(unittest.TestCase):
    def setUp(self):
        for item in (mock.patch.object(public_ci.time, "sleep"), mock.patch("builtins.print")):
            item.start()
        self.addCleanup(mock.patch.stopall)

    def test_the_lock_lives_in_the_git_common_dir_shared_by_worktrees(self):
        with mock.patch.object(public_ci.subprocess, "check_output", return_value="/repo/.git\n") as git:
            self.assertEqual(public_ci.lock_path(), Path("/repo/.git") / public_ci.LOCK_NAME)
        self.assertIn("--git-common-dir", git.call_args.args[0])

    def test_a_second_process_waits_for_the_lock_and_times_out(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, public_ci.LOCK_NAME)
            holder = subprocess.Popen([sys.executable, "-c", HOLDER, str(Path(public_ci.__file__)), str(path)],
                                      stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            try:
                self.assertEqual(holder.stdout.readline().strip(), "held")
                ticks = iter([0.0, 10.0, 20.0])
                with mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(ticks)):
                    with self.assertRaisesRegex(ValueError, "Another local public CI window"):
                        with public_ci.window_lock(15.0, path):
                            self.fail("took a lock another process holds")
                public_ci.time.sleep.assert_called_with(15)
            finally:
                holder.communicate("")
            with public_ci.window_lock(0, path) as held:
                self.assertEqual(held, path)
            with public_ci.window_lock(0, path):
                pass  # released on exit

    def test_waits_while_the_repository_is_public_without_touching_visibility(self):
        with mock.patch.object(public_ci, "private", side_effect=[False, False, True]) as readback, \
                mock.patch.object(public_ci.time, "monotonic", return_value=0.0), \
                mock.patch.object(public_ci, "visibility") as change:
            public_ci.wait_private(60.0)
        self.assertEqual(readback.call_count, 3)
        change.assert_not_called()

    def test_gives_up_when_the_repository_stays_public(self):
        ticks = iter([0.0, 10.0, 61.0])
        with mock.patch.object(public_ci, "private", return_value=False), \
                mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(ticks)), \
                mock.patch.object(public_ci, "visibility") as change:
            with self.assertRaisesRegex(ValueError, "stayed public.*recovery command"):
                public_ci.wait_private(60.0)
        change.assert_not_called()

    def test_main_queues_for_the_given_minutes_before_the_window(self):
        order = []

        @contextlib.contextmanager
        def queued(seconds):
            order.append(("queue", seconds))
            yield None
            order.append("released")
        with mock.patch.object(public_ci, "queue", side_effect=queued), \
                mock.patch.object(public_ci, "window", side_effect=lambda args: order.append("window") or 0), \
                mock.patch("sys.argv", ["public-ci.py", "20", "--publish-approved", "--queue-minutes", "5"]):
            self.assertEqual(public_ci.main(), 0)
        self.assertEqual(order, [("queue", 300), "window", "released"])

    def test_the_lock_is_released_when_the_window_fails(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, public_ci.LOCK_NAME)
            with self.assertRaisesRegex(ValueError, "boom"):
                with public_ci.window_lock(0, path):
                    raise ValueError("boom")
            with public_ci.window_lock(0, path):
                pass

    def test_a_queue_timeout_never_opens_or_closes_a_window(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        with mock.patch.object(public_ci, "lock_path", return_value=Path(folder.name, public_ci.LOCK_NAME)), \
                mock.patch.object(public_ci, "private", return_value=False), \
                mock.patch.object(public_ci, "window") as window, \
                mock.patch.object(public_ci, "visibility") as change, \
                mock.patch("sys.argv", ["public-ci.py", "20", "--publish-approved", "--queue-minutes", "0"]):
            with self.assertRaisesRegex(ValueError, "stayed public"):
                public_ci.main()
        window.assert_not_called()
        change.assert_not_called()


class DiscoveryTest(unittest.TestCase):
    def discover(self, listing, rollup, known, newer_than=0):
        def attempt(run_id):
            return known[run_id]
        with mock.patch.object(public_ci, "gh", side_effect=answers(listing, rollup)), \
                mock.patch.object(public_ci, "attempt", side_effect=attempt) as fetched:
            found = public_ci.runs(20, PR, newer_than=newer_than)
        self.fetched = {call.args[0] for call in fetched.call_args_list}
        return {name: run["id"] for name, run in found.items()}

    def test_the_check_records_fill_in_a_run_the_filtered_list_omits(self):
        known = {11: workflow_run(1, run_id=11, name="CI"), 12: workflow_run(1, run_id=12, name="Security"),
                 13: workflow_run(1, run_id=13, name="Browser quality")}
        found = self.discover([(11, "CI"), (12, "Security")], [link(11), link(13), {"detailsUrl": None}], known)
        self.assertEqual(found, {"CI": 11, "Security": 12, "Browser quality": 13})

    def test_a_newer_run_in_the_check_records_wins_over_an_older_one_the_complete_list_shows(self):
        known = {run_id: workflow_run(1, run_id=run_id, name=name)
                 for run_id, name in [(11, "CI"), (12, "Security"), (13, "Browser quality"), (40, "CI")]}
        found = self.discover([(11, "CI"), (12, "Security"), (13, "Browser quality")], [link(40)], known)
        self.assertEqual(found, {"CI": 40, "Security": 12, "Browser quality": 13})
        self.assertNotIn(11, self.fetched)

    def test_keeps_the_newest_verified_run_of_each_workflow(self):
        known = {11: workflow_run(1, run_id=11, name="CI"), 40: workflow_run(1, run_id=40, name="CI")}
        self.assertEqual(self.discover([(11, "CI")], [link(40)], known), {"CI": 40})

    def test_rejects_runs_of_another_workflow_event_head_base_or_pr(self):
        def variant(run_id, **change):
            run = workflow_run(1, run_id=run_id, name="Browser quality")
            pull = dict(run["pull_requests"][0], **change.pop("pull", {}))
            return {**run, **change, "pull_requests": [pull]}
        known = {21: variant(21, name="Deploy"), 22: variant(22, event="workflow_dispatch"),
                 23: variant(23, head_sha="c" * 40), 24: variant(24, pull={"base": {"sha": "c" * 40}}),
                 25: variant(25, pull={"number": 19}), 26: variant(26, pull={"head": {"sha": "c" * 40}})}
        self.assertEqual(self.discover([(21, "Browser quality")], [link(run_id) for run_id in range(22, 27)], known), {})
        self.assertEqual(self.fetched, set(known))

    def test_ignores_check_records_of_other_repositories_or_pages(self):
        rollup = [link(31, repo="someone/else"), {"detailsUrl": "https://example.com/actions/runs/32"},
                  {"detailsUrl": f"https://github.com/{public_ci.REPO}/actions/runs/33/attempts/2"}]
        self.assertEqual(self.discover([], rollup, {}), {})
        self.assertEqual(self.fetched, set())

    def test_ignores_runs_created_before_the_trigger(self):
        known = {90: workflow_run(1, run_id=90, name="CI"), 101: workflow_run(1, run_id=101, name="Security")}
        found = self.discover([(90, "CI"), (101, "Security")], [link(90)], known, newer_than=100)
        self.assertEqual(found, {"Security": 101})
        self.assertNotIn(90, self.fetched)


class TriggerTest(unittest.TestCase):
    def edit(self, body):
        found = {name: workflow_run(1, run_id=101, name=name) for name in public_ci.WORKFLOWS}
        with mock.patch.object(public_ci, "newest_run_id", return_value=100), \
                mock.patch.object(public_ci, "runs", return_value=found) as discovered, \
                mock.patch.object(public_ci, "settled") as write:
            self.assertEqual(public_ci.trigger(20, {**PR, "body": body}), found)
        discovered.assert_called_once_with(20, {**PR, "body": body}, newer_than=100)
        self.assertEqual(write.call_args.args[:2], ("pr", "edit"))
        return write.call_args.kwargs["payload"]

    def test_toggles_the_trigger_line_and_keeps_the_receipt(self):
        receipt = 'Summary\n\n<!-- besync-agent-review:v1 {"head":"x"} -->\n'
        added = self.edit(receipt)
        self.assertEqual(added, f"{receipt}\n{public_ci.TRIGGER}\n")
        self.assertEqual(self.edit(added), receipt)

    def test_newest_run_id_reads_the_repository_wide_watermark(self):
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"workflow_runs": [{"id": 7}]})):
            self.assertEqual(public_ci.newest_run_id(), 7)
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"workflow_runs": []})):
            self.assertEqual(public_ci.newest_run_id(), 0)


# The UTF-8 bytes of the shield emoji that ended the PR #40 window: 0x8F has no character in Windows' cp1252.
SHIELD = "\U0001f6e1\ufe0f"
REAL_CHECK_OUTPUT = subprocess.check_output
REAL_ATTEMPT = public_ci.attempt


def unreadable():
    return public_ci.Unreadable("gh api returned no readable output.")


class GhOutputTest(unittest.TestCase):
    def setUp(self):
        stderr = mock.patch("sys.stderr")
        stderr.start()
        self.addCleanup(stderr.stop)

    def test_gh_decodes_its_answer_as_utf8_whatever_the_system_code_page(self):
        emit = f"import sys; sys.stdout.buffer.write({json.dumps({'icon': SHIELD}, ensure_ascii=False).encode()!r})"

        def child(command, **kwargs):
            self.assertEqual((kwargs["encoding"], command[0]), ("utf-8", "gh"))
            return REAL_CHECK_OUTPUT([sys.executable, "-c", emit], **kwargs)

        with mock.patch.object(public_ci.subprocess, "check_output", side_effect=child):
            self.assertEqual(public_ci.fetch("api", "repos/x/commits/y"), {"icon": SHIELD})

    def test_an_answer_subprocess_could_not_read_is_an_error_not_none(self):
        with mock.patch.object(public_ci.subprocess, "check_output", return_value=None):
            with self.assertRaisesRegex(public_ci.Unreadable, "gh api route returned no readable output"):
                public_ci.gh("api", "route")

    def test_the_receipt_check_gets_the_body_as_utf8(self):
        body = f"Summary {SHIELD} \u201cquoted\u201d\n<!-- besync-agent-review:v1 {{}} -->"
        with mock.patch.object(public_ci.subprocess, "run") as child, \
                mock.patch.object(public_ci, "fetch", return_value={**PR, "body": body}), \
                mock.patch.object(public_ci, "initial_runs", return_value=({}, 0)), \
                mock.patch.object(public_ci, "runs", side_effect=ValueError("stop after the history scan")):
            with self.assertRaisesRegex(ValueError, "stop after the history scan"):
                public_ci.window(mock.Mock(pr=20, runs_newer_than=0))
        receipt = next(call for call in child.call_args_list if "verify-body" in call.args[0])
        self.assertEqual((receipt.kwargs["input"], receipt.kwargs["encoding"]), (body, "utf-8"))


class FetchTest(unittest.TestCase):
    def setUp(self):
        self.sleep = mock.patch.object(public_ci.time, "sleep").start()
        mock.patch("sys.stderr").start()
        self.addCleanup(mock.patch.stopall)

    def fetch(self, *answers):
        with mock.patch.object(public_ci, "gh", side_effect=answers) as gh:
            try:
                return public_ci.fetch("api", "route")
            finally:
                self.calls = gh.call_count

    def waited(self):
        return sum(call.args[0] for call in self.sleep.call_args_list)

    def test_a_locked_repository_is_retried_until_it_answers(self):
        self.assertEqual(self.fetch(refused(LOCKED), refused(LOCKED), '{"ok": true}'), {"ok": True})
        self.assertEqual([call.args[0] for call in self.sleep.call_args_list], [5, 10])

    def test_an_unreadable_answer_is_retried(self):
        self.assertEqual(self.fetch(unreadable(), "", "[1]"), [1])
        self.assertEqual(self.calls, 3)

    def test_timeouts_rate_limits_server_and_network_errors_are_retried(self):
        for failure in (subprocess.TimeoutExpired(["gh"], 30), refused("gh: API rate limit exceeded (HTTP 403)"),
                        refused("gh: Too many requests (HTTP 429)"), refused("gh: Bad Gateway (HTTP 502)"),
                        refused("error connecting to api.github.com")):
            with self.subTest(failure=failure):
                self.assertEqual(self.fetch(failure, "{}"), {})

    def test_a_lasting_client_error_is_raised_at_once(self):
        for message in ("gh: Not Found (HTTP 404)", "HTTP 403: Code scanning is not enabled"):
            with self.subTest(message=message), self.assertRaises(subprocess.CalledProcessError):
                self.fetch(refused(message))
            self.assertEqual(self.calls, 1)
        self.sleep.assert_not_called()

    def test_a_lock_that_outlasts_the_settle_time_ends_in_a_clear_error(self):
        with self.assertRaisesRegex(ValueError, r"GitHub kept failing gh api route .*Repository has been locked"):
            self.fetch(*[refused(LOCKED)] * 20)
        self.assertGreaterEqual(self.waited(), public_ci.SETTLE_SECONDS)
        self.assertLess(self.waited(), public_ci.SETTLE_SECONDS + public_ci.LAST_RETRY_SECONDS)
        self.assertEqual(self.calls, len(self.sleep.call_args_list) + 1)

    def test_other_transient_failures_get_a_shorter_bounded_budget(self):
        with self.assertRaisesRegex(ValueError, "GitHub kept failing gh api route .*no readable output"):
            self.fetch(*[unreadable()] * 20)
        self.assertGreaterEqual(self.waited(), public_ci.TRANSIENT_SECONDS)
        self.assertLess(self.waited(), public_ci.SETTLE_SECONDS)

    def test_repeated_timeouts_end_in_a_readable_error(self):
        timeout = subprocess.TimeoutExpired(["gh"], 30, stderr=b"partial \xff")
        with self.assertRaisesRegex(ValueError, r"GitHub kept failing gh api route .*timed out after 30 seconds"):
            self.fetch(*[timeout] * 20)


class PollRecoveryTest(unittest.TestCase):
    """A failed gh call in the middle of a poll is retried, never read as an empty answer."""

    def setUp(self):
        mock.patch.object(public_ci.time, "sleep").start()
        mock.patch("sys.stderr").start()
        self.addCleanup(mock.patch.stopall)

    def test_fresh_analyses_survives_a_lock_and_an_unreadable_commit(self):
        fake = scanning([analysis(1, "javascript-typescript"), analysis(2, "python")])
        failures = [refused(LOCKED), unreadable()]

        def flaky(*args, payload=None):
            if "/commits/" in args[1] and failures:
                raise failures.pop(0)
            return fake(*args, payload=payload)

        with mock.patch.object(public_ci, "gh", side_effect=flaky):
            self.assertTrue(public_ci.fresh_analyses(20, PR, STARTED))
        self.assertEqual(failures, [])

    def test_the_visibility_readback_survives_a_lock(self):
        with mock.patch.object(public_ci, "gh", side_effect=["", refused(LOCKED), '{"isPrivate": true}']):
            public_ci.visibility("private")

    def test_fresh_analyses_fails_clearly_when_retries_run_out(self):
        with mock.patch.object(public_ci, "gh", side_effect=refused(LOCKED)):
            with self.assertRaisesRegex(ValueError, "GitHub kept failing gh api"):
                public_ci.fresh_analyses(20, PR, STARTED)


class WindowRecoveryTest(WindowTest):
    """The window's own poll meets a locked repository and an unreadable answer, as the PR #40 window did."""

    def flaky_runs(self, failures):
        def gh(*args, payload=None):
            if args[0] == "api" and "/actions/runs/" in args[1]:
                if failures:
                    raise failures.pop(0)
                return json.dumps(workflow_run(2, run_id=int(args[1].rsplit("/", 1)[1])))
            return fake_gh(*args, payload=payload)
        return gh

    def test_a_lock_and_an_unreadable_answer_mid_poll_are_retried_and_the_window_passes(self):
        failures = [refused(LOCKED), unreadable(), refused(LOCKED)]
        result, _, seen = self.run_window([check(6)], before=check(5), gh=self.flaky_runs(failures),
                                          attempt=REAL_ATTEMPT)
        self.assertEqual((result, failures, seen), (0, [], ["public", "private"]))

    def test_retries_running_out_mid_poll_end_the_window_clearly_and_restore_private(self):
        with self.assertRaisesRegex(ValueError, "GitHub kept failing gh api .*Repository has been locked"):
            self.run_window([check(6)], before=check(5), gh=self.flaky_runs([refused(LOCKED)] * 50),
                            attempt=REAL_ATTEMPT)
        self.assertEqual(self.switches(), ["public", "private"])



class RestorePrivateTest(unittest.TestCase):
    """The restore at the end of every window, with the real visibility(), settled() and fetch()."""

    def setUp(self):
        mock.patch.object(public_ci.time, "sleep").start()
        mock.patch("sys.stderr").start()
        self.shown = mock.patch("builtins.print").start()
        self.addCleanup(mock.patch.stopall)

    def restore(self, readbacks):
        """Each repo edit succeeds; each visibility readback takes the next answer from `readbacks`."""
        self.edits = 0

        def gh(*args, payload=None):
            if args[:2] == ("repo", "edit"):
                self.edits += 1
                return ""
            answer = next(readbacks)
            if isinstance(answer, Exception):
                raise answer
            return answer

        with mock.patch.object(public_ci, "gh", side_effect=gh):
            public_ci.restore_private()

    def verified(self):
        return any("Verified PRIVATE" in str(call.args[0]) for call in self.shown.call_args_list)

    def test_a_readback_that_runs_out_of_retries_gets_a_second_full_attempt(self):
        # Seven locked readbacks use up the first attempt's retries (5 + 10 + 20 + 40 + 60 + 60 s of backoff).
        readbacks = iter([refused(LOCKED)] * 7 + ['{"isPrivate": true}'])
        self.restore(readbacks)
        self.assertEqual(self.edits, 2)
        self.assertTrue(self.verified())
        self.assertEqual(next(readbacks, "used up"), "used up")

    def test_both_attempts_failing_ask_for_the_recovery_command(self):
        with self.assertRaisesRegex(RuntimeError, "recovery command"):
            self.restore(iter([refused(LOCKED)] * 100))
        self.assertEqual(self.edits, 2)
        self.assertFalse(self.verified())

    def test_a_confirmed_first_attempt_restores_once(self):
        self.restore(iter([refused(LOCKED), '{"isPrivate": true}']))
        self.assertEqual(self.edits, 1)
        self.assertTrue(self.verified())


if __name__ == "__main__":
    unittest.main()
