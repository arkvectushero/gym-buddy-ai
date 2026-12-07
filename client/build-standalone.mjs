// Standalone client build for the public static site (Cloudflare Pages).
//
// This is the build `bun run build` runs outside Muse: plain Bun.build +
// the Tailwind plugin from npm. It needs NO Muse SDK and NO /opt/hatch
// path — every `@hatch/space-sdk` import in the shared client source is
// aliased to the on-device shims in client/standalone/ (localStorage-
// backed actions, a runtime actionFields stand-in for the SDK's
// build-time macro), and the entry is client/standalone/index.html +
// main.tsx (which creates its own QueryClient). The App component is the
// exact same client/src/App.tsx the Muse build renders. Output is the
// same shape the Muse build produces: client/dist with hashed assets
// under client/dist/assets/.
//
// Set STANDALONE_OUTDIR to build somewhere else (used by clean-room tests
// that verify this build without touching the Muse build output).

import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindPlugin from "bun-plugin-tailwind";

const clientDir = dirname(fileURLToPath(import.meta.url));
const rootDir = join(clientDir, "..");
const OUTDIR = process.env.STANDALONE_OUTDIR ?? join(rootDir, "client", "dist");
const SDK_CLIENT_SHIM = join(clientDir, "standalone", "space-sdk-client.tsx");

// Two source rewrites make the Muse client source bundle standalone:
//  1. `@hatch/space-sdk/client` → the local shim module (on-device API).
//  2. In App.tsx, the SDK's build-time `actionFields` macro import → the
//     runtime stand-in in client/standalone/fields.ts (the macro form
//     cannot run without the SDK; the stand-in preserves behaviour —
//     see that file).
const standaloneShims = {
  name: "gym-ai-standalone-shims",
  setup(build) {
    build.onResolve({ filter: /^@hatch\/space-sdk\/client$/ }, () => ({
      path: SDK_CLIENT_SHIM,
    }));
    build.onLoad({ filter: /\/App\.tsx$/ }, async (args) => {
      const source = await Bun.file(args.path).text();
      const contents = source.replace(
        'import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };',
        'import { actionFields } from "../standalone/fields";',
      );
      if (contents === source) {
        throw new Error(
          "build-standalone: App.tsx no longer contains the expected actionFields macro import; update the shim rewrite in client/build-standalone.mjs.",
        );
      }
      return { contents, loader: "tsx" };
    });
  },
};

const declared = await readFile(join(rootDir, "space.json"), "utf8")
  .then((text) => JSON.parse(text).platformVersion)
  .catch(() => undefined);

await rm(OUTDIR, { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: [join(clientDir, "standalone", "index.html")],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __HATCH_SPACE_PLATFORM_VERSION__: JSON.stringify(
      typeof declared === "number" ? declared : 0,
    ),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [standaloneShims, tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  throw new Error("build-standalone: Bun.build failed; see logged diagnostics");
}

// Same fix-up the SDK build applies: Bun writes imported assets to
// `assets/<name>-<hash>.<ext>` but emits their URLs bare (`./<name>-<hash>`),
// which would 404 next to the document. Re-prefix bare asset URLs to
// `./assets/...` in the emitted JS/CSS/HTML. Idempotent.
const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) {
    await Bun.write(output.path, text);
  }
}

// Static pages that are not part of the app bundle: the public privacy
// policy, served as a real page at /privacy/ on the static host (Google
// OAuth publishing requires a public privacy-policy URL on the site
// domain). Copied verbatim from client/standalone/privacy/index.html.
const privacyDir = join(OUTDIR, "privacy");
await mkdir(privacyDir, { recursive: true });
await copyFile(
  join(clientDir, "standalone", "privacy", "index.html"),
  join(privacyDir, "index.html"),
);

console.log(
  `build-standalone: wrote ${result.outputs.length} outputs to ${OUTDIR}`,
);
