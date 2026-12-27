/** DESIGN.md's colours, type sizes and radii (LLD §9.7). No literal colours elsewhere. */
import { fonts } from './fonts';

export const colors = {
  page: '#0A0A0A',
  bg: '#141414',
  card: '#1F1F1F',
  /** Plain divider lines. */
  line: '#333333',
  /** Outlines of buttons, day choices and other controls, and a switched-off switch. */
  control: '#757575',
  edge: '#3A3A3A',
  text: '#FFFFFF',
  muted: '#ADADAD',
  accent: '#D97757',
  danger: '#FF6B6B',
  /** `card` at 65%: the middle of the see-through oval. Text over it is `text`, never `muted`. */
  cardSeeThrough: 'rgba(31,31,31,0.65)',
  rowShadow: 'rgba(0,0,0,0.7)',
  toast: '#2A2A2A',
  /** The round knob of a switch. */
  knob: '#FFFFFF',
} as const;

export const type = {
  title: { fontSize: 26, lineHeight: 30, ...fonts.heading },
  miniTitle: { fontSize: 19, lineHeight: 24, ...fonts.heading },
  body: { fontSize: 16, lineHeight: 23, ...fonts.semibold },
  count: { fontSize: 15, lineHeight: 23, ...fonts.semibold },
  small: { fontSize: 13, lineHeight: 18, ...fonts.semibold },
  button: { fontSize: 16, lineHeight: 22, ...fonts.bold },
  pun: { fontSize: 14, lineHeight: 19, ...fonts.bold },
  /** The plain action under a pun. */
  action: { fontSize: 12, lineHeight: 16, ...fonts.semibold },
  day: { fontSize: 16, lineHeight: 20, ...fonts.semibold },
  message: { fontSize: 16, lineHeight: 23, ...fonts.medium },
} as const;

export const radii = { button: 14, pill: 12, row: 10, toast: 18, card: 26, panel: 28 } as const;

/** No control takes touches on less than this in either direction: Android's own size. */
export const TOUCH_TARGET = 48;

/**
 * The touch area reaches this much above and below what is drawn, and the same is given back as a
 * margin, so that a control 44 high, as SPEC §9 asks at least, looks and sits as before.
 */
export const TOUCH_SLACK = 2;

/** From this text size, buttons side by side and four day columns are too narrow. */
export const LARGE_TEXT = 1.5;

export const shadows = {
  card: '0px 12px 32px rgba(0,0,0,0.55)',
  /** For a card drawn in slices: pulled in and down, so it never falls on the slice above. */
  cardEnd: '0px 28px 32px -16px rgba(0,0,0,0.55)',
} as const;

/** Under the words of a row the character may stand behind. */
export const rowTextShadow = {
  textShadowColor: colors.rowShadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
} as const;
