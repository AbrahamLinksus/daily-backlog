#!/usr/bin/env bash
# Builds the signed release APK (docs/LLD.md section 11.2). Run in Git Bash, in the main checkout:
#   bash scripts/build-apk.sh                the app
#   bash scripts/build-apk.sh --speed-test   fills an empty store with 5,000 made-up tasks
# Gradle reads the four signing values itself (section 0.5). This script never reads them.
set -euo pipefail
cd "$(dirname "$0")/.."

stop() {
  echo "STOP: $*" >&2
  exit 1
}

case "$#:${1:-}" in
  0:) speed='' ;;
  1:--speed-test) speed=1 ;;
  *) stop "usage: bash scripts/build-apk.sh [--speed-test]" ;;
esac
# Only the argument makes a speed test: nothing left in the shell can turn a normal build into one.
unset ENTRY_FILE BACKLOG_SPEED_TEST
# Set here so that cleanup never acts on a `file` variable from the shell.
file=''

echo "== 1/6 Checking that nothing is changed, and running the checks"
changed="$(git status --porcelain --untracked-files=no)"
[ -z "$changed" ] || stop "tracked files are changed. Commit or undo them first:
$changed"
bash scripts/check.sh || stop "scripts/check.sh failed"

# Java, the Android SDK and GRADLE_ARGS (which holds the two required flags).
. scripts/android-env.sh

echo "== 2/6 Installing packages"
npm ci --ignore-scripts

if [ -n "$speed" ]; then
  # ENTRY_FILE is where React Native's Gradle plugin starts the bundle instead of index.ts.
  export ENTRY_FILE=src/app/speedTest/entry.ts BACKLOG_SPEED_TEST=1
fi

# However it ends: no half-copied APK, and no Android project of the speed test's app left behind.
cleanup() {
  [ -z "$file" ] || rm -f "$file.part"
  [ -z "$speed" ] || rm -rf android ||
    echo "Could not remove android/. Close what is using it and delete it before the next build." >&2
}
trap cleanup EXIT

echo "== 3/6 Making the Android project"
npx --no-install expo prebuild --platform android --clean --no-install
# The speed test carries no private pack.
[ -z "$speed" ] || find android/app/src/main/assets/included-packs -type f -delete

echo "== 4/6 Building the release APK"
(cd android && ./gradlew assembleRelease "${GRADLE_ARGS[@]}")

echo "== 5/6 Checking and copying the APK"
output=android/app/build/outputs/apk/release
"$ANDROID_HOME/build-tools/37.0.0/aapt2" dump permissions "$output/app-release.apk" |
  node scripts/check-permissions.mjs ${speed:+--speed-test} ||
  stop "the APK's permissions differ from the LLD's"
version="$(node -p "require('./$output/output-metadata.json').elements[0].versionName")"
file="dist/daily-backlog-${speed:+speedtest-}$version.apk"
packs="$(find android/app/src/main/assets/included-packs -type f | wc -l)"
packs=$((packs))
[ -z "$speed" ] || [ "$packs" -eq 0 ] || stop "the speed test APK contains a private pack"
# Copy under a temporary name, so a failed copy never looks finished or harms an older APK.
mkdir -p dist
cp "$output/app-release.apk" "$file.part"
mv -f "$file.part" "$file"
echo "Packs included: $packs"
if [ "$packs" -gt 0 ]; then
  echo "Contains private pictures or sounds. Do not share this file."
fi

if [ -n "$speed" ]; then
  echo "SPEED TEST BUILD with made-up tasks. It is its own app, \"Backlog speed test\", beside"
  echo "Daily Backlog and cannot touch its tasks. When you have timed it, remove it with:"
  echo "adb uninstall app.dailybacklog.speedtest"
  echo "The next normal build skips the Kotlin tests unless you first run: npx --no-install expo prebuild --platform android --no-install"
fi
echo "== 6/6 To install, connect the phone and run:"
echo "adb install -r $file"
