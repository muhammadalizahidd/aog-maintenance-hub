# Architecture

```text
Browser: React app
    │  JSON over HTTP, signed session cookie
    ▼
Fastify API ── checks session, permission and input
    │
    ▼
Services ── workflow rules, sign-off, revision impact, closure
    │            │                 │
    │            │                 └─ Assistant provider (rules and search; receives facts, returns text)
    │            └─ File storage (local folder, or a private Supabase bucket)
    ▼
Drizzle ORM ── one PostgreSQL schema
    ├─ PGlite: PostgreSQL inside Node, the default
    └─ PostgreSQL server: set two environment variables
```

- **One set of rules.** Schemas, statuses and permissions live in `packages/shared` and are used by the interface and the API. The API always decides.
- **One set of figures.** `GET /overview` supplies the dashboard and the key figures on every screen, so numbers agree.
- **Audit.** Each change and its audit event are saved in the same transaction.
- **Conflicts.** Editable records carry a version number, so a stale save is refused rather than overwriting newer work.
- **Assistant boundary.** Procedure search reads only current sections of approved documents. No assistant route can sign, release or close.
- **Guidance.** The API works out the next step for each pack and person from the same rules that allow or refuse an action, so the guidance and the rules agree.
- **Hosting.** On Netlify the website is served as files and `netlify/server.mts` passes each `/api` request to the same Fastify app, running as a function, in Ohio unless another region is chosen. Records and files are in Supabase, because a function keeps nothing between runs.
- **Database access.** Row level security is on for every table with no policies, so Supabase's public web interface cannot reach them. Only the API can.

## Known limits

- With PGlite, run one API process. It keeps shared read results in memory until the next write. This is switched off for PostgreSQL.
- Most lists are filtered and paged in the API after reading the table. That suits a small operation. Move this work into SQL before loading large volumes; the audit trail already does so.
- With Supabase, files go to a private bucket through `apps/api/src/lib/storage.ts`. Otherwise they stay on the server's disk.
