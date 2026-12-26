// Set before the server's own settings are read.
Object.assign(process.env, { DATABASE_DRIVER: 'postgres', SECURE_COOKIES: process.env.SECURE_COOKIES || 'true', MAX_UPLOAD_MB: '4' });

async function start() {
  const missing = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SESSION_SECRET'].filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}`);
  const { openShared } = await import('../apps/api/src/db/postgres.ts');
  const { buildApp } = await import('../apps/api/src/app.ts');
  const { db } = await openShared(process.env.DATABASE_URL!);
  const app = await buildApp(db);
  await app.ready();
  return app;
}
let server: ReturnType<typeof start> | undefined;

/** Passes each request to the same server that runs locally. It stays ready between requests while Netlify keeps it warm. */
export default async (req: Request) => {
  try {
    const app = await (server ??= start()), url = new URL(req.url);
    const r = await app.inject({ method: req.method as 'GET', url: url.pathname + url.search, headers: Object.fromEntries(req.headers), ...(req.body && { payload: Buffer.from(await req.arrayBuffer()) }) });
    const headers = new Headers();
    for (const [k, v] of Object.entries(r.headers)) if (v != null && !/^(connection|transfer-encoding|content-length)$/i.test(k)) for (const x of [v].flat()) headers.append(k, String(x));
    headers.set('Cache-Control', 'no-store');
    return new Response([204, 304].includes(r.statusCode) ? null : new Uint8Array(r.rawPayload), { status: r.statusCode, headers });
  } catch (e) {
    server = undefined;
    console.error('The server could not start:', e);
    return Response.json({ code: 'server', message: 'The system is not available. Check its settings and the function log in Netlify.' }, { status: 503 });
  }
};
