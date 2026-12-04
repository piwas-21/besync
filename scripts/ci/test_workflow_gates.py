"""Every job of the CI, Security and Browser quality workflows skips push, schedule and dispatch runs while the
repository is private (private Actions runs cannot start), and no pull_request run is ever skipped by that gate.

The job conditions are evaluated with GitHub's expression rules: loose equality coerces mismatched types to
numbers (null and false both become 0) and compares strings case-insensitively. That is why the gate tests
`visibility == 'public'`: a payload without a repository object must skip, and `private == false` would not.
"""

import math
from pathlib import Path
import re
import unittest

WORKFLOWS = Path(__file__).resolve().parents[2] / ".github" / "workflows"
GATED = ("ci.yml", "security.yml", "browser-quality.yml")
REPO = "piwas-21/besync"
STATUS = {"always()", "success()", "failure()", "cancelled()"}
TOKEN = re.compile(r"\s*(?:(?P<str>'(?:[^']|'')*')|(?P<op>==|!=|&&|\|\||[!()])|(?P<word>[A-Za-z_][\w.-]*(?:\(\))?))")


def jobs(name):
    """Job id -> its `if` expression (None without one), read from the workflow's `jobs:` block."""
    found, current, lines = {}, None, (WORKFLOWS / name).read_text(encoding="utf-8").splitlines()
    start = lines.index("jobs:") + 1
    for index, line in enumerate(lines[start:], start):
        header = re.fullmatch(r"  ([A-Za-z_][\w-]*):\s*", line)
        if header:
            current = header.group(1)
            found[current] = None
        elif current and line.startswith("    if:"):
            value = line.split(":", 1)[1].strip()
            if value in (">-", ">", "|", "|-"):
                block = []
                for more in lines[index + 1:]:
                    if not more.startswith("      "):
                        break
                    block.append(more.strip())
                value = " ".join(block)
            found[current] = value
    return found


def needs(name):
    """Job id -> the job ids it needs, from a one-line `needs: [a, b]`."""
    found, current = {}, None
    for line in (WORKFLOWS / name).read_text(encoding="utf-8").split("\njobs:\n", 1)[1].splitlines():
        header = re.fullmatch(r"  ([A-Za-z_][\w-]*):\s*", line)
        if header:
            current = header.group(1)
        elif current and line.startswith("    needs:"):
            found[current] = [item.strip() for item in line.split(":", 1)[1].strip(" []").split(",")]
    return found


def lookup(context, path):
    value = context
    for part in path.split("."):
        value = value.get(part) if isinstance(value, dict) else None
    return value


def number(value):
    if value is None:
        return 0.0
    if isinstance(value, bool):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value) if value.strip() else 0.0
        except ValueError:
            return float("nan")
    return float("nan")


def equal(left, right):
    """GitHub's loose equality: same types compare directly (strings ignoring case), others as numbers."""
    if type(left) is type(right):
        return left.lower() == right.lower() if isinstance(left, str) else left == right
    return number(left) == number(right)


class Expression:
    """A small evaluator for the operators the workflow conditions use: == != && || ! ( ) and status calls.

    `status` holds `failed` (a needed job failed) and `cancelled` (the run was cancelled) for the status functions.
    """

    def __init__(self, text, context, status=None):
        text = text.strip()
        if text.startswith("${{") and text.endswith("}}"):
            text = text[3:-2]
        self.tokens, position = [], 0
        while text[position:].strip():
            match = TOKEN.match(text, position)
            if not match:
                raise ValueError(f"Unsupported expression at {text[position:]!r}")
            self.tokens.append(match.group(match.lastgroup).strip())
            position = match.end()
        self.context, self.position = context, 0
        self.status = status or {}

    def value(self):
        result = self.disjunction()
        if self.position != len(self.tokens):
            raise ValueError(f"Unexpected {self.tokens[self.position]!r}")
        return result

    def peek(self):
        return self.tokens[self.position] if self.position < len(self.tokens) else None

    def take(self):
        self.position += 1
        return self.tokens[self.position - 1]

    def disjunction(self):
        left = self.conjunction()
        while self.peek() == "||":
            self.take()
            right = self.conjunction()
            left = left if truthy(left) else right
        return left

    def conjunction(self):
        left = self.comparison()
        while self.peek() == "&&":
            self.take()
            right = self.comparison()
            left = right if truthy(left) else left
        return left

    def comparison(self):
        left = self.unary()
        while self.peek() in ("==", "!="):
            operator = self.take()
            same = equal(left, self.unary())
            left = same if operator == "==" else not same
        return left

    def unary(self):
        token = self.take()
        if token == "!":
            return not truthy(self.unary())
        if token == "(":
            value = self.disjunction()
            if self.take() != ")":
                raise ValueError("Missing )")
            return value
        if token.startswith("'"):
            return token[1:-1].replace("''", "'")
        if token in ("true", "false"):
            return token == "true"
        if token == "null":
            return None
        if token.endswith("()"):
            failed, cancelled = self.status.get("failed", False), self.status.get("cancelled", False)
            return {"always()": True, "cancelled()": cancelled, "success()": not failed and not cancelled,
                    "failure()": failed}[token]
        if not token.startswith("github."):
            raise ValueError(f"Unsupported context {token!r}")
        return lookup(self.context, token.removeprefix("github."))


