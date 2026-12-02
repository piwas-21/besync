"""Unit tests for public-ci.py: visibility changes settle, and the window waits for a CodeQL result of its own."""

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


def check(run_id, app="github-advanced-security", status="completed", conclusion="success"):
    return {"id": run_id, "app": {"slug": app}, "status": status, "conclusion": conclusion}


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
    def test_a_pass_counts_even_from_before_the_window(self):
        self.assertTrue(public_ci.reportable(check(5), check(5)))

    def test_an_unfinished_or_missing_check_does_not_count(self):
        self.assertFalse(public_ci.reportable(None, None))
        self.assertFalse(public_ci.reportable(check(5, status="in_progress", conclusion=None), None))

    def test_a_failure_left_from_an_earlier_window_does_not_count(self):
        old = check(5, conclusion="failure")
        self.assertFalse(public_ci.reportable(dict(old), old))

    def test_a_failure_set_during_this_window_counts(self):
        self.assertTrue(public_ci.reportable(check(6, conclusion="failure"), check(5, conclusion="failure")))
        self.assertTrue(public_ci.reportable(check(5, conclusion="failure"),
                                             check(5, status="in_progress", conclusion=None)))
        self.assertTrue(public_ci.reportable(check(5, conclusion="failure"), None))

    def test_an_earlier_failure_updated_in_place_to_success_counts(self):
        self.assertTrue(public_ci.reportable(check(5), check(5, conclusion="failure")))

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


def workflow_run(attempt, conclusion="success"):
    return {"id": 1, "run_attempt": attempt, "status": "completed", "conclusion": conclusion,
            "pull_requests": [{"number": 20, "head": {"sha": HEAD}, "base": {"sha": BASE}}]}


def fake_gh(*args, payload=None):
    if args[:2] == ("pr", "view"):
        return json.dumps(LIVE if "reviewDecision" in args[-1] else PR)
    return ""


class WindowTest(unittest.TestCase):
    def run_window(self, scans, conclusion="success", clock=None, before=None):
        initial = {name: workflow_run(1) for name in public_ci.WORKFLOWS}
        patches = [
            mock.patch.object(public_ci, "private", return_value=True),
            mock.patch.object(public_ci, "gh", side_effect=fake_gh),
            mock.patch.object(public_ci, "settled", side_effect=fake_gh),
            mock.patch.object(public_ci, "runs", return_value=initial),
            mock.patch.object(public_ci, "attempt", return_value=workflow_run(2, conclusion)),
            mock.patch.object(public_ci, "activate_rules"),
            mock.patch.object(public_ci.subprocess, "run"),
            mock.patch.object(public_ci.signal, "signal"),
            mock.patch.object(public_ci.time, "sleep"),
            mock.patch.object(public_ci.time, "monotonic", side_effect=clock or (lambda: 0.0)),
            mock.patch("sys.argv", ["public-ci.py", "20", "--publish-approved"]),
        ]
        for item in patches:
            item.start()
            self.addCleanup(item.stop)
        scan = mock.patch.object(public_ci, "code_scanning", side_effect=[before, *scans]).start()
        self.addCleanup(mock.patch.stopall)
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


if __name__ == "__main__":
    unittest.main()
