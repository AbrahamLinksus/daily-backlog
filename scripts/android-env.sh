# Source this in the one shell that builds Android: . scripts/android-env.sh
# It changes nothing outside that shell.
_tools="$(cygpath -u "$USERPROFILE")/android-dev"
export JAVA_HOME="$(cygpath -w "$_tools/jdk-17")"
export ANDROID_HOME="$(cygpath -w "$_tools/sdk")"
export PATH="$_tools/jdk-17/bin:$_tools/sdk/platform-tools:$PATH"
export EXPO_NO_TELEMETRY=1
# Pass to every gradlew call. sdkDownload=false stops unapproved SDK downloads.
GRADLE_ARGS=(-Pandroid.cmakeVersion=3.31.6 -Pandroid.builder.sdkDownload=false --no-daemon)
unset _tools
