import fs from "node:fs/promises"
import { fileURLToPath, pathToFileURL } from "node:url"
import { dirname, join } from "node:path"
import pg from "pg"
import { DATABASE_URL_UNPOOLED } from "../exports.js"

const here = dirname(fileURLToPath(import.meta.url))

// schema.sql is idempotent; each file in migrations/ runs once, inside a transaction.
export async function migrate(connectionString) {
  const client = new pg.Client({ connectionString })
  await client.connect()
  const applied = []
  try {
    await client.query("BEGIN")
    await client.query("SELECT pg_advisory_xact_lock(727271)")
    await client.query(await fs.readFile(join(here, "schema.sql"), "utf8"))
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())")
    const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map(r => r.name))
    for (const name of (await fs.readdir(join(here, "migrations"))).sort()) {
      if (!name.endsWith(".sql") || done.has(name)) continue
      await client.query(await fs.readFile(join(here, "migrations", name), "utf8"))
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name])
      applied.push(name)
    }
    await client.query("COMMIT")
    return applied
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {})
    throw error
  } finally {
    await client.end()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Migrations need a direct (non-pooled) connection.
  if (!DATABASE_URL_UNPOOLED) {
    console.error("DATABASE_URL_UNPOOLED is not set")
    process.exit(1)
  }
  migrate(DATABASE_URL_UNPOOLED)
    .then(applied => console.log("migrations applied:", applied.join(", ") || "none"))
    .catch(err => {
      console.error("migration failed:", err.message)
      process.exitCode = 1
    })
}
