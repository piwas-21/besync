"""The SonarQube Cloud job routes release pull requests (develop into main) to `sonar-release.py`, which accepts
only a clean develop analysis of the exact pull request head; every other pull request keeps the PR-scoped scan.
"""

import http.client
import importlib.util
from pathlib import Path
import re
import unittest
import urllib.error
from unittest import mock

from test_workflow_gates import REPO, WORKFLOWS, evaluate, jobs

SPEC = importlib.util.spec_from_file_location("sonar_release", Path(__file__).with_name("sonar-release.py"))
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)

HEAD = "61f7a37e" + "0" * 32
OTHER = "f21b7a05" + "1" * 32
SCAN = "Run analysis and wait for its quality gate"
PR_CHECK = "Require zero unresolved Sonar findings on the PR"
RELEASE_CHECK = "Require a clean develop analysis of the release head"


def sonar_steps():
    """Step name -> its `if` (None without one) and run line, from the sonar job of ci.yml."""
    text = (WORKFLOWS / "ci.yml").read_text(encoding="utf-8")
    block = re.search(r"\n  sonar:\n(.*?)\n  [A-Za-z_][\w-]*:\n", text, re.S).group(1)
    steps = {}
    for chunk in re.split(r"\n      - ", block.split("\n    steps:\n", 1)[1])[1:]:
        name = re.search(r"^name: (.+)$", chunk, re.M)
        condition = re.search(r"^        if: (.+)$", chunk, re.M)
        run = re.search(r"^        run: (.+)$", chunk, re.M)
        if name:
            steps[name.group(1)] = (condition and condition.group(1), run and run.group(1))
    return steps


def context(name, base="develop", head="feature/x", visibility="private", head_repo=REPO):
    payload = {"repository": {"visibility": visibility, "private": visibility != "public"}}
    if name == "pull_request":
        payload["pull_request"] = {"base": {"ref": base}, "head": {"ref": head, "repo": {"full_name": head_repo}}}
    return {"event_name": name, "repository": REPO, "event": payload}


def running(ctx):
    return [step for step, (condition, _) in sonar_steps().items() if condition is None or evaluate(condition, ctx)]


class RoutingTest(unittest.TestCase):
    def test_pull_requests_into_develop_keep_the_scan_and_the_pr_check(self):
        for head in ("feature/x", "fix/y", "main"):
            with self.subTest(head=head):
                ran = running(context("pull_request", "develop", head))
                self.assertIn(SCAN, ran)
                self.assertIn(PR_CHECK, ran)
                self.assertNotIn(RELEASE_CHECK, ran)

    def test_pull_requests_into_main_skip_the_scan_and_run_the_release_check(self):
        for head in ("develop", "hotfix/x"):
            with self.subTest(head=head):
                ran = running(context("pull_request", "main", head))
                self.assertNotIn(SCAN, ran)
                self.assertNotIn(PR_CHECK, ran)
                self.assertIn(RELEASE_CHECK, ran)

    def test_every_pull_request_runs_exactly_one_check(self):
        for base in ("develop", "main", "release", ""):
            with self.subTest(base=base):
                ran = running(context("pull_request", base, "develop"))
                self.assertEqual(len({PR_CHECK, RELEASE_CHECK} & set(ran)), 1)

    def test_branch_windows_still_scan_and_run_no_pr_check(self):
        for name in ("workflow_dispatch", "push"):
            with self.subTest(event=name):
                ran = running(context(name, visibility="public"))
                self.assertIn(SCAN, ran)
                self.assertNotIn(PR_CHECK, ran)
                self.assertNotIn(RELEASE_CHECK, ran)

    def test_release_check_passes_the_pull_request_head_not_the_merge_commit(self):
        _, run = sonar_steps()[RELEASE_CHECK]
        self.assertEqual(run, 'python3 scripts/ci/sonar-release.py "$BASE_REF" "$HEAD_REF" "$HEAD_SHA"')
        text = (WORKFLOWS / "ci.yml").read_text(encoding="utf-8")
        self.assertIn("HEAD_SHA: ${{ github.event.pull_request.head.sha }}", text)
        self.assertIn("HEAD_REF: ${{ github.event.pull_request.head.ref }}", text)

    def test_a_fork_release_pull_request_still_skips_the_whole_job(self):
        self.assertFalse(evaluate(jobs("ci.yml")["sonar"], context("pull_request", "main", "develop",
                                                                   head_repo="someone/fork")))


def answers(revision=HEAD, gate="OK", conditions=2, total=0, later=None):
    """A fake SonarQube Cloud API; `later` replaces the newest analysis key on the second read."""
    reads = {"n": 0}

    def fetch(endpoint, params):
        if endpoint == "project_analyses/search":
            reads["n"] += 1
            key = later if later and reads["n"] > 1 else "a-new"
            return {"analyses": [{"key": "a-old", "date": "2026-12-05T11:28:13+0000", "revision": OTHER},
                                 {"key": key, "date": "2026-12-05T13:27:10+0000", "revision": revision}]}
        if endpoint == "qualitygates/project_status":
            assert params == {"analysisId": "a-new"}, params
            return {"projectStatus": {"status": gate, "conditions": [{"status": "OK"}] * conditions}}
        if endpoint == "issues/search":
            assert params["branch"] == "develop" and params["resolved"] == "false", params
            return {"total": total}
        raise AssertionError(endpoint)
    return fetch


