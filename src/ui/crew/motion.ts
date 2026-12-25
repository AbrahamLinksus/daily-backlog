/**
 * The Crew's own movements (LLD §9.6, "The Crew only") as pure worklets. A worklet must be declared
 * above the ones that call it.
 */
export const MAX_LEAN = 7;
const LEAN_PER_DP = 0.35;
const FRAME_MS = 16.7;
/** Events closer together than this would make a short jump look fast. */
const MIN_EVENT_MS = 8;
/** This long after the last scroll, scrolling has stopped. */
export const IDLE_MS = 140;
export const BLINK_MS = 130;
export const EASE_MS = 120;
export const BLINK_SCALE = 0.08;
/** The smaller, the closer the pupils stay to the list while it moves. */
const FOLLOW_MS = 40;
/** How far the pupils move toward the tasks, in drawing units. */
const LOOK = { x: -5, y: -4 };

/** Degrees, positive to the right, from the dp scrolled since the event `ms` ago. */
export function leanFor(dy: number, ms: number): number {
  'worklet';
  // After a pause the time says nothing about the speed, so it counts as one frame.
  const time = ms > IDLE_MS ? FRAME_MS : Math.max(ms, MIN_EVENT_MS);
  const degrees = (LEAN_PER_DP * dy * FRAME_MS) / time;
  return Math.min(Math.max(degrees, -MAX_LEAN), MAX_LEAN);
}

/**
 * Where the pupils get to at once, `ms` after the last event, on the way `from` one look `to` the
 * next. An animation restarted at every event would hardly move before the next one stops it.
 */
export function followed(from: number, to: number, ms: number): number {
  'worklet';
  return from + (to - from) * (1 - Math.exp(-Math.min(ms, EASE_MS) / FOLLOW_MS));
}

interface Circle {
  cx: number;
  cy: number;
  r: number;
}

/**
 * A pupil's full way toward the tasks in drawing units (D-47): as far as `LOOK`, or shorter in the
 * same direction, so that it stays inside its white.
 */
export function pupilTravel(pupil: Circle, white: Circle): { x: number; y: number } {
  const room = white.r - pupil.r;
  const [dx, dy] = [pupil.cx - white.cx, pupil.cy - white.cy];
  const length = LOOK.x * LOOK.x + LOOK.y * LOOK.y;
  const along = dx * LOOK.x + dy * LOOK.y;
  // The larger root of |d + part * LOOK| = room.
  const root = Math.sqrt(Math.max(0, along * along - length * (dx * dx + dy * dy - room * room)));
  const part = Math.min(Math.max((root - along) / length, 0), 1);
  return { x: LOOK.x * part, y: LOOK.y * part };
}

/**
 * How far left and up a `w` by `h` character, scaled by `q`, moves while it leans around its feet,
 * so that no part leaves the screen. `k` is the progress of the slide.
 */
export function leanShift(lean: number, k: number, size: { w: number; h: number }, q: number) {
  'worklet';
  const sin = Math.sin((Math.abs(lean) * Math.PI) / 180);
  return { left: lean > 0 ? k * size.h * q * sin : 0, up: k * ((size.w * q) / 2) * sin };
}

/**
 * An eye's transform: it moves `look` (0 to 1) of its `travel`, which is nothing for a white, and
 * `closed` (0 to 1) blinks.
 */
export function eyeTransform(
  travel: { x: number; y: number },
  look: number,
  closed: number,
  unit: number,
) {
  'worklet';
  return [
    { translateX: travel.x * look * unit },
    { translateY: travel.y * look * unit },
    { scaleY: 1 - closed * (1 - BLINK_SCALE) },
  ];
}
