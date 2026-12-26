import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { buildApp } from './app.ts';
import { config } from './config.ts';
import { openDatabase } from './db/client.ts';
import * as t from './db/schema.ts';
import { loadStartingRecords } from './db/seed.ts';
import { storage } from './lib/storage.ts';

const portFree = () => new Promise<boolean>((resolve) => {
  const probe = createServer().once('error', () => resolve(false)).once('listening', () => probe.close(() => resolve(true)));
  probe.listen(config.port, config.host);
});
// Checked before the database opens, because two copies of the app on one PGlite folder can damage it.
// The retries give a restarting `npm run dev` time to let go of the port.
for (let tries = 10; !(await portFree()); tries--) {
  if (!tries) { console.error(`Port ${config.port} is in use. The app may already be running: open http://localhost:${config.port}, or set PORT in .env.`); process.exit(1); }
  await wait(300);
}

const { db, close } = await openDatabase();
await storage.ready();
if (!(await db.select({ id: t.users.id }).from(t.users).limit(1)).length) { await loadStartingRecords(db); console.log('Starting records created.'); }
const app = await buildApp(db);
await app.listen({ port: config.port, host: config.host });
console.log(`API ready at http://${config.host}:${config.port} (${config.driver}, files in ${storage.name})`);

let stopping = false;
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { if (stopping) return; stopping = true; await app.close(); await close(); process.exit(0); });
