# Maintenance Planning & Work-Pack Assistant

A UK maintenance planning system: dashboard, due list, work packs, task sign-off, document revisions, QA review and audit trail. It starts with an invented fleet and team. It is not a technical logbook or a certified maintenance release system.

## Run it

You need Node.js 22 or later. There is no database to install.

```bash
npm install
npm run build
npm start
```

Open http://127.0.0.1:4000, choose **Sign in** and pick a name.

While developing, use `npm run dev` and open http://localhost:5173.

Records are kept in the `data` folder. Back it up like any other database.

## Settings

Copy `.env.example` to `.env` to change these.

| Setting | Purpose |
|---|---|
| `SIGNING_PIN` | The PIN certifying engineers enter to sign a task. The default is 2468. Change it before others use the system |
| `SESSION_SECRET` | Signs the session cookie |
| `PORT`, `HOST` | Where the server listens |

## Move to Supabase

Supabase keeps the records in PostgreSQL and the uploaded files in private storage. It does not run the app; [Netlify](#deploy-to-netlify) does that.

1. Create a Supabase project. For Netlify choose **East US (Ohio)**, where its functions run unless your plan lets you pick another region.
2. Copy `.env.example` to `.env` and fill in these. Never share them or put them in the web app.

| Setting | Where to find it |
|---|---|
| `DATABASE_URL` | **Connect** at the top of the project, then **Session pooler** or **Transaction pooler**. Either works. Put your database password in it. Characters such as `@`, `#` or `/` in the password must be URL-encoded |
| `SUPABASE_URL` | The project URL, for example `https://abcd.supabase.co` |
| `SUPABASE_SECRET_KEY` | Project settings, API keys, **Secret key** (starts with `sb_secret_`). Not the publishable key |

3. Leave `DATABASE_DRIVER=pglite` for now and stop the app.
4. See what would be copied. This changes nothing:

```bash
npm run supabase:check
```

5. Copy every record and file:

```bash
npm run supabase:copy
```

It creates the tables and the private file bucket, copies everything, then compares each table and file with the original. The records are saved together or not at all, and the `data` folder is only read. It stops if Supabase already has records. To delete those and put yours in their place, run `npm run supabase:copy -- --replace`.

6. Set `DATABASE_DRIVER=postgres` and start the app. The first line it prints should name the Supabase bucket.

Starting the app on an empty database adds the invented starting records, so copy first. To return to the local records, set `DATABASE_DRIVER=pglite`; changes made since are not copied back.

The connection is encrypted. To also check the server's identity, download the certificate from the database settings and set `DATABASE_CA` to its path. Any other PostgreSQL server works too; without the two `SUPABASE_` settings, files stay in the `data` folder.

## Deploy to Netlify

Netlify serves the website and runs the server as a function. Supabase keeps the records and files. The settings are in `netlify.toml`.

1. Follow [Move to Supabase](#move-to-supabase) up to step 5, so your records and files are in Supabase.
2. Put this folder in a **private** Git repository. `.gitignore` already leaves out `.env` and `data`.
3. In Netlify, choose **Add new project**, import the repository and leave the base and package directories empty. The build command and publish folder come from `netlify.toml`.
4. Before the first deploy, add these environment variables, for builds and functions:

| Variable | Value |
|---|---|
| `DATABASE_URL` | The same as in `.env`. Mark it as secret |
| `SUPABASE_URL` | The same as in `.env` |
| `SUPABASE_SECRET_KEY` | The same as in `.env`. Mark it as secret |
| `SESSION_SECRET` | A long random value. Mark it as secret. To make one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SIGNING_PIN` | The PIN for signing tasks. 2468 if left out |

5. Deploy. The build log should say **Supabase is ready, with 12 people on record**, or however many you have.
6. Open `/api/v1/health` on the new address. It should show `"ok":true`.

Good to know:

- After changing a variable, deploy again. Changes do not reach a site that is already running.
- Every push to the main branch updates the live site and, if needed, the tables. It never adds or removes records.
- Uploaded files can be up to 4 MB on Netlify, instead of 10 MB, because of its limit on request size.
- The function runs in Ohio, USA, unless your Netlify plan lets you choose a region. If Supabase is far from it, every page is slower. On a plan that allows it, choose the region nearest Supabase in the function settings in Netlify.
- Do not add `DATABASE_DRIVER` or `PORT` to Netlify, and do not mark `SIGNING_PIN` as secret. Netlify stops the build when a value marked as secret also appears in the code.
- If the site says the system is not available, the function log in Netlify gives the reason.

## Use it on a phone

Open the site address in the phone's browser. To keep it as an app, choose **Add to Home Screen** in the browser's share or options menu. It needs a connection: nothing is saved or signed offline.

To use the phone version on a computer, open `/mobile`, or choose **Mobile view** in the menu under your name. It is the real site running in a phone, so anything saved there is saved for everyone. On an actual phone, `/mobile` opens the normal site.

## Change the colours

The palette button in the top bar offers three themes: Racing green, Navy and gold, and a dark Navy and gold. On a phone it is at the bottom of the menu. Each browser remembers its own choice.

## Test it

```bash
npm run typecheck
npm test          # workflow rules, through the API
npm run build
npm run test:e2e  # one job from sign-in to closure, create/edit/delete for every record, forms, layout and accessibility in Chrome, and one job by touch at phone size
```

Tests ignore `.env`, so they never touch live records. To run `npm test` on a separate PostgreSQL server, set `DATABASE_DRIVER` and `DATABASE_URL` in the terminal. It creates and removes its own test databases.

## Find your way around

| Path | Contents |
|---|---|
| `docs/PRD.md` | What the system must do |
| `docs/IMPLEMENTATION_PLAN.md` | Design brief, screen flow and build plan |
| `docs/ARCHITECTURE.md` | One-page architecture |
| `docs/STATUS.md` | What is built, its limits and what is proposed |
| `docs/SYSTEM_PLAN.md` | The plan behind the dashboard, sign-in and current look |
| `packages/shared` | Validation, permissions, statuses and due calculation |
| `apps/api` | API, workflow rules, database and starting records |
| `apps/web` | React interface |
| `apps/web/art` | Source of the 3D aircraft part images |
| `netlify`, `netlify.toml` | Deployment to Netlify |
| `DESIGN.md` | Colours, type and components |

## Hosting it elsewhere

On a server of your own, set `SIGNING_PIN`, `SESSION_SECRET`, `SECURE_COOKIES=true` and `HOST=0.0.0.0`, and use Supabase or keep the `data` folder on persistent storage.

The system is for internal use and has no passwords, on Netlify or anywhere else: anyone who has the address can open it and sign in as anyone.
"# aog-maintenance-hub" 
