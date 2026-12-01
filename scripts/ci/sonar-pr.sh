#!/usr/bin/env bash
set -euo pipefail

pr=${1:?pull request number required}
[[ "$pr" =~ ^[1-9][0-9]*$ ]]
: "${SONAR_TOKEN:?SonarQube Cloud token required}"
project=piwas-21_besync

sonar() {
  local endpoint=$1
  shift
  printf 'Authorization: Bearer %s\n' "$SONAR_TOKEN" |
    curl --fail-with-body --silent --show-error --retry 2 --max-time 25 \
      --header @- --get "https://sonarcloud.io/api/$endpoint" "$@"
}

# A missing analysis can report zero issues. Verify an actual scoped gate first.
gate=$(sonar qualitygates/project_status --data-urlencode "projectKey=$project" --data-urlencode "pullRequest=$pr")
jq -e '.projectStatus | .status == "OK" and (.conditions | length > 0)' <<< "$gate" >/dev/null
issues=$(sonar issues/search --data-urlencode "componentKeys=$project" --data-urlencode "pullRequest=$pr" --data-urlencode 'resolved=false' --data-urlencode 'ps=1')
jq -er '"Unresolved Sonar findings: \(.total)"' <<< "$issues"
jq -e '(.total | type == "number") and .total == 0' <<< "$issues" >/dev/null
