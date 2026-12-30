// Sealed missives: XChaCha20-Poly1305 (the libsodium IETF construction) via @noble/ciphers.
// Token: "vf1." + base64url( nonce[24] || ciphertext || tag[16] )
// - "vf1" is bound as associated data, so a token cannot be relabelled.
// - plaintext is padded to a multiple of 256 bytes (ISO/IEC 7816-4, same as libsodium's sodium_pad),
//   so the token length only reveals the size bucket, not the exact message length.
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";

export const PREFIX = "vf1.";
const AD = new TextEncoder().encode("vf1");
const NONCE = 24, TAG = 16, KEY = 32, BLOCK = 256;
const te = new TextEncoder(), td = new TextDecoder("utf-8", { fatal: true });

const random = (n) => crypto.getRandomValues(new Uint8Array(n));

const b64 = (u8) => {
  let s = "";
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (s) => {
  s = s.trim().replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("bad base64");
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "=".repeat(-s.length & 3)), (c) => c.charCodeAt(0));
};

export const pad = (u8) => {
  const out = new Uint8Array(u8.length + BLOCK - (u8.length % BLOCK)); // always ≥ 1 byte of padding
  out.set(u8);
  out[u8.length] = 0x80;
  return out;
};
export const unpad = (u8) => {
  let i = u8.length - 1;
  while (i >= 0 && u8[i] === 0) i--;
  if (i < 0 || u8[i] !== 0x80 || u8.length % BLOCK) throw new Error("bad padding");
  return u8.subarray(0, i);
};

const keyBytes = (keyB64) => {
  let raw;
  try { raw = unb64(keyB64); } catch { throw new Error("Invalid key (malformed base64)."); }
  if (raw.length !== KEY) throw new Error(`Invalid key (expected ${KEY} bytes).`);
  return raw;
};

export const generateKey = () => b64(random(KEY));

export const encrypt = async (message, keyB64) => {
  const key = keyBytes(keyB64);
  const nonce = random(NONCE);
  const ct = xchacha20poly1305(key, nonce, AD).encrypt(pad(te.encode(message)));
  const out = new Uint8Array(NONCE + ct.length);
  out.set(nonce);
  out.set(ct, NONCE);
  return PREFIX + b64(out);
};

export const decrypt = async (token, keyB64) => {
  token = token.trim();
  if (!token.startsWith(PREFIX)) throw new Error("Invalid token.");
  const key = keyBytes(keyB64);
  let raw;
  try { raw = unb64(token.slice(PREFIX.length)); } catch { throw new Error("Invalid token (malformed base64)."); }
  if (raw.length < NONCE + BLOCK + TAG) throw new Error("Invalid token.");
  try {
    const pt = xchacha20poly1305(key, raw.subarray(0, NONCE), AD).decrypt(raw.subarray(NONCE));
    return td.decode(unpad(pt));
  } catch {
    throw new Error("Wrong key or corrupted token.");
  }
};
