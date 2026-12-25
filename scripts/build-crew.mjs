// Turns the shapes in assets/crew/crew.json into The Crew's pictures (LLD section 8.6).
//
//   node scripts/build-crew.mjs          writes <state>.svg, <state>-back.svg, <state>-front.svg
//                                        and the Android vector crew_<state>.xml, and for
//                                        all states together crew-eyes.json
//   node scripts/build-crew.mjs --check  fails if a file differs or an extra one is there
//
// The file has one list of shapes per state, in drawing order, and nothing else. Every shape has
// "layer" (back, white, pupil or front), "type" and "fill" ("none" or #RGB or #RRGGBB):
//   { "type": "path", "d": "..." }    any path command except arcs (A)
//   { "type": "circle", "cx": n, "cy": n, "r": n }
//   { "type": "ellipse", "cx": n, "cy": n, "rx": n, "ry": n }
// A stroked shape adds "stroke" and "stroke-width", and "stroke-linecap" / "stroke-linejoin" set to
// "round" wherever the path has open ends or corners. Groups are written out shape by shape.
// "white" and "pupil" are plain circles, and no "back" shape comes after the first of them.
// Paths are relative to the current folder.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ensure, isStroked, ShapesError } from './crew-error.mjs';
import { cropBox } from './crew-geometry.mjs';
import { GEOMETRY, isEye, PAINT, parseShapes, STATES } from './crew-shapes.mjs';

const SHAPES_FILE = 'assets/crew/crew.json';
const SVG_DIR = 'assets/crew/generated';
const EYES_FILE = `${SVG_DIR}/crew-eyes.json`;
const XML_DIR = 'modules/backlog-native/android/src/main/res/drawable';
const format = (number) => String(Math.round(number * 1000) / 1000);

const element = (name, attributes) =>
  `<${name} ${attributes.map(([key, value]) => `${key}="${value}"`).join(' ')}/>`;

const oneLine = (d) => d.trim().replace(/\s+/g, ' ');

function svgShape(shape) {
  const geometry = GEOMETRY[shape.type].map((field) => [
    field,
    field === 'd' ? oneLine(shape.d) : format(shape[field]),
  ]);
  const paint = PAINT.filter((field) => shape[field] !== undefined).map((field) => [
    field,
    field === 'stroke-width' ? format(shape[field]) : shape[field],
  ]);
  return element(shape.type, [...geometry, ...paint]);
}

