import { test, expect } from "bun:test";
import * as seal from "./public/seal.js";

test("roundtrip, wrong key, tampering, relabelling", async () => {
  const key = seal.generateKey();
  const token = await seal.encrypt("ribbit 🐸", key);
  expect(token.startsWith("vf1.")).toBe(true);
  expect(await seal.decrypt(token, key)).toBe("ribbit 🐸");
  await expect(seal.decrypt(token, seal.generateKey())).rejects.toThrow("Wrong key");

  const flipped = token.slice(0, -2) + (token.at(-2) === "A" ? "B" : "A") + token.at(-1);
  await expect(seal.decrypt(flipped, key)).rejects.toThrow("Wrong key or corrupted");
  await expect(seal.decrypt("vf2." + token.slice(4), key)).rejects.toThrow("Invalid token");
});

test("random nonce: same message, same key → different tokens", async () => {
  const key = seal.generateKey();
  expect(await seal.encrypt("x", key)).not.toBe(await seal.encrypt("x", key));
});

test("padding hides exact length: 256-byte buckets", async () => {
  const key = seal.generateKey();
  const len = async (s) => (await seal.encrypt(s, key)).length;
  expect(await len("sì")).toBe(await len("a much longer love letter, but still under the bucket"));
  expect(await len("x".repeat(255))).toBeLessThan(await len("x".repeat(256))); // 256 needs a 2nd block
  for (const n of [0, 1, 255, 256, 300]) {
    const m = "y".repeat(n);
    expect(await seal.decrypt(await seal.encrypt(m, key), key)).toBe(m);
  }
});

test("pad/unpad match libsodium sodium_pad (ISO/IEC 7816-4)", () => {
  const p = seal.pad(new Uint8Array([1, 2, 3]));
  expect(p.length).toBe(256);
  expect([...p.subarray(0, 5)]).toEqual([1, 2, 3, 0x80, 0]);
  expect([...seal.unpad(p)]).toEqual([1, 2, 3]);
  expect(seal.pad(new Uint8Array(256)).length).toBe(512);
  expect(() => seal.unpad(new Uint8Array(256))).toThrow();
});
