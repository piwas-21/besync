#!/usr/bin/env python3
"""Limit new production file size and prevent existing long files from growing."""

import argparse
import json
from pathlib import Path
import subprocess
import sys

BASELINE = Path("scripts/ci/file-length-baseline.json")


def git(*args):
    return subprocess.check_output(["git", *args])


def limit(path):
    if any(part in {"test", "tests", "__tests__", "e2e", "generated"} for part in path.parts):
        return None
    if ".test." in path.name or ".spec." in path.name or path.name.endswith(".d.ts"):
        return None

    name = path.as_posix()
    if name.startswith("services/core-api/src/") and path.suffix == ".ts":
        if path.name.endswith(".controller.ts"):
            return 150
        if path.name.endswith(".dto.ts") or "dto" in path.parts:
            return 120
        return 300
    if name.startswith(("apps/mobile/src/", "apps/web/landing/src/")):
        if path.suffix == ".css":
            return 200
        if path.suffix not in {".ts", ".tsx"}:
            return None
        if {"pages", "screens", "hooks"} & set(path.parts):
            return 200
        return 250 if path.suffix == ".tsx" else 200
    if name.startswith("services/ai-service/src/") and path.suffix == ".py":
        return 300
    return None


def source_file_sizes(staged):
    names = (
        git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
        if staged
        else git("ls-files", "-z")
    )
    for name in sorted(set(names.decode().split("\0")) - {""}):
        path = Path(name)
        maximum = limit(path)
        if maximum is None or (not staged and not path.is_file()):
            continue
        data = git("show", f":{name}") if staged else path.read_bytes()
        yield name, len(data.splitlines()), maximum


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staged", action="store_true")
    parser.add_argument("--base", help="reject adding or raising a legacy allowance")
    parser.add_argument("--inventory", action="store_true")
    args = parser.parse_args()
    files = list(source_file_sizes(args.staged))
    if args.inventory:
        print(json.dumps({name: lines for name, lines, cap in files if lines > cap}, indent=2))
        return 0

    content = git("show", f":{BASELINE.as_posix()}") if args.staged else BASELINE.read_bytes()
    baseline = json.loads(content)
    errors = []
    if args.base:
        previous = json.loads(git("show", f"{args.base}:{BASELINE.as_posix()}"))
        errors.extend(f"{name}: legacy limit cannot be added or raised"
                      for name, cap in baseline.items() if cap > previous.get(name, 0))

    for name, lines, standard in files:
        maximum = max(standard, baseline.get(name, 0))
        if lines > maximum:
            errors.append(f"{name}: {lines} lines, limit {maximum}")
        if name in baseline and lines < baseline[name]:
            errors.append(f"{name}: lower or remove its legacy limit after shortening the file")
    for error in errors:
        print(error, file=sys.stderr)
    print(f"Checked {len(files)} production files against size limits")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
