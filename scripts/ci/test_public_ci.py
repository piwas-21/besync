"""Unit tests for public-ci.py: run discovery, settled visibility changes and a CodeQL result of the window's own."""

import importlib.util
import json
from pathlib import Path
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


def answers(listed, parents=(BASE, HEAD)):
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
        with mock.patch.object(public_ci, "gh", side_effect=answers(listed, parents)) as gh:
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


PR = {"state": "OPEN", "isCrossRepository": False, "isDraft": False, "headRefName": "feature/x",
      "headRefOid": HEAD, "baseRefName": "develop", "baseRefOid": BASE, "body": "receipt"}
LIVE = {"headRefOid": HEAD, "baseRefOid": BASE, "state": "OPEN", "reviewDecision": "APPROVED"}


def workflow_run(attempt, conclusion="success", run_id=1, name="Security", event="pull_request", head=HEAD,
                 base=BASE, status="completed"):
    return {"id": run_id, "name": name, "event": event, "head_sha": head, "run_attempt": attempt,
            "status": status, "conclusion": conclusion, "run_started_at": STARTED,
            "pull_requests": [{"number": 20, "head": {"sha": HEAD}, "base": {"sha": base}}]}


def fake_gh(*args, payload=None):
    if args[:2] == ("pr", "view"):
        return json.dumps(LIVE if "reviewDecision" in args[-1] else PR)
    return ""


class RunsTest(unittest.TestCase):
    """Discovery of the initial PR runs: the filtered listing first, the PR's check records as fallback."""

    def discover(self, listed, linked, runs, floor=0):
        def fake(*args, payload=None):
            if args[:2] == ("run", "list"):
                return json.dumps([{"databaseId": run_id, "workflowName": name} for name, run_id in listed])
            if "check-runs" in args[1]:
                return json.dumps({"check_runs": [{"details_url": link} for link in linked]})
            raise AssertionError(args)
        with mock.patch.object(public_ci, "gh", side_effect=fake), \
                mock.patch.object(public_ci, "attempt", side_effect=lambda run_id: runs[run_id]):
            return public_ci.runs(20, PR, floor)

    @staticmethod
    def link(run_id):
        return f"https://github.com/{public_ci.REPO}/actions/runs/{run_id}/job/9{run_id}"

    def test_falls_back_to_check_records_for_a_workflow_the_listing_omits(self):
        runs = {11: workflow_run(1, run_id=11, name="CI"), 12: workflow_run(1, run_id=12, name="Security"),
                13: workflow_run(1, run_id=13, name="Browser quality")}
        found = self.discover([("CI", 11), ("Security", 12)], [self.link(11), self.link(13)], runs)
        self.assertEqual({name: run["id"] for name, run in found.items()},
                         {"CI": 11, "Security": 12, "Browser quality": 13})

    def test_check_record_runs_must_match_workflow_event_head_base_and_pr(self):
        runs = {21: workflow_run(1, run_id=21, name="Browser quality", event="push"),
                22: workflow_run(1, run_id=22, name="Browser quality", head="d" * 40),
                23: workflow_run(1, run_id=23, name="Browser quality", base="d" * 40),
                24: workflow_run(1, run_id=24, name="Deploy"),
                25: workflow_run(1, run_id=25, name="CI")}
        runs[25]["pull_requests"][0]["number"] = 21
        found = self.discover([], [self.link(run_id) for run_id in runs] + ["https://example.com/x"], runs)
        self.assertEqual(found, {})

    def test_the_newest_run_wins_across_the_listing_and_the_check_records(self):
        runs = {31: workflow_run(1, run_id=31, name="CI"), 35: workflow_run(1, run_id=35, name="CI")}
        found = self.discover([("CI", 31)], [self.link(35)], runs)
        self.assertEqual(found["CI"]["id"], 35)

    def test_the_newest_verified_run_wins_and_older_runs_are_skipped_after_a_trigger(self):
        runs = {31: workflow_run(1, run_id=31, name="CI"), 35: workflow_run(1, run_id=35, name="CI")}
        found = self.discover([], [self.link(31), self.link(35)], runs)
        self.assertEqual(found["CI"]["id"], 35)
        self.assertEqual(self.discover([("CI", 31)], [self.link(31)], runs, floor=31), {})


