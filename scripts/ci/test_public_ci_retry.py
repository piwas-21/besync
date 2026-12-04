"""Unit tests for public-ci.py: jobs refused right after publication, and runs that predate the reviewed base.

The job and annotation shapes are those of CI run 47361797899 attempt 2 (PR #46): six jobs refused for billing
with no runner and no steps, SonarQube Cloud passed, and `CI required` ran its steps and failed because of them.
"""

import contextlib
import importlib.util
import itertools
import json
from pathlib import Path
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("public_ci_retry", Path(__file__).with_name("public-ci.py"))
public_ci = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(public_ci)

HEAD = "a" * 40
BASE = "b" * 40
MERGE = "c" * 40
REFUSAL = ("The job was not started because recent account payments have failed or your spending limit needs to be "
           "increased. Please check the 'Billing & plans' section in your settings")
REFUSED = ("Repository policy", "Mobile quality", "API runtime smoke", "Core API quality",
           "Alignment service quality", "Landing quality")
REAL_SETTLED = public_ci.settled
RUN_IDS = {"Browser quality": 201, "CI": 202, "Security": 203}
FIRST_START, RERUN_START = "2026-12-04T15:15:33Z", "2026-12-04T15:23:00Z"
BEFORE_RERUN = "2026-12-04T15:18:00Z"  # an analysis of the first attempt: older than the rerun's start


def job(job_id, name, conclusion="failure", runner_id=0, steps=0):
    return {"id": job_id, "name": name, "conclusion": conclusion, "runner_id": runner_id, "steps": [{}] * steps}


REFUSED_JOBS = [*(job(10 + index, name) for index, name in enumerate(REFUSED)),
                job(20, "SonarQube Cloud", "success", 1000136521, 7), job(21, "CI required", "failure", 1000136530, 3)]
GENUINE_JOBS = [job(30, "Core API quality", "failure", 5, 4), job(31, "CI required", "failure", 6, 3)]


class FakeGitHub:
    """A PR or develop window at the gh level. `script[name]` lists the jobs of each failing attempt of a workflow;
    the attempt after the last listed one passes."""

    def __init__(self, branch=None, script=None, notes=REFUSAL, created="2026-12-04T15:10:08Z",
                 base_moved="2026-12-04T14:43:00Z"):
        self.branch, self.script, self.notes = branch, script or {}, notes
        self.created, self.base_moved = created, base_moved
        self.attempts = dict.fromkeys(RUN_IDS, 1 if branch else 2)
        self.first = dict(self.attempts)
        self.writes = []

    def jobs(self, name):
        listed = self.script.get(name, [])
        index = self.attempts[name] - self.first[name]
        return listed[index] if index < len(listed) else None

    def run(self, name):
        jobs = self.jobs(name)
        return {"id": RUN_IDS[name], "name": name, "event": "workflow_dispatch" if self.branch else "pull_request",
                "head_branch": self.branch, "head_sha": HEAD, "run_attempt": self.attempts[name],
                "status": "completed", "conclusion": "failure" if jobs else "success", "created_at": self.created,
                "run_started_at": FIRST_START if self.attempts[name] == self.first[name] else RERUN_START,
                "pull_requests": [{"number": 46, "head": {"sha": HEAD}, "base": {"sha": BASE}}]}

    def write(self, *args, payload=None, deadline=None):
        self.writes.append(args)
        if args[:2] == ("run", "rerun"):
            name = next(name for name, run_id in RUN_IDS.items() if str(run_id) == args[2])
            if "--failed" in args:
                self.attempts[name] += 1

    def __call__(self, *args, payload=None):
        route = args[1] if len(args) > 1 else ""
        if args[:2] == ("pr", "view"):
            return json.dumps({"state": "OPEN", "isCrossRepository": False, "headRefName": "fix/x", "headRefOid": HEAD,
                               "baseRefName": "develop", "baseRefOid": BASE, "body": "receipt",
                               "reviewDecision": ""})
        if route.endswith(f"git/ref/heads/{self.branch}"):
            return json.dumps({"object": {"sha": HEAD}})
        if route.endswith("actions/runs?per_page=1"):
            return json.dumps({"workflow_runs": [{"id": 100}]})
        if "actions/runs?event=workflow_dispatch" in route:
            return json.dumps({"workflow_runs": [self.run(name) for name in RUN_IDS]})
        if "/jobs?" in route:
            run_id, number = int(route.split("/runs/")[1].split("/")[0]), int(route.split("/attempts/")[1].split("/")[0])
            name = next(name for name, known in RUN_IDS.items() if known == run_id)
            assert number == self.attempts[name], "the jobs of the attempt that just finished"
            return json.dumps({"jobs": self.jobs(name)})
        if route.endswith("/annotations"):
            return json.dumps([{"annotation_level": "failure", "message": self.notes}])
        if "/actions/runs/" in route:
            run_id = int(route.rsplit("/", 1)[1])
            return json.dumps(self.run(next(name for name, known in RUN_IDS.items() if known == run_id)))
        if "code-scanning/analyses" in route:
            sha = HEAD if self.branch else MERGE
            return json.dumps([{"category": f"/language:{language}", "created_at": BEFORE_RERUN, "commit_sha": sha,
                                "error": "", "tool": {"name": "CodeQL"}} for language in public_ci.CODEQL_LANGUAGES])
        if "/check-runs" in route:
            return json.dumps({"check_runs": []} if self.branch else {"check_runs": [
                {"id": 9, "app": {"slug": public_ci.SCANNER}, "status": "completed", "conclusion": "success",
                 "completed_at": "2026-12-04T15:30:00Z"}]})
        if route.endswith(f"/commits/{MERGE}"):
            return json.dumps({"parents": [{"sha": BASE}, {"sha": HEAD}]})
        if "/activity?ref=refs/heads/develop" in route:  # only the entry of the reviewed commit counts
            return json.dumps([{"after": MERGE, "timestamp": "2026-12-01T00:00:00Z"},
                               {"after": BASE, "timestamp": self.base_moved}])
        raise AssertionError(args)


