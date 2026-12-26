import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { fakeSupabase } from './fakeSupabase.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'mp-copytest-'));
Object.assign(process.env, { DATABASE_DRIVER: 'pglite', DATA_DIR: dir, PGLITE_DIR: 'memory://', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '' });
const { openLocal } = await import('../src/db/client.ts');
const { loadStartingRecords } = await import('../src/db/seed.ts');
const { copyRecords, tablesInOrder } = await import('../src/db/copyToSupabase.ts');
const { diskStorage, supabaseStorage } = await import('../src/lib/storage.ts');

const KEY = 'sb_secret_test';
let here: Awaited<ReturnType<typeof openLocal>>, there: typeof here, cloud: Awaited<ReturnType<typeof fakeSupabase>>;
const conn = (x: typeof here) => (x.db as any).$client as { query: (t: string, v?: unknown[]) => Promise<{ rows: any[] }> };
const local = diskStorage(path.join(dir, 'uploads')), remote = (bucket = 'files') => supabaseStorage({ url: `${cloud.url}/`, key: KEY, bucket });
const dump = async (x: typeof here) => { const out: Record<string, string[]> = {}; for (const { name } of tablesInOrder()) out[name] = (await conn(x).query(`select x::text as r from "${name}" x order by 1`)).rows.map((r) => r.r); return out; };
beforeAll(async () => { cloud = await fakeSupabase(KEY); here = await openLocal('memory://'); there = await openLocal('memory://'); await loadStartingRecords(here.db); });
afterAll(async () => { await here.close(); await there.close(); await cloud.close(); rmSync(dir, { recursive: true, force: true }); });

test('every table is copied, and each one after the tables it refers to', async () => {
  const names = tablesInOrder().map((x) => x.name), real = (await conn(here).query(`select table_name from information_schema.tables where table_schema = 'public'`)).rows.map((r) => r.table_name);
  expect([...names].sort()).toEqual(real.sort());
  expect(names.indexOf('users')).toBeLessThan(names.indexOf('tasks')); expect(names.indexOf('work_packs')).toBeLessThan(names.indexOf('tasks'));
});
test('every table is closed to public web access', async () => {
  const open = (await conn(here).query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)).rows;
  expect(open).toEqual([]);
});
test('records and files arrive exactly as they were', async () => {
  const c = conn(here);
  await c.query(`update aircraft set fh = 18240.123456789, serial = 'Ünï "quoted" \\back, {brace}' where registration = 'G-DM01'`);
  await c.query(`update work_packs set notes = E'Line one\\nLine two\\tNULL ''x''', created_at = '2026-10-25 00:30:00.123456+01' where number = 'WP-1043'`);
  await c.query(`update users set skills = array['Cabin', 'has, comma', ''] where name = 'Leah Booth'`);
  await c.query(`update tasks set steps = '[{"text":"Check 3 \\u2264 5 \\"mm\\"","done":false}]' where id = (select id from tasks limit 1)`);
  await c.query(`insert into daily_figures values ('2026-12-01', '{"a": 1.10, "b": null}')`);
  const before = await dump(here), r = await copyRecords(c, conn(there), local, remote());
  expect(await dump(there)).toEqual(before); expect(await dump(here)).toEqual(before);
  expect(r.tables.find((x) => x.name === 'due_items')!.rows).toBe(40);
  expect(r.files).toBeGreaterThan(0); expect(cloud.buckets.get('files')).toMatchObject({ public: false });
  for (const f of readdirSync(path.join(dir, 'uploads'))) expect(cloud.buckets.get('files')!.files.get(f)!.equals(await local.get(f))).toBe(true);
});
test('a database with records is only replaced when asked', async () => {
  await conn(there).query(`update users set name = 'Someone Else' where name = 'Helen Marsh'`);
  await expect(copyRecords(conn(here), conn(there), local, remote())).rejects.toThrow(/already has records: users \(12\)/);
  expect((await conn(there).query(`select 1 from users where name = 'Someone Else'`)).rows).toHaveLength(1);
  await copyRecords(conn(here), conn(there), local, remote(), { replace: true });
  expect(await dump(there)).toEqual(await dump(here));
});
test('a copy that fails half-way leaves the other side as it was', async () => {
  const before = await dump(there), target = conn(there), broken = { query: (t: string, v?: unknown[]) => { if (t.startsWith('insert into public."defects"')) throw new Error('Connection lost'); return target.query(t, v); } };
  await expect(copyRecords(conn(here), broken, local, remote(), { replace: true })).rejects.toThrow('Connection lost');
  expect(await dump(there)).toEqual(before);
  const gone = diskStorage(path.join(dir, 'empty'));
  await expect(copyRecords(conn(here), target, gone, remote(), { replace: true })).rejects.toThrow(/missing from the local folder/);
  expect(await dump(there)).toEqual(before);
});
test('Supabase files: save, replace, read, delete, and clear errors', async () => {
  const s = remote('other'); await s.ready(); await s.ready();
  await s.put('a.pdf', Buffer.from('one'), 'application/pdf'); await s.put('a.pdf', Buffer.from([0, 255, 13, 10, 13, 10, 7]), 'application/pdf');
  expect([...(await s.get('a.pdf'))]).toEqual([0, 255, 13, 10, 13, 10, 7]);
  await s.remove('a.pdf'); await expect(s.get('a.pdf')).rejects.toThrow(/could not read a.pdf/);
  await expect(supabaseStorage({ url: cloud.url, key: 'wrong', bucket: 'other' }).put('b.pdf', Buffer.from('x'), 'application/pdf')).rejects.toThrow(/Invalid key/);
  cloud.buckets.get('other')!.public = true; await expect(s.ready()).rejects.toThrow(/is public/);
});
