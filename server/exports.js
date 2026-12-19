import DotEnv from "dotenv"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))

// server/.env holds app settings. The Neon CLI writes DATABASE_URL and
// DATABASE_URL_UNPOOLED to the project-root .env.local; load it too.
// dotenv never overrides a variable that is already set, so server/.env wins.
DotEnv.config({ path: resolve(here, ".env") })
DotEnv.config({ path: resolve(here, "../.env.local") })

export const {
  CLIENT_URL,
  PORT,
  NODE_ENV,
  REDIS_URL,
  DATABASE_URL,
  DATABASE_URL_UNPOOLED,
  CLOUD_NAME,
  CLOUD_API_KEY,
  CLOUD_API_SECRET,
  JWT_SECRET,
  LOCAL_PATH_UPLOAD_FILES
} = process.env
