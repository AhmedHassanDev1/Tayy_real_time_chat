import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"
import { rateLimit, resetRateLimits } from "../utils/rateLimit.js"

beforeEach(() => resetRateLimits())

test("allows up to max calls then blocks", () => {
  assert.equal(rateLimit("a", 3, 60_000), true)
  assert.equal(rateLimit("a", 3, 60_000), true)
  assert.equal(rateLimit("a", 3, 60_000), true)
  assert.equal(rateLimit("a", 3, 60_000), false)
  assert.equal(rateLimit("a", 3, 60_000), false)
})

test("keys are counted independently", () => {
  assert.equal(rateLimit("x", 1, 60_000), true)
  assert.equal(rateLimit("x", 1, 60_000), false)
  assert.equal(rateLimit("y", 1, 60_000), true)
})

test("window expiry starts a new window", async () => {
  assert.equal(rateLimit("w", 1, 30), true)
  assert.equal(rateLimit("w", 1, 30), false)
  await new Promise(r => setTimeout(r, 50))
  assert.equal(rateLimit("w", 1, 30), true)
})

test("resetRateLimits clears counters", () => {
  assert.equal(rateLimit("r", 1, 60_000), true)
  assert.equal(rateLimit("r", 1, 60_000), false)
  resetRateLimits()
  assert.equal(rateLimit("r", 1, 60_000), true)
})
