import { build } from 'esbuild';

await build({
  entryPoints: ['netlify/server.mts'], outfile: 'netlify/dist/server.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'warning',
  external: ['pg-native', '@electric-sql/pglite'],
  // Some packages still use require(), __filename and __dirname, which a module does not have by itself.
  // Netlify adds its own __filename and __dirname to the finished file, so these need other names or the function cannot load.
  define: { __filename: 'serverFile', __dirname: 'serverFolder' },
  banner: { js: "import { createRequire as makeRequire } from 'node:module'; import { fileURLToPath as toPath } from 'node:url'; const require = makeRequire(import.meta.url), serverFile = toPath(import.meta.url), serverFolder = toPath(new URL('.', import.meta.url));" },
  plugins: [{
    // Netlify serves the website itself. Left in, this package makes Netlify search the whole build machine for files to add.
    name: 'leave-out-static', setup(b) {
      b.onResolve({ filter: /^@fastify\/static$/ }, () => ({ path: 'static', namespace: 'left-out' }));
      b.onLoad({ filter: /.*/, namespace: 'left-out' }, () => ({ contents: 'export default async () => {};' }));
    },
  }],
});
