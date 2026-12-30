// The JSON API. In production this file runs alone (nginx serves the static pages);
// in development server.ts mounts it next to the HTML pages.
import { TTL, DEFAULT_TTL, PREVIEW_CHARS, purgeExpired, listEntries, getMessage, addMessage } from "./db.ts";

// Only sealed tokens: "vf1." + base64url(nonce 24 + padded ciphertext ≥256 + tag 16 = ≥296 bytes) → ≥395 chars
const TOKEN_RE = /^vf1\.[A-Za-z0-9_-]{395,}$/;
const MAX_TOKEN = 20_000;

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const error = (status: number, msg: string) => json({ error: msg }, status);

// Expired missives are purged on every request and, so they never linger when nobody visits, every hour.
setInterval(purgeExpired, 60 * 60_000).unref();

// Rate limiting lives in nginx (real client IP via Cloudflare), not here.
export const apiRoutes = {
  "/api/messages": {
    GET: () => {
      purgeExpired();
      return json(listEntries());
    },
    POST: async (req: Request) => {
      const body = await req.json().catch(() => null);
      const token = body?.token;
      if (typeof token !== "string" || token.length > MAX_TOKEN || !TOKEN_RE.test(token))
        return error(400, "Only sealed tokens may be entered in the ledger.");
      const ttl = body.ttl ?? DEFAULT_TTL;
      if (!Object.hasOwn(TTL, ttl)) return error(400, "Choose 1h, 1d or 1w.");
      purgeExpired();
      const { token: full, ...row } = addMessage(token, ttl);
      return json({ ...row, preview: full.slice(0, PREVIEW_CHARS) }, 201); // same shape as a ledger entry
    },
  },
  "/api/messages/:id": {
    GET: (req: Request & { params: { id: string } }) => {
      const id = Number(req.params.id);
      const m = Number.isSafeInteger(id) && id > 0 ? getMessage(id) : null;
      return m ? json({ id: m.id, token: m.token }) : error(404, "That missive has faded, or never was.");
    },
  },
};

export const serveOptions = {
  port: Number(process.env.PORT ?? 3000),
  maxRequestBodySize: 64 * 1024, // a token is ≤ 20 KB; refuse anything bigger before reading it
};

if (import.meta.main) {
  const server = Bun.serve({
    ...serveOptions,
    routes: apiRoutes,
    fetch: () => error(404, "Nothing to see here."),
  });
  console.log(`🐸 API on ${server.url}`);
}
