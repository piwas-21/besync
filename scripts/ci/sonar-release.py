#!/usr/bin/env python3
"""Fail-closed SonarQube Cloud check for a release pull request (`develop` into `main`).

The Free plan analyses only the project's main branch (`develop`) and pull requests that target it, so a pull
request into `main` gets no analysis of its own. Instead of the PR-scoped check, this script requires a
`develop` branch analysis of exactly the pull request head, with an OK quality gate that has conditions and
zero unresolved issues on `develop`. The owner-approved develop branch window
(`python3 scripts/ci/public-ci.py --branch develop --publish-approved`) produces that analysis.

Usage: sonar-release.py BASE_REF HEAD_REF HEAD_SHA, with SONAR_TOKEN in the environment.
"""

from datetime import datetime
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://sonarcloud.io/api/"
PROJECT = "piwas-21_besync"
BRANCH = "develop"
SHA = re.compile(r"[0-9a-f]{40}")
WINDOW = "python3 scripts/ci/public-ci.py --branch develop --publish-approved"


class CheckError(Exception):
    """The check cannot reach a verdict (bad input, API error or an unexpected answer)."""


def sonar_get(token, endpoint, params, attempts=3, sleep=time.sleep):
    """GET a SonarQube Cloud web API endpoint with the token as a Bearer header; return the parsed JSON."""
    if not token:
        raise CheckError("SONAR_TOKEN is required")
    url = API + endpoint + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:  # nosec B310: fixed https host
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            if (error.code < 500 and error.code != 429) or attempt == attempts:
                raise CheckError(f"{endpoint} answered HTTP {error.code}") from None
        except (OSError, http.client.HTTPException) as error:
            # URLError, timeouts, resets and truncated bodies (IncompleteRead) are retried, then fail closed.
            if attempt == attempts:
                raise CheckError(f"{endpoint} unreachable: {type(error).__name__}") from None
        except ValueError:
            raise CheckError(f"{endpoint} did not answer JSON") from None
        sleep(2 * attempt)
    raise CheckError(f"{endpoint} gave no answer")


def analysis_time(item):
    """When an analysis ran; SonarQube Cloud dates look like 2026-12-05T13:27:10+0000."""
    try:
        return datetime.strptime(item["date"], "%Y-%m-%dT%H:%M:%S%z")
    except (TypeError, KeyError, ValueError):
        raise CheckError("an analysis without a valid date") from None


def latest_analysis(fetch):
    """The newest analysis of `develop` as (key, revision, date)."""
    answer = fetch("project_analyses/search", {"project": PROJECT, "branch": BRANCH, "ps": "10"})
    analyses = answer.get("analyses") if isinstance(answer, dict) else None
    if not isinstance(analyses, list) or not analyses:
        raise CheckError(f"SonarQube Cloud has no analysis of {BRANCH}")
    newest = max(analyses, key=analysis_time)
    key, revision = newest.get("key"), newest.get("revision")
    if not isinstance(key, str) or not key:
        raise CheckError("the newest analysis has no key")
    return key, revision if isinstance(revision, str) else None, newest.get("date")


def gate_status(fetch, analysis):
    """The quality gate (status, number of conditions) of that exact analysis."""
    answer = fetch("qualitygates/project_status", {"analysisId": analysis})
    status = answer.get("projectStatus") if isinstance(answer, dict) else None
    if not isinstance(status, dict):
        raise CheckError("the quality gate answer has no projectStatus")
    conditions = status.get("conditions")
    return status.get("status"), len(conditions) if isinstance(conditions, list) else 0


def unresolved_issues(fetch):
    """The number of unresolved issues on `develop`, or None if the answer has no integer total."""
    answer = fetch("issues/search", {"componentKeys": PROJECT, "branch": BRANCH, "resolved": "false", "ps": "1"})
    total = answer.get("total") if isinstance(answer, dict) else None
    return total if isinstance(total, int) and not isinstance(total, bool) else None


def check(base_ref, head_ref, head_sha, fetch, out=print):
    """Print every value and return the list of failed conditions (empty means the release head is clean)."""
    if base_ref != "main" or head_ref != BRANCH:
        return [f"Release pull requests into main must come from {BRANCH} in this repository; this one is "
                f"{head_ref or '(none)'} into {base_ref or '(none)'}. Merge the change to {BRANCH} first, run the "
                f"{BRANCH} branch window and open the release pull request from {BRANCH}."]
    if not SHA.fullmatch(head_sha or ""):
        return [f"The pull request head SHA {head_sha!r} is not a full 40-character commit id."]

    key, revision, date = latest_analysis(fetch)
    out(f"Pull request head: {head_sha}")
    out(f"Latest {BRANCH} analysis: {key} at {date}, revision {revision}")
    failures = []
    if revision != head_sha:
        failures.append(f"The latest {BRANCH} analysis is of {revision}, not the pull request head {head_sha}. "
                        f"Run the {BRANCH} branch window on this exact head: {WINDOW}")

    status, conditions = gate_status(fetch, key)
    out(f"Quality gate of that analysis: {status} with {conditions} conditions")
    if status != "OK":
        failures.append(f"The {BRANCH} quality gate is {status}, not OK.")
    if conditions == 0:
        failures.append(f"The {BRANCH} quality gate has no conditions, so it proves nothing.")

    total = unresolved_issues(fetch)
    out(f"Unresolved Sonar findings on {BRANCH}: {total}")
    if total != 0:
        failures.append(f"Unresolved findings on {BRANCH} must be exactly 0, got {total}.")

    if latest_analysis(fetch)[0] != key:
        failures.append(f"A newer {BRANCH} analysis arrived during the check; run it again.")
    return failures


def main(argv=None, env=None, fetch=None, out=print):
    argv = sys.argv[1:] if argv is None else argv
    env = os.environ if env is None else env
    if len(argv) != 3:
        out("::error::usage: sonar-release.py BASE_REF HEAD_REF HEAD_SHA")
        return 2
    if fetch is None:
        token = env.get("SONAR_TOKEN", "")

        def fetch(endpoint, params):
            return sonar_get(token, endpoint, params)

    try:
        failures = check(*argv, fetch=fetch, out=out)
    except CheckError as error:
        failures = [f"No verdict: {error}"]
    for failure in failures:
        out(f"::error::{failure}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
