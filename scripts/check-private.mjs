// Private content check (docs/CONVENTIONS.md section 6.1). The repo is public.
// Prints file, line and rule only, never the matched text.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i;
const PICTURE_FOLDERS = ['assets/icon/', 'docs/design/'];
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|aiff?|wma|amr|midi?)$/i;
const CREW_STATES = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];
const CREW_SOUNDS = new Set(
  CREW_STATES.map((s) => `modules/backlog-native/android/src/main/res/raw/crew_${s}.wav`),
);
// Image containers that start like an M4A file.
const PICTURE_BRANDS = ['avif', 'avis', 'heic', 'heix', 'mif1'];
const PASSWORD_NAME = String.raw`(?:storePassword|keyPassword|BACKLOG_\w*PASSWORD)`;
const PLAIN_CONFIG =
  /(\.(properties|sh|ya?ml|ini|cfg|toml|txt|bat|ps1)|(^|\/)[^./]+|(^|\/)\.env[^/]*)$/i;

const PATH_RULES = [
  ['pack file', (path) => /(^|\/)character-pack\//i.test(path) || /\.pack\.json$/i.test(path)],
  [
    'picture file',
    (path) => PICTURE.test(path) && !PICTURE_FOLDERS.some((f) => path.startsWith(f)),
  ],
  ['sound file', (path) => AUDIO.test(path) && !CREW_SOUNDS.has(path)],
  ['keystore or secret file', isSecretFile],
  ['app file', (path) => /\.(apk|aab)$/i.test(path)],
];

/** True when the first bytes are MP3, M4A, OGG or WAV, whatever the file is called. */
function startsLikeSound(bytes) {
  const tag = (from) => bytes.toString('latin1', from, from + 4);
  const id3 = tag(0).startsWith('ID3') && bytes[3] >= 2 && bytes[3] <= 4;
  const mp3Frame = bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2;
  const m4a = tag(4) === 'ftyp' && !PICTURE_BRANDS.includes(tag(8));
  const wav = tag(0) === 'RIFF' && tag(8) === 'WAVE';
  return id3 || mp3Frame || m4a || wav || tag(0) === 'OggS';
}

function isSecretFile(path) {
  const name = basename(path).toLowerCase();
  if (name === '.env.example') return false;
  return /\.(jks|keystore|p12|pem|key)$/.test(name) || /^\.env(\..*)?$/.test(name);
}

function homePattern() {
  const parts = homedir()
    .split(/[\\/]+/)
    .filter(Boolean);
  const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // A bare "/root" or similar is too short to tell apart from ordinary text.
  return escaped.length > 1 ? [new RegExp(escaped.join(String.raw`[\\/]+`), 'i')] : [];
}

const HEX_ID =
  /(?<![0-9a-f])(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?![0-9a-f])/gi;

const LINE_RULES = [
  ['embedded picture or sound', [/data:(image|audio)\\?\/[\w.+-]+;base64,[A-Za-z0-9+/\\=]{201}/i]],
  ['Notion key', [/(ntn_|secret_)[A-Za-z0-9]{20}/]],
  [
    'password with a literal value',
    [new RegExp(String.raw`\b${PASSWORD_NAME}\b["']?\s*(?:[=:(]\s*|\s+)["'][^"'$\n]+["']`)],
  ],
  [
    'local user path',
    [
      /(?<![A-Za-z])[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"'`<>%$*[\](){}|]+/i,
      /(?<![\w.])\/[a-z]\/Users\/[\w.-]+/i,
      /(?<![\w.~-])\/(home|Users)\/[\w.-]+/,
      ...homePattern(),
    ],
  ],
];

const UNQUOTED_PASSWORD = new RegExp(
  String.raw`(?:^\s*(?:export\s+)?(?:systemProp\.|ORG_GRADLE_PROJECT_)?|-P)${PASSWORD_NAME}\s*[=:]\s*[^\s"'$<{%]`,
);

function hasRealId(path, line) {
  if (basename(path) === 'package-lock.json') return false;
  return (line.match(HEX_ID) ?? []).some((id) => !id.startsWith('00000000'));
}

function lineRules(path, line) {
  const found = LINE_RULES.filter(([, patterns]) => patterns.some((p) => p.test(line))).map(
    ([rule]) => rule,
  );
  if (PLAIN_CONFIG.test(path) && UNQUOTED_PASSWORD.test(line)) {
    found.push('password with a literal value');
  }
  if (hasRealId(path, line)) found.push('database or page ID');
  return found;
}

function fileRules(path, text) {
  const found = [];
  if (/\.json$/i.test(path) && text.includes('"states"') && /data:(image|audio)\\?\//.test(text)) {
    found.push('pack file');
  }
  if (path === 'skill/backlog/SKILL.md' && !text.includes('REPLACE_DURING_SETUP')) {
    found.push('skill placeholder missing');
  }
  return found;
}

function checkFile(root, path) {
  const findings = PATH_RULES.filter(([, matches]) => matches(path)).map(([rule]) => ({
    path,
    rule,
  }));
  const full = join(root, path);
  if (!existsSync(full) || !statSync(full).isFile()) return findings;
  const bytes = readFileSync(full);
  const named = findings.some(({ rule }) => rule === 'sound file');
  if (!named && !CREW_SOUNDS.has(path) && startsLikeSound(bytes)) {
    findings.push({ path, rule: 'sound file' });
  }
  const text = bytes.toString('utf8');
  findings.push(...fileRules(path, text).map((rule) => ({ path, rule })));
  text.split('\n').forEach((line, index) => {
    for (const rule of lineRules(path, line)) findings.push({ path, line: index + 1, rule });
  });
  return findings;
}

function gitList(root, args) {
  const output = execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return [...new Set(output.split('\0').filter(Boolean))];
}

function checkHistory(root) {
  const names = gitList(root, ['log', '--all', '-z', '--name-only', '--pretty=format:']);
  return names
    .map((name) => name.replace(/^\n+/, ''))
    .flatMap((path) =>
      PATH_RULES.filter(([, matches]) => matches(path)).map(([rule]) => ({
        path,
        rule: `${rule} (in history)`,
      })),
    );
}

function main() {
  const root = process.cwd();
  const files = gitList(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
  const findings = files.flatMap((path) => checkFile(root, path));
  if (process.argv.includes('--history')) findings.push(...checkHistory(root));
  for (const { path, line, rule } of findings) {
    process.stdout.write(`${path}${line ? `:${line}` : ''} ${rule}\n`);
  }
  process.stdout.write(`private content: ${files.length} files, ${findings.length} findings\n`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}

main();
