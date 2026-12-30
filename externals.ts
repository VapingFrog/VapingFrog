import type { BunPlugin } from "bun";

// Keep fonts and the logo as separate, long-cached files instead of letting Bun inline them
// into the CSS as base64 (which made the stylesheet 430 KB and render-blocking).
// CSS refers to them by absolute URL (/fonts/…, /logo.jpeg); this marks those URLs external.
export default {
  name: "vf-external-assets",
  setup(build) {
    build.onResolve({ filter: /^\/(fonts\/[a-z0-9-]+\.woff2|logo\.jpeg)$/ }, (args) => ({ path: args.path, external: true }));
  },
} satisfies BunPlugin;
