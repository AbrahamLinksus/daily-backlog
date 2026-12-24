// Library modules that name no build-tools version would get the Android Gradle plugin's default,
// which is not installed. Point them all at the one version React Native pins for the app.
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// daily-backlog build tools';

const BLOCK = `
${MARKER}
subprojects {
    pluginManager.withPlugin('com.android.library') {
        android.buildToolsVersion = rootProject.ext.buildToolsVersion
    }
}
`;

function addBuildTools(contents) {
  return contents.includes(MARKER) ? contents : contents + BLOCK;
}

module.exports = function withBuildTools(config) {
  return withProjectBuildGradle(config, (gradle) => {
    gradle.modResults.contents = addBuildTools(gradle.modResults.contents);
    return gradle;
  });
};