class ReleaseCheckTest(unittest.TestCase):
    def run_check(self, fetch, base="main", head="develop", sha=HEAD):
        lines = []
        code = release.main([base, head, sha], {}, fetch, lines.append)
        return code, "\n".join(lines)

    def test_success_prints_every_value(self):
        code, log = self.run_check(answers())
        self.assertEqual(code, 0, log)
        for value in (f"Pull request head: {HEAD}", f"revision {HEAD}", "OK with 2 conditions",
                      "Unresolved Sonar findings on develop: 0"):
            self.assertIn(value, log)
        self.assertNotIn("::error::", log)

    def test_revision_mismatch_fails(self):
        code, log = self.run_check(answers(revision=OTHER))
        self.assertEqual(code, 1)
        self.assertIn(f"analysis is of {OTHER}, not the pull request head {HEAD}", log)
        self.assertIn("public-ci.py --branch develop --publish-approved", log)

    def test_gate_not_ok_fails(self):
        for gate in ("ERROR", "NONE", None):
            with self.subTest(gate=gate):
                code, log = self.run_check(answers(gate=gate))
                self.assertEqual(code, 1)
                self.assertIn("not OK", log)

    def test_empty_conditions_fail(self):
        code, log = self.run_check(answers(conditions=0))
        self.assertEqual(code, 1)
        self.assertIn("has no conditions", log)

    def test_issues_above_zero_or_unreadable_fail(self):
        for total in (1, 7, None, "0", True):
            with self.subTest(total=total):
                code, log = self.run_check(answers(total=total))
                self.assertEqual(code, 1)
                self.assertIn("must be exactly 0", log)

    def test_a_newer_analysis_during_the_check_fails(self):
        code, log = self.run_check(answers(later="a-newer"))
        self.assertEqual(code, 1)
        self.assertIn("newer develop analysis", log)

    def test_other_pull_requests_into_main_fail_closed_without_calling_the_api(self):
        def fetch(endpoint, params):
            raise AssertionError("no API call expected")
        for base, head in (("main", "hotfix/x"), ("main", "feature/develop"), ("release", "develop"), ("", "")):
            with self.subTest(base=base, head=head):
                code, log = self.run_check(fetch, base, head)
                self.assertEqual(code, 1)
                self.assertIn("Release pull requests into main must come from develop", log)

    def test_bad_input_and_missing_answers_fail(self):
        code, log = self.run_check(answers(), sha="61f7a37e")
        self.assertEqual((code, "not a full 40-character commit id" in log), (1, True))
        self.assertEqual(release.main(["main", "develop"], {}, answers(), lambda _: None), 2)
        for broken in ({}, {"analyses": []}, {"analyses": [{"key": "k", "date": "yesterday"}]},
                       {"analyses": [{"date": "2026-12-05T13:27:10+0000"}]}):
            with self.subTest(answer=broken):
                code, log = self.run_check(lambda endpoint, params, broken=broken: broken)
                self.assertEqual(code, 1)
                self.assertIn("No verdict", log)

    def test_the_token_is_required_and_sent_as_a_bearer_header(self):
        code, log = self.run_check(None)
        self.assertEqual((code, "SONAR_TOKEN is required" in log), (1, True))
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = b'{"total": 0}'
        with mock.patch.object(release.urllib.request, "urlopen", return_value=response) as urlopen:
            self.assertEqual(release.sonar_get("t0ken", "issues/search", {"branch": "develop"}), {"total": 0})
        request = urlopen.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer t0ken")
        self.assertEqual(request.full_url, "https://sonarcloud.io/api/issues/search?branch=develop")

    def test_http_errors_fail_without_a_verdict(self):
        error = urllib.error.HTTPError("u", 403, "Forbidden", {}, None)
        with mock.patch.object(release.urllib.request, "urlopen", side_effect=error) as urlopen:
            with self.assertRaisesRegex(release.CheckError, "HTTP 403"):
                release.sonar_get("t0ken", "issues/search", {})
        self.assertEqual(urlopen.call_count, 1)

    def test_server_errors_and_dropped_connections_are_retried_then_fail_closed(self):
        failures = (urllib.error.HTTPError("u", 503, "Unavailable", {}, None),
                    urllib.error.HTTPError("u", 429, "Too Many Requests", {}, None),
                    urllib.error.URLError("down"), ConnectionResetError(), TimeoutError(),
                    http.client.IncompleteRead(b"{"))
        for failure in failures:
            with self.subTest(failure=type(failure).__name__):
                with mock.patch.object(release.urllib.request, "urlopen", side_effect=failure) as urlopen:
                    with self.assertRaises(release.CheckError):
                        release.sonar_get("t0ken", "issues/search", {}, sleep=lambda _: None)
                self.assertEqual(urlopen.call_count, 3)

    def test_a_retry_that_succeeds_returns_the_answer(self):
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = b'{"total": 0}'
        with mock.patch.object(release.urllib.request, "urlopen", side_effect=[ConnectionResetError(), response]):
            self.assertEqual(release.sonar_get("t0ken", "issues/search", {}, sleep=lambda _: None), {"total": 0})

    def test_a_non_json_answer_fails_without_a_verdict(self):
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = b"<html>maintenance</html>"
        with mock.patch.object(release.urllib.request, "urlopen", return_value=response):
            with self.assertRaisesRegex(release.CheckError, "did not answer JSON"):
                release.sonar_get("t0ken", "issues/search", {})


if __name__ == "__main__":
    unittest.main()