function toSvg(shapes, box) {
  const viewBox = [box.x, box.y, box.width, box.height].map(format).join(' ');
  const size = `width="${format(box.width)}" height="${format(box.height)}"`;
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${size}>`,
    ...shapes.map((shape) => `  ${svgShape(shape)}`),
    '</svg>',
  ];
  return `${lines.join('\n')}\n`;
}

/** An Android vector has only paths, so a circle or ellipse becomes two half arcs. */
function pathData(shape) {
  if (shape.type === 'path') return oneLine(shape.d);
  const { cx, cy, r, rx = r, ry = r } = shape;
  const half = (dx) => `a${format(rx)},${format(ry)} 0 1,0 ${format(dx)},0`;
  return `M${format(cx - rx)},${format(cy)}${half(2 * rx)}${half(-2 * rx)}z`;
}

function vectorPath(shape) {
  const attributes = [['pathData', pathData(shape)]];
  if (shape.fill !== 'none') attributes.push(['fillColor', shape.fill]);
  if (isStroked(shape)) {
    attributes.push(['strokeColor', shape.stroke]);
    attributes.push(['strokeWidth', format(shape['stroke-width'])]);
    if (shape['stroke-linecap']) attributes.push(['strokeLineCap', shape['stroke-linecap']]);
    if (shape['stroke-linejoin']) attributes.push(['strokeLineJoin', shape['stroke-linejoin']]);
  }
  return element(
    'path',
    attributes.map(([key, value]) => [`android:${key}`, value]),
  );
}

/** A vector's viewport starts at 0,0, so a group moves the cropped corner there. */
function toVector(shapes, box) {
  const [width, height] = [box.width, box.height].map(format);
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Made by scripts/build-crew.mjs from assets/crew/crew.json. Do not edit. -->',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
    `    android:width="${width}dp"`,
    `    android:height="${height}dp"`,
    `    android:viewportWidth="${width}"`,
    `    android:viewportHeight="${height}">`,
    `    <group android:translateX="${format(-box.x)}" android:translateY="${format(-box.y)}">`,
    ...shapes.map((shape) => `        ${vectorPath(shape)}`),
    '    </group>',
    '</vector>',
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * What the app needs to draw the eyes as views: the picture's size and, in drawing order, the eye
 * circles measured from its cropped corner.
 */
function eyesOf(shapes) {
  const box = cropBox(shapes);
  const rounded = (number) => Number(format(number));
  const eyes = shapes.filter(isEye).map((shape) => ({
    pupil: shape.layer === 'pupil',
    cx: rounded(shape.cx - box.x),
    cy: rounded(shape.cy - box.y),
    r: rounded(shape.r),
    fill: shape.fill,
  }));
  return { width: rounded(box.width), height: rounded(box.height), eyes };
}

/** The back and front files share the whole drawing's view box, so that the layers line up. */
function filesFor(state, shapes) {
  const box = cropBox(shapes);
  const layer = (name) => shapes.filter((shape) => shape.layer === name);
  return [
    [`${SVG_DIR}/${state}.svg`, toSvg(shapes, box)],
    [`${SVG_DIR}/${state}-back.svg`, toSvg(layer('back'), box)],
    [`${SVG_DIR}/${state}-front.svg`, toSvg(layer('front'), box)],
    [`${XML_DIR}/crew_${state}.xml`, toVector(shapes, box)],
  ];
}

function buildFiles() {
  ensure(existsSync(SHAPES_FILE), `${SHAPES_FILE} does not exist`);
  const drawings = parseShapes(readFileSync(SHAPES_FILE, 'utf8'), SHAPES_FILE);
  const eyes = Object.fromEntries([...drawings].map(([state, shapes]) => [state, eyesOf(shapes)]));
  return new Map([
    ...STATES.flatMap((state) => filesFor(state, drawings.get(state))),
    [EYES_FILE, `${JSON.stringify(eyes, null, 2)}\n`],
  ]);
}

function write(files) {
  for (const [path, text] of files) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  process.stdout.write(`crew art: ${files.size} files written\n`);
}

/** The drawable folder is shared, so only The Crew's names count as extra there. */
function extraFiles(files) {
  const listed = (folder) => (existsSync(folder) ? readdirSync(folder) : []);
  return [
    ...listed(SVG_DIR).map((name) => join(SVG_DIR, name)),
    ...listed(XML_DIR)
      .filter((name) => name.startsWith('crew_'))
      .map((name) => join(XML_DIR, name)),
  ]
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => !files.has(path));
}

function problemWith(path, text) {
  if (!existsSync(path)) return 'is missing';
  return readFileSync(path, 'utf8') === text ? null : 'is out of date';
}

function check(files) {
  const problems = [...files]
    .map(([path, text]) => [path, problemWith(path, text)])
    .filter(([, problem]) => problem !== null)
    .concat(extraFiles(files).map((path) => [path, 'is an extra file, delete it']));
  for (const [path, problem] of problems) process.stdout.write(`${path} ${problem}\n`);
  if (problems.some(([path]) => files.has(path))) {
    process.stdout.write('to update the files run: node scripts/build-crew.mjs\n');
  }
  process.stdout.write(`crew art: ${files.size} files, ${problems.length} problems\n`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}

function main(args) {
  ensure(
    args.every((arg) => arg === '--check'),
    'usage: build-crew.mjs [--check]',
  );
  const files = buildFiles();
  if (args.includes('--check')) check(files);
  else write(files);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof ShapesError)) throw error;
  process.stderr.write(`crew art: ${error.message}\n`);
  process.exitCode = 1;
}
