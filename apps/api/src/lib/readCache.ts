import type { DB } from '../db/client.ts';

/**
 * Keeps shared read results until the next write. Only used with PGlite, where this process is the
 * only writer, so results can never be out of date. A PostgreSQL server is never registered here,
 * because other API instances could change the data.
 */
const roots = new WeakMap<object, Map<string, Promise<unknown>>>();
export const enableReadCache = (db: DB) => { roots.set(db, new Map()); };
/** Call after any write. Reads that are still running finish into the old map and are not reused. */
export const clearReadCache = (db: DB) => { if (roots.has(db)) roots.set(db, new Map()); };
/** Transactions have their own db object, so they always read directly. */
export function cachedRead<T>(db: DB, key: string, read: () => Promise<T>): Promise<T> {
  const cache = roots.get(db);
  if (!cache) return read();
  const hit = cache.get(key);
  if (hit) return hit as Promise<T>;
  const p = read();
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}
