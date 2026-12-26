import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { StorageClient } from '@supabase/storage-js';
import { config } from '../config.ts';

/** Where uploaded files are kept. The records in `attachments` hold the key. */
export interface Storage {
  name: string;
  /** Makes sure there is somewhere to put files. Safe to repeat. */
  ready(): Promise<void>;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
export const diskStorage = (dir: string): Storage => ({
  name: 'local folder',
  ready: async () => { await mkdir(dir, { recursive: true }); },
  put: async (key, data) => { await mkdir(dir, { recursive: true }); await writeFile(path.join(dir, key), data); },
  get: (key) => readFile(path.join(dir, key)),
  remove: (key) => rm(path.join(dir, key), { force: true }),
});
export function supabaseStorage({ url, key: secret, bucket }: typeof config.supabase): Storage {
  const client = new StorageClient(`${url.replace(/\/+$/, '')}/storage/v1`, { apikey: secret, Authorization: `Bearer ${secret}` }), files = client.from(bucket);
  const check = <T>(what: string, r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(`Supabase could not ${what}: ${r.error.message}`); return r.data as NonNullable<T>; };
  return {
    name: `Supabase bucket "${bucket}"`,
    async ready() {
      const { data } = await client.getBucket(bucket);
      if (data?.public) throw new Error(`The Supabase bucket "${bucket}" is public, so anyone could open its files. Make it private first.`);
      if (!data) check('create the file bucket', await client.createBucket(bucket, { public: false, fileSizeLimit: 10 * 1024 * 1024 }));
    },
    put: async (key, data, mime) => { check(`save ${key}`, await files.upload(key, data, { contentType: mime, upsert: true })); },
    get: async (key) => Buffer.from(await check(`read ${key}`, await files.download(key)).arrayBuffer()),
    remove: async (key) => { check(`delete ${key}`, await files.remove([key])); },
  };
}
/** Local records keep local files, even when Supabase settings are present. */
export const storage = config.driver === 'postgres' && config.supabase.url ? supabaseStorage(config.supabase) : diskStorage(config.uploadDir);
