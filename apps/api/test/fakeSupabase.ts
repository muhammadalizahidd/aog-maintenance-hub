import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Stands in for Supabase file storage, using the same addresses. It keeps files in memory and refuses a wrong key. */
export async function fakeSupabase(key: string, port = 0) {
  const buckets = new Map<string, { public: boolean; files: Map<string, Buffer> }>();
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer);
    let body = Buffer.concat(parts);
    const send = (status: number, value: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value)); };
    if (req.headers.apikey !== key || req.headers.authorization !== `Bearer ${key}`) return send(403, { statusCode: '403', error: 'Unauthorized', message: 'Invalid key' });
    const url = decodeURIComponent(req.url!.split('?')[0]!).replace('/storage/v1/', ''), [kind, name, ...rest] = url.split('/');
    if (kind === 'bucket' && req.method === 'POST') { const b = JSON.parse(body.toString()); buckets.set(b.id, { public: b.public, files: new Map() }); return send(200, { name: b.id }); }
    const bucket = buckets.get(name!);
    if (!bucket) return send(404, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
    if (kind === 'bucket') return send(200, { id: name, name, public: bucket.public });
    const file = rest.join('/');
    if (req.method === 'POST' || req.method === 'PUT') {
      if (bucket.files.has(file) && req.headers['x-upsert'] !== 'true') return send(409, { message: 'The resource already exists' });
      const boundary = /boundary=(.+)$/.exec(req.headers['content-type'] ?? '')?.[1];
      if (boundary) { const at = body.lastIndexOf('\r\n\r\n', body.lastIndexOf(`\r\n--${boundary}--`)); body = body.subarray(at + 4, body.lastIndexOf(`\r\n--${boundary}--`)); }
      bucket.files.set(file, Buffer.from(body)); return send(200, { Id: 'x', Key: `${name}/${file}` });
    }
    if (req.method === 'DELETE') { for (const p of JSON.parse(body.toString()).prefixes) bucket.files.delete(p); return send(200, []); }
    const data = bucket.files.get(file);
    if (!data) return send(404, { statusCode: '404', message: 'Object not found' });
    res.writeHead(200, { 'content-type': 'application/pdf' }).end(data);
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', () => r()));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, buckets, close: () => new Promise<void>((r) => { server.close(() => r()); server.closeAllConnections(); }) };
}
