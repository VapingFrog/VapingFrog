# Private missives (read once, then burnt), design

Date: 2026-11-26. **Status: PARKED (2026-11-27)**, design done, not approved, nothing implemented.
To resume: re-read this doc, confirm the 3 open calls with Gabriele (separate `/read` page,
default expiry 1 day, no limit on wrong-key attempts), then write the implementation plan.

Note: since this doc was written the API moved from `server.ts` to `api.ts` (+ `db.ts`), and
production lives in `srv/` (nginx + compose). New endpoints `/api/private/...` are already covered
by nginx's `location /api/` (rate limit, JSON errors); `/read` will be one more page in `build.ts`.

## Intent
Pass one sensitive message (an IBAN, an access code) to one person without it
staying readable forever in a chat and its backups. The message is opened once,
then it no longer exists on the server. Origin: the IBAN + PIN sent over WhatsApp.

## Goals
- A private message, not on the public ledger, readable **once**.
- The link **does not contain the key**: link and key travel separately.
- Chat link previews (WhatsApp, Telegram, Slack) must not burn the message.
- Whoever has only the link cannot read it **or destroy it**.
- If the message expires unread it disappears all the same (1 h / 1 day / 1 week).

## Non-goals
- Protection for people at risk (journalists, dissidents): not suitable; How it Works already says so.
- Accounts, read receipts, notifications to the sender.
- Passphrases or key derivation from passwords.

## Anti-goals
- The server never sees the key or the plain text.
- A typing mistake must not destroy the message.
- No new dependencies, no extra RAM worth mentioning (stays on `bun:sqlite`; libsql is out).

## Approaches considered
- **A. Link with the key inside** (`#id.key`): simplest for the recipient, but anyone who copies the link can read it. Rejected by Gabriele: the key must not be in the link.
- **B. Link without key, key sent separately** ← **chosen.**
- **C. A + an optional passphrase**: more complex, extra library; not needed.
- Plain disappearing messages (Signal/Telegram) are a valid alternative for those who already share an app; this feature is for everyone else.

## Design
**Sending (home, Cipher Bureau).** Next to "Enter it in the public ledger" goes a choice:
`( ) Public ledger   ( ) Private missive, read once`. In private mode, after **Seal**:
- the browser computes `proof = SHA-256("vf-proof" ‖ key)` and sends `{token, proof, ttl}`;
- the server replies with a random `id` (128 bits, base64url);
- two separate copy fields appear: **Link** `https://…/read#<id>` and **Key**, with the advice
  "send them through two different roads".

**Reading (new page `/read`).**
```
  A private missive awaits.
  It can be opened once only; after that it is gone.
  The Key  [______________________]
           [ Break the Seal ]
```
- On load nothing is requested: the `id` stays in the `#` (never sent; previews see an empty page).
- **Break the Seal** → `POST /api/private/<id>/reveal {proof}`:
  - right proof → the server returns the token and **deletes it in the same operation** (`DELETE … RETURNING`); the browser decrypts and shows the text + "This missive has now been burnt."
  - wrong proof → `403 "Wrong key"`, the message **stays**;
  - unknown/expired/already read id → `404 "Already opened, or faded"`.
- If decryption fails despite the right proof (it should not happen): the token stays in page memory, an error is shown.

**Server.**
- New table `private_missives(id TEXT PK, token, proof_hash, created_at, expires_at)`;
  stored `proof_hash = SHA-256(proof)` (never the proof itself). Expiry purge as for the ledger.
- Endpoints: `POST /api/private` (create), `POST /api/private/:id/reveal`. Reveal is POST:
  crawlers and prefetches never trigger it.
- Proof comparison in constant time.
- nginx: `/api/` already covers rate limiting on POST and JSON errors; `/read` is a static page like the others.

**Copy.** How it Works: one line in the "What We Keep" table for private missives
(token + key fingerprint, deleted on reading or expiry). Bureau: short explanation text.

## Left to the builder
Exact wording of the copy, the visual layout of the two fields Link/Key, the names of the
internal functions, how to split tests between `server.test.js` and `seal.test.js`.
