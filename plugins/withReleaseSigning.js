// Release signing from the owner's user-level Gradle properties (docs/LLD.md sections 0.5 and 11.2).
// Never falls back to the debug key: a release build without all four values stops.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// daily-backlog release signing';

const BLOCK = `
${MARKER}
def releaseSigningNames = ['BACKLOG_STORE_FILE', 'BACKLOG_STORE_PASSWORD', 'BACKLOG_KEY_ALIAS', 'BACKLOG_KEY_PASSWORD']

android {
    signingConfigs {
        release {
            if (releaseSigningNames.every { findProperty(it) }) {
                storeFile file(findProperty('BACKLOG_STORE_FILE'))
                storePassword findProperty('BACKLOG_STORE_PASSWORD')
                keyAlias findProperty('BACKLOG_KEY_ALIAS')
                keyPassword findProperty('BACKLOG_KEY_PASSWORD')
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
}

gradle.taskGraph.whenReady { graph ->
    def packaging = ['packageRelease', 'packageReleaseBundle', 'signReleaseBundle']
    if (graph.allTasks.any { it.project == project && packaging.contains(it.name) }) {
        def missing = releaseSigningNames.findAll { !findProperty(it) }
        if (missing) {
            throw new GradleException('Release signing values are missing: ' + missing.join(', '))
        }
    }
}
`;

function addReleaseSigning(contents) {
  return contents.includes(MARKER) ? contents : contents + BLOCK;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (gradle) => {
    gradle.modResults.contents = addReleaseSigning(gradle.modResults.contents);
    return gradle;
  });
};
