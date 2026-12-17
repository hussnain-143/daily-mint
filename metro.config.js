const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite's web worker loads a .wasm binary. Metro does not treat wasm as
// an asset by default, so the web bundle fails to resolve it. Web is a
// development convenience only — Daily Mint ships to Android and iOS — but
// keeping it building is worth one line.
config.resolver.assetExts.push('wasm');

module.exports = config;
