import { Database } from "bun:sqlite";
import home from "./public/index.html";

const db = new Database(process.env.DB_PATH ?? "frogs.sqlite");
db.run(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);

// Fernet token = 0x80 + timestamp → base64url always starts with "gAAAAA". Only ciphertext is ever accepted.
const TOKEN_RE = /^gAAAAA[A-Za-z0-9_-]+=*$/;
const MAX_TOKEN = 20_000;

// ponytail: no rate limit / moderation yet; add before exposing publicly
export const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/": home,
    "/api/messages": {
      GET: () =>
        Response.json(db.query("SELECT id, token, created_at FROM messages ORDER BY id DESC LIMIT 100").all()),
      POST: async (req) => {
        const body = await req.json().catch(() => null);
        const token = body?.token;
        if (typeof token !== "string" || token.length > MAX_TOKEN || !TOKEN_RE.test(token))
          return Response.json({ error: "Only sealed tokens may be pinned to the board." }, { status: 400 });
        const row = db.query("INSERT INTO messages (token) VALUES (?) RETURNING id, token, created_at").get(token);
        return Response.json(row, { status: 201 });
      },
    },
  },
  development: process.env.NODE_ENV !== "production",
});

console.log(`🐸 Vaping Frogs Company at ${server.url}`);
