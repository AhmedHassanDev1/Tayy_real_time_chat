import http from "node:http"
import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import { ApolloServer } from "@apollo/server"
import { unwrapResolverError } from "@apollo/server/errors"
import { expressMiddleware } from "@as-integrations/express4"
import { GraphQLError } from "graphql"
import graphqlUploadExpress from "graphql-upload/graphqlUploadExpress.mjs"

import Auth from "./routers/auth.js"
import resolvers from "./resolvers/index.js"
import typeDefs from "./schema/index.js"
import context from "./context.js"
import { attachSockets, presenceSettled } from "./Socket.IO.js"
import { CLIENT_URL, IS_PROD, TRUST_PROXY } from "./exports.js"
import { query, redis, pool } from "./models/index.js"
import { authenticate, tokenFromRequest } from "./utils/session.js"
import { MAX_FILES, MAX_FILE_BYTES } from "./utils/uploads.js"
import { AppError } from "./utils/errors.js"
import { log } from "./utils/log.js"

// Caps aliased repeats of expensive operations in one request.
const limitRootFields = context => {
  let count = 0
  return {
    Field(node) {
      const parent = context.getParentType()
      const schema = context.getSchema()
      if (parent && (parent === schema.getQueryType() || parent === schema.getMutationType()) && ++count === 11) {
        context.reportError(new GraphQLError("too many operations in one request", { nodes: node }))
      }
    }
  }
}

const CLIENT_ERRORS = ["GRAPHQL_PARSE_FAILED", "GRAPHQL_VALIDATION_FAILED", "BAD_USER_INPUT", "BAD_REQUEST", "UNAUTHENTICATED"]

function formatError(formatted, error) {
  const original = unwrapResolverError(error)
  if (original instanceof AppError || formatted.extensions?.code === "RATE_LIMITED") return formatted
  if (CLIENT_ERRORS.includes(formatted.extensions?.code)) return formatted
  log("error", "graphql request failed", { error: original?.message, path: formatted.path?.join(".") })
  return { message: "Internal server error", path: formatted.path, extensions: { code: "INTERNAL_SERVER_ERROR" } }
}

export async function createApp() {
  const app = express()
  const httpServer = http.createServer(app)
  app.disable("x-powered-by")
  if (TRUST_PROXY) app.set("trust proxy", Number(TRUST_PROXY) || TRUST_PROXY)

  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store"
    })
    if (IS_PROD) res.set("Strict-Transport-Security", "max-age=31536000")
    const started = Date.now()
    const path = req.path
    res.on("finish", () => log("info", "request", { method: req.method, path, status: res.statusCode, ms: Date.now() - started }))
    next()
  })
  app.use(cors({ origin: CLIENT_URL, credentials: true }))
  // Cookie authentication: refuse state changes coming from any other site.
  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin && origin !== CLIENT_URL && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      return res.status(403).json({ message: "origin not allowed" })
    }
    next()
  })

  app.get("/health", (req, res) => res.json({ status: "ok" }))
  app.get("/ready", async (req, res) => {
    try {
      await Promise.all([query("SELECT 1"), redis.ping()])
      res.json({ status: "ready" })
    } catch (error) {
      log("error", "not ready", { error: error.message })
      res.status(503).json({ status: "unavailable" })
    }
  })

  app.use(cookieParser())
  app.use("/auth", express.json({ limit: "16kb" }), Auth)

  const apollo = new ApolloServer({
    typeDefs,
    resolvers,
    formatError,
    csrfPrevention: true,
    introspection: !IS_PROD,
    includeStacktraceInErrorResponses: false,
    validationRules: [limitRootFields],
    parseOptions: { maxTokens: 2000 },
    stopOnTerminationSignals: false
  })
  await apollo.start()

  app.use("/graphql",
    // nobody gets to stream files to disk before proving who they are
    async (req, res, next) => {
      if (!req.is("multipart/form-data")) return next()
      try {
        if (await authenticate(tokenFromRequest(req))) return next()
        res.status(401).json({ errors: [{ message: "authentication required", extensions: { code: "UNAUTHENTICATED" } }] })
      } catch (error) {
        next(error)
      }
    },
    graphqlUploadExpress({ maxFileSize: MAX_FILE_BYTES, maxFiles: MAX_FILES, maxFieldSize: 100_000 }),
    express.json({ limit: "100kb" }),
    expressMiddleware(apollo, { context }))

  app.use((req, res) => res.status(404).json({ message: "this route not found" }))
  app.use((error, req, res, next) => {
    const status = error.status ?? error.statusCode ?? 500
    if (status >= 500) log("error", "request failed", { path: req.path, error: error.message })
    if (res.headersSent) return next(error)
    res.status(status).json({ message: status >= 500 ? "Internal server error" : "Bad request" })
  })

  const io = attachSockets(httpServer)

  async function close() {
    await new Promise(resolve => io.close(resolve))
    await presenceSettled()
    await apollo.stop()
    await pool.end()
    if (redis.isOpen) await redis.quit()
  }

  return { app, httpServer, io, close }
}