class WindowTest(unittest.TestCase):
    def run_window(self, scans, conclusion="success", clock=None, before=None, initial=None, fresh=None,
                   flags=(), later=None, settle=fake_gh):
        initial = {name: workflow_run(1, name=name) for name in public_ci.WORKFLOWS} if initial is None else initial
        patches = [
            mock.patch.object(public_ci, "private", return_value=True),
            mock.patch.object(public_ci, "settled", side_effect=settle),
            mock.patch.object(public_ci, "attempt", return_value=workflow_run(2, conclusion)),
            mock.patch.object(public_ci, "activate_rules"),
            mock.patch.object(public_ci.subprocess, "run"),
            mock.patch.object(public_ci.signal, "signal"),
            mock.patch.object(public_ci.time, "sleep"),
            mock.patch.object(public_ci.time, "monotonic", side_effect=clock or (lambda: 0.0)),
            mock.patch("sys.argv", ["public-ci.py", "20", "--publish-approved", *flags]),
        ]
        for item in patches:
            item.start()
        self.addCleanup(mock.patch.stopall)
        self.gh = mock.patch.object(public_ci, "gh", side_effect=fake_gh).start()
        self.settled = public_ci.settled
        self.runs = mock.patch.object(public_ci, "runs", side_effect=[initial, *(later or [])]).start()
        self.fresh = mock.patch.object(public_ci, "fresh_analyses",
                                       side_effect=fresh or (lambda *_: True)).start()
        scan = mock.patch.object(public_ci, "code_scanning", side_effect=[before, *scans]).start()
        self.seen = mock.patch.object(public_ci, "visibility").start()
        with mock.patch("builtins.print"):
            result = public_ci.main()
        return result, scan, self.switches()

    def switches(self):
        return [call.args[0] for call in self.seen.call_args_list]

    def writes(self, verb):
        return [call.args for call in self.settled.call_args_list if call.args[:2] == verb]

    def test_keeps_the_window_open_until_code_scanning_completes(self):
        scans = [None, check(5, status="in_progress", conclusion=None), check(5)]
        result, scan, seen = self.run_window(scans)
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, 4)
        self.assertEqual(seen, ["public", "private"])

    def test_an_unchanged_earlier_pass_waits_for_fresh_analyses_of_this_window(self):
        old = check(5)
        polls = public_ci.GRACE_POLLS + 2
        result, scan, seen = self.run_window([dict(old)] * polls, before=old,
                                             fresh=[False] + [True] * (polls - 1))
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, polls + 1)
        self.assertEqual(self.fresh.call_args.args, (20, PR, STARTED))
        self.assertEqual(seen, ["public", "private"])

    def test_an_unchanged_earlier_pass_without_fresh_analyses_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, 0.0, 41 * 60.0])
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.run_window([check(5), check(5)], before=check(5), fresh=lambda *_: False,
                            clock=lambda: next(ticks))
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

    def test_a_still_active_initial_run_blocks_before_publication(self):
        initial = {name: workflow_run(1, name=name) for name in public_ci.WORKFLOWS}
        initial["CI"] = workflow_run(1, name="CI", status="in_progress", conclusion=None)
        with self.assertRaisesRegex(ValueError, "Wait for the initial"):
            self.run_window([], initial=initial, flags=["--trigger-missing-runs"])
        self.assertEqual(self.switches(), [])

    def test_partially_missing_runs_block_before_publication_without_trigger_approval(self):
        initial = {name: workflow_run(1, name=name) for name in ("CI", "Security")}
        with self.assertRaisesRegex(ValueError, r"No PR run for \['Browser quality'\].*--trigger-missing-runs"):
            self.run_window([], initial=initial)
        self.assertEqual(self.switches(), [])

    def test_absent_runs_block_before_publication_without_trigger_approval(self):
        with self.assertRaisesRegex(ValueError, "--trigger-missing-runs"):
            self.run_window([], initial={})
        self.assertEqual(self.switches(), [])
        self.assertEqual(self.writes(("pr", "ready")), [])

    def test_a_draft_pr_cannot_take_the_trigger_path(self):
        with mock.patch.dict(PR, isDraft=True), self.assertRaisesRegex(ValueError, "ready for review"):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"])
        self.assertEqual(self.switches(), [])

    def test_absent_runs_with_approval_trigger_one_pr_event_and_wait_for_new_runs(self):
        old = {"CI": workflow_run(1, run_id=40, name="CI")}
        fresh = {name: workflow_run(1, run_id=50 + index, name=name)
                 for index, name in enumerate(sorted(public_ci.WORKFLOWS))}
        result, _, seen = self.run_window([check(5)], initial=old, flags=["--trigger-missing-runs"],
                                          later=[{}, {"CI": fresh["CI"]}, fresh])
        self.assertEqual(result, 0)
        self.assertEqual(seen, ["public", "private"])
        public_ci.activate_rules.assert_called_once()
        self.assertEqual(self.writes(("pr", "ready")),
                         [("pr", "ready", "20", "--repo", public_ci.REPO, "--undo"),
                          ("pr", "ready", "20", "--repo", public_ci.REPO)])
        self.assertEqual(self.writes(("run", "rerun")), [])
        self.assertEqual([call.args[2] for call in self.runs.call_args_list[1:]], [40, 40, 40])

    def test_the_trigger_path_restores_private_when_no_new_runs_appear(self):
        ticks = iter([0.0, 0.0, 41 * 60.0])
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"], later=[{}], clock=lambda: next(ticks))
        self.assertEqual(self.switches(), ["public", "private"])

    def failing_ready(self, failures):
        """A settled() fake whose `gh pr ready` calls fail according to `failures` (True = fail)."""
        outcomes = iter(failures)

        def fake(*args, payload=None):
            if args[:2] == ("pr", "ready") and next(outcomes, False):
                raise refused("HTTP 500")
            return fake_gh(*args, payload=payload)
        return fake

    def ready_calls(self):
        return [call.args[-1] for call in self.settled.call_args_list if call.args[:2] == ("pr", "ready")]

    def test_the_trigger_path_restores_private_and_reports_a_draft_left_behind(self):
        with mock.patch("sys.stderr"), self.assertRaisesRegex(RuntimeError, "left as a draft"):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"], settle=self.failing_ready([True] * 3))
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_failed_ready_after_the_undo_is_retried_then_ends_the_window(self):
        with mock.patch("sys.stderr"), self.assertRaises(public_ci.subprocess.CalledProcessError):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"],
                            settle=self.failing_ready([False, True, False]))
        self.assertEqual(self.ready_calls(), ["--undo", public_ci.REPO, public_ci.REPO])
        self.assertEqual(self.runs.call_count, 1)
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_failed_undo_ends_the_window_instead_of_waiting_for_runs_never_started(self):
        with mock.patch("sys.stderr"), self.assertRaises(public_ci.subprocess.CalledProcessError):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"], settle=self.failing_ready([True, False]))
        self.assertEqual(self.ready_calls(), ["--undo", public_ci.REPO])
        self.assertEqual(self.runs.call_count, 1)
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_signal_between_the_undo_and_the_ready_still_restores_ready_and_private(self):
        def interrupted(*args, payload=None):
            if args[:2] == ("pr", "ready") and args[-1] == "--undo":
                public_ci.terminate(None, None)
            return fake_gh(*args, payload=payload)
        with self.assertRaises(SystemExit):
            self.run_window([], initial={}, flags=["--trigger-missing-runs"], settle=interrupted)
        self.assertEqual(self.ready_calls(), ["--undo", public_ci.REPO])
        self.assertEqual(self.switches(), ["public", "private"])

    def test_registers_only_the_hangup_signals_this_platform_has(self):
        names = {getattr(public_ci.signal, name, None) for name in ("SIGTERM", "SIGHUP")} - {None}
        self.assertEqual(set(public_ci.HANGUPS), names)


if __name__ == "__main__":
    unittest.main()
