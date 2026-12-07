// Caching and rate limits (chapter 10), both in Redis.
import { RedisClient } from 'bun';
import { sql } from './db.ts';

let client: RedisClient | undefined;
const redis = () => (client ??= new RedisClient(process.env.REDIS_URL ?? 'redis://localhost:6379'));

/**
 * The data version: changes whenever a chunk is added or removed.
 * It's part of every cache key, so a new or deleted document never gets a stale cached result.
 */
async function dataVersion() {
  const [{ v }] = await sql`select coalesce(max(id), 0) || '-' || count(*) as v from chunks`;
  return v as string;
}

const keyOf = async (parts: unknown[]) =>
  `rag:cache:${new Bun.CryptoHasher('sha1').update(JSON.stringify([await dataVersion(), ...parts])).digest('hex')}`;

/** Return the cached value for these inputs, or compute it, store it for `ttl` seconds, and return it. */
export async function cached<T>(parts: unknown[], compute: () => Promise<T>, ttl = 3600): Promise<{ value: T; hit: boolean }> {
  const key = await keyOf(parts);
  const stored = await redis().get(key);
  if (stored) return { value: JSON.parse(stored) as T, hit: true };
  const value = await compute();
  await redis().send('SET', [key, JSON.stringify(value), 'EX', String(ttl)]);
  return { value, hit: false };
}

/** The same question, typed a little differently, should hit the same cache entry. */
export const normalize = (question: string) => question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Fixed-window rate limit: at most `limit` requests per `seconds` for one user.
 * INCR counts, EXPIRE starts the window on the first request. Returns whether this request may go ahead.
 */
export async function allow(user: string, limit = 20, seconds = 60): Promise<{ ok: boolean; used: number; retryIn: number }> {
  const key = `rag:limit:${user}`;
  const used = await redis().incr(key);
  if (used === 1) await redis().expire(key, seconds);
  const retryIn = used > limit ? Math.max(1, await redis().ttl(key)) : 0;
  return { ok: used <= limit, used, retryIn };
}
