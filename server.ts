// Development server: HTML pages (bundled on the fly by Bun) + the API.
// Production does not use this file: see srv/ (built by `bun run build`).
import home from "./public/index.html";
import howItWorks from "./public/how-it-works.html";
import aboutUs from "./public/about-us.html";
import { apiRoutes, serveOptions } from "./api.ts";

export { db } from "./db.ts";

export const server = Bun.serve({
  ...serveOptions,
  routes: {
    "/": home,
    "/how-it-works": howItWorks,
    "/about-us": aboutUs,
    "/favicon.ico": Bun.file("./public/favicon.png"),
    "/logo.jpeg": Bun.file("./public/logo.jpeg"),
    // CSS refers to fonts by absolute URL (see externals.ts); in production nginx serves them
    "/fonts/:file": (req) =>
      /^[a-z0-9-]+\.woff2$/.test(req.params.file)
        ? new Response(Bun.file(`./public/fonts/${req.params.file}`))
        : new Response("Not found", { status: 404 }),
    ...apiRoutes,
  },
  development: process.env.NODE_ENV !== "production",
});

console.log(`🐸 Vaping Frogs Company at ${server.url}`);
