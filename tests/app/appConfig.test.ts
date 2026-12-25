/** The Expo config, with and without the launcher icon files of T-86. No file is made. */
import { beforeEach, expect, it, jest } from '@jest/globals';

const mockPresent: string[] = [];

jest.mock('node:fs', () => ({
  existsSync: (path: string) =>
    mockPresent.some((name) => path.replaceAll('\\', '/').endsWith(`/assets/icon/${name}`)),
}));

function androidConfig() {
  jest.resetModules();
  return jest.requireActual<typeof import('../../app.config')>('../../app.config').default.android;
}

beforeEach(() => {
  mockPresent.length = 0;
});

it('without icon files sets no icon, and versionCode is raised', () => {
  const android = androidConfig();

  expect(android).not.toHaveProperty('adaptiveIcon');
  expect(android?.versionCode).toBe(2);
});

it('with all three icon files uses them', () => {
  mockPresent.push('foreground.png', 'background.png', 'monochrome.png');

  expect(androidConfig()?.adaptiveIcon).toEqual({
    foregroundImage: './assets/icon/foreground.png',
    backgroundImage: './assets/icon/background.png',
    monochromeImage: './assets/icon/monochrome.png',
  });
});

it('with only a foreground uses it alone', () => {
  mockPresent.push('foreground.png');

  expect(androidConfig()?.adaptiveIcon).toEqual({
    foregroundImage: './assets/icon/foreground.png',
  });
});

it('without a foreground sets no icon', () => {
  mockPresent.push('background.png', 'monochrome.png');

  expect(androidConfig()).not.toHaveProperty('adaptiveIcon');
});
