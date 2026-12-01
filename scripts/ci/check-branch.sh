#!/usr/bin/env bash
set -euo pipefail

head_branch=${1:?head branch required}
base_branch=${2:?base branch required}
source_repo=${3:?source repository required}
target_repo=${4:?target repository required}

case "$base_branch:$head_branch" in
  main:develop|develop:main)
    if [[ "$source_repo" == "$target_repo" ]]; then exit 0; fi
    ;;
  develop:feature/*|develop:fix/*|develop:chore/*|develop:docs/*)
    exit 0
    ;;
esac
echo 'Use feature/*, fix/*, chore/* or docs/* into develop. Promote develop into main from this repository.' >&2
exit 1
