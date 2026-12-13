// BullMQ queues on Redis (chapter 5). Every queue and worker in the course connects the same way.
// BullMQ talks to Redis through ioredis.
import { setTimeout as sleep } from 'node:timers/promises';
import { createIORedisClient, Queue, QueueEvents, RedisConnection, Worker, type Processor, type WorkerOptions } from 'bullmq';
import { connectRedis } from './redis.ts';

// Each queue, worker and listener gets its own connection (a waiting worker blocks its connection).
// maxRetriesPerRequest: null is what BullMQ needs: a worker's blocking wait must never time out.
RedisConnection.clientFactory = () => createIORedisClient(connectRedis({ maxRetriesPerRequest: null }));
const connection = {};

// `prefix` is the start of every Redis key of the queue: a chapter's id (lib/space.ts), so “ch05:index:wait”.
// A queue, its workers and its listeners must use the same prefix. Without one, BullMQ uses “bull”.
export const makeQueue = <T = unknown>(name: string, prefix?: string) => new Queue<T>(name, { connection, prefix });
export const makeEvents = (name: string, prefix?: string) => new QueueEvents(name, { connection, prefix });
export const makeWorker = <T = unknown, R = unknown>(name: string, fn: Processor<T, R>, opts: Omit<WorkerOptions, 'connection'> = {}) =>
  new Worker<T, R>(name, fn, { connection, ...opts });

/** Wait until no job is waiting, running or scheduled for a retry. */
export async function waitUntilDone(queue: Queue) {
  for (;;) {
    const c = await queue.getJobCounts('waiting', 'active', 'delayed', 'prioritized', 'waiting-children');
    if (Object.values(c).every(n => n === 0)) return;
    await sleep(100);
  }
}