class WindowHarness(unittest.TestCase):
    def open(self, flags=(), **world):
        self.github = FakeGitHub(**world)
        branch = self.github.branch
        runs = {name: {**self.github.run(name), "run_attempt": 1} for name in RUN_IDS}
        argv = ["public-ci.py", *(["--branch", branch] if branch else ["46"]), "--publish-approved", *flags]

        def output(command, **_):
            return HEAD + "\n" if command[1] == "rev-parse" else "on:\n  workflow_dispatch:\n"

        for item in [
            mock.patch.object(public_ci, "gh", side_effect=self.github),
            mock.patch.object(public_ci, "settled", side_effect=self.github.write),
            mock.patch.object(public_ci, "private", return_value=True),
            mock.patch.object(public_ci, "queue", return_value=contextlib.nullcontext()),
            mock.patch.object(public_ci, "runs", return_value=runs),
            mock.patch.object(public_ci, "activate_rules"),
            mock.patch.object(public_ci.subprocess, "run"),
            mock.patch.object(public_ci.subprocess, "check_output", side_effect=output),
            mock.patch.object(public_ci.signal, "signal"),
            mock.patch.object(public_ci.time, "monotonic", side_effect=itertools.count(0.0, 30.0)),  # a stuck window times out
            mock.patch("sys.argv", argv),
        ]:
            item.start()
        self.addCleanup(mock.patch.stopall)
        self.sleep = mock.patch.object(public_ci.time, "sleep").start()
        self.print = mock.patch("builtins.print").start()
        self.seen = mock.patch.object(public_ci, "visibility").start()

    def reruns(self):
        return [args for args in self.github.writes if args[:2] == ("run", "rerun") and "--failed" in args]

    def switches(self):
        return [call.args[0] for call in self.seen.call_args_list]

    def printed(self):
        return " ".join(str(call.args[0]) for call in self.print.call_args_list)


