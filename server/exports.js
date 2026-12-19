import DotEnv from "dotenv"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { tmpdir } from "node:os"
import { sep } from "node:path"

const here = dirname(fileURLToPath(import.meta.url))

// server/.env holds app settings. The Neon CLI writes DATABASE_URL and
// DATABASE_URL_UNPOOLED to the project-root .env.local; load it too.
// dotenv never overrides a variable that is already set, so server/.env wins.
DotEnv.config({ path: resolve(here, ".env") })
DotEnv.config({ path: resolve(here, "../.env.local") })

export const {
  CLIENT_URL,
  NODE_ENV,
  DATABASE_URL,
  DATABASE_URL_UNPOOLED,
  CLOUD_NAME,
  CLOUD_API_KEY,
  CLOUD_API_SECRET,
  JWT_SECRET,
  COOKIE_DOMAIN,
  TRUST_PROXY
} = process.env

export const PORT = process.env.PORT || 8000
export const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379"
export const IS_PROD = NODE_ENV === "production"
export const LOCAL_PATH_UPLOAD_FILES = process.env.LOCAL_PATH_UPLOAD_FILES || tmpdir() + sep

// Fail at startup, naming the variable but never its value.
export function assertEnv() {
  const required = ["CLIENT_URL", "DATABASE_URL", "JWT_SECRET"]
  if (IS_PROD) required.push("CLOUD_NAME", "CLOUD_API_KEY", "CLOUD_API_SECRET")
  const missing = required.filter(name => !process.env[name])
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`)
  if (IS_PROD && JWT_SECRET.length < 32) throw new Error("JWT_SECRET must be at least 32 characters in production")
}
