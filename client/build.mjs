// Client bundle entry — dual mode.
//
// Inside Muse, the artifact build driver (HATCH_SPACES_BUILD_DRIVER=1)
// runs this file and it delegates to the SDK's canonical buildClient(),
// producing the Muse-hosted bundle exactly as before.
//
// Everywhere else (a plain `bun run build`, e.g. Cloudflare Pages building
// from the GitHub repo), it delegates to build-standalone.mjs: a plain
// Bun.build that needs no Muse SDK and no /opt/hatch path, and outputs
// the same client/dist shape. The dynamic import below is intentional —
// the SDK package is never loaded (and need not be installed) in
// standalone mode.

if (process.env.HATCH_SPACES_BUILD_DRIVER === "1") {
  const { buildClient } = await import("@hatch/space-sdk/build");
  await buildClient();
} else {
  await import("./build-standalone.mjs");
}
