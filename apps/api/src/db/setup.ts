/** Run by Netlify before each production release: creates or updates the tables and the private file bucket. It never adds or removes records. */
import { config } from '../config.ts';
import { supabaseStorage } from '../lib/storage.ts';
import { openServer } from './postgres.ts';
import * as t from './schema.ts';

const missing = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SESSION_SECRET'].filter((k) => !process.env[k]);
try {
  if (missing.length) throw new Error(`add ${missing.join(', ')} to the site's environment variables in Netlify, then deploy again.`);
  const { db, close } = await openServer(config.databaseUrl!);
  await supabaseStorage(config.supabase).ready();
  const people = (await db.select({ id: t.users.id }).from(t.users)).length;
  await close();
  console.log(`Supabase is ready, with ${people} people on record.${people ? '' : ' Nobody can sign in until records are copied with: npm run supabase:copy'}`);
} catch (e) { console.error(`Supabase could not be prepared: ${(e as Error).message || (e as { code?: string }).code}`); process.exit(1); }
