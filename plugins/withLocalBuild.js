/**
 * What a build made on your own computer needs, and EAS does not.
 *
 * SIGNING. Expo's template signs release builds with Android's public debug
 * key. That is fine for trying the app, but anyone can sign with that key, and
 * an app signed with it can never be updated by one signed properly: Android
 * refuses, and uninstalling deletes the user's records. Set these to sign with
 * your own key instead (see RELEASE.md):
 *
 *   DAILYMINT_KEYSTORE, DAILYMINT_KEYSTORE_PASSWORD,
 *   DAILYMINT_KEY_ALIAS, DAILYMINT_KEY_PASSWORD
 *
 * They are read from the environment by Gradle. Nothing is written to disk.
 *
 * CMAKE. On Windows the SDK's default CMake cannot handle paths over 260
 * characters, which React Native's do. DAILYMINT_CMAKE picks a newer one,
 * e.g. 3.31.6.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// Added by plugins/withLocalBuild.js';
const DEBUG_RELEASE = /(release\s*\{(?:(?!\n\s{8}\})[\s\S])*?)signingConfig signingConfigs\.debug/;

function patch(gradle) {
  if (gradle.includes(MARK)) return gradle;
  const buildTypes = gradle.indexOf('buildTypes {');
  const head = gradle.slice(0, buildTypes);
  const tail = gradle.slice(buildTypes);
  if (buildTypes < 0 || !head.includes('signingConfigs {') || !DEBUG_RELEASE.test(tail)) {
    // Loud: silently shipping a debug-signed release is the thing to prevent.
    throw new Error('withLocalBuild: the Android template changed, so release signing could not be set up.');
  }
  return (
    head.replace(
      'signingConfigs {',
      `signingConfigs {
        ${MARK}
        release {
            if (System.getenv('DAILYMINT_KEYSTORE')) {
                storeFile file(System.getenv('DAILYMINT_KEYSTORE'))
                storePassword System.getenv('DAILYMINT_KEYSTORE_PASSWORD')
                keyAlias System.getenv('DAILYMINT_KEY_ALIAS')
                keyPassword System.getenv('DAILYMINT_KEY_PASSWORD')
            }
        }`
    ) +
    tail.replace(
      DEBUG_RELEASE,
      "$1signingConfig System.getenv('DAILYMINT_KEYSTORE') ? signingConfigs.release : signingConfigs.debug"
    ) +
    `
${MARK}
if (System.getenv('DAILYMINT_CMAKE')) {
    android { externalNativeBuild { cmake { version System.getenv('DAILYMINT_CMAKE') } } }
}
`
  );
}

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = patch(mod.modResults.contents);
    return mod;
  });
module.exports.patch = patch;
