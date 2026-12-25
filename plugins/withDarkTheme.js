// The app is dark whatever the phone's own theme is (docs/DESIGN.md): its theme, Android's dialogs
// and menus, and the bar with the back button.
const { withAndroidStyles } = require('expo/config-plugins');

const APP_THEME = 'AppTheme';
/** Unlike the DayNight theme of the template, this one has no light side. */
const PARENT = 'Theme.AppCompat.NoActionBar';
/** What the template has. Another parent means the template changed, and someone has to look. */
const KNOWN_PARENTS = ['Theme.AppCompat.DayNight.NoActionBar', PARENT];
// With contrast enforced, React Native gives the navigation bar the phone's light or dark look, not
// the app's. Without it the bar is see-through over the app, with light buttons.
const ITEMS = { 'android:enforceNavigationBarContrast': 'false' };

function darken(resources) {
  const theme = (resources.style ?? []).find((style) => style.$.name === APP_THEME);
  if (!theme) throw new Error(`withDarkTheme: the Android project has no ${APP_THEME}`);
  if (!KNOWN_PARENTS.includes(theme.$.parent)) {
    throw new Error(`withDarkTheme: ${APP_THEME} has a new parent, ${theme.$.parent}`);
  }
  theme.$.parent = PARENT;
  const others = (theme.item ?? []).filter((item) => !(item.$.name in ITEMS));
  const ours = Object.entries(ITEMS).map(([name, value]) => ({ $: { name }, _: value }));
  theme.item = [...others, ...ours];
  return resources;
}

module.exports = function withDarkTheme(config) {
  return withAndroidStyles(config, (styles) => {
    darken(styles.modResults.resources);
    return styles;
  });
};
module.exports.darken = darken;
