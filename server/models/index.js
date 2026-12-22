import { pool, query, transaction } from "../db/pool.js";

// Presence (who is online) lives in process memory: it only matters while this process is up.
// shortcut: lost on restart and not shared between instances; move to Redis if the server ever runs more than one.
const counts = new Map()
const memory = {
  isOpen: false,
  isReady: true,
  once() {},
  ping: async () => "PONG",
  quit: async () => {},
  del: async () => { counts.clear() },
  flushDb: async () => { counts.clear() },
  hIncrBy: async (_key, id, delta) => { const n = (counts.get(id) || 0) + delta; counts.set(id, n); return n },
  hDel: async (_key, id) => { counts.delete(id) },
  hGet: async (_key, id) => (counts.has(id) ? String(counts.get(id)) : null),
  hmGet: async (_key, ids) => ids.map(id => (counts.has(id) ? String(counts.get(id)) : null)),
}

export { pool, query, transaction, memory as redis }
