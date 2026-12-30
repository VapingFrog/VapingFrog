import { test, expect } from "bun:test";
import { fernet } from "./public/fernet.js";

process.env.PORT = "0";
process.env.DB_PATH = ":memory:";
const { server } = await import("./server.ts");
const api = new URL("/api/messages", server.url);
const post = (body) => fetch(api, { method: "POST", body: JSON.stringify(body) });

test("board accepts sealed tokens only", async () => {
  const token = await fernet.encrypt("ribbit", fernet.generateKey());
  expect((await post({ token })).status).toBe(201);
  expect((await post({ token: "plain text secret" })).status).toBe(400);
  expect((await post({})).status).toBe(400);
  const list = await (await fetch(api)).json();
  expect(list.map((m) => m.token)).toEqual([token]);
  server.stop();
});
