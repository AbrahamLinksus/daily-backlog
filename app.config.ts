import type { ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The launcher icon's files (T-86). The build uses Expo's own icon while they are not there. */
const ICON_FILES = {
  foregroundImage: './assets/icon/foreground.png',
  backgroundImage: './assets/icon/background.png',
  monochromeImage: './assets/icon/monochrome.png',
};

/** Android needs a foreground; the other two are used when they are there. */
function launcherIcon(): Pick<NonNullable<ExpoConfig['android']>, 'adaptiveIcon'> {
  const found = Object.entries(ICON_FILES).filter(([, file]) => existsSync(join(__dirname, file)));
  const files = Object.fromEntries(found);
  const { foregroundImage } = files;
  return foregroundImage ? { adaptiveIcon: { ...files, foregroundImage } } : {};
}

/**
 * `build-apk.sh --speed-test` sets BACKLOG_SPEED_TEST for its own commands. It then builds a second
 * app that sits beside the real one, with its own id, name and link scheme (D-52).
 */
const app =
  process.env.BACKLOG_SPEED_TEST === '1'
    ? {
        name: 'Backlog speed test',
        scheme: 'dailybacklog-speedtest',
        id: 'app.dailybacklog.speedtest',
      }
    : { name: 'Daily Backlog', scheme: 'dailybacklog', id: 'app.dailybacklog' };

const config: ExpoConfig = {
  name: app.name,
  slug: 'daily-backlog',
  version: '0.1.0',
  scheme: app.scheme,
  platforms: ['android'],
  android: {
    package: app.id,
    versionCode: 3,
    allowBackup: false,
    ...launcherIcon(),
    blockedPermissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 29,
          buildArchs: ['arm64-v8a'],
          enableMinifyInReleaseBuilds: true,
        },
      },
    ],
    './plugins/withBuildTools',
    './plugins/withReleaseSigning',
    './plugins/withIncludedPacks',
    './plugins/withDarkTheme',
  ],
};

export default config;
