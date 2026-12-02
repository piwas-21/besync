"""Unit tests for agent-workflow.py receipt verification and check refresh."""

import importlib.util
import json
from pathlib import Path
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("agent_workflow", Path(__file__).with_name("agent-workflow.py"))
workflow = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(workflow)

HEAD = "a" * 40
BASE = "b" * 40


def body(head=HEAD, base=BASE, reports=None):
    reports = reports or {"qa": "1" * 64, "review": "2" * 64}
    marker = json.dumps({"head": head, "base": base, "reports": reports}, separators=(",", ":"))
    return f"Summary\n\n<!-- besync-agent-review:v1 {marker} -->\n"


def pull(head, text):
    return json.dumps({"head": {"sha": head}, "body": text})


class VerifyMarkerTest(unittest.TestCase):
    def test_accepts_current_receipt(self):
        workflow.verify_marker(body(), HEAD, BASE)

    def test_rejects_stale_head(self):
        with self.assertRaisesRegex(ValueError, "stale"):
            workflow.verify_marker(body(head="c" * 40), HEAD, BASE)

    def test_rejects_stale_base(self):
        with self.assertRaisesRegex(ValueError, "stale"):
            workflow.verify_marker(body(base="c" * 40), HEAD, BASE)

    def test_rejects_missing_or_duplicate_marker(self):
        with self.assertRaisesRegex(ValueError, "Missing or ambiguous"):
            workflow.verify_marker("no receipt", HEAD, BASE)
        with self.assertRaisesRegex(ValueError, "Missing or ambiguous"):
            workflow.verify_marker(body() + body(), HEAD, BASE)

    def test_rejects_identical_report_hashes(self):
        with self.assertRaisesRegex(ValueError, "separate"):
            workflow.verify_marker(body(reports={"qa": "1" * 64, "review": "1" * 64}), HEAD, BASE)


class LiveBodyTest(unittest.TestCase):
    def test_reads_current_body_not_event_payload(self):
        with mock.patch.object(workflow, "run", return_value=pull(HEAD, body())) as run:
            self.assertEqual(workflow.live_body(7, HEAD), body())
        self.assertIn("repos/piwas-21/besync/pulls/7", run.call_args.args)

    def test_empty_body_has_no_receipt(self):
        with mock.patch.object(workflow, "run", return_value=pull(HEAD, None)):
            text = workflow.live_body(7, HEAD)
        with self.assertRaises(ValueError):
            workflow.verify_marker(text, HEAD, BASE)

    def test_rejects_when_head_moved(self):
        with mock.patch.object(workflow, "run", return_value=pull("d" * 40, body())):
            with self.assertRaisesRegex(ValueError, "head moved"):
                workflow.live_body(7, HEAD)


class MainWiringTest(unittest.TestCase):
    def test_verify_body_with_pr_uses_the_live_body(self):
        argv = ["agent-workflow.py", "verify-body", "--pr", "7", HEAD, BASE]
        with mock.patch.object(workflow.sys, "argv", argv), \
                mock.patch.object(workflow, "run", return_value=pull(HEAD, body())):
            workflow.main()
        with mock.patch.object(workflow.sys, "argv", argv), \
                mock.patch.object(workflow, "run", return_value=pull(HEAD, "no receipt")):
            with self.assertRaises(ValueError):
                workflow.main()


if __name__ == "__main__":
    unittest.main()
