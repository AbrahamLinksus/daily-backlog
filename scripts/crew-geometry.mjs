// Path reading and the crop box for scripts/build-crew.mjs (LLD section 8.6).
import { ensure, isStroked } from './crew-error.mjs';

const PATH_TOKEN = /\s*(,?)\s*(?:([a-z])|([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?))\s*/iy;
const ARG_COUNTS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };

/** Splits path data into command letters and numbers. */
function tokenize(d, where) {
  const tokens = [];
  PATH_TOKEN.lastIndex = 0;
  while (PATH_TOKEN.lastIndex < d.length) {
    const match = PATH_TOKEN.exec(d);
    ensure(match, `${where}: cannot read the path data`);
    const [, comma, command, number] = match;
    // As in SVG, a comma may only stand between two numbers.
    ensure(
      !comma || (number !== undefined && typeof tokens.at(-1) === 'number'),
      `${where}: a comma in the path data is out of place`,
    );
    tokens.push(command ?? Number(number));
  }
  return tokens;
}

/** Splits path data into [command letter, numbers] pairs, one per repeat of a command. */
function readCommands(d, where) {
  const tokens = tokenize(d, where);
  ensure(/^m$/i.test(tokens[0]), `${where}: a path must start with M`);
  const commands = [];
  let letter;
  for (let i = 0; i < tokens.length;) {
    if (typeof tokens[i] === 'string') letter = tokens[i++];
    const count = ARG_COUNTS[letter.toUpperCase()];
    ensure(count !== undefined, `${where}: path command ${letter} is not supported`);
    const args = tokens.slice(i, i + count);
    ensure(
      args.length === count && args.every(Number.isFinite),
      `${where}: path command ${letter} needs ${count} numbers`,
    );
    commands.push([letter, args]);
    i += count;
    ensure(count > 0 || typeof tokens[i] !== 'number', `${where}: numbers after Z`);
    // More pairs after a move are lines.
    if (letter === 'M') letter = 'L';
    if (letter === 'm') letter = 'l';
  }
  return commands;
}

/** The command's points in absolute terms. H and V get the missing coordinate. */
function absolutePoints(letter, args, [x, y]) {
  const relative = letter === letter.toLowerCase();
  const [dx, dy] = relative ? [x, y] : [0, 0];
  if (letter.toUpperCase() === 'H') return [[args[0] + dx, y]];
  if (letter.toUpperCase() === 'V') return [[x, args[0] + dy]];
  const points = [];
  for (let i = 0; i < args.length; i += 2) points.push([args[i] + dx, args[i + 1] + dy]);
  return points;
}

const towards = (from, to, part) => from.map((value, axis) => value + (to[axis] - value) * part);

/** A segment as [start, end] or as a cubic curve; S, Q and T are turned into cubics. */
function toSegment(name, points, pen) {
  const mirrored = (control) => (control ? towards(control, pen.at, 2) : pen.at);
  if (name === 'Q' || name === 'T') {
    const control = name === 'Q' ? points[0] : mirrored(pen.quad);
    const end = points.at(-1);
    const curve = [pen.at, towards(pen.at, control, 2 / 3), towards(end, control, 2 / 3), end];
    return { curve, quad: control };
  }
  if (name === 'C' || name === 'S') {
    const full = name === 'C' ? points : [mirrored(pen.cubic), ...points];
    return { curve: [pen.at, ...full], cubic: full[1] };
  }
  return { curve: [pen.at, points[0]] };
}

/** The drawn subpaths of the path data. A move on its own draws nothing and is left out. */
export function readPath(d, where) {
  const subpaths = [];
  let pen = { at: [0, 0] };
  let start = pen.at;
  let open = null;
  for (const [letter, args] of readCommands(d, where)) {
    const name = letter.toUpperCase();
    const points = absolutePoints(letter, args, pen.at);
    if (name === 'M') {
      [start] = points;
      pen = { at: start };
      open = null;
      continue;
    }
    if (!open) subpaths.push((open = { segments: [], closed: false }));
    if (name === 'Z') {
      open.segments.push([pen.at, start]);
      open.closed = true;
      pen = { at: start };
      open = null;
      continue;
    }
    const { curve, quad, cubic } = toSegment(name, points, pen);
    open.segments.push(curve);
    pen = { at: curve.at(-1), quad, cubic };
  }
  ensure(subpaths.length > 0, `${where}: the path draws nothing`);
  return subpaths;
}

/** Where a cubic curve turns around on one axis, as fractions of its length. */
function turningPoints([p0, p1, p2, p3]) {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  if (Math.abs(a) < 1e-9) return Math.abs(b) < 1e-9 ? [] : [-c / b];
  const root = Math.sqrt(Math.max(0, b * b - 4 * a * c));
  return [(-b + root) / (2 * a), (-b - root) / (2 * a)];
}

/** Every value on one axis that can be the lowest or highest of the segment. */
function axisValues(segment, axis) {
  const values = segment.map((point) => point[axis]);
  if (values.length === 2) return values;
  const [p0, p1, p2, p3] = values;
  const inside = turningPoints(values).filter((t) => t > 0 && t < 1);
  const at = (t) => {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  };
  return [p0, p3, ...inside.map(at)];
}

/** [lowest, highest] on each axis of the shape itself, without its stroke. */
function outline(shape) {
  if (shape.type !== 'path') {
    const { cx, cy, r, rx = r, ry = r } = shape;
    return [
      [cx - rx, cx + rx],
      [cy - ry, cy + ry],
    ];
  }
  const segments = shape.subpaths.flatMap((subpath) => subpath.segments);
  return [0, 1].map((axis) => {
    const values = segments.flatMap((segment) => axisValues(segment, axis));
    return [Math.min(...values), Math.max(...values)];
  });
}

/** False when all points are on one line, so that filling them paints nothing. */
export function hasArea(subpath) {
  const points = subpath.segments.flat();
  const [[x, y]] = points;
  const [farX, farY] = points.find((point) => point[0] !== x || point[1] !== y) ?? [x, y];
  return points.some(([px, py]) => Math.abs((farX - x) * (py - y) - (farY - y) * (px - x)) > 1e-9);
}

/** [lowest, highest] on each axis. Round caps and joins reach exactly half the stroke width. */
export function paintedBox(shape) {
  const reach = isStroked(shape) ? shape['stroke-width'] / 2 : 0;
  return outline(shape).map(([low, high]) => [low - reach, high + reach]);
}

/** The view box around all shapes. */
export function cropBox(shapes) {
  const boxes = shapes.map(paintedBox);
  // Rounded outwards to 3 decimals; the small allowance absorbs floating point noise.
  const [[x, width], [y, height]] = [0, 1].map((axis) => {
    const low = Math.floor(Math.min(...boxes.map((box) => box[axis][0])) * 1000 + 1e-6) / 1000;
    const high = Math.ceil(Math.max(...boxes.map((box) => box[axis][1])) * 1000 - 1e-6) / 1000;
    return [low, high - low];
  });
  return { x, y, width, height };
}
