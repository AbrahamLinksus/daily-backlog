// A made-up repo in a temporary folder (with spaces in its path) for scripts/build-apk.sh. The script
// and scripts/android-env.sh are the real ones; every other tool is a stub that records its call.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';

export const ROOT = resolve(__dirname, '../..');
export const APK_FOLDER = 'android/app/build/outputs/apk/release';
export const AAPT2 = 'home dir/android-dev/sdk/build-tools/37.0.0/aapt2';

export const full = (name: string) =>
  name.startsWith('app.') ? name : `android.permission.${name}`;
export const dump = (names: string[]) =>
  names.map((name) => `uses-permission: name='${full(name)}'\n`).join('');
export const ALLOWED = [
  'POST_NOTIFICATIONS',
  'USE_EXACT_ALARM',
  "SCHEDULE_EXACT_ALARM' maxSdkVersion='32",
  'RECEIVE_BOOT_COMPLETED',
  'WAKE_LOCK',
  'VIBRATE',
  'INTERNET',
  'ACCESS_NETWORK_STATE',
  'FOREGROUND_SERVICE',
  'app.dailybacklog.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
];

// FAIL_AT=<tool> makes that stub fail after it has recorded its call.
const record = (name: string) =>
  `echo "${name} $*" >>"$REPO/calls.log"\n[ "\${FAIL_AT:-}" != ${name} ] || exit 7`;
/** What the tool is told about the speed test, kept apart from the calls. */
const told = (name: string) =>
  `echo "${name} \${ENTRY_FILE:-none} \${BACKLOG_SPEED_TEST:-none}" >>"$REPO/env.log"`;
/** The dump of the built APK: its own permission carries the id the config was asked for. */
const AAPT2_STUB = [
  `id='s/app\\.dailybacklog\\./app.dailybacklog.speedtest./'`,
  '[ -n "${BACKLOG_SPEED_TEST:-}" ] || id=""',
  'sed "$id" "$REPO/permissions.txt"',
].join('\n');

const NPX = [
  record('npx'),
  told('npx'),
  `mkdir -p ${APK_FOLDER} android/app/src/main/assets/included-packs`,
  `echo apk >${APK_FOLDER}/app-release.apk`,
  `echo '{"elements":[{"versionName":"9.9.9"}]}' >${APK_FOLDER}/output-metadata.json`,
  '[ ! -d character-pack ] || cp character-pack/* android/app/src/main/assets/included-packs/',
  'cp gradlew.stub android/gradlew',
].join('\n');

function files(dir: string) {
  const at = (path: string) => join(dir, path);
  const put = (path: string, content: string) => {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), content);
  };
  const tool = (path: string, body: string) => {
    put(path, `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(at(path), 0o755);
  };
  const git = (...args: string[]) => {
    const identity = ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid'];
    execFileSync('git', [...identity, '-c', 'core.hooksPath=none', ...args], { cwd: dir });
  };
  return { at, put, tool, git };
}

function fill(dir: string) {
  const { at, put, tool, git } = files(dir);
  mkdirSync(at('scripts'), { recursive: true });
  for (const file of ['build-apk.sh', 'check-permissions.mjs', 'android-env.sh']) {
    copyFileSync(join(ROOT, 'scripts', file), at(`scripts/${file}`));
  }
  tool('scripts/check.sh', record('check'));
  tool('bin/npm', record('npm'));
  tool('bin/npx', NPX);
  tool('gradlew.stub', `${told('gradlew')}\n${record('gradlew')}`);
  tool(AAPT2, AAPT2_STUB);
  put('permissions.txt', dump(ALLOWED));
  put('.gitignore', 'android/\ndist/\ncalls.log\nenv.log\ncharacter-pack/\n');
  git('init', '--quiet');
  git('add', '-A');
  git('commit', '--quiet', '-m', 'made up');
}

function runBuild(dir: string, extra: Record<string, string>, args: string[]) {
  const inherited = Object.entries(process.env).filter(([key]) => !/^path$/i.test(key));
  const path = process.env['PATH'] ?? process.env['Path'] ?? '';
  const env: NodeJS.ProcessEnv = {
    ...(Object.fromEntries(inherited) as NodeJS.ProcessEnv),
    PATH: `${join(dir, 'bin')}${delimiter}${path}`,
    USERPROFILE: join(dir, 'home dir'),
    REPO: dir.replace(/\\/g, '/'),
    ...extra,
  };
  const result = spawnSync('bash', ['scripts/build-apk.sh', ...args], {
    cwd: dir,
    env,
    encoding: 'utf8',
  });
  return { status: result.status, out: result.stdout, all: result.stdout + result.stderr };
}

export function makeBuildRepo() {
  const base = mkdtempSync(join(tmpdir(), 'build apk '));
  const dir = join(base, 'my repo');
  fill(dir);
  const { at, put, git } = files(dir);
  return {
    at,
    put,
    git,
    run: (extra: Record<string, string> = {}, args: string[] = []) => runBuild(dir, extra, args),
    environment: () => readFileSync(at('env.log'), 'utf8').trim().split('\n'),
    calls: () => readFileSync(at('calls.log'), 'utf8').trim().split('\n'),
    dist: () => (existsSync(at('dist')) ? readdirSync(at('dist')) : []),
    remove: () => rmSync(base, { recursive: true, force: true }),
  };
}
