import { assertEnv, PORT } from "./exports.js"
import { log } from "./utils/log.js"

assertEnv()
const { createApp } = await import("./app.js")
const { redis } = await import("./models/index.js")

const { httpServer, close } = await createApp()

// Counts left over from a previous run would show everyone as online.
const resetPresence = () => redis.del("onlineUsers").catch(error => log("error", "presence reset failed", { error: error.message }))
if (redis.isReady) await resetPresence()
else redis.once("ready", resetPresence)

httpServer.listen(PORT, () => log("info", "server listening", { port: Number(PORT) }))

let stopping = false
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (stopping) return
    stopping = true
    log("info", "shutting down", { signal })
    setTimeout(() => process.exit(1), 10_000).unref()
    close().then(() => process.exit(0), error => {
      log("error", "shutdown failed", { error: error.message })
      process.exit(1)
    })
  })
}

process.on("unhandledRejection", error => log("error", "unhandled rejection", { error: error?.message }))
