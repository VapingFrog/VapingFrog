// Production build: fills srv/ so that srv/ alone can be copied to the server and deployed.
//   srv/html/  static pages + assets (served by nginx)
//   srv/app/   the API runtime files (run by Bun)
// Both are generated: never edit them by hand.
import { rm, cp, readdir, stat } from "node:fs/promises";
import externals from "./externals.ts";

const out = "srv/html";
const app = "srv/app";
await rm(out, { recursive: true, force: true });
await rm(app, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ["./public/index.html", "./public/how-it-works.html", "./public/about-us.html"],
  outdir: out,
  minify: true,
  plugins: [externals],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

// Bun injects a module <script> even into pages that have none: drop the empty chunks and their tags.
for (const f of await readdir(out)) {
  if (!f.endsWith(".js") || (await stat(`${out}/${f}`)).size > 0) continue;
  await rm(`${out}/${f}`);
  for (const page of await readdir(out)) {
    if (!page.endsWith(".html")) continue;
    const html = await Bun.file(`${out}/${page}`).text();
    await Bun.write(`${out}/${page}`, html.replace(new RegExp(`<script[^>]*src="\\./${f}"[^>]*></script>`), ""));
  }
}

await cp("public/fonts", `${out}/fonts`, { recursive: true });
await cp("public/logo.jpeg", `${out}/logo.jpeg`);
await cp("public/favicon.png", `${out}/favicon.ico`); // 64px PNG; browsers sniff the type

// The API needs only these at runtime (bun:sqlite is built in): no node_modules on the server.
for (const f of ["api.ts", "db.ts", "admin.ts"]) await cp(f, `${app}/${f}`);

for (const dir of [out, app])
  for (const f of (await readdir(dir, { recursive: true })).sort()) {
    const s = await stat(`${dir}/${f}`);
    if (s.isFile()) console.log(`${(s.size / 1024).toFixed(1).padStart(7)} KB  ${dir}/${f}`);
  }
console.log("\nReady: copy srv/ to the server, then `podman compose up -d --build` there (see srv/README.md).");
