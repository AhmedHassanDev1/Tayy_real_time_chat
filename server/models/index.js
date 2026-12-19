import { createClient } from 'redis';
import { REDIS_URL } from "../exports.js";
import { pool, query, transaction } from "../db/pool.js";

// Fail fast while Redis is down instead of queueing commands (it only holds presence).
const client = createClient({url:REDIS_URL, disableOfflineQueue:true})

client.on('error', err => console.log('Redis Client Error', err.message));

client.connect().catch(err => console.log('Redis connect failed', err.message));

export {pool,
        query,
        transaction,
        client as redis}
