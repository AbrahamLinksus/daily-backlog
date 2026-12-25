/** DESIGN.md's colours, type sizes and radii (LLD §9.7). No literal colours elsewhere. */
export const colors = {
  page: '#0A0A0A',
  bg: '#141414',
  card: '#1F1F1F',
  line: '#333333',
  edge: '#3A3A3A',
  text: '#FFFFFF',
  muted: '#ADADAD',
  accent: '#D97757',
  danger: '#FF6B6B',
  /** `card` at half strength: the middle of the see-through oval. */
  cardSeeThrough: 'rgba(31,31,31,0.5)',
  rowShadow: 'rgba(0,0,0,0.7)',
  /** Neutral grays of the trial screen's stand-in. */
  standInBody: '#8C8C8C',
  standInFront: '#4A4A4A',
} as const;

export const type = {
  title: { fontSize: 26, lineHeight: 30, fontWeight: '800' },
  miniTitle: { fontSize: 19, lineHeight: 24, fontWeight: '800' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  count: { fontSize: 15, lineHeight: 23, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
} as const;

export const radii = { button: 14, card: 26, panel: 28 } as const;

export const shadows = { card: '0px 12px 32px rgba(0,0,0,0.55)' } as const;
