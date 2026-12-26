import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** Each test file gets its own database, on whichever driver is configured. */
export async function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), 'mp-test-'));
  process.env.DATA_DIR = dir;
  process.env.PGLITE_DIR = 'memory://';
  // Tests never read the database or file settings in .env, which may point at live records.
  process.env.DATABASE_DRIVER ||= 'pglite'; process.env.SUPABASE_URL = ''; process.env.SUPABASE_SECRET_KEY = '';
  let dropDb = async () => {};
  if (process.env.DATABASE_DRIVER === 'postgres') {
    const { default: pg } = await import('pg');
    const base = new URL(process.env.DATABASE_URL!), name = `mp_test_${Math.random().toString(36).slice(2, 10)}`, admin = base.toString();
    const run = async (q: string) => { const c = new pg.Client({ connectionString: admin }); await c.connect(); await c.query(q); await c.end(); };
    await run(`create database ${name}`);
    base.pathname = `/${name}`;
    process.env.DATABASE_URL = base.toString();
    dropDb = () => run(`drop database ${name} with (force)`);
  }
  const { openDatabase } = await import('../src/db/client.ts');
  const { loadStartingRecords, seedId } = await import('../src/db/seed.ts');
  const { buildApp } = await import('../src/app.ts');
  const { db, close } = await openDatabase();
  await loadStartingRecords(db);
  const app = await buildApp(db);
  const cookies = new Map<string, string>();
  async function as(name: string) {
    if (!cookies.has(name)) {
      const r = await app.inject({ method: 'POST', url: '/api/v1/session', payload: { userId: seedId(name) } });
      cookies.set(name, String(r.headers['set-cookie']).split(';')[0]!);
    }
    const call = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => {
      const r = await app.inject({ method, url: `/api/v1${url}`, headers: { cookie: cookies.get(name)! }, ...(payload && { payload }) });
      return { status: r.statusCode, body: r.json() as any };
    };
    return { get: (u: string) => call('GET', u), post: (u: string, b: object = {}) => call('POST', u, b), patch: (u: string, b: object) => call('PATCH', u, b), del: (u: string) => call('DELETE', u),
      upload: async (ownerType: string, ownerId: string, formType = '', content = '%PDF-1.4 test', name2 = 'f.pdf') => {
        const b = 'XBOUNDARYX', field = (k: string, v: string) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`;
        const r = await app.inject({ method: 'POST', url: '/api/v1/attachments', headers: { cookie: cookies.get(name)!, 'content-type': `multipart/form-data; boundary=${b}` }, payload: `${field('ownerType', ownerType)}${field('ownerId', ownerId)}${field('formType', formType)}--${b}\r\nContent-Disposition: form-data; name="file"; filename="${name2}"\r\nContent-Type: application/pdf\r\n\r\n${content}\r\n--${b}--\r\n` });
        return { status: r.statusCode, body: r.json() as any };
      } };
  }
  return { as, app, db, id: seedId, done: async () => { await app.close(); await close(); await dropDb(); rmSync(dir, { recursive: true, force: true }); } };
}
export const PEOPLE = { planner: 'Helen Marsh', tech: 'Sam Whitlock', ce: 'Priya Nair', ce2: 'Daniel Frost', expired: 'Marta Zielinska', qa: 'Ruth Calder', viewer: 'George Lane', avionics: 'Aisha Rahman', tom: 'Tom Hale' };
