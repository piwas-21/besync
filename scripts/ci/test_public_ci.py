"""Unit tests for public-ci.py: the window waits for the CodeQL code-scanning check before it closes."""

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
SINCE = "2026-12-02T19:00:00Z"


def check(started, app="github-advanced-security", status="completed", conclusion="success"):
    return {"app": {"slug": app}, "started_at": started, "status": status, "conclusion": conclusion}


class CodeScanningTest(unittest.TestCase):
    def scan(self, runs):
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"check_runs": runs})) as gh:
            found = public_ci.code_scanning(HEAD, SINCE)
        self.assertIn(f"commits/{HEAD}/check-runs?check_name=CodeQL", gh.call_args.args[1])
        return found

    def test_none_until_the_check_appears(self):
        self.assertIsNone(self.scan([]))

    def test_ignores_checks_from_earlier_windows_and_other_apps(self):
        runs = [check("2026-12-02T18:00:00Z", conclusion="failure"), check("2026-12-02T19:05:00Z", app="other")]
        self.assertIsNone(self.scan(runs))

    def test_ignores_malformed_answers(self):
        self.assertIsNone(self.scan([None, {"app": None, "started_at": "2026-12-02T19:05:00Z"}]))
        with mock.patch.object(public_ci, "gh", return_value=json.dumps({"check_runs": None})):
            self.assertIsNone(public_ci.code_scanning(HEAD, SINCE))
        with mock.patch.object(public_ci, "gh", return_value="[]"):
            self.assertIsNone(public_ci.code_scanning(HEAD, SINCE))

    def test_takes_the_newest_check_of_this_window(self):
        runs = [check("2026-12-02T19:01:00Z", conclusion="failure"), check("2026-12-02T19:09:00Z"), check(None)]
        self.assertEqual(self.scan(runs)["started_at"], "2026-12-02T19:09:00Z")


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
    def run_window(self, scans, conclusion="success", clock=None):
        initial = {name: workflow_run(1) for name in public_ci.WORKFLOWS}
        patches = [
            mock.patch.object(public_ci, "private", return_value=True),
            mock.patch.object(public_ci, "gh", side_effect=fake_gh),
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
        scan = mock.patch.object(public_ci, "code_scanning", side_effect=scans).start()
        self.addCleanup(mock.patch.stopall)
        self.seen = mock.patch.object(public_ci, "visibility").start()
        with mock.patch("builtins.print"):
            result = public_ci.main()
        return result, scan, self.switches()

    def switches(self):
        return [call.args[0] for call in self.seen.call_args_list]

    def test_keeps_the_window_open_until_code_scanning_completes(self):
        scans = [None, check("2026-12-02T19:10:00Z", status="in_progress"), check("2026-12-02T19:10:00Z")]
        result, scan, seen = self.run_window(scans)
        self.assertEqual(result, 0)
        self.assertEqual(scan.call_count, 3)
        self.assertEqual(seen, ["public", "private"])

    def test_a_failed_code_scanning_check_fails_the_window_and_restores_private(self):
        result, _, seen = self.run_window([check("2026-12-02T19:10:00Z", conclusion="failure")])
        self.assertEqual(result, 1)
        self.assertEqual(seen, ["public", "private"])

    def test_a_failed_workflow_ends_the_window_without_waiting_for_code_scanning(self):
        result, scan, seen = self.run_window([], conclusion="failure")
        self.assertEqual(result, 1)
        scan.assert_not_called()
        self.assertEqual(seen, ["public", "private"])

    def test_a_code_scanning_check_that_never_finishes_times_out_and_restores_private(self):
        ticks = iter([0.0, 0.0, 41 * 60.0])
        pending = check("2026-12-02T19:10:00Z", status="in_progress")
        with self.assertRaisesRegex(ValueError, "Timed out"):
            self.run_window([pending], clock=lambda: next(ticks))
        self.assertEqual(self.switches(), ["public", "private"])

    def test_registers_only_the_hangup_signals_this_platform_has(self):
        names = {getattr(public_ci.signal, name, None) for name in ("SIGTERM", "SIGHUP")} - {None}
        self.assertEqual(set(public_ci.HANGUPS), names)


if __name__ == "__main__":
    unittest.main()
