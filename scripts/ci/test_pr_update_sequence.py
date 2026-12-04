"""Issue #17 sequence tests: `pr` updates an existing PR, and the window reruns or finds the checks of the new receipt.

A fake GitHub serves both scripts. Its `Repository policy` reads the live PR body at the time of each attempt and
checks it against the run's own head and base, as `verify-body --pr` does in CI. Every test pushes a new head first:
the push's runs see the old receipt, which is the failure the issue reported.
"""

import importlib.util
import itertools
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


agent_workflow = load("agent_workflow", "agent-workflow.py")
public_ci = load("public_ci", "public-ci.py")

OLD_HEAD = "1" * 40
HEAD = "a" * 40
BASE = "b" * 40
NEW_BASE = "c" * 40
NAMES = ("CI", "Security", "Browser quality")
REPORTS = [{"role": "qa", "reviewer": "qa-agent"}, {"role": "review", "reviewer": "review-agent"}]


def receipt(head, base):
    hashes = {"qa": "1" * 64, "review": "2" * 64}
    marker = json.dumps({"head": head, "base": base, "reports": hashes}, separators=(",", ":"))
    return f"Summary\n\n<!-- besync-agent-review:v1 {marker} -->\n"


class FakeGitHub:
    """PR 20 with one receipt in its body and a list of PR runs; each attempt records the policy verdict."""

    def __init__(self, base=BASE):
        self.body = receipt(OLD_HEAD, BASE)
        self.base = base
        self.runs = {}
        self.verdicts = {}

    def start(self, ids, base=None, names=None):
        """A PR event: runs of `names` (by default each workflow in turn) on the current head; their first attempt
        reads the body now. An event that starts no runs passes no ids."""
        for run_id, name in zip(ids, NAMES[:len(ids)] if names is None else names, strict=True):
            self.runs[run_id] = {"name": name, "base": base or self.base, "attempt": 0}
            self.attempt(run_id)

    def attempt(self, run_id):
        run = self.runs[run_id]
        run["attempt"] += 1
        try:
            agent_workflow.verify_marker(self.body, HEAD, run["base"])
            self.verdicts[(run_id, run["attempt"])] = "success"
        except ValueError as error:
            self.verdicts[(run_id, run["attempt"])] = str(error)

    def newest(self):
        return max(self.runs, default=0)

    def run(self, run_id):
        """The run as the Actions API answers it."""
        entry = self.runs[run_id]
        return {"id": run_id, "name": entry["name"], "event": "pull_request", "head_sha": HEAD,
                "run_attempt": entry["attempt"], "status": "completed", "conclusion": "failure",
                "created_at": "2026-12-04T10:00:00Z",
                "pull_requests": [{"number": 20, "head": {"sha": HEAD}, "base": {"sha": entry["base"]}}]}

    def gh(self, *args, payload=None):
        """The `gh` calls public-ci.py makes while it looks up and reruns the PR's runs."""
        if args[:2] == ("run", "list"):
            return json.dumps([{"databaseId": run_id, "workflowName": entry["name"]}
                               for run_id, entry in self.runs.items()])
        if args[:2] == ("pr", "view"):
            return json.dumps({"statusCheckRollup": []})
        if args[:2] == ("run", "rerun"):
            self.attempt(int(args[2]))
            return ""
        raise AssertionError(args)


