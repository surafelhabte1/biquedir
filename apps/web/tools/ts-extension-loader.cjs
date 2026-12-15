// Turbopack loader for the shared workspace packages (packages/*).
//
// Those packages are Node ES modules, so their relative imports end in ".js" even though the
// files on disk are ".ts" (the API needs that). Webpack maps them through `extensionAlias`
// in next.config.ts; Turbopack has no such option, so this loader rewrites "./x.js" to "./x.ts"
// while bundling, only when the ".ts" (or ".tsx") file exists. The package files are not changed.
const fs = require("node:fs");
const path = require("node:path");

const RELATIVE_JS_IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"'\n]+?)\.js\2/g;

module.exports = function tsExtensionLoader(source) {
  const directory = path.dirname(this.resourcePath);
  return source.replace(RELATIVE_JS_IMPORT, (match, prefix, quote, specifier) => {
    for (const extension of [".ts", ".tsx"]) {
      if (fs.existsSync(path.resolve(directory, specifier + extension))) return `${prefix}${quote}${specifier}${extension}${quote}`;
    }
    return match;
  });
};
