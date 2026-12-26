// The server itself is netlify/server.mts. `npm run build:netlify` packs it, with everything it needs, into netlify/dist.
export { default } from '../dist/server.mjs';

// London, to sit beside a Supabase project in London. Change both together: every page makes several trips to the database.
export const config = { path: '/api/*', region: 'lhr' };
