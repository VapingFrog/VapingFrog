#!/usr/bin/env bun
// Ledger administration. Uses the same DB as the server (DB_PATH, default frogs.sqlite).
//   bun run admin list                 show every entry (expired ones too)
//   bun run admin delete <id> [id…]    delete one or more entries
//   bun run admin purge-expired        delete expired entries now
//   bun run admin purge-all [--yes]    delete EVERYTHING (asks for confirmation without --yes)
import { db, listMessages, deleteMessages, purgeExpired, deleteAll } from "./db.ts";

const [cmd, ...args] = process.argv.slice(2);
const dbName = process.env.DB_PATH ?? "frogs.sqlite";

const usage = () => {
  console.log(`usage: bun run admin <list | delete <id…> | purge-expired | purge-all [--yes]>   (db: ${dbName})`);
  process.exit(1);
};

switch (cmd) {
  case "list": {
    const rows = listMessages(Number.MAX_SAFE_INTEGER);
    if (!rows.length) { console.log("The ledger is blank."); break; }
    const now = new Date().toISOString().replace("T", " ").slice(0, 19);
    console.table(rows.map((m) => ({
      id: m.id,
      created: m.created_at,
      expires: m.expires_at + (m.expires_at <= now ? " (expired)" : ""),
      token: m.token.slice(0, 24) + "…",
    })));
    break;
  }
  case "delete": {
    const ids = args.map(Number);
    if (!ids.length || ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) usage();
    const n = deleteMessages(ids);
    console.log(`Deleted ${n} of ${ids.length} entr${ids.length === 1 ? "y" : "ies"}.`);
    break;
  }
  case "purge-expired":
    console.log(`Purged ${purgeExpired()} expired entries.`);
    break;
  case "purge-all": {
    const total = (db.query("SELECT count(*) AS n FROM messages").get() as { n: number }).n;
    if (!args.includes("--yes")) {
      const answer = prompt(`Delete ALL ${total} entries from ${dbName}? This cannot be undone. Type "yes":`);
      if (answer !== "yes") { console.log("Aborted, nothing deleted."); break; }
    }
    const n = deleteAll();
    db.run("VACUUM"); // shrink the file; secure_delete already zeroed the rows
    console.log(`Deleted ${n} entries.`);
    break;
  }
  default:
    usage();
}
