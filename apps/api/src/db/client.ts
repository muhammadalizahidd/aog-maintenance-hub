import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { config } from '../config.ts';
import { enableReadCache } from '../lib/readCache.ts';
import { openServer, type Open } from './postgres.ts';
import * as schema from './schema.ts';

/** The rest of the code only sees this type, so it never knows which driver is running. */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
const migrationsFolder = path.resolve(import.meta.dirname, '../../drizzle');

export async function openLocal(dir: string): Open {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  if (!dir.startsWith('memory://')) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  enableReadCache(db as unknown as DB);
  return { db: db as unknown as DB, close: () => client.close() };
}
export async function openDatabase(): Open {
  if (config.driver === 'pglite') return openLocal(config.pgliteDir);
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required when DATABASE_DRIVER=postgres');
  return openServer(config.databaseUrl);
}
