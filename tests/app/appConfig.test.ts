/** The Expo config, with and without the launcher icon files of T-86. No file is made. */
import { beforeEach, expect, it, jest } from '@jest/globals';

const mockPresent: string[] = [];

jest.mock('node:fs', () => ({
  existsSync: (path: string) =>
    mockPresent.some((name) => path.replaceAll('\\', '/').endsWith(`/assets/icon/${name}`)),
}));

function appConfig() {
  jest.resetModules();
  return jest.requireActual<typeof import('../../app.config')>('../../app.config').default;
}

const androidConfig = () => appConfig().android;

beforeEach(() => {
  mockPresent.length = 0;
});

it('without icon files sets no icon, and versionCode is raised', () => {
  const android = androidConfig();

  expect(android).not.toHaveProperty('adaptiveIcon');
  expect(android?.versionCode).toBe(3);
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

/** The config as resolved with that value of the variable the speed test build sets. */
function resolvedWith(value: string | undefined) {
  if (value === undefined) delete process.env.BACKLOG_SPEED_TEST;
  else process.env.BACKLOG_SPEED_TEST = value;
  const config = appConfig();
  delete process.env.BACKLOG_SPEED_TEST;
  return config;
}

it('a normal build has the real name, link scheme and id', () => {
  const normal = resolvedWith(undefined);

  expect(normal.name).toBe('Daily Backlog');
  expect(normal.scheme).toBe('dailybacklog');
  expect(normal.android?.package).toBe('app.dailybacklog');
  expect(JSON.stringify(resolvedWith(''))).toBe(JSON.stringify(normal));
  expect(JSON.stringify(resolvedWith('0'))).toBe(JSON.stringify(normal));
});

it('the speed test differs in name, link scheme and id, and in nothing else', () => {
  const normal = resolvedWith(undefined);
  const speed = resolvedWith('1');

  expect(speed.name).toBe('Backlog speed test');
  expect(speed.scheme).toBe('dailybacklog-speedtest');
  expect(speed.android?.package).toBe('app.dailybacklog.speedtest');
  const undone = {
    ...speed,
    name: normal.name,
    scheme: normal.scheme,
    android: { ...speed.android, package: normal.android?.package },
  };
  expect(JSON.stringify(undone)).toBe(JSON.stringify(normal));
});
