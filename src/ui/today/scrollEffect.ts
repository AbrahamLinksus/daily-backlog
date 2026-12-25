/**
 * The formulas of LLD §9.6 as pure functions, in dp. Those that run per frame are worklets, and a
 * worklet must be declared above the ones that call it.
 */
import { leanShift } from '../crew/motion';

const SMALL_HEADER = 68;
export const CARD_BORDER = 1;
export const CARD_BOTTOM_GAP = 16;
export const HERO_TOP = 16;
const HERO_SIDE = 60;
const TAPPABLE_FROM = 0.1;
/** The end size is worked out from at least this much height, so a very low window keeps it visible. */
const MIN_ROOM = 100;

export interface Measures {
  /** Panel width and scroll area height (screen minus tab bar; on wide windows the panel). */
  P: number;
  V: number;
  /** Height of the header block. */
  helloH: number;
  /** Status bar height, 0 inside a wide panel. */
  safeTop: number;
  windowHeight: number;
  wide: boolean;
}

/** The character's trimmed picture, in its own units. */
export interface PictureSize {
  nw: number;
  nh: number;
}

/** What stays the same between two frames. */
export interface Scene {
  P: number;
  floor: number;
  helloH: number;
  /** Scroll distance of the whole slide. */
  travel: number;
  heroCx: number;
  heroBottom: number;
  /** The character fitted into the hero box. */
  w: number;
  h: number;
  /** End scale. */
  s: number;
  cardLeft: number;
}

function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

function mix(from: number, to: number, k: number): number {
  'worklet';
  return from + (to - from) * k;
}

export const barHeight = (safeTop: number): number => SMALL_HEADER + safeTop;

export function heroBox(P: number, windowHeight: number) {
  return { width: P - 2 * HERO_SIDE, height: clamp(0.3 * windowHeight, 130, 250) };
}

export function sideGap(P: number, wide: boolean): number {
  if (wide) return 0.09 * P;
  return Math.max(clamp(0.22 * P - 82, 20, 90), 0.5 * P - 300);
}

/** Tall enough for the slide to finish, even with one task. */
export const cardMinHeight = (V: number, safeTop: number): number =>
  Math.max(0, V - barHeight(safeTop) - CARD_BOTTOM_GAP);

export function fit(box: { width: number; height: number }, { nw, nh }: PictureSize) {
  const z = Math.min(box.width / nw, box.height / nh);
  return { w: nw * z, h: nh * z };
}

export function endScale(P: number, size: { w: number; h: number }, room: number): number {
  const high = 0.54 * Math.max(room, MIN_ROOM);
  return Math.min((0.54 * P) / size.w, 300 / size.w, high / size.h, 360 / size.h);
}

export function buildScene(m: Measures, picture: PictureSize): Scene {
  const bar = barHeight(m.safeTop);
  const hero = heroBox(m.P, m.windowHeight);
  const { w, h } = fit(hero, picture);
  return {
    P: m.P,
    floor: m.V,
    helloH: m.helloH,
    travel: m.helloH - bar,
    heroCx: m.P / 2,
    heroBottom: m.safeTop + HERO_TOP + hero.height,
    w,
    h,
    s: endScale(m.P, { w, h }, m.V - bar),
    cardLeft: sideGap(m.P, m.wide),
  };
}

export function progress(y: number, travel: number): number {
  'worklet';
  return travel > 0 ? clamp(y / travel, 0, 1) : 0;
}

/**
 * How far the header block is moved to stay in place. One taller than the scroll area first scrolls
 * by what does not fit, so that its bottom can be reached.
 */
export function headerShift(y: number, helloH: number, V: number): number {
  'worklet';
  return Math.max(0, y - Math.max(0, helloH - V));
}

export function bigOpacity(k: number): number {
  'worklet';
  return Math.max(0, 1 - 2.2 * k);
}

export function smallOpacity(k: number): number {
  'worklet';
  return clamp(2.2 * k - 1.2, 0, 1);
}

export function tappable(k: number): boolean {
  'worklet';
  return bigOpacity(k) >= TAPPABLE_FROM;
}

/** Where the character is: scale, centre and feet, in panel coordinates. */
export function place(scene: Scene, k: number) {
  'worklet';
  const q = mix(1, scene.s, k);
  const cx = mix(scene.heroCx, scene.P - (scene.w * scene.s) / 2, k);
  const feet = mix(scene.heroBottom, scene.floor, k);
  return { q, cx, feet, cy: feet - (scene.h * q) / 2 };
}

/** For a `w` by `h` view at the panel's top left, scaled about its own centre. */
export function characterStyle(scene: Scene, y: number, reduced: boolean, lean = 0) {
  'worklet';
  const k = reduced ? 0 : progress(y, scene.travel);
  const at = place(scene, k);
  const shift = leanShift(lean, k, scene, at.q);
  return {
    transform: [
      { translateX: at.cx - scene.w / 2 - shift.left },
      { translateY: at.cy - scene.h / 2 - shift.up },
      { scale: at.q },
    ],
  };
}

/** The oval's radii before scaling by `q`. */
export const ovalRadii = (scene: Scene) => ({ rx: 0.74 * scene.w, ry: 0.72 * scene.h });

/** Large enough that the edge of the gradient view never shows. */
export function glowSize(scene: Scene, window: { width: number; height: number }) {
  const times = 3 / Math.min(1, scene.s);
  return { width: window.width * times, height: window.height * times };
}

/** Keeps the gradient view's centre on the character, converted to the card's own space. */
export function glowStyle(scene: Scene, y: number, size: { width: number; height: number }) {
  'worklet';
  const at = place(scene, progress(y, scene.travel));
  const cardTop = scene.helloH - y;
  return {
    transform: [
      { translateX: at.cx - scene.cardLeft - CARD_BORDER - size.width / 2 },
      { translateY: at.cy - cardTop - CARD_BORDER - size.height / 2 },
      { scale: at.q },
    ],
  };
}

/**
 * The solid card colour above the gradient: with it the oval's alpha goes from 1 to the
 * `cardSeeThrough` token's as `k` goes from 0 to 1.
 */
export function solidOpacity(k: number, reduced: boolean): number {
  'worklet';
  return reduced ? 1 : 1 - k;
}
