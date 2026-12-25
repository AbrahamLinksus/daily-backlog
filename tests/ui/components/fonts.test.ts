import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'node:fs';

import { fonts, fontStyle } from '../../../src/ui/theme/fonts';
import { type } from '../../../src/ui/theme/tokens';

const folder = 'modules/backlog-native/android/src/main/assets/fonts';

describe('fontStyle', () => {
  it.each([
    ['heading', 'BricolageGrotesque-ExtraBold', '800'],
    ['medium', 'Figtree-Medium', '500'],
    ['semibold', 'Figtree-SemiBold', '600'],
    ['bold', 'Figtree-Bold', '700'],
  ] as const)('fontStyle %s names the file, or the weight without it', (face, family, weight) => {
    expect(fontStyle(face, true)).toEqual({ fontFamily: family, fontWeight: 'normal' });
    expect(fontStyle(face, false)).toEqual({ fontWeight: weight });
  });

  it('fonts each name a file that the native module carries', () => {
    const files = Object.values(fonts).map((font) => `${folder}/${font.fontFamily}.ttf`);

    expect(files.filter((file) => !existsSync(file))).toEqual([]);
    expect(new Set(files).size).toBe(4);
  });

  it('type styles each use one of the faces', () => {
    const families = Object.values(fonts).map((font) => font.fontFamily);

    for (const style of Object.values(type)) expect(families).toContain(style.fontFamily);
  });
});
