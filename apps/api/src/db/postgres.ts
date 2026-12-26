import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import type { DB } from './client.ts';
import * as schema from './schema.ts';

export type Open = Promise<{ db: DB; close: () => Promise<void> }>;

/**
 * Hosted servers are always reached over an encrypted connection. With DATABASE_CA, the server's identity is checked as well.
 * Supabase's pooler has two ports, and either address can be pasted in: 5432 keeps one connection per client, which
 * a long-running server and the copy need; 6543 shares connections between requests, which Netlify needs.
 */
export function serverOptions(connectionString: string, shared = false) {
  const url = new URL(connectionString), local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.hostname.endsWith('.pooler.supabase.com')) url.port = shared ? '6543' : '5432';
  url.searchParams.delete('sslmode');
  const ssl = local ? false : config.databaseCa ? { ca: readFileSync(path.resolve(config.root, config.databaseCa), 'utf8') } : { rejectUnauthorized: false };
  return { connectionString: url.toString(), ssl, max: shared ? 4 : 8, connectionTimeoutMillis: 15_000 };
}
async function connect(connectionString: string, shared: boolean) {
  const { default: pg } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pool = new pg.Pool(serverOptions(connectionString, shared));
  // A hosted database may drop idle connections. The pool opens a new one, so this must not stop the app.
  pool.on('error', (e) => console.error('Database connection lost:', e.message));
  return { pool, db: drizzle(pool, { schema }) };
}
/** For Netlify. The tables are prepared during the build, so a request does not wait for that. */
export async function openShared(connectionString: string): Open {
  const { pool, db } = await connect(connectionString, true);
  return { db: db as unknown as DB, close: () => pool.end() };
}
export async function openServer(connectionString: string): Open {
  const { pool, db } = await connect(connectionString, false);
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  await migrate(db, { migrationsFolder: path.resolve(import.meta.dirname, '../../drizzle') });
  return { db: db as unknown as DB, close: () => pool.end() };
}