class RefusedJobsTest(WindowHarness):
    PATHS = ({}, {"branch": "develop"})

    def each(self, **world):
        for path in self.PATHS:
            with self.subTest(path=path.get("branch", "pr")):
                self.open(**path, **world)
                yield
                self.assertEqual(self.switches(), ["public", "private"])
                mock.patch.stopall()

    def test_refused_jobs_are_rerun_once_and_the_window_passes(self):
        for _ in self.each(script={"CI": [REFUSED_JOBS]}):
            self.assertEqual(public_ci.main(), 0)
            self.assertEqual(self.reruns(), [("run", "rerun", "202", "--failed", "--repo", public_ci.REPO)])
            self.assertIn(mock.call(public_ci.RETRY_WAITS[0]), self.sleep.call_args_list)
            self.assertIn("Actions refused to start Repository policy", self.printed())

    def test_a_failure_where_steps_ran_fails_without_a_rerun(self):
        for _ in self.each(script={"CI": [GENUINE_JOBS]}):
            self.assertEqual(public_ci.main(), 1)
            self.assertEqual(self.reruns(), [])

    def test_a_genuine_failure_next_to_refused_jobs_fails_again_and_fails_the_window(self):
        for _ in self.each(script={"CI": [[*REFUSED_JOBS, *GENUINE_JOBS], GENUINE_JOBS]}):
            self.assertEqual(public_ci.main(), 1)
            self.assertEqual(len(self.reruns()), 1)

    def test_jobs_refused_on_every_attempt_fail_after_the_bounded_backoff(self):
        for _ in self.each(script={"CI": [REFUSED_JOBS] * 10}):
            self.assertEqual(public_ci.main(), 1)
            self.assertEqual(len(self.reruns()), len(public_ci.RETRY_WAITS))
            waited = [call.args[0] for call in self.sleep.call_args_list if call.args[0] in public_ci.RETRY_WAITS]
            self.assertEqual(waited[:len(public_ci.RETRY_WAITS)], list(public_ci.RETRY_WAITS))

    def test_a_job_without_a_runner_but_with_another_annotation_is_not_rerun(self):
        for _ in self.each(script={"CI": [REFUSED_JOBS]}, notes="The runner has received a shutdown signal."):
            self.assertEqual(public_ci.main(), 1)
            self.assertEqual(self.reruns(), [])

    def test_analyses_of_the_first_attempt_still_count_after_security_is_rerun(self):
        jobs = [job(40, "Python audit"), job(41, "CodeQL (python)", "success", 8, 5)]
        for _ in self.each(script={"Security": [jobs]}):
            self.assertEqual(public_ci.main(), 0)
            self.assertEqual(len(self.reruns()), 1)

    def test_only_a_job_with_no_runner_and_no_steps_is_checked_for_the_annotation(self):
        with mock.patch.object(public_ci, "fetch") as fetch:
            for ran in (job(1, "a", runner_id=9), job(2, "b", steps=1), job(3, "c", "success"),
                        job(4, "d", "skipped")):
                self.assertFalse(public_ci.refused(ran))
        fetch.assert_not_called()

    def test_no_backoff_reaches_past_the_window_deadline(self):
        for _ in self.each(script={"CI": [REFUSED_JOBS]}):
            with mock.patch.object(public_ci, "RETRY_WAITS", (public_ci.WINDOW_SECONDS,)):
                self.assertEqual(public_ci.main(), 1)
            self.assertEqual(self.reruns(), [])
            self.assertNotIn(mock.call(public_ci.WINDOW_SECONDS), self.sleep.call_args_list)
            self.assertIn("No time left in the window", self.printed())

    def test_a_failed_rerun_request_still_restores_private(self):
        self.open(script={"CI": [REFUSED_JOBS]})
        public_ci.settled.side_effect = lambda *args, **_: (_ for _ in ()).throw(ValueError("rerun refused")) \
            if "--failed" in args else None
        with self.assertRaisesRegex(ValueError, "rerun refused"):
            public_ci.main()
        self.assertEqual(self.switches(), ["public", "private"])


class LockedRerunTest(unittest.TestCase):
    """The reviewer's case: a 2,400 s window, and a repository locked until after it while the rerun is sent."""

    DEADLINE, UNLOCKS = 2400.0, 2405.0

    def setUp(self):
        self.now, self.sent = 2270.0, []

        def advance(seconds):
            self.now += seconds

        def gh(*args, payload=None):
            self.sent.append(self.now)
            if self.now < self.UNLOCKS:
                raise public_ci.subprocess.CalledProcessError(1, ["gh"], stderr="Repository has been locked.")
            return ""

        for item in (mock.patch.object(public_ci, "gh", side_effect=gh),
                     mock.patch.object(public_ci.time, "sleep", side_effect=advance),
                     mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: self.now),
                     mock.patch("builtins.print")):
            item.start()
        self.addCleanup(mock.patch.stopall)

    def test_no_rerun_attempt_starts_at_or_after_the_window_deadline(self):
        tracked = public_ci.Attempts({"CI": (202, 1)}, self.DEADLINE)
        run = {"status": "completed", "conclusion": "failure", "run_attempt": 1, "run_started_at": FIRST_START}
        with mock.patch.object(public_ci, "fetch", return_value={"jobs": [{"name": "Repository policy"}]}), \
                mock.patch.object(public_ci, "refused", return_value=True), \
                self.assertRaisesRegex(ValueError, "deadline passed"):
            tracked.retry_refused({"CI": run})
        self.assertTrue(self.sent)
        self.assertLess(max(self.sent), self.DEADLINE)
        self.assertEqual(self.now, self.DEADLINE)

    def test_a_write_without_a_deadline_still_outlasts_the_lock(self):
        public_ci.settled("repo", "edit")
        self.assertGreaterEqual(self.sent[-1], self.UNLOCKS)


