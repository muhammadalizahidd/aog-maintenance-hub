/**
 * Copies every record and file from the local `data` folder to Supabase, then compares the two.
 *
 *   npm run supabase:check             reads both sides and changes nothing
 *   npm run supabase:copy              copies into an empty database
 *   npm run supabase:copy -- --replace deletes the records already there first
 *
 * All records are saved in one transaction, so a failed copy leaves the database as it was. The local folder is only read.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { config } from '../config.ts';
import { diskStorage, supabaseStorage, type Storage } from '../lib/storage.ts';
import * as schema from './schema.ts';

interface Conn { query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }> }
const q = (name: string) => `"${name}"`;

/** Every table in the schema, with the tables it refers to first. */
export function tablesInOrder() {
  const all = new Map(Object.values(schema).filter((v) => v instanceof PgTable).map((x) => { const c = getTableConfig(x); return [c.name, { key: c.columns.find((k) => k.primary)!.name, needs: c.foreignKeys.map((f) => getTableConfig(f.reference().foreignTable).name) }] as const; }));
  const out: { name: string; key: string }[] = [], done = new Set<string>();
  const add = (name: string) => { if (done.has(name)) return; done.add(name); all.get(name)!.needs.forEach(add); out.push({ name, key: all.get(name)!.key }); };
  [...all.keys()].forEach(add);
  return out;
}
/** Row count and a fingerprint of every value in the table, worked out by the database itself. */
async function fingerprint(c: Conn, { name, key }: { name: string; key: string }, columns: string[]) {
  const row = `row(${columns.map(q).join(', ')})::text`;
  const { rows } = await c.query(`select count(*)::int as n, coalesce(md5(string_agg(md5(${row}), '' order by ${q(key)}::text collate "C")), '') as hash from public.${q(name)}`);
  return rows[0] as { n: number; hash: string };
}
const columnsOf = async (c: Conn, name: string) => (await c.query(`select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`, [name])).rows.map((r) => r.column_name as string);
/** The same text form for dates, times and numbers on both sides. */
const settle = async (c: Conn) => { for (const s of [`timezone to 'UTC'`, `datestyle to 'ISO, YMD'`, 'extra_float_digits to 1']) await c.query(`set ${s}`); };
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
async function inGroups<T>(list: T[], fn: (x: T) => Promise<unknown>) { for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(fn)); }

export class CopyError extends Error {}
export interface Result { tables: { name: string; rows: number }[]; files: number }

/** Copies from one database to another that already has the same tables. `target` must be a single connection, because it holds a transaction. */
export async function copyRecords(source: Conn, target: Conn, from: Storage, to: Storage, o: { replace?: boolean; log?: (line: string) => void } = {}): Promise<Result> {
  const log = o.log ?? (() => {}), tables = tablesInOrder(), columns = new Map<string, string[]>();
  await settle(source); await settle(target);
  for (const { name } of tables) {
    const a = await columnsOf(source, name), b = await columnsOf(target, name);
    if (!a.length || a.join() !== b.join()) throw new CopyError(`The table ${name} is different on the two sides, so nothing was copied.`);
    columns.set(name, a);
  }
  const present: string[] = [];
  for (const { name } of tables) { const n = (await target.query(`select count(*)::int as n from public.${q(name)}`)).rows[0].n; if (n) present.push(`${name} (${n})`); }
  if (present.length && !o.replace) throw new CopyError(`The Supabase database already has records: ${present.join(', ')}. Nothing was changed. To delete those and copy yours in their place, run: npm run supabase:copy -- --replace`);

  // Files first: a record must never point at a file that is not there.
  const files = (await source.query('select storage_key as key, mime, name from public.attachments')).rows as { key: string; mime: string; name: string }[];
  const missing: string[] = [], sums = new Map<string, string>();
  for (const f of files) try { sums.set(f.key, sha(await from.get(f.key))); } catch { missing.push(f.name); }
  if (missing.length) throw new CopyError(`These files are missing from the local folder, so nothing was copied: ${missing.join(', ')}`);
  await to.ready();
  await inGroups(files, async (f) => { await to.put(f.key, await from.get(f.key), f.mime); if (sha(await to.get(f.key)) !== sums.get(f.key)) throw new CopyError(`${f.name} did not arrive intact. No records were changed.`); });
  log(`Files: ${files.length} copied and compared.`);

  const result: Result = { tables: [], files: files.length };
  let oldKeys: string[] = [];
  await target.query('begin');
  try {
    await target.query(`lock table ${tables.map((x) => `public.${q(x.name)}`).join(', ')} in access exclusive mode`);
    if (o.replace) {
      oldKeys = (await target.query('select storage_key from public.attachments')).rows.map((r) => r.storage_key);
      await target.query(`truncate table ${tables.map((x) => `public.${q(x.name)}`).join(', ')}`);
    }
    for (const x of tables) {
      const cols = columns.get(x.name)!, list = cols.map(q).join(', '), before = await fingerprint(source, x, cols);
      // Values travel as the database's own text form, so times, decimals and structured values are not rounded or reinterpreted.
      const rows = (await source.query(`select ${cols.map((c) => `${q(c)}::text as ${q(c)}`).join(', ')} from public.${q(x.name)} order by ${q(x.key)}`)).rows;
      const types = (await target.query(`select a.attname, format_type(a.atttypid, a.atttypmod) as type from pg_attribute a where a.attrelid = 'public.${q(x.name)}'::regclass and a.attnum > 0 and not a.attisdropped`)).rows;
      const type = new Map(types.map((r) => [r.attname as string, r.type as string]));
      for (let i = 0; i < rows.length; i += 200) {
        const part = rows.slice(i, i + 200);
        await target.query(`insert into public.${q(x.name)} (${list}) select ${cols.map((c) => `v.${q(c)}::${type.get(c)}`).join(', ')} from unnest(${cols.map((_, n) => `$${n + 1}::text[]`).join(', ')}) as v(${list})`, cols.map((c) => part.map((r) => r[c])));
      }
      const after = await fingerprint(target, x, cols);
      if (after.n !== before.n || after.hash !== before.hash) throw new CopyError(`${x.name} was not the same after copying (${before.n} records here, ${after.n} there). Nothing was saved.`);
      result.tables.push({ name: x.name, rows: after.n });
      log(`${x.name}: ${after.n} records, identical.`);
    }
    await target.query('commit');
  } catch (e) { await target.query('rollback').catch(() => {}); throw e; }
  const kept = new Set(files.map((f) => f.key));
  for (const k of oldKeys.filter((k) => !kept.has(k))) await to.remove(k).catch(() => log(`The replaced file ${k} could not be deleted from storage.`));
  return result;
}

