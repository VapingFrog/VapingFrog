import { test, expect } from "bun:test";
import { fernet } from "./public/fernet.js";

test("roundtrip + wrong key rejected", async () => {
  const key = fernet.generateKey();
  const token = await fernet.encrypt("ribbit 🐸", key);
  expect(await fernet.decrypt(token, key)).toBe("ribbit 🐸");
  await expect(fernet.decrypt(token, fernet.generateKey())).rejects.toThrow("Wrong key");
});
