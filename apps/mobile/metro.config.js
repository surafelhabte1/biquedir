const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// 1. Get the base Expo Metro configuration
const config = getDefaultConfig(__dirname);

// Shared workspace packages (e.g. packages/contracts) use Node ESM style
// "./file.js" imports that point at TypeScript sources. When no real .js file
// exists, retry the import without the extension so Metro finds the .ts file.
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolveRequest ?? context.resolveRequest;
  try {
    return resolve(context, moduleName, platform);
  } catch (error) {
    if (moduleName.startsWith(".") && moduleName.endsWith(".js")) {
      return resolve(context, moduleName.slice(0, -3), platform);
    }
    throw error;
  }
};

// 2. Wrap the base config with NativeWind (and export it)
module.exports = withNativeWind(config, { input: "./global.css" });
