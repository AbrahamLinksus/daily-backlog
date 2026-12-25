// The rules for assets/crew/crew.json (the format is described in scripts/build-crew.mjs).
import { ensure, isStroked, ShapesError } from './crew-error.mjs';
import { hasArea, paintedBox, readPath } from './crew-geometry.mjs';

export const STATES = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];
export const GEOMETRY = {
  path: ['d'],
  circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'],
};
const STROKE_FIELDS = ['stroke-width', 'stroke-linecap', 'stroke-linejoin'];
export const PAINT = ['fill', 'stroke', ...STROKE_FIELDS];
const LAYERS = ['back', 'white', 'pupil', 'front'];
const EYE_COLOURS = { white: '#fff', pupil: '#15131c' };
const COLOUR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Flat caps and sharp joins would reach past half the stroke width, so only round is taken. */
function checkStroke(shape, where) {
  if (!isStroked(shape)) {
    const stray = STROKE_FIELDS.filter((field) => shape[field] !== undefined);
    ensure(stray.length === 0, `${where}: ${stray.join(', ')} without a "stroke"`);
    return;
  }
  ensure(COLOUR.test(shape.stroke), `${where}: "stroke" must be none, #RGB or #RRGGBB`);
  const width = shape['stroke-width'];
  ensure(Number.isFinite(width) && width > 0, `${where}: bad "stroke-width"`);
  const subpaths = shape.subpaths ?? [];
  const needed = {
    'stroke-linejoin': subpaths.some((path) => path.closed || path.segments.length > 1),
    'stroke-linecap': subpaths.some((path) => !path.closed),
  };
  for (const [field, isNeeded] of Object.entries(needed)) {
    const isRound = shape[field] === 'round' || (!isNeeded && shape[field] === undefined);
    ensure(isRound, `${where}: "${field}" must be round`);
  }
}

function checkGeometry(shape, where) {
  for (const field of GEOMETRY[shape.type]) {
    const value = shape[field];
    const isRadius = field.startsWith('r');
    const isValid =
      field === 'd'
        ? typeof value === 'string'
        : Number.isFinite(value) && (!isRadius || value > 0);
    ensure(isValid, `${where}: bad "${field}"`);
  }
}

function checkFillOnly(shape, where) {
  ensure(shape.fill !== 'none', `${where}: has no fill and no stroke`);
  ensure(
    (shape.subpaths ?? []).every(hasArea),
    `${where}: a filled line without area paints nothing`,
  );
}

/** The two eye colours mark the eyes: LLD section 8.6. */
function checkEyeColour(shape, where) {
  if (shape.type !== 'circle' || isStroked(shape)) return;
  const fill = shape.fill.toLowerCase().replace('#ffffff', '#fff');
  for (const [layer, colour] of Object.entries(EYE_COLOURS)) {
    ensure(
      (shape.layer === layer) === (fill === colour),
      `${where}: a circle is "${layer}" exactly when it is filled ${colour}`,
    );
  }
}

function parseShape(shape, where) {
  ensure(isObject(shape), `${where}: a shape must be an object`);
  ensure(
    Object.hasOwn(GEOMETRY, shape.type),
    `${where}: type "${shape.type}" cannot be converted (use path, circle or ellipse)`,
  );
  const fields = ['layer', 'type', ...PAINT, ...GEOMETRY[shape.type]];
  const unknown = Object.keys(shape).filter((key) => !fields.includes(key));
  ensure(unknown.length === 0, `${where}: unknown field ${unknown.join(', ')}`);
  ensure(LAYERS.includes(shape.layer), `${where}: "layer" must be ${LAYERS.join(', ')}`);
  checkGeometry(shape, where);
  ensure(
    shape.fill === 'none' || COLOUR.test(shape.fill),
    `${where}: "fill" must be none, #RGB or #RRGGBB`,
  );
  const parsed = shape.type === 'path' ? { ...shape, subpaths: readPath(shape.d, where) } : shape;
  checkStroke(parsed, where);
  if (!isStroked(shape)) checkFillOnly(parsed, where);
  return parsed;
}

export const isEye = (shape) => shape.layer === 'white' || shape.layer === 'pupil';

const overlaps = (one, other) => {
  const [a, b] = [paintedBox(one), paintedBox(other)];
  return [0, 1].every((axis) => a[axis][0] < b[axis][1] && b[axis][0] < a[axis][1]);
};

/** Today draws back, eyes, front, so that order must give the same picture as the list. */
function checkOrder(shapes, state) {
  const firstEye = shapes.findIndex(isEye);
  shapes.forEach((shape, index) => {
    const where = `${state} shape ${index + 1}`;
    ensure(
      firstEye < 0 || index < firstEye || shape.layer !== 'back',
      `${where}: a back shape cannot come after the eyes`,
    );
    const laterEyes = shapes.slice(index + 1).filter(isEye);
    ensure(
      shape.layer !== 'front' || !laterEyes.some((eye) => overlaps(shape, eye)),
      `${where}: a front shape cannot overlap an eye that comes after it`,
    );
  });
}

function parseDrawing(list, state) {
  ensure(Array.isArray(list) && list.length > 0, `${state}: needs a list of shapes`);
  const shapes = list.map((shape, index) => {
    const where = `${state} shape ${index + 1}`;
    const parsed = parseShape(shape, where);
    ensure(
      !isEye(shape) || (shape.type === 'circle' && !isStroked(shape)),
      `${where}: a ${shape.layer} must be a circle without a stroke`,
    );
    checkEyeColour(shape, where);
    return parsed;
  });
  checkOrder(shapes, state);
  return shapes;
}

/** The checked drawings by state, in the order of STATES. */
export function parseShapes(text, file) {
  let drawings;
  try {
    drawings = JSON.parse(text);
  } catch (error) {
    throw new ShapesError(`${file} is not valid JSON: ${error.message}`, { cause: error });
  }
  ensure(isObject(drawings), `${file} must hold one list of shapes per state`);
  const unknown = Object.keys(drawings).filter((key) => !STATES.includes(key));
  ensure(unknown.length === 0, `unknown state ${unknown.join(', ')}`);
  return new Map(STATES.map((state) => [state, parseDrawing(drawings[state], state)]));
}
