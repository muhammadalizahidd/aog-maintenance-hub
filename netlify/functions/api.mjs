// The server itself is netlify/server.mts. `npm run build:netlify` packs it, with everything it needs, into netlify/dist.
export { default } from '../dist/server.mjs';

// No region is set, because Netlify only allows that on some paid plans. It then runs in Ohio, USA (the default).
// Keep the Supabase project close to it: every page makes several trips to the database.
export const config = { path: '/api/*' };
