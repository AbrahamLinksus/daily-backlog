// Turns the notes in assets/crew/crew-sounds.json into The Crew's tones (LLD section 8.7).
//
//   node scripts/build-crew-sounds.mjs          writes the six WAV files
//   node scripts/build-crew-sounds.mjs --check  fails if a file differs or an extra one is there
//
// The notes file has one list per state, and nothing else:
//   { "<state>": [ { "start": s, "length": s, "from": Hz, "to": Hz,
//                    "wave": "sine" | "triangle", "loudness": above 0 up to 1, "fade": s } ] }
// "from" and "to" are the start and end pitch. "loudness" is relative to the other notes of the
// same tone, as the whole tone is then scaled to the fixed peak. "fade" is the time at the end of
// the note over which it fades to zero.
// Paths are relative to the current folder.
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NOTES_FILE = 'assets/crew/crew-sounds.json';
const OUTPUT_DIR = 'modules/backlog-native/android/src/main/res/raw';
const STATES = ['nothing_done', 'started', 'over_halfway', 'nearly_there', 'all_done', 'given_up'];
const WAVES = {
  sine: (phase) => Math.sin(2 * Math.PI * phase),
  triangle: (phase) => 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5),
};

const SAMPLE_RATE = 22_050;
const BYTES_PER_SAMPLE = 2;
const HEADER_BYTES = 44;
// Half of full loudness for 16 bit audio. At 1.2 s a file is about 53 KB, inside the 60 KB limit.
const PEAK = 16_384;
const MIN_SECONDS = 0.4;
const MAX_SECONDS = 1.2;
const FADE_IN_SECONDS = 0.01;
const MAX_PITCH = SAMPLE_RATE / 2;

const isPitch = (value) => value > 0 && value < MAX_PITCH;
const NUMBER_RULES = {
  start: (value) => value >= 0,
  length: (value) => value > 0,
  from: isPitch,
  to: isPitch,
  loudness: (value) => value > 0 && value <= 1,
  // A fade that rounds to no samples would divide by zero and silence the whole tone.
  fade: (value) => samples(value) >= 1,
};
const NOTE_FIELDS = [...Object.keys(NUMBER_RULES), 'wave'];

class NotesError extends Error {}

const samples = (seconds) => Math.round(seconds * SAMPLE_RATE);

function require_(condition, message) {
  if (!condition) throw new NotesError(message);
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function checkNote(note, where) {
  require_(isObject(note), `${where}: a note must be an object`);
  const unknown = Object.keys(note).filter((key) => !NOTE_FIELDS.includes(key));
  require_(unknown.length === 0, `${where}: unknown field ${unknown.join(', ')}`);
  for (const [field, isValid] of Object.entries(NUMBER_RULES)) {
    const value = note[field];
    require_(Number.isFinite(value) && isValid(value), `${where}: bad "${field}"`);
  }
  require_(Object.hasOwn(WAVES, note.wave), `${where}: "wave" must be sine or triangle`);
  require_(
    FADE_IN_SECONDS + note.fade <= note.length,
    `${where}: the fade in and "fade" are longer than the note`,
  );
}

function checkTone(notes, state) {
  require_(Array.isArray(notes) && notes.length > 0, `${state}: needs a list of notes`);
  notes.forEach((note, index) => checkNote(note, `${state} note ${index + 1}`));
  const seconds = Math.max(...notes.map((note) => note.start + note.length));
  require_(
    samples(seconds) >= samples(MIN_SECONDS) && samples(seconds) <= samples(MAX_SECONDS),
    `${state}: the tone must last ${MIN_SECONDS} to ${MAX_SECONDS} s`,
  );
}

function parseNotes(text) {
  let tones;
  try {
    tones = JSON.parse(text);
  } catch (error) {
    throw new NotesError(`${NOTES_FILE} is not valid JSON`, { cause: error });
  }
  require_(isObject(tones), `${NOTES_FILE} must hold one list of notes per state`);
  const unknown = Object.keys(tones).filter((key) => !STATES.includes(key));
  require_(unknown.length === 0, `unknown state ${unknown.join(', ')}`);
  for (const state of STATES) checkTone(tones[state], state);
  return tones;
}

/** Adds one note into the mix, with its pitch slide, fade in and fade to zero. */
function addNote(mix, note) {
  const first = samples(note.start);
  const count = samples(note.start + note.length) - first;
  const fadeIn = samples(FADE_IN_SECONDS);
  const fadeOut = samples(note.fade);
  let phase = 0;
  for (let i = 0; i < count; i += 1) {
    const envelope = Math.min(1, i / fadeIn, (count - 1 - i) / fadeOut);
    mix[first + i] += WAVES[note.wave](phase % 1) * note.loudness * envelope;
    phase += (note.from + ((note.to - note.from) * i) / count) / SAMPLE_RATE;
  }
}

function render(notes) {
  const mix = new Float64Array(samples(Math.max(...notes.map((n) => n.start + n.length))));
  for (const note of notes) addNote(mix, note);
  const loudest = mix.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  return mix.map((value) => Math.round((value / loudest) * PEAK));
}

/** Mono 16 bit PCM. */
function toWav(tone) {
  const dataBytes = tone.length * BYTES_PER_SAMPLE;
  const wav = Buffer.alloc(HEADER_BYTES + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(HEADER_BYTES - 8 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); // size of the format block
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // one channel
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * BYTES_PER_SAMPLE, 28);
  wav.writeUInt16LE(BYTES_PER_SAMPLE, 32);
  wav.writeUInt16LE(BYTES_PER_SAMPLE * 8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  tone.forEach((value, index) => wav.writeInt16LE(value, HEADER_BYTES + index * BYTES_PER_SAMPLE));
  return wav;
}

function buildFiles() {
  require_(existsSync(NOTES_FILE), `${NOTES_FILE} does not exist`);
  const tones = parseNotes(readFileSync(NOTES_FILE, 'utf8'));
  return new Map(STATES.map((state) => [`crew_${state}.wav`, toWav(render(tones[state]))]));
}

function write(files) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const [name, bytes] of files) writeFileSync(join(OUTPUT_DIR, name), bytes);
  process.stdout.write(`crew tones: ${files.size} files written to ${OUTPUT_DIR}\n`);
}

/** Other resources may share the folder, so only tone-like names count as extra. */
function extraFiles(files) {
  if (!existsSync(OUTPUT_DIR)) return [];
  return readdirSync(OUTPUT_DIR).filter((name) => /^crew_|\.wav$/i.test(name) && !files.has(name));
}

function problemWith(name, bytes) {
  const path = join(OUTPUT_DIR, name);
  if (!existsSync(path)) return 'is missing';
  return readFileSync(path).equals(bytes) ? null : 'differs from the notes';
}

function check(files) {
  const problems = [...files]
    .map(([name, bytes]) => [name, problemWith(name, bytes)])
    .filter(([, problem]) => problem !== null)
    .concat(extraFiles(files).map((name) => [name, 'is an extra file']));
  for (const [name, problem] of problems) {
    process.stdout.write(`${OUTPUT_DIR}/${name} ${problem}\n`);
  }
  process.stdout.write(`crew tones: ${files.size} files, ${problems.length} problems\n`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}

function main(args) {
  require_(
    args.every((arg) => arg === '--check'),
    'usage: build-crew-sounds.mjs [--check]',
  );
  const files = buildFiles();
  if (args.includes('--check')) check(files);
  else write(files);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof NotesError)) throw error;
  process.stderr.write(`crew tones: ${error.message}\n`);
  process.exitCode = 1;
}
