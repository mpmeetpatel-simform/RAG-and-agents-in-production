// Every chapter keeps its own data, under names that start with its id: ch04, ch05, …
//   Qdrant      collection “ch04”, “ch05”
//   Redis       keys “ch05:…”, BullMQ's queues included (“ch05:index:wait”; BullMQ's default prefix is “bull”)
//   files       data/large/ch05/
// So a chapter can be looked at, reset or deleted without touching another: everything it owns starts with its id.
//   Postgres    schema “ch06” (chapter 6), and “ch04”, “ch05”: the Playground's copy of those chapters' Qdrant chunks
import { join } from 'node:path';

export type Space = {
  n: number;
  id: string;                         // ch05
  collection: string;                 // its Qdrant collection
  key: (name: string) => string;      // a Redis key of its own: ch05:files
  dir: string;                        // a folder of its own, for files it writes
};

export function space(n: number): Space {
  const id = `ch${String(n).padStart(2, '0')}`;
  return { n, id, collection: id, key: name => `${id}:${name}`, dir: join(import.meta.dirname, '..', 'data', 'large', id) };
}

export const CH4 = space(4);
export const CH5 = space(5);
export const CH6 = space(6);
