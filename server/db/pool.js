import pg from "pg"
import { DATABASE_URL } from "../exports.js"

// Neon pooled connection (PgBouncer, hostname contains "-pooler").
// Good for the app's query traffic. Migrations use DATABASE_URL_UNPOOLED.
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is not set")
}

export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  // also bounds the wait for a free connection: 5s failed sends during a load spike
  connectionTimeoutMillis: 10000,
  query_timeout: 15000
})

pool.on("error", err => console.log("Postgres pool error", err.message))

export const query = (text, params) => pool.query(text, params)

export async function transaction(work) {
  const client = await pool.connect()
  let broken
  try {
    await client.query("BEGIN")
    const result = await work((text, params) => client.query(text, params))
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK").catch(err => { broken = err })
    throw error
  } finally {
    client.release(broken)
  }
}