def truthy(value):
    if isinstance(value, float) and math.isnan(value):
        return False
    return value not in (None, False, 0, "")


def evaluate(text, context, **status):
    """A job condition's result; like GitHub, a condition without a status function also requires success()."""
    expression = Expression(text, context, status)
    result = truthy(expression.value())
    if not STATUS.intersection(expression.tokens):
        result = result and not status.get("failed") and not status.get("cancelled")
    return result


def event(name, visibility="private", head_repo=REPO):
    """A github context for `name`; visibility None drops the repository object from the payload."""
    payload = {} if visibility is None else {"repository": {"visibility": visibility, "private": visibility != "public"}}
    if name == "pull_request":
        payload["pull_request"] = {"head": {"repo": {"full_name": head_repo}}}
    return {"event_name": name, "repository": REPO, "event": payload}


def every_job():
    for name in GATED:
        for job, condition in jobs(name).items():
            yield f"{name}:{job}", condition


class EvaluatorTest(unittest.TestCase):
    def test_follows_githubs_loose_equality(self):
        missing = event("schedule", visibility=None)
        self.assertTrue(evaluate("github.event.repository.private == false", missing))
        self.assertFalse(evaluate("github.event.repository.visibility == 'public'", missing))
        self.assertTrue(evaluate("github.event.repository.visibility == 'PUBLIC'", event("push", "public")))
        self.assertTrue(evaluate("github.event_name != 'push' && !cancelled()", event("schedule")))
        self.assertFalse(evaluate("always() && (github.event_name == 'x' || false)", event("push")))


class WorkflowGateTest(unittest.TestCase):
    def test_every_job_has_a_condition(self):
        listed = dict(every_job())
        self.assertGreaterEqual(len(listed), 13)
        self.assertEqual([job for job, condition in listed.items() if not condition], [])

    def test_push_schedule_and_dispatch_runs_skip_while_private(self):
        for job, condition in every_job():
            for name in ("push", "schedule", "workflow_dispatch"):
                for visibility in ("private", "internal", None):
                    with self.subTest(job=job, event=name, visibility=visibility):
                        self.assertFalse(evaluate(condition, event(name, visibility)))

    def test_push_schedule_and_dispatch_runs_run_while_public(self):
        for job, condition in every_job():
            for name in ("push", "schedule", "workflow_dispatch"):
                with self.subTest(job=job, event=name):
                    self.assertTrue(evaluate(condition, event(name, "public")))

    def test_pull_request_runs_are_never_skipped_by_the_gate(self):
        for job, condition in every_job():
            for visibility in ("private", "public", None):
                with self.subTest(job=job, visibility=visibility):
                    self.assertTrue(evaluate(condition, event("pull_request", visibility)))

    def test_every_workflow_keeps_its_pull_request_and_dispatch_triggers(self):
        for name in GATED:
            triggers = (WORKFLOWS / name).read_text(encoding="utf-8").split("\njobs:")[0]
            with self.subTest(workflow=name):
                self.assertIn("\n  pull_request:", triggers)
                self.assertIn("\n  workflow_dispatch:", triggers)

    def test_aggregators_and_sonar_still_run_after_a_failed_need(self):
        for name, job in (("ci.yml", "required"), ("security.yml", "required"), ("ci.yml", "sonar")):
            condition = jobs(name)[job]
            with self.subTest(job=f"{name}:{job}"):
                self.assertTrue(evaluate(condition, event("pull_request"), failed=True))
                self.assertTrue(evaluate(condition, event("push", "public"), failed=True))
                self.assertFalse(evaluate(condition, event("push"), failed=True))

    def test_sonar_skips_a_cancelled_run_and_the_aggregators_still_report_it(self):
        self.assertFalse(evaluate(jobs("ci.yml")["sonar"], event("pull_request"), cancelled=True))
        for name in ("ci.yml", "security.yml"):
            self.assertTrue(evaluate(jobs(name)["required"], event("pull_request"), cancelled=True))

    def test_each_aggregator_needs_every_other_job(self):
        for name in ("ci.yml", "security.yml"):
            with self.subTest(workflow=name):
                others = sorted(job for job in jobs(name) if job != "required")
                self.assertEqual(sorted(needs(name)["required"]), others)

    def test_sonar_still_skips_pull_requests_from_forks(self):
        sonar = jobs("ci.yml")["sonar"]
        self.assertFalse(evaluate(sonar, event("pull_request", head_repo="someone/fork")))
        self.assertEqual([job for job, condition in every_job() if not evaluate(
            condition, event("pull_request", head_repo="someone/fork"))], ["ci.yml:sonar"])


if __name__ == "__main__":
    unittest.main()
