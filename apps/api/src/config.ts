import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Netlify runs the server as one bundled file, where the project folders do not exist. */
const root = path.resolve(import.meta.dirname ?? process.cwd(), '../../..');
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const dataDir = path.resolve(root, process.env.DATA_DIR || 'data');

function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(dataDir, 'session-secret');
  if (!existsSync(file)) { mkdirSync(dataDir, { recursive: true }); writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 }); }
  return readFileSync(file, 'utf8');
}

const supabase = { url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_SECRET_KEY || '', bucket: process.env.SUPABASE_BUCKET || 'maintenance-files' };
if (!supabase.url !== !supabase.key) throw new Error('Set both SUPABASE_URL and SUPABASE_SECRET_KEY in .env, or neither.');

export const config = {
  supabase, databaseCa: process.env.DATABASE_CA,
  root, dataDir, sessionSecret,
  driver: process.env.DATABASE_DRIVER === 'postgres' ? ('postgres' as const) : ('pglite' as const),
  databaseUrl: process.env.DATABASE_URL,
  pgliteDir: process.env.PGLITE_DIR || path.join(dataDir, 'pglite'),
  uploadDir: path.join(dataDir, 'uploads'),
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '127.0.0.1',
  signingPin: process.env.SIGNING_PIN || '2468',
  /** Netlify accepts smaller uploads than a server of our own. */
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
  secureCookies: process.env.SECURE_COOKIES === 'true',
};
