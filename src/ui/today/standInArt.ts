/**
 * The trial screen's stand-in: plain ovals and rectangles in the layers of The Crew (LLD §8.6):
 * back, white, pupil, front. Each touches all four edges of its view box, like a trimmed picture.
 */
export type ShapeName = 'wide' | 'square' | 'tall';

export interface Shape {
  x: number;
  y: number;
  w: number;
  h: number;
  oval?: boolean;
}

export interface Art {
  nw: number;
  nh: number;
  back: Shape[];
  white: Shape[];
  pupil: Shape[];
  front: Shape[];
}

const oval = (x: number, y: number, w: number, h: number): Shape => ({ x, y, w, h, oval: true });
const rect = (x: number, y: number, w: number, h: number): Shape => ({ x, y, w, h });

export const STAND_INS: Record<ShapeName, Art> = {
  wide: {
    nw: 200,
    nh: 160,
    back: [oval(30, 0, 36, 76), oval(134, 0, 36, 76), oval(0, 44, 200, 116)],
    white: [oval(54, 70, 34, 34), oval(112, 70, 34, 34)],
    pupil: [oval(63, 80, 16, 16), oval(121, 80, 16, 16)],
    front: [rect(76, 122, 48, 8)],
  },
  square: {
    nw: 160,
    nh: 160,
    back: [rect(12, 0, 36, 70), rect(112, 0, 36, 70), oval(0, 30, 160, 130)],
    white: [oval(38, 68, 34, 34), oval(88, 68, 34, 34)],
    pupil: [oval(47, 78, 16, 16), oval(97, 78, 16, 16)],
    front: [rect(56, 122, 48, 8)],
  },
  tall: {
    nw: 120,
    nh: 200,
    back: [rect(18, 0, 22, 70), rect(80, 0, 22, 70), oval(0, 44, 120, 156)],
    white: [oval(24, 84, 32, 32), oval(64, 84, 32, 32)],
    pupil: [oval(32, 94, 14, 14), oval(72, 94, 14, 14)],
    front: [rect(38, 142, 44, 8)],
  },
};
