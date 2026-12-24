#!/usr/bin/env bash
# Builds the signed release APK (docs/LLD.md section 11.2). Run in Git Bash, in the main checkout:
#   bash scripts/build-apk.sh
# Gradle reads the four signing values itself (section 0.5). This script never reads them.
set -euo pipefail
cd "$(dirname "$0")/.."

stop() {
  echo "STOP: $*" >&2
  exit 1
}

echo "== 1/6 Checking that nothing is changed, and running the checks"
changed="$(git status --porcelain --untracked-files=no)"
[ -z "$changed" ] || stop "tracked files are changed. Commit or undo them first:
$changed"
bash scripts/check.sh || stop "scripts/check.sh failed"

# Java, the Android SDK and GRADLE_ARGS (which holds the two required flags).
. scripts/android-env.sh

echo "== 2/6 Installing packages"
npm ci --ignore-scripts

echo "== 3/6 Making the Android project"
npx --no-install expo prebuild --platform android --clean --no-install

echo "== 4/6 Building the release APK"
(cd android && ./gradlew assembleRelease "${GRADLE_ARGS[@]}")

echo "== 5/6 Checking and copying the APK"
output=android/app/build/outputs/apk/release
"$ANDROID_HOME/build-tools/37.0.0/aapt2" dump permissions "$output/app-release.apk" |
  node scripts/check-permissions.mjs ||
  stop "the APK's permissions differ from the LLD's"
version="$(node -p "require('./$output/output-metadata.json').elements[0].versionName")"
file="dist/daily-backlog-$version.apk"
packs="$(find android/app/src/main/assets/included-packs -type f | wc -l)"
packs=$((packs))
# Copy under a temporary name, so a failed copy never looks finished or harms an older APK.
mkdir -p dist
trap 'rm -f "$file.part"' EXIT
cp "$output/app-release.apk" "$file.part"
mv -f "$file.part" "$file"
echo "Packs included: $packs"
if [ "$packs" -gt 0 ]; then
  echo "Contains private pictures or sounds. Do not share this file."
fi

echo "== 6/6 To install, connect the phone and run:"
echo "adb install -r $file"
