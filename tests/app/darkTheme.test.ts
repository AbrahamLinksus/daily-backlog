/** The config plugin that keeps the app dark, on the styles of Expo's template. */
import { expect, it, jest } from '@jest/globals';

const { darken } = jest.requireActual<{
  darken: (resources: Resources) => Resources;
}>('../../plugins/withDarkTheme');

interface Resources {
  style?: { $: { name: string; parent: string }; item?: { $: { name: string }; _: string }[] }[];
}

const template = (): Resources => ({
  style: [
    {
      $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' },
      item: [{ $: { name: 'colorPrimary' }, _: '@color/colorPrimary' }],
    },
    { $: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' } },
  ],
});

it('makes the app theme dark whatever the phone says, and keeps its other items', () => {
  const [app, splash] = darken(template()).style ?? [];

  expect(app?.$.parent).toBe('Theme.AppCompat.NoActionBar');
  expect(app?.item?.map((item) => [item.$.name, item._])).toEqual([
    ['colorPrimary', '@color/colorPrimary'],
    ['android:enforceNavigationBarContrast', 'false'],
  ]);
  expect(splash?.$.parent).toBe('AppTheme');
});

it('run twice gives the same styles', () => {
  expect(darken(darken(template()))).toEqual(darken(template()));
});

it('stops the build when there is no app theme', () => {
  expect(() => darken({})).toThrow('no AppTheme');
});

it('stops the build when the template has another parent', () => {
  const changed = template();
  const [app] = changed.style ?? [];
  if (app) app.$.parent = 'Theme.Material3.DayNight';

  expect(() => darken(changed)).toThrow('new parent, Theme.Material3.DayNight');
});
