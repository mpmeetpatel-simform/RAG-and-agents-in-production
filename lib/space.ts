// Every chapter keeps its own data, under names that start with its id: ch03, ch04, …
//   Qdrant      collection “ch03”, “ch04”
//   Redis       keys “ch04:…”, BullMQ's queues included (“ch04:index:wait”; BullMQ's default prefix is “bull”)
//   files       data/large/ch04/
// So a chapter can be looked at, reset or deleted without touching another: everything it owns starts with its id.
//   Postgres    schema “ch05” (chapter 5), “ch06” (chapter 6), “ch07” (chapter 7), and “ch03”, “ch04”: the Playground's copy of those chapters' Qdrant chunks
import { join } from 'node:path';

export type Space = {
  n: number;
  id: string;                         // ch04
  collection: string;                 // its Qdrant collection
  key: (name: string) => string;      // a Redis key of its own: ch04:files
  dir: string;                        // a folder of its own, for files it writes
};

export function space(n: number): Space {
  const id = `ch${String(n).padStart(2, '0')}`;
  return { n, id, collection: id, key: name => `${id}:${name}`, dir: join(import.meta.dirname, '..', 'data', 'large', id) };
}

export const CH3 = space(3);
export const CH4 = space(4);
export const CH5 = space(5);
export const CH6 = space(6);
export const CH7 = space(7);
