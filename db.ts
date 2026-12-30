import { Database } from "bun:sqlite";

export const db = new Database(process.env.DB_PATH ?? "frogs.sqlite");
// overwrite deleted rows with zeros instead of leaving them readable in free pages
db.run("PRAGMA secure_delete = ON");
db.run(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+1 day'))
)`);

// how long a sealed missive stays on the board; anything else is rejected
export const TTL: Record<string, string> = { "1h": "+1 hour", "1d": "+1 day", "1w": "+7 days" };
export const DEFAULT_TTL = "1d";

export const purgeExpired = () => db.run("DELETE FROM messages WHERE expires_at <= datetime('now')").changes;

export type Message = { id: number; token: string; created_at: string; expires_at: string };
const COLS = "id, token, created_at, expires_at";

export const listMessages = (limit = 100) =>
  db.query(`SELECT ${COLS} FROM messages ORDER BY id DESC LIMIT ?`).all(limit) as Message[];

// The ledger only shows the start of each token: send a preview, not up to 20 KB per row.
export const PREVIEW_CHARS = 64;
export type Entry = { id: number; preview: string; created_at: string; expires_at: string };
export const listEntries = (limit = 100) =>
  db.query(`SELECT id, substr(token, 1, ${PREVIEW_CHARS}) AS preview, created_at, expires_at
            FROM messages ORDER BY id DESC LIMIT ?`).all(limit) as Entry[];

export const getMessage = (id: number) =>
  db.query(`SELECT ${COLS} FROM messages WHERE id = ? AND expires_at > datetime('now')`).get(id) as Message | null;

export const addMessage = (token: string, ttl: string) =>
  db.query(`INSERT INTO messages (token, expires_at) VALUES (?, datetime('now', ?)) RETURNING ${COLS}`)
    .get(token, TTL[ttl]) as Message;

export const deleteMessages = (ids: number[]) =>
  db.query(`DELETE FROM messages WHERE id IN (${ids.map(() => "?").join(",")})`).run(...ids).changes;

export const deleteAll = () => db.run("DELETE FROM messages").changes;
