import express from "express"
import { Signup, Login, LogOut, Me } from "../Services/authService.js"
import { AppError } from "../utils/errors.js"
import { log } from "../utils/log.js"

let Router=express.Router()

// Express 4 does not catch rejected promises, so each handler forwards its error.
const route = fn => (req, res, next) => fn(req, res).catch(next)

Router.post("/signup", route(Signup))

Router.post("/login", route(Login))

Router.delete("/logout", route(LogOut))

Router.get("/me", route(Me))

Router.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err instanceof AppError) return res.status(err.status).json({ message: err.message })
  log("error", "auth request failed", { route: req.path, error: err?.message })
  res.status(500).json({ message: "Internal server error" })
})

export default Router
