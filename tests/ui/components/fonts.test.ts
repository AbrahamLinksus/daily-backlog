import { describe, expect, it } from '@jest/globals';

import { fonts, fontStyle } from '../../../src/ui/theme/fonts';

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

  it('fonts while the files are missing use the system font', () => {
    expect(Object.values(fonts).every((font) => font.fontFamily === undefined)).toBe(true);
  });
});
