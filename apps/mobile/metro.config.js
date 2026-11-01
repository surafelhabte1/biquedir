const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// 1. Get the base Expo Metro configuration
const config = getDefaultConfig(__dirname);
config.watchFolders = [__dirname];

// 2. Wrap the base config with NativeWind (and export it)
module.exports = withNativeWind(config, { input: "./global.css" });
