import { createClient } from 'redis';
import { REDIS_URL } from "../exports.js";
import { pool, query } from "../db/pool.js";

const client = createClient({url:REDIS_URL})

client.on('error', err => console.log('Redis Client Error', err));

client.connect();

export {pool,
        query,
        client as redis}
