// One way to open a Redis connection (ioredis), for the cache, the queues and the app.
import './env.ts';
import { Redis, type RedisOptions } from 'ioredis';

export const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

/**
 * A new Redis connection. A command fails after one retry instead of waiting for Redis forever, and a lost
 * connection is reported by the commands that fail (not printed again on every reconnect attempt).
 */
export function connectRedis(opts: RedisOptions = {}) {
  const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 1, ...opts });
  redis.on('error', () => {});
  return redis;
}
