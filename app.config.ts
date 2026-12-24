import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Daily Backlog',
  slug: 'daily-backlog',
  version: '0.1.0',
  scheme: 'dailybacklog',
  platforms: ['android'],
  android: {
    package: 'app.dailybacklog',
    versionCode: 1,
    allowBackup: false,
    blockedPermissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    ['expo-build-properties', { android: { minSdkVersion: 29, buildArchs: ['arm64-v8a'] } }],
    './plugins/withBuildTools',
    './plugins/withReleaseSigning',
  ],
};

export default config;