class UpdateSequenceTest(unittest.TestCase):
    def update(self, github, edit_ids=()):
        """`pr` for open PR 20: reads the floor, refreshes the receipt, and the edit starts `edit_ids` (or none)."""

        def run(*args):
            if args[:2] == ("gh", "api") and "actions/runs?per_page=1" in args[2]:
                return str(github.newest())
            if args[:3] == ("gh", "pr", "list"):
                return json.dumps([{"number": 20, "isCrossRepository": False}])
            return {("git", "rev-parse", "HEAD"): HEAD, ("git", "branch", "--show-current"): "fix/x",
                    ("git", "status", "--porcelain"): ""}[args]

        def subprocess_run(command, input=None, **_):
            if command[:3] == ["gh", "pr", "edit"]:
                github.body = input
                github.start(edit_ids)

        with tempfile.TemporaryDirectory() as folder:
            body = Path(folder, "pr.md")
            body.write_text("Summary\n", encoding="utf-8")
            with mock.patch.object(agent_workflow, "run", side_effect=run), \
                    mock.patch.object(agent_workflow, "bash", return_value="bash"), \
                    mock.patch.object(agent_workflow, "bootstrap"), \
                    mock.patch.object(agent_workflow, "recorded", return_value=({"reports": REPORTS}, github.base)), \
                    mock.patch.object(agent_workflow, "ref", return_value=HEAD), \
                    mock.patch.object(agent_workflow.subprocess, "run", side_effect=subprocess_run), \
                    mock.patch.object(agent_workflow, "public_window", return_value=0) as window, \
                    mock.patch("builtins.print"), \
                    mock.patch("sys.argv", ["agent-workflow.py", "pr", "--title", "T", "--body-file", str(body)]):
                agent_workflow.main()
        (number, floor), _ = window.call_args
        return number, floor

    def window(self, github, number, floor):
        """The window's run selection and reruns, with the real lookups against the fake GitHub."""
        pr = {"headRefName": "fix/x", "headRefOid": HEAD, "baseRefOid": github.base}
        clock = itertools.count(0.0, 60.0)
        with mock.patch.object(public_ci, "gh", side_effect=github.gh), \
                mock.patch.object(public_ci, "settled", side_effect=github.gh), \
                mock.patch.object(public_ci, "attempt", side_effect=github.run), \
                mock.patch.object(public_ci.time, "monotonic", side_effect=lambda: next(clock)), \
                mock.patch.object(public_ci.time, "sleep"), mock.patch("builtins.print"):
            _, floor = public_ci.initial_runs(number, pr, floor)
            initial = public_ci.runs(number, pr, newer_than=floor)
            missing = public_ci.publishable(initial, False)
            targets = public_ci.start_runs(number, pr, initial, missing)
        return {github.verdicts[target] for target in targets.values()}, sorted(run_id for run_id, _ in targets.values())

    def test_the_push_runs_see_the_old_receipt_and_their_rerun_passes_on_the_new_one(self):
        github = FakeGitHub()
        github.start((11, 12, 13))  # the push of the new head
        self.assertEqual({github.verdicts[(run_id, 1)] for run_id in (11, 12, 13)}, {"PR has stale QA/review metadata."})
        number, floor = self.update(github)
        self.assertEqual((number, floor), (20, 13))
        self.assertEqual(self.window(github, number, floor), ({"success"}, [11, 12, 13]))

    def test_runs_started_by_the_receipt_update_are_the_ones_rerun(self):
        github = FakeGitHub()
        github.start((11, 12, 13))
        number, floor = self.update(github, edit_ids=(101, 102, 103))
        self.assertEqual(self.window(github, number, floor), ({"success"}, [101, 102, 103]))

    def test_push_runs_created_on_both_sides_of_the_floor_are_all_used(self):
        github = FakeGitHub()
        github.start((11, 12), names=NAMES[:2])  # GitHub is still creating the push's runs when `pr` reads the floor
        number, floor = self.update(github)
        github.start((13,), names=NAMES[2:])
        self.assertEqual(github.verdicts[(13, 1)], "success")  # created after the edit: its first attempt passes
        self.assertEqual(self.window(github, number, floor), ({"success"}, [11, 12, 13]))

    def test_push_runs_created_after_the_floor_are_used(self):
        github = FakeGitHub()
        number, floor = self.update(github)
        github.start((11, 12, 13))
        self.assertEqual(self.window(github, number, floor), ({"success"}, [11, 12, 13]))

    def test_a_run_of_the_previous_base_stops_before_publication(self):
        github = FakeGitHub(base=NEW_BASE)  # develop moved after the push and the head was re-reviewed on it
        github.start((11, 12, 13), base=BASE)
        number, floor = self.update(github)
        with self.assertRaisesRegex(ValueError, "No usable PR-triggered run"):
            self.window(github, number, floor)


class StaleReceiptTest(unittest.TestCase):
    """The refreshed checks still reject a receipt for another head or base."""

    def test_a_receipt_of_another_head_or_base_is_rejected(self):
        for body in (receipt(OLD_HEAD, BASE), receipt(HEAD, NEW_BASE)):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, "stale"):
                agent_workflow.verify_marker(body, HEAD, BASE)
        agent_workflow.verify_marker(receipt(HEAD, BASE), HEAD, BASE)


if __name__ == "__main__":
    unittest.main()
