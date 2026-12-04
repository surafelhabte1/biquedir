import esbuild from "esbuild";

const externalizeDependencies = {
  name: "externalize-dependencies",
  setup(build) {
    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === "entry-point") return undefined;
      const p = args.path;
      const isLocal =
        p.startsWith(".") || p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);
      if (isLocal) return undefined;
      if (p === "@biquedir" || p.startsWith("@biquedir/")) return undefined;
      return { path: p, external: true };
    });
  },
};

await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "dist/main.js",
  sourcemap: true,
  // Reuse the API tsconfig so experimentalDecorators + emitDecoratorMetadata
  // are applied (required for NestJS dependency injection).
  tsconfig: "tsconfig.json",
  plugins: [externalizeDependencies],
  logLevel: "warning",
  // Allow any external CommonJS dependency that is require()'d at runtime to
  // resolve correctly from an ESM bundle.
  banner: {
    js: "import { createRequire as __createRequire } from 'module'; const require = __createRequire(import.meta.url);",
  },
});
