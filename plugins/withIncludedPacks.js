// Puts the owner's private packs from character-pack/ into the app (docs/LLD.md sections 8.2
// and 11.2). The folder is git-ignored; without it the app has The Crew only.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const PACK_FOLDER = 'character-pack';
const ASSET_FOLDER = 'app/src/main/assets/included-packs';
const PACK_NAME = /\.pack\.json$/i;
const MAX_BYTES = 40_000_000;
const STATES = ['nothing_done', 'started', 'over_halfway', 'nearly_there', 'all_done', 'given_up'];
const PICTURE = /^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
// Sounds are only recognised here; the phone checks them fully.
const SOUND = /^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/;

class NotAPackError extends Error {
  constructor(file, reason) {
    super(`${PACK_FOLDER}/${file} is not a character pack: ${reason}`);
    this.name = 'NotAPackError';
  }
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value);

function parse(bytes) {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    return null; // The parser's message quotes the file, which is private.
  }
}

function statesProblem(states) {
  const known = STATES.map((state) => states[state]).filter(isObject);
  if (known.some(({ image }) => image !== undefined && !matches(PICTURE, image))) {
    return 'a picture is not a PNG, WebP, JPEG or GIF inside the file';
  }
  const usable = known.some(({ image, sound }) => image !== undefined || matches(SOUND, sound));
  return usable ? null : 'it has no picture and no sound';
}

/** Why these bytes are not a pack, or null when they are one. */
function packProblem(bytes) {
  if (bytes.length > MAX_BYTES) return 'it is over 40 MB';
  const pack = parse(bytes);
  if (!isObject(pack)) return 'it is not a JSON object';
  if (pack.format !== 1) return 'its format is not 1';
  if (typeof pack.name !== 'string' || pack.name.trim() === '') return 'it has no name';
  return isObject(pack.states) ? statesProblem(pack.states) : 'it has no states';
}

function packFiles(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter((file) => PACK_NAME.test(file));
}

/** Empties the app's pack folder, then copies the packs in. Returns how many were copied. */
function includePacks(projectRoot, platformRoot, print) {
  const source = path.join(projectRoot, PACK_FOLDER);
  const target = path.join(platformRoot, ASSET_FOLDER);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  const files = packFiles(source);
  for (const file of files) {
    const problem = packProblem(fs.readFileSync(path.join(source, file)));
    if (problem) throw new NotAPackError(file, problem);
  }
  for (const file of files) fs.copyFileSync(path.join(source, file), path.join(target, file));
  if (files.length === 0) print('Building with The Crew only');
  return files.length;
}

function withIncludedPacks(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      includePacks(projectRoot, platformProjectRoot, (line) => process.stdout.write(`${line}\n`));
      return mod;
    },
  ]);
}

module.exports = withIncludedPacks;
module.exports.includePacks = includePacks;
module.exports.NotAPackError = NotAPackError;
