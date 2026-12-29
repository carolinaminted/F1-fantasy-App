#!/usr/bin/env bash
# Tests the serving lookup in scripts/release-gates.sh against a fake gcloud. No network, no cloud.
# Run: ./scripts/test-release-gates.sh
set -uo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
pass=0; fail=0
ok()   { pass=$((pass+1)); }
bad()  { fail=$((fail+1)); echo "FAIL: $*"; }

# Fake gcloud: one serving revision per service, one image digest, and the tags in $FAKE_TAGS.
mkdir -p "$tmp/bin"
cat > "$tmp/bin/gcloud" <<'EOF'
#!/usr/bin/env bash
case "$1 $2 $3" in
  "run services describe")  echo '{"status":{"traffic":[{"revisionName":"rev-00001-abc","percent":100}]}}' ;;
  "run revisions describe") echo 'us-west1-docker.pkg.dev/p/r/i@sha256:0123abcd' ;;
  "artifacts docker images") echo "$FAKE_TAGS" ;;
  *) echo "fake gcloud: unexpected: $*" >&2; exit 1 ;;
esac
EOF
chmod +x "$tmp/bin/gcloud"
export PATH="$tmp/bin:$PATH"

# shellcheck source=release-gates.sh
source "$here/release-gates.sh" || { echo "FAIL: cannot source release-gates.sh"; exit 1; }
# The sourced script sets -e, and gates_is_serving turns it back on, so capture each rc with ||.
set +e

head_sha="$(git rev-parse HEAD)"
short="$(git rev-parse --short HEAD)"

# 1. Production resolves the tag deploy-production.sh writes: production-<sha>.
out="$(FAKE_TAGS="production-${short}" gates_serving_commit production)" && rc=0 || rc=$?
[[ $rc -eq 0 && "${out%% *}" == "$head_sha" ]] && ok || bad "production-<sha> not resolved (rc=$rc): $out"

# 2. The show path: gates_is_serving reports this commit as serving in production.
FAKE_TAGS="latest,production-${short}" gates_is_serving production HEAD >/dev/null && rc=0 || rc=$?
[[ $rc -eq 0 ]] && ok || bad "gates_is_serving production HEAD returned $rc, expected 0"

# 3. Staging still resolves staging-<sha>.
out="$(FAKE_TAGS="staging-${short}" gates_serving_commit staging)" && rc=0 || rc=$?
[[ $rc -eq 0 && "${out%% *}" == "$head_sha" ]] && ok || bad "staging-<sha> not resolved (rc=$rc): $out"

# 4. A tag with no known prefix is "could not determine", never a match.
FAKE_TAGS="latest" gates_serving_commit production >/dev/null && rc=0 || rc=$?
[[ $rc -eq $EXIT_UNKNOWN ]] && ok || bad "untagged image returned $rc, expected $EXIT_UNKNOWN"

# 5 and 6. Notes plumbing, against a throwaway origin. A note whose push failed exists only here:
# fetching must not rewind the local notes to origin's and lose it.
g() { git -c user.name=test -c user.email=test@example.invalid "$@"; }
(
  cd "$tmp" && g init -q --bare origin.git && g clone -q origin.git clone 2>/dev/null && cd clone \
    && g commit -q --allow-empty -m one && g push -q origin HEAD 2>/dev/null \
    && g notes --ref="$NOTES_REF" add -m 'on origin' HEAD && g push -q origin "$NOTES_REF" \
    && g notes --ref="$NOTES_REF" append -m 'push failed, local only' HEAD \
    && gates_fetch_notes \
    && g notes --ref="$NOTES_REF" show HEAD | grep -q 'push failed, local only'
) && ok || bad "gates_fetch_notes lost a note that was never pushed"

(
  cd "$tmp" && g clone -q origin.git second 2>/dev/null && cd second \
    && gates_fetch_notes \
    && g notes --ref="$NOTES_REF" show HEAD | grep -q 'on origin'
) && ok || bad "gates_fetch_notes did not bring origin's notes into a clone without any"

echo "$pass passed, $fail failed"
[[ $fail -eq 0 ]]
