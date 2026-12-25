/** The app's two typefaces, named in this one place (LLD §0.4, §9.7). */
import type { TextStyle } from 'react-native';

/**
 * Set to true once the four .ttf files are in
 * modules/backlog-native/android/src/main/assets/fonts/. Until then text uses the system font.
 */
const FONT_FILES_PRESENT = false;

/** Each family name is its file name without `.ttf`, which is how Android finds it. */
const FACES = {
  heading: { family: 'BricolageGrotesque-ExtraBold', weight: '800' },
  medium: { family: 'Figtree-Medium', weight: '500' },
  semibold: { family: 'Figtree-SemiBold', weight: '600' },
  bold: { family: 'Figtree-Bold', weight: '700' },
} as const;

export type Face = keyof typeof FACES;

export interface FontStyle {
  fontFamily?: string;
  fontWeight: NonNullable<TextStyle['fontWeight']>;
}

/** A file already has its weight, so asking for one again would make Android fake a bolder one. */
export function fontStyle(face: Face, filesPresent: boolean): FontStyle {
  const { family, weight } = FACES[face];
  return filesPresent ? { fontFamily: family, fontWeight: 'normal' } : { fontWeight: weight };
}

export const fonts: Record<Face, FontStyle> = {
  heading: fontStyle('heading', FONT_FILES_PRESENT),
  medium: fontStyle('medium', FONT_FILES_PRESENT),
  semibold: fontStyle('semibold', FONT_FILES_PRESENT),
  bold: fontStyle('bold', FONT_FILES_PRESENT),
};
