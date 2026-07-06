// seed-personal.mjs — apply supabase/seed-personal.sql to the orbit-brain database.
//
// Reads DATABASE_URL from the shell or the gitignored .env.local (same pattern as
// apply.mjs), so the DB password never lives in a committed file. Idempotent.
//
// Usage:
//   DATABASE_URL='postgresql://postgres:PW@db.<ref>.supabase.co:5432/postgres' node supabase/seed-personal.mjs
//   (or put DATABASE_URL in supabase/.env.local and run: node supabase/seed-personal.mjs)
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));

async function readEnvLocal(key) {
  try {
    const text = await readFile(join(here, "..", ".env.local"), "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === key) return m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* no .env.local — fine */ }
  return undefined;
}

const url = process.env.DATABASE_URL || (await readEnvLocal("DATABASE_URL"));
if (!url) {
  console.error(
    "DATABASE_URL is not set (shell or supabase/.env.local).\n" +
      "Run:  DATABASE_URL='postgresql://…' node supabase/seed-personal.mjs\n" +
      "Or paste supabase/seed-personal.sql into the Supabase SQL editor.",
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
const sql = await readFile(join(here, "seed-personal.sql"), "utf8");
try {
  await client.query(sql);
  console.log("seed-personal.sql applied ✅  (idempotent — re-runs are safe)");
} catch (err) {
  console.error("Seed failed:", err.message);
  process.exitCode = 1;
}
await client.end();
