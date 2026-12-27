/**
 * @jest-environment node
 */
// scripts/contrast.html: its arithmetic, its colours and its promise to send and keep nothing.
import { describe, expect, it } from '@jest/globals';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

import { colors } from '../../src/ui/theme/tokens';

interface Page {
  COLOURS: { page: string; card: string; text: string; accent: string; seeThrough: number };
  AA: number;
  lowestContrast: (rgba: number[], text: string, cardAlpha: number) => number | null;
  stateOfFile: (name: string) => string | null;
  shown: (ratio: number | null) => string;
}

const html = readFileSync(resolve(__dirname, '../../scripts/contrast.html'), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const inline = (tag: string) => html.split(`<${tag}>`)[1]?.split(`</${tag}>`)[0] ?? '';
const page = runInNewContext(
  `${inline('script')};({ COLOURS, AA, lowestContrast, stateOfFile, shown })`,
) as Page;

// WCAG 2 contrast, written out again here so that the expected values are worked out apart.
const linear = (v: number) =>
  v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
const light = (r: number, g = r, b = r) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const whiteOn = (grey: number) => 1.05 / (light(grey) + 0.05);

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const HALF_WHITE = [255, 255, 255, 128];
const CLEAR = [255, 255, 255, 0];
const onSeeThrough = (pixels: number[]) => page.lowestContrast(pixels, colors.text, 0.65);

describe('contrast page arithmetic', () => {
  it('lowestContrast of a plain white picture is the hand-worked value', () => {
    // 65% of card #1F (31) over white: 0.65 * 31 + 0.35 * 255 = 109.4
    expect(onSeeThrough(WHITE)).toBeCloseTo(whiteOn(109.4), 6);
    expect(page.shown(onSeeThrough(WHITE))).toBe('5.14 : 1 pass');
  });

  it('lowestContrast of a plain black picture is the hand-worked value', () => {
    // 0.65 * 31 + 0.35 * 0 = 20.15
    expect(onSeeThrough(BLACK)).toBeCloseTo(whiteOn(20.15), 6);
    expect(page.shown(onSeeThrough(BLACK))).toBe('18.39 : 1 pass');
  });

  it('lowestContrast of a half see-through picture blends it with the page colour first', () => {
    const under = (255 * 128 + 10 * 127) / 255;
    expect(onSeeThrough(HALF_WHITE)).toBeCloseTo(whiteOn(0.65 * 31 + 0.35 * under), 6);
  });

  it('lowestContrast takes the worst point and leaves out empty ones', () => {
    expect(onSeeThrough([...BLACK, ...CLEAR, ...WHITE, ...BLACK])).toBe(onSeeThrough(WHITE));
    expect(onSeeThrough([...CLEAR, ...BLACK])).toBe(onSeeThrough(BLACK));
  });
});

describe('contrast page edge cases', () => {
  it('lowestContrast of a picture with nothing visible is null', () => {
    expect(onSeeThrough(CLEAR)).toBeNull();
  });

  it('lowestContrast on a solid patch does not depend on the picture', () => {
    const patch = (pixels: number[]) => page.lowestContrast(pixels, colors.accent, 1);
    const orange = (light(217, 119, 87) + 0.05) / (light(31) + 0.05);
    expect(patch(WHITE)).toBeCloseTo(orange, 6);
    expect(patch(BLACK)).toBe(patch(WHITE));
  });

  it('shown rounds down, so that a fail never reads as 4.50', () => {
    expect(page.AA).toBe(4.5);
    expect(page.shown(4.4999)).toBe('4.49 : 1 fail');
    expect(page.shown(4.5)).toBe('4.50 : 1 pass');
    expect(page.shown(null)).toBe('nothing visible');
  });
});

describe('contrast page input and safety', () => {
  it('stateOfFile knows only the state names, with or without a layer', () => {
    expect(page.stateOfFile('all_done.svg')).toBe('all_done');
    expect(page.stateOfFile('given_up-front.svg')).toBe('given_up');
    expect(page.stateOfFile('holiday.svg')).toBeNull();
    expect(page.stateOfFile('started.png')).toBeNull();
  });

  it('colours and see-through value are those of tokens.ts', () => {
    const see = colors.cardSeeThrough.match(/[\d.]+/g)?.map(Number) ?? [];
    expect({ ...page.COLOURS }).toEqual({
      page: colors.page,
      card: colors.card,
      text: colors.text,
      accent: colors.accent,
      seeThrough: see[3],
    });
    const card = [1, 3, 5].map((at) => parseInt(colors.card.slice(at, at + 2), 16));
    expect(see.slice(0, 3)).toEqual(card);
  });
});

describe('contrast page safety', () => {
  it('policy allows only the inline code and data pictures', () => {
    const hash = (tag: string) =>
      `'sha256-${createHash('sha256').update(inline(tag)).digest('base64')}'`;
    const policy = html.match(/Content-Security-Policy"\s+content="([^"]*)"/)?.[1];
    expect(policy?.split(/;\s*/)).toEqual([
      "default-src 'none'",
      `script-src ${hash('script')}`,
      `style-src ${hash('style')}`,
      'img-src data:',
      "base-uri 'none'",
      "form-action 'none'",
    ]);
  });

  it('source has no way to send, store, log or write file text as markup', () => {
    expect(html).not.toMatch(
      /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/|localStorage|sessionStorage|indexedDB|cookie|console\.|innerHTML|download/i,
    );
  });
});
