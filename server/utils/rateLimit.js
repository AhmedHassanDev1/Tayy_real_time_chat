// shortcut: per-process memory; move to Redis if the server runs more than one instance.
const SWEEP_MS = 60_000
const buckets = new Map()
let nextSweep = 0

// Fixed window: at most `max` calls per `windowMs` for `key`. True if allowed.
export function rateLimit(key, max, windowMs) {
  const now = Date.now()
  if (now >= nextSweep) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k)
    nextSweep = now + SWEEP_MS
  }
  let b = buckets.get(key)
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs }
    buckets.set(key, b)
  }
  b.count += 1
  return b.count <= max
}

export function resetRateLimits() {
  buckets.clear()
  nextSweep = 0
}
