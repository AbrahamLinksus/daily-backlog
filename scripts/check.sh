#!/usr/bin/env bash
# All automated checks (docs/CONVENTIONS.md section 6). Runs every step, fails if any failed.
# CHECK_NO_COVERAGE=1 skips only the coverage threshold (empty-skeleton smoke check).
cd "$(dirname "$0")/.." || exit 1
export EXPO_NO_TELEMETRY=1
failed=0
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

run() {
  local name="$1"
  shift
  if "$@" >"$log" 2>&1; then
    echo "PASS $name"
  else
    echo "FAIL $name"
    cat "$log"
    failed=1
  fi
}

bin() { npx --no-install "$@"; }

tests() {
  if [ "${CHECK_NO_COVERAGE:-0}" = "1" ]; then
    bin jest --coverage --coverageThreshold='{}'
  else
    bin jest --coverage
  fi
}

native_changed() {
  [ -n "$(git diff --name-only main -- modules plugins)" ] ||
    [ -n "$(git ls-files --others --exclude-standard -- modules plugins)" ]
}

sdk_ready() {
  [ -n "${USERPROFILE:-}" ] &&
    [ -d "$(cygpath -u "$USERPROFILE")/android-dev/sdk/platforms/android-37.0" ]
}

kotlin_tests() (
  . scripts/android-env.sh
  cd android && ./gradlew "${GRADLE_ARGS[@]}" \
    :backlog-native:testDebugUnitTest :backlog-native:lintDebug
)

kotlin_step() {
  if [ -d android ] && sdk_ready; then
    run "kotlin tests and lint" kotlin_tests
    return
  fi
  local why="waiting for the Android SDK and 'expo prebuild'; not run"
  if native_changed; then
    echo "FAIL kotlin tests and lint: $why (modules/ or plugins/ differ from main)"
    failed=1
  else
    echo "SKIPPED kotlin: $why"
  fi
}

run "private content" node scripts/check-private.mjs
run "format" bin prettier --check .
run "lint, complexity, sizes" bin eslint . --max-warnings 0
run "types" bin tsc --noEmit
run "layers" bin depcruise src modules App.tsx index.ts
# A generated picture without its source also runs the check, which then fails.
if [ -f assets/crew/crew.json ] || compgen -G 'assets/crew/generated/*' >/dev/null ||
  compgen -G 'modules/backlog-native/android/src/main/res/drawable/crew_*.xml' >/dev/null; then
  run "generated art" node scripts/build-crew.mjs --check
else
  echo "SKIPPED generated art: assets/crew/crew.json does not exist yet"
fi
# A tone file without its source also runs the check, which then fails.
if [ -f assets/crew/crew-sounds.json ] ||
  compgen -G 'modules/backlog-native/android/src/main/res/raw/crew_*.wav' >/dev/null; then
  run "generated tones" node scripts/build-crew-sounds.mjs --check
else
  echo "SKIPPED generated tones: assets/crew/crew-sounds.json does not exist yet"
fi
run "tests and coverage" tests
run "kotlin sizes" node scripts/check-limits.mjs
kotlin_step

exit "$failed"
