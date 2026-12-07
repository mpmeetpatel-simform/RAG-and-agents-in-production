// BullMQ queues on Redis (chapter 5). Every queue and worker in the course connects the same way.
// BullMQ talks to Redis through Bun's built-in Redis client: nothing extra to install.
import { RedisClient } from 'bun';
import { createBunRedisClient, Queue, QueueEvents, RedisConnection, Worker, type Processor, type WorkerOptions } from 'bullmq';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
// Each queue, worker and listener gets its own connection (a waiting worker blocks its connection).
RedisConnection.clientFactory = () => createBunRedisClient(new RedisClient(REDIS_URL));
const connection = {};

export const makeQueue = <T = unknown>(name: string) => new Queue<T>(name, { connection });
export const makeEvents = (name: string) => new QueueEvents(name, { connection });
export const makeWorker = <T = unknown, R = unknown>(name: string, fn: Processor<T, R>, opts: Omit<WorkerOptions, 'connection'> = {}) =>
  new Worker<T, R>(name, fn, { connection, ...opts });

/** Wait until no job is waiting, running or scheduled for a retry. */
export async function waitUntilDone(queue: Queue) {
  for (;;) {
    const c = await queue.getJobCounts('waiting', 'active', 'delayed', 'prioritized', 'waiting-children');
    if (Object.values(c).every(n => n === 0)) return;
    await Bun.sleep(100);
  }
}
