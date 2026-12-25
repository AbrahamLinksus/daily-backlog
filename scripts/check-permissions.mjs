// Compares the permissions of a built APK with the ones in docs/LLD.md (sections 0.5 and 13.2), plus
// the owner's later choice for the ones that libraries add.
// Reads `aapt2 dump permissions <apk>` from standard input. With --speed-test the APK must be the
// speed test's app, without it the real one.
import { readFileSync } from 'node:fs';

const PREFIX = 'android.permission.';
// Name, and the highest Android version it applies to (null: all).
const EXPECTED = new Map(
  [
    ['POST_NOTIFICATIONS', null],
    ['USE_EXACT_ALARM', null],
    ['SCHEDULE_EXACT_ALARM', '32'],
    ['RECEIVE_BOOT_COMPLETED', null],
    ['WAKE_LOCK', null],
    ['VIBRATE', null],
    ['INTERNET', null],
    // Added by libraries, allowed by the owner: network state and longer background work.
    ['ACCESS_NETWORK_STATE', null],
    ['FOREGROUND_SERVICE', null],
  ].map(([name, maxSdk]) => [PREFIX + name, maxSdk]),
);
const options = process.argv.slice(2).join(' ');
if (options !== '' && options !== '--speed-test') {
  throw new Error('usage: check-permissions.mjs [--speed-test]');
}
const APP_ID = options ? 'app.dailybacklog.speedtest' : 'app.dailybacklog';
// Added by androidx.core to keep the app's own runtime receivers private.
EXPECTED.set(`${APP_ID}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, null);
const BLOCKED = new Set(
  [
    'CAMERA',
    'RECORD_AUDIO',
    'READ_EXTERNAL_STORAGE',
    'WRITE_EXTERNAL_STORAGE',
    'SYSTEM_ALERT_WINDOW',
    'USE_BIOMETRIC',
    'USE_FINGERPRINT',
  ].map((name) => PREFIX + name),
);
const USED = /^uses-permission(?:-sdk-\d+)?: name='([^']+)'(?: maxSdkVersion='(\d+)')?/gm;

const limit = (maxSdk) => (maxSdk ? `up to SDK ${maxSdk}` : 'every SDK');

function differences(dump) {
  const found = new Map([...dump.matchAll(USED)].map(([, name, maxSdk]) => [name, maxSdk ?? null]));
  const extra = [...found.keys()]
    .filter((name) => !EXPECTED.has(name))
    .map((name) => `${BLOCKED.has(name) ? 'blocked but present' : 'not in the LLD'}: ${name}`);
  const wrong = [...EXPECTED].flatMap(([name, maxSdk]) => {
    if (!found.has(name)) return [`missing from the APK: ${name}`];
    if (found.get(name) === maxSdk) return [];
    return [`wrong limit: ${name} is for ${limit(found.get(name))}, not ${limit(maxSdk)}`];
  });
  return [...extra, ...wrong];
}

const problems = differences(readFileSync(0, 'utf8'));
for (const problem of problems) process.stdout.write(`${problem}\n`);
process.stdout.write(`permissions: ${problems.length} differences\n`);
process.exitCode = problems.length > 0 ? 1 : 0;
