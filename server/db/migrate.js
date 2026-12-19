import fs from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import pg from "pg"
import { DATABASE_URL_UNPOOLED } from "../exports.js"

// Migrations need a direct (non-pooled) connection, so use DATABASE_URL_UNPOOLED.
const here = dirname(fileURLToPath(import.meta.url))

if (!DATABASE_URL_UNPOOLED) {
  console.error("DATABASE_URL_UNPOOLED is not set")
  process.exit(1)
}

const client = new pg.Client({ connectionString: DATABASE_URL_UNPOOLED })

try {
  const sql = await fs.readFile(join(here, "schema.sql"), "utf8")
  await client.connect()
  await client.query(sql)
  const { rows } = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
  )
  console.log("schema applied. tables:", rows.map(r => r.table_name).join(", "))
} catch (err) {
  console.error("migration failed:", err.message)
  process.exitCode = 1
} finally {
  await client.end()
}