class LockedRerunWindowTest(WindowHarness):
    def test_the_window_restores_private_when_the_lock_outlasts_its_deadline(self):
        for path in ({}, {"branch": "develop"}):
            with self.subTest(path=path.get("branch", "pr")):
                self.open(script={"CI": [REFUSED_JOBS]}, **path)
                world, now, sent = self.github, [0.0], []

                def advance(seconds):
                    now[0] += seconds

                def locked(*args, payload=None):
                    if "--failed" not in args:
                        return world.write(*args, payload=payload)
                    sent.append(now[0])
                    raise public_ci.subprocess.CalledProcessError(1, ["gh"], stderr="Repository has been locked.")

                def gh(*args, payload=None):
                    writes = args[:2] in (("run", "rerun"), ("workflow", "run"))
                    return locked(*args, payload=payload) if writes else world(*args, payload=payload)

                public_ci.settled.side_effect = REAL_SETTLED
                public_ci.gh.side_effect = gh
                self.sleep.side_effect = advance
                public_ci.time.monotonic.side_effect = lambda: now[0]
                # The backoff ends 10 s before the deadline; the lock lasts longer than that.
                with mock.patch.object(public_ci, "RETRY_WAITS", (public_ci.WINDOW_SECONDS - 10,)), \
                        self.assertRaisesRegex(ValueError, "deadline passed"):
                    public_ci.main()
                self.assertTrue(sent)
                self.assertLess(max(sent), public_ci.WINDOW_SECONDS)
                self.assertEqual(self.switches(), ["public", "private"])
                mock.patch.stopall()


class PredatingRunsTest(WindowHarness):
    """Issue #17: the base moved, the receipt was refreshed, and the edit started no run (seen on PR #44)."""

    STALE = {"created": "2026-12-04T14:00:00Z", "base_moved": "2026-12-04T14:43:00Z"}

    def test_runs_older_than_the_reviewed_base_stop_the_window_before_publication(self):
        self.open(**self.STALE)
        with self.assertRaisesRegex(ValueError, "No usable PR-triggered run of Browser quality, CI, Security"):
            public_ci.main()
        self.assertEqual(self.switches(), [])
        self.assertEqual(self.github.writes, [])
        self.assertIn("predate the move of the base branch", self.printed())

    def test_with_approval_they_get_fresh_events_instead_of_a_rerun(self):
        self.open(flags=["--trigger-missing-runs"], **self.STALE)
        self.github.attempts = self.github.first = dict.fromkeys(RUN_IDS, 1)
        fresh = {name: self.github.run(name) for name in RUN_IDS}
        with mock.patch.object(public_ci, "trigger", return_value=fresh) as trigger:
            self.assertEqual(public_ci.main(), 0)
        trigger.assert_called_once()
        self.assertEqual(self.github.writes, [])
        self.assertEqual(self.switches(), ["public", "private"])

    def test_a_base_the_activity_log_does_not_show_stops_before_publication(self):
        self.open()
        with mock.patch.object(public_ci, "fetch", return_value=[]),                 self.assertRaisesRegex(ValueError, "does not show when develop moved"):
            public_ci.predating({"CI": self.github.run("CI")}, "develop", BASE)

    def test_runs_newer_than_the_base_are_rerun_as_before(self):
        self.open()
        self.assertEqual(public_ci.main(), 0)
        self.assertEqual(sorted(args[2] for args in self.github.writes), ["201", "202", "203"])


if __name__ == "__main__":
    unittest.main()
