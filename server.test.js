import { test, expect } from "bun:test";
import * as seal from "./public/seal.js";

process.env.PORT = "0";
process.env.DB_PATH = ":memory:";
const { server, db } = await import("./server.ts");
const api = new URL("/api/messages", server.url);
const post = (body) => fetch(api, { method: "POST", body: JSON.stringify(body) });
const hours = (m) => (Date.parse(m.expires_at + "Z") - Date.parse(m.created_at + "Z")) / 3_600_000;
const sealed = () => seal.encrypt("ribbit", seal.generateKey());

test("board accepts sealed tokens only", async () => {
  const token = await sealed();
  expect((await post({ token })).status).toBe(201);
  expect((await post({ token: "plain text secret" })).status).toBe(400);
  expect((await post({})).status).toBe(400);
  expect((await post({ token: "gAAAAABold-fernet-token" })).status).toBe(400);
  expect((await post({ token: "vf1.short" })).status).toBe(400);
  const list = await (await fetch(api)).json();
  expect(list.map((m) => m.preview)).toEqual([token.slice(0, 64)]); // ledger sends previews only
  expect(list[0].token).toBeUndefined();
});

test("one entry's full token, on demand", async () => {
  const token = await sealed();
  const created = await (await post({ token })).json();
  expect(created.preview).toBe(token.slice(0, 64));
  expect((await (await fetch(`${api}/${created.id}`)).json()).token).toBe(token);
  expect((await fetch(`${api}/999999`)).status).toBe(404);
  expect((await fetch(`${api}/abc`)).status).toBe(404);
});

test("expiry: default 1 day, choice of 1h/1w, expired ones vanish", async () => {
  const token = await sealed();
  expect(hours(await (await post({ token })).json())).toBe(24);
  expect(hours(await (await post({ token, ttl: "1h" })).json())).toBe(1);
  expect(hours(await (await post({ token, ttl: "1w" })).json())).toBe(168);
  expect((await post({ token, ttl: "1y" })).status).toBe(400);

  db.run("UPDATE messages SET expires_at = datetime('now', '-1 second')");
  expect(await (await fetch(api)).json()).toEqual([]);
  expect((await fetch(`${api}/1`)).status).toBe(404); // expired entries cannot be opened either
});

test("oversized bodies are refused before being read", async () => {
  const big = await fetch(api, { method: "POST", body: "x".repeat(100 * 1024) });
  expect(big.status).toBe(413);
  expect((await fetch(api)).headers.get("cache-control")).toBe("no-store");
  server.stop();
});