async function main() {
  const check = process.argv.includes('--check'), replace = process.argv.includes('--replace');
  if (!config.databaseUrl || !config.supabase.url) throw new CopyError('Fill in DATABASE_URL, SUPABASE_URL and SUPABASE_SECRET_KEY in the .env file first. The README explains where to find them.');
  if (!existsSync(path.join(config.pgliteDir, 'PG_VERSION'))) throw new CopyError(`There are no local records in ${config.pgliteDir}.`);
  // Copying the folder while the app writes to it could catch it half-way through a change.
  const running = await fetch(`http://127.0.0.1:${config.port}/api/v1/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json() as Promise<any>).catch(() => null);
  if (running?.database === 'pglite') throw new CopyError(`The app is running on port ${config.port}. Stop it first, so no change is missed, then run this again.`);

  const { openLocal } = await import('./client.ts'), { openServer, serverOptions } = await import('./postgres.ts');
  const { default: pg } = await import('pg');
  const temp = mkdtempSync(path.join(tmpdir(), 'mp-copy-')), to = supabaseStorage(config.supabase);
  try {
    cpSync(config.pgliteDir, temp, { recursive: true });
    const local = await openLocal(temp), source = (local.db as any).$client as Conn;
    try {
      const target = new pg.Client(serverOptions(config.databaseUrl));
      await target.connect();
      try {
        if (check) {
          console.log('Connected to the Supabase database. Nothing will be changed.\n');
          for (const x of tablesInOrder()) {
            const here = (await source.query(`select count(*)::int as n from public.${q(x.name)}`)).rows[0].n, made = (await target.query('select to_regclass($1) as t', [`public.${x.name}`])).rows[0].t;
            const cols = await columnsOf(source, x.name);
            await settle(source); await settle(target);
            const same = made && (await columnsOf(target, x.name)).join() === cols.join(), a = await fingerprint(source, x, cols), b = same ? await fingerprint(target, x, cols) : null;
            console.log(`${x.name.padEnd(20)} here ${String(here).padStart(6)}   Supabase ${String(b ? b.n : made ? 'different table' : 'no table yet').padStart(6)}   ${b && b.hash === a.hash ? 'identical' : ''}`);
          }
          return;
        }
        // Creates the tables on a new project, and brings older ones up to date.
        await (await openServer(config.databaseUrl)).close();
        const r = await copyRecords(source, target, diskStorage(config.uploadDir), to, { replace, log: console.log });
        console.log(`\nDone. ${r.tables.reduce((n, x) => n + x.rows, 0)} records in ${r.tables.length} tables and ${r.files} files are in Supabase, and each one matches the local copy.\nTo use them, set DATABASE_DRIVER=postgres in .env and start the app.`);
      } finally { await target.end(); }
    } finally { await local.close(); }
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await main().catch((e) => { console.error(`\n${e instanceof CopyError ? e.message : `The copy stopped: ${e.message || e.code || e}`}`); process.exitCode = 1; });
