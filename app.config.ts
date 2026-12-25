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

const config: ExpoConfig = {
  name: 'Daily Backlog',
  slug: 'daily-backlog',
  version: '0.1.0',
  scheme: 'dailybacklog',
  platforms: ['android'],
  android: {
    package: 'app.dailybacklog',
    versionCode: 2,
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
  ],
};

export default config;
