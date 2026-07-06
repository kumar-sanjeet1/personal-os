// Apply the Orbit schema to a real Postgres/Supabase database.
//
// Uses the DIRECT postgres connection string (server-side only — the password must
// never live in client code or the Vite bundle). Reads it from DATABASE_URL so the
// secret stays in your shell and is never written to a file or committed.
//
// Usage (run on a machine that can reach your Supabase DB):
//   DATABASE_URL='postgresql://postgres:YOUR_PASSWORD@db.holkbwubgghlxtwksuaf.supabase.co:5432/postgres' npm run db:apply
//
// Applies, in order: supabase/schema.sql, supabase/workouts.sql, then every
// checked-in supabase/migrations/*.sql file sorted by name.
// Re-running on an already-provisioned DB is safe-ish: workouts.sql uses IF NOT EXISTS,
// while schema.sql will report "already exists" for objects it can't re-create — those
// are logged and skipped so the run still finishes.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));

/** Fall back to DATABASE_URL in .env.local so the secret lives only in that gitignored file. */
async function readEnvLocal(key) {
  try {
    const text = await readFile(join(here, "..", ".env.local"), "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === key) return m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* no .env.local — fine */
  }
  return undefined;
}

const url = process.env.DATABASE_URL || (await readEnvLocal("DATABASE_URL"));

if (!url) {
  console.error(
    "DATABASE_URL is not set (in the shell or .env.local).\n" +
      "Add it to .env.local, or run:  DATABASE_URL='postgresql://…' npm run db:apply",
  );
  process.exit(1);
}

async function filesToApply() {
  let migrationFiles = [];
  try {
    migrationFiles = (await readdir(join(here, "migrations")))
      .filter((file) => file.endsWith(".sql"))
      .sort()
      .map((file) => join("migrations", file));
  } catch {
    /* no migrations directory — fine */
  }
  return ["schema.sql", "workouts.sql", ...migrationFiles];
}

async function run() {
  const client = new pg.Client({
    connectionString: url,
    // Supabase requires TLS; the managed cert chain isn't in Node's default store.
    ssl: { rejectUnauthorized: false },
  });

  console.log("Connecting…");
  await client.connect();
  console.log("Connected.\n");

  let hadError = false;
  for (const file of await filesToApply()) {
    const sql = await readFile(join(here, file), "utf8");
    process.stdout.write(`Applying ${file} … `);
    try {
      // Simple-query protocol runs the whole multi-statement file (incl. do $$ … $$).
      await client.query(sql);
      console.log("done.");
    } catch (err) {
      hadError = true;
      console.log("had issues:");
      console.log(`  ${err.message}`);
      console.log("  (continuing — likely objects that already exist)");
    }
  }

  await client.end();
  console.log(hadError ? "\nFinished with warnings (see above)." : "\nSchema applied cleanly. ✅");
  console.log(
    "\nNext: create one owner user in the Supabase dashboard (Authentication → Add user,\n" +
      "with 'Auto Confirm User' on), then put the API URL + anon key in .env.local and set VITE_DEMO=0.",
  );
  process.exit(hadError ? 1 : 0);
}

run().catch((err) => {
  console.error("\nConnection/apply failed:", err.message);
  console.error(
    "\nIf this is a network/IPv6 issue, use the Supabase IPv4 pooler URL instead\n" +
      "(Dashboard → Project Settings → Database → Connection string → 'Session' / pooler,\n" +
      "host aws-0-<region>.pooler.supabase.com), or paste both .sql files into the SQL Editor.",
  );
  process.exit(1);
});
