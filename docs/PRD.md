# PRD: UK Maintenance Planning & Work-Pack Assistant

| | |
|---|---|
| Portfolio reference | Project 04, Aviation AI & Operations Portfolio brief (24 December 2026) |
| Stage | Working system, checked against section 14 |
| Version | 1.0, 26 December 2026 |
| Stack | React, Node.js, PostgreSQL-compatible database |
| Data | The starting organisation, aircraft, people and documents are invented |

> **Claim boundary.** This is not an electronic technical logbook, a certified maintenance release system or approved maintenance data. The assistant never authorises maintenance and never signs for an engineer.

## 1. Summary

UK line and base maintenance teams plan work across due lists, task cards, document revisions, people and sign-off evidence. When these live in separate places, a changed document or an incomplete card may be noticed only at closure.

This system puts that work in one system. A planner turns due maintenance into a work pack, engineers carry it out and record evidence, a qualified engineer signs, and QA reviews and closes the pack. An assistant finds gaps, cites approved procedures and drafts text for people to edit.

**The rule the product is built around:** a revised document is uploaded, the system identifies every task that relies on the changed sections, and the pack cannot close until a person has resolved each one.

### Goals

1. Carry a job all the way through: due item → work pack → assignment → technician notes → QA review → closure.
2. Make it a working system. Records can be created, edited and removed, changes persist, and rules are enforced by the server.
3. Show everyone the state of maintenance on one dashboard, with key figures on every screen.
4. Move to a hosted PostgreSQL server later through configuration and a data load, not a rewrite.
5. Look like a finished product and be comfortable on a normal laptop screen.

### Not in this version

- Certificates of release to service, legally binding electronic signatures or technical log entries
- Integration with airline, MRO, ERP or manufacturer systems
- Parts inventory and purchasing (Project 03) or AOG recovery (Project 02)
- Multiple organisations, billing, self-registration or native mobile apps
- Automatic extraction of content from uploaded PDFs
- Any claim of regulatory approval, compliance or measured savings

## 2. Users and permissions

The front page introduces the product. **Sign in** opens a pop-up listing every active person by role; one click opens the dashboard. **Switch user** in the account menu opens the same pop-up.

| Role | Main job | Works mostly in |
|---|---|---|
| **Planner** | Plans due work, builds packs, assigns people, manages documents | Due list |
| **Technician** | Carries out assigned tasks, records notes, raises defects | Progress board, own tasks |
| **Certifying engineer** | Reviews evidence, signs tasks, defers or verifies defects | Progress board, awaiting sign-off |
| **QA reviewer** | Reviews completed packs, returns or closes them | Review |
| **Operations viewer** | Reads status and reports | Dashboard and Reports |

| Action | Planner | Technician | Certifying engineer | QA reviewer | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| View all records | ✓ | ✓ | ✓ | ✓ | ✓ |
| Manage due items, packs, task cards and assignments | ✓ | | | | |
| Manage documents, aircraft and people | ✓ | | | | |
| Start tasks and record notes or evidence | | Own | Own | | |
| Raise and edit defects | ✓ | ✓ | ✓ | ✓ | |
| Sign a task; defer or verify a defect | | | ✓ | | |
| Resolve a revision flag on an unsigned task | ✓ | | ✓ | | |
| Resolve a revision flag on a signed task | | | ✓ | | |
| Return or close a pack | | | | ✓ | |
| Write shift handovers | ✓ | ✓ | ✓ | | |
| Use the assistant | ✓ | ✓ | ✓ | ✓ | Search only |

The server checks every permission. Hiding a button is not sufficient.

## 3. Navigation

A 244px sidebar holds seven screens, with reference data below them:

1. **Dashboard**
2. **Due list**
3. **Work packs**
4. **Progress**
5. **Documents**
6. **Review** (defects, handovers and QA)
7. **Reports** (operations summary and audit trail)

*Reference data:* Aircraft, People

The top bar holds global search, an **Assistant** button that opens a side panel, and the account menu. Every screen starts with a title, an information icon that explains the screen, and key figures about its records. On lists, a figure can also filter the list below it.

## 4. Features by screen

Priority: **P0** is required, **P1** is included if the P0 scope is stable.

### 4.1 Due list

Shows what is due, on which aircraft, and what still needs planning.

| ID | Requirement | Priority |
|---|---|:-:|
| DUE-1 | Table showing aircraft, task reference, title, source, limit, remaining, projected due date, status and linked pack | P0 |
| DUE-2 | Limits in flight hours (FH), flight cycles (FC), calendar days, or a combination where the first limit reached applies | P0 |
| DUE-3 | Status calculated by the server: Overdue, Due in 7 days, Due in 30 days, Later | P0 |
| DUE-4 | Create, edit, duplicate and delete due items | P0 |
| DUE-5 | Search, sort and filter by aircraft, status, source and planned state; filters stay in the URL | P0 |
| DUE-6 | Select items for one aircraft and create a work pack, or add them to an existing draft | P0 |
| DUE-7 | Import due items from CSV with a row-by-row validation preview; a reference already on the list is refused | P1 |

**Due calculation.** Remaining = last done + interval − current value. FH and FC are converted to a projected date using the aircraft's average daily use. The earliest projected date sets the status. An item is overdue once any remaining value is below zero.

**Sources:** maintenance programme, airworthiness directive, service bulletin, deferred defect, customer request.All starting references are invented.

### 4.2 Work packs and builder

The list shows pack number, aircraft, title, planned dates, station, progress, open issues and status. Opening a pack shows its tasks on the left and the selected task card on the right, so building a pack does not involve moving between pages.

| ID | Requirement | Priority |
|---|---|:-:|
| WP-1 | Create, edit, duplicate and delete draft packs; cancel a released pack with a reason | P0 |
| WP-2 | Add tasks from due items, from task-card templates or manually | P0 |
| WP-3 | Edit, reorder, duplicate and remove task cards | P0 |
| WP-4 | Task card fields: title, ATA chapter, zone, steps, estimated hours, required skill, references, required forms, sign-off type | P0 |
| WP-5 | Link each task to a document section and the revision used | P0 |
| WP-6 | Completeness panel listing missing references, skills, estimates, forms and sign-off settings; each item links to the field | P0 |
| WP-7 | Release a pack only when every blocking gap is resolved | P0 |
| WP-8 | Print view or PDF through the browser, stating that it is not a release to service | P1 |

### 4.3 Progress board and assignment

| ID | Requirement | Priority |
|---|---|:-:|
| PRG-1 | Board columns: Not started, In progress, Blocked, Awaiting sign-off, Signed | P0 |
| PRG-2 | Switch between board and compact table; filter by pack, person, shift and skill | P0 |
| PRG-3 | Assign a person and shift; show each person's assigned hours against available hours | P0 |
| PRG-4 | Prevent assignment when the person lacks the skill or their authorisation has expired, and explain why | P0 |
| PRG-5 | Task panel to start, block with a reason, complete steps, add notes, log hours, attach files and raise a defect | P0 |
| PRG-6 | Submit for sign-off only when steps, notes, hours and required forms are complete | P0 |
| PRG-7 | Certifying engineer signs through the attestation step in section 6 | P0 |
| PRG-8 | Drag cards between permitted columns, with an equivalent menu action for keyboard users | P1 |

Dragging a card never signs it.

### 4.4 Documents and revisions

| ID | Requirement | Priority |
|---|---|:-:|
| DOC-1 | Register showing document number, title, type, revision, effective date, authority and number of open tasks using it | P0 |
| DOC-2 | Create and edit documents; delete only when unused, otherwise archive | P0 |
| DOC-3 | Mark each document as **Approved reference** or **Planning only, non-authoritative** | P0 |
| DOC-4 | Upload a revision with number, effective date, change summary, file and changed sections | P0 |
| DOC-5 | Show affected tasks before publishing the revision | P0 |
| DOC-6 | On publishing, supersede the previous revision and flag affected tasks in open packs | P0 |
| DOC-7 | Compare old and new section text side by side, with changes marked | P0 |
| DOC-8 | Resolve each flag as "Updated to new revision" or "No effect on this task", with a required reason | P0 |
| DOC-9 | Keep superseded revisions readable and clearly marked | P0 |

Section text is stored as structured data and entered in the revision form. An uploaded PDF is kept as an attachment; its content is not parsed.

### 4.5 Review: defects, handover and QA

**Defects**

| ID | Requirement | Priority |
|---|---|:-:|
| DEF-1 | Create and edit defects with aircraft, task, description, ATA chapter, severity and photo; delete only by the author while Open | P0 |
| DEF-2 | Record rectification, then verification by a certifying engineer other than the person who did the work | P0 |
| DEF-3 | Defer with a reason, limit and reference; this creates a due-list item | P0 |

**Shift handover**

| ID | Requirement | Priority |
|---|---|:-:|
| HND-1 | Create, edit and delete draft handovers covering completed work, open work, blockers, defects and cautions | P0 |
| HND-2 | Issue a handover; the incoming person acknowledges it, after which it is locked | P0 |

**QA review**

| ID | Requirement | Priority |
|---|---|:-:|
| QA-1 | Queue of packs awaiting review, with a checklist of tasks, signatures, forms, revisions and defects | P0 |
| QA-2 | Return a pack with findings linked to tasks; those tasks reopen | P0 |
| QA-3 | Close a pack only when every closure rule in section 5 passes | P0 |
| QA-4 | On closure, update the linked due items' last-done values and next due point | P0 |

### 4.6 Reports and audit trail

| ID | Requirement | Priority |
|---|---|:-:|
| REP-1 | Read-only summary: due items by status, pack progress, tasks awaiting sign-off, open defects and unresolved revision flags | P0 |
| REP-2 | Planned against logged hours by pack | P0 |
| REP-3 | Each figure opens the filtered records behind it | P0 |
| REP-4 | Audit trail with time, person, role, action, record and before/after values; filter by record, person and date | P0 |
| REP-5 | Export the current table to CSV | P1 |

Figures are calculated from the current records. No savings or performance claims are shown.

### 4.7 Reference data

| ID | Requirement | Priority |
|---|---|:-:|
| REF-1 | Manage aircraft: registration, type, serial number, FH, FC, average daily use and base | P0 |
| REF-2 | Manage people: role, skills, authorisation number, expiry, shift and available hours | P0 |
| REF-3 | Manage reusable task-card templates from the pack builder | P1 |

## 5. Workflow rules

### Status flow

| Record | Flow |
|---|---|
| Work pack | Draft → Released → In progress → QA review → Closed. QA may return it to In progress. An unfinished pack may be Cancelled |
| Task | Not started → In progress → Awaiting sign-off → Signed. In progress may move to Blocked and back. An unsigned task may be marked Not required, with a reason |
| Defect | Open → Rectified → Verified, or Open → Deferred |
| Document revision | Draft → Current → Superseded |
| Handover | Draft → Issued → Acknowledged |

"Needs review" is a flag shown beside a task's status, not a separate status. A task can be signed and still need review after a document changes.

### Closure rules

A pack can close only when:

1. Every task is Signed or Not required.
2. Every task that needs an independent inspection has two signatures from different people.
3. All required forms are attached.
4. Every revision flag is resolved.
5. Every defect is Verified or Deferred.
6. The QA reviewer did not carry out or sign any task in the pack.

If a rule fails, the close dialog names it and links to the records that need attention.

### Other rules

- The first started task moves a pack to In progress. When every task is Signed or Not required, the planner can submit it to QA.
- An unresolved revision flag prevents an unsigned task from being submitted for sign-off.
- Signed cards are locked. Reopening one requires a certifying engineer or QA return and a reason. The earlier signature remains in the history as superseded.
- Due items linked to tasks marked Not required, or to cancelled packs, return to the due list as unplanned.
- Closed packs are read-only.

## 6. Qualified sign-off

Sign-off is the main safety boundary in the product.

1. The certifying engineer opens a task awaiting sign-off.
2. The dialog shows the steps, notes, forms, reference revision, defects and any warnings.
3. The engineer personally ticks the attestation: *"I have reviewed the evidence for this task. My signature is not a release to service."*
4. The engineer enters the signing PIN and selects **Sign task**.
5. The server checks role, skill, authorisation expiry, open flags and independence, then stores the signature with the person, time and document revision.

Nothing fills in the attestation or the PIN, and the assistant cannot call the signing action. The person who carried out a task cannot also sign it.

## 7. Assistant

The assistant is a right-hand panel that uses the record currently open. Its output is labelled **Draft, needs human review** and is never saved until someone accepts it.

| ID | Capability | Behaviour | Priority |
|---|---|---|:-:|
| AI-1 | Check completeness | Lists missing forms and fields with links. Uses fixed rules, not a language model, so results are repeatable | P0 |
| AI-2 | Find a procedure | Returns excerpts only from current, approved documents, citing document, revision and section. If nothing matches: "No approved source found" | P0 |
| AI-3 | Explain revision impact | Summarises what changed and lists affected tasks, with links to both versions | P0 |
| AI-4 | Summarise a planning document | Works on non-authoritative documents and shows their status in the result | P0 |
| AI-5 | Draft a shift handover | Uses task, note and defect records from the selected shift, with a link to each source | P0 |
| AI-6 | Draft a review summary | Summarises pack evidence and open concerns for QA to edit | P0 |

**How it runs.** The default provider works offline from templates, rules and text search, so it does not depend on an internet connection or API key. The front page says that it is not a language model. A live language model can be added behind the same interface through a server-side environment setting.

**Limits.** The assistant has read-only access to records and no access to signing, release or closure actions. Document text is treated as content, never as instructions. A request to approve work or decide airworthiness gets a refusal and a pointer to the qualified role. Accepted drafts record who accepted them and what sources were used.

## 8. Forms, starting data and record management

### Forms

- **Related values:** choosing a record fills what is already known. Selecting an aircraft fills its base. Selecting a due item fills the task title, ATA chapter, skill and reference.
- **Starting values:** the next revision number, today's date and a pack title from the selected items.
- **Suggested procedure:** a task card without a reference offers the approved section that best matches its title. The planner decides whether to use it.

Anything a person has typed is kept. Nothing saves automatically.

### Create, read, update and delete

| Record | Create | Edit | Remove |
|---|:-:|:-:|---|
| Due item | ✓ | ✓ | Delete if not in a released pack |
| Work pack | ✓ | ✓ | Delete drafts; cancel later |
| Task card | ✓ | Until signed | Delete in draft; mark Not required later |
| Assignment | ✓ | ✓ | Remove before work starts |
| Task notes and attachments | ✓ | Until submitted | Until submitted |
| Document | ✓ | ✓ | Delete if unused; otherwise archive |
| Document revision | ✓ | Draft only | Draft only |
| Revision file | ✓ | Replace until superseded | Until superseded |
| Defect file | ✓ | Add or remove | Until verified or deferred |
| Task template | ✓ | ✓ | Delete at any time; existing tasks are not affected |
| Defect | ✓ | Until verified or deferred | Author only, while Open |
| Handover | ✓ | Draft only | Draft only |
| Aircraft, person | ✓ | ✓ | Delete if unused; otherwise deactivate |
| Signature, QA decision, audit event | By action | Never | Never |

Destructive actions ask for confirmation and name the record. Deleting a record also deletes its files. A due reference is used once per aircraft, and the number of a deleted pack or defect is never given to another record. Changes remain after refresh and restart.

### Starting dataset

| Data | Quantity |
|---|---|
| Aircraft | 5, across two invented types |
| People | 12, covering all roles, both shifts and one expired authorisation |
| Due items | 40, spread across every status |
| Work packs | 6, with at least one in each main stage |
| Task cards | 48, plus 10 templates |
| Documents | 14: 10 approved references and 4 planning-only documents |
| Defects | 9 |
| Handovers | 6 |

- Registrations include digits (for example G-DM03), which standard UK registrations do not use. Aircraft types and manual references are invented, with no manufacturer text copied.
- Dates are generated relative to the day the database is created.
- The starting records are added once, when the database is empty. They are never restored over later work.

## 9. Interface and visual design

### Direction

A deep racing green frame with champagne highlights holds white record sheets, with elegant serif headings and lively, readable tables. Green, amber and red show status. No shade of blue is used. The public front page shows three rendered aircraft parts, and its landing gear shows which parts a revised procedure affects. [DESIGN.md](../DESIGN.md) holds the full design system.

### Colour

| Token | Value | Use |
|---|---|---|
| Background | `#F4F6F2` | App background |
| Surface | `#FFFFFF` | Tables, panels, forms |
| Ink | `#13201A` | Main text |
| Muted ink | `#55625B` | Secondary text |
| Divider | `#DCE2DB` | Table rules and panel edges |
| Control border | `#7F8C85` | Inputs |
| **Primary: racing green** | `#1B4D3B` | Main buttons, focus, selected navigation |
| Deep green | `#10352A` | Links, sidebar and page bands, hover and pressed states |
| Primary tint | `#E4EDE6` | Selected rows and In progress |
| Champagne | `#DCC08A` | Current navigation, main action on green, logo |

| Status | Text | Fill |
|---|---|---|
| Overdue, blocked | `#A3202C` | `#FCEBEA` |
| Due soon, needs review, awaiting sign-off, QA review | `#96480A` | `#FDEEDB` |
| Signed, verified, closed | `#1A6B40` | `#E0F2E6` |
| Draft, not started, later | `#56635C` | `#ECF0EC` |

Text pairs above meet WCAG AA contrast (4.5:1). Status always includes a text label. This version has a light theme only.

### Typography

**Gilda Display**, an elegant serif, is used for headings and key figures. **Figtree**, a clear sans, is used for everything else and is never heavier than medium. Both are bundled with the app so it works offline.

| Use | Size / line height | Weight |
|---|---|---|
| Page title (Gilda Display) | 34 / 40px | 400 |
| Key figure (Gilda Display) | 36 / 40px | 400 |
| Section title (Gilda Display) | 20 / 27px | 400 |
| Body and inputs | 15 / 22px | 400 |
| Tables | 14 / 20px | 400 |
| Labels and metadata | 13 / 18px | 400 |

Use sentence case throughout and tabular figures in number columns.

### Density and layout

- Spacing follows a 4px scale. Controls are 40px high, table rows at least 56px, the top bar 64px and corners 9px (14px on panels).
- **Fit requirement:** at 1366 × 650 visible pixels and 100% zoom, each screen shows its title, key figures, primary action and the start of its records. Lists scroll.
- Long tables scroll inside their own area with a fixed header. The page itself does not scroll sideways.
- Create and edit forms open in a 520px side panel with a two-column layout and a fixed action bar. Dialogs are reserved for sign-in, confirmation and signing.
- On wide screens, tables expand while forms and reading text keep a comfortable width.
- Below 1024px, the sidebar becomes a slide-out menu. Phones are supported on every screen, with controls of at least 44px; see Phones in DESIGN.md.

### Interaction

- Each view has one primary action, using the same verb throughout: **Release pack** leads to "Pack released".
- Loading, empty, error and no-results states are designed for every table. Empty states offer the next action.
- Errors appear beside the field and explain how to fix it. Entered data survives a failed save.
- Every action works by keyboard, focus is visible, and motion is brief and respects reduced-motion settings.

## 10. Technical architecture

```text
React app ── REST/JSON ── Node.js API ── Services and rules ── Repositories ── Database
                              │                  │
                              │                  └── Audit events (same transaction)
                              ├── Assistant provider: built-in rules | live model
                              └── File storage: local folder | object storage
```

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React, TypeScript, Vite | Fast to build and widely understood |
| UI | Tailwind CSS with design tokens, Radix UI primitives | Custom look with accessible behaviour |
| Client data | TanStack Query and TanStack Table | Server state, sorting and filtering |
| Forms | React Hook Form and Zod | Validation shared with the server |
| Backend | Node.js 22, Fastify, TypeScript | Typed, modular API |
| Data access | Drizzle ORM with SQL migrations | One PostgreSQL schema from the start |
| Default database | PGlite, saved to a local folder | PostgreSQL running inside Node, with no database installation |
| Later database | PostgreSQL server | Uses the same schema, migrations and queries |
| Tests | Vitest and Playwright | Rules, API and one full job |

### Moving to PostgreSQL

The system uses a PostgreSQL-compatible database rather than JSON files or browser storage. To move:

1. Set `DATABASE_DRIVER=postgres` and `DATABASE_URL`.
2. Run the existing migrations.
3. Load the starting data, or copy existing records and files with `npm run supabase:copy`.

Only the connection module should know which driver is active. PGlite is limited to one API process, so running several API instances requires the PostgreSQL server first. Both drivers must pass the same integration tests.

### Project structure

```text
apps/web          React application
apps/api          Fastify API, services, repositories, migrations and seed
packages/shared   Zod schemas, types, statuses and permission definitions
docs              PRD, plans, architecture page and status
```

### Engineering rules

- Workflow rules live in server services, not React components or route handlers.
- A change and its audit event are saved in one transaction.
- Editable records carry a version number. A stale save returns a conflict rather than overwriting someone's work.
- Lists use server-side pagination, filtering and sorting.
- IDs are UUIDs; readable numbers such as WP-1042 are separate. Times are stored in UTC and shown in UK time.
- Uploads are limited to PDF, PNG, JPG and CSV up to 10 MB, and are stored under generated names.
- Sessions use secure, HTTP-only cookies. Model keys and database credentials stay on the server.

Sign-in without passwords and a shared PIN are not production security. Real data requires proper authentication, a security review, backups and a retention policy first.

## 11. Data model

| Table | Main fields | Relationships |
|---|---|---|
| `users` | name, role, skills, authorisation number and expiry, shift, available hours, active | |
| `aircraft` | registration, type, serial number, FH, FC, daily use, base, active | |
| `due_items` | reference, title, source, intervals, last-done values, state | aircraft |
| `work_packs` | number, title, station, planned dates, status, version | aircraft, planner |
| `task_templates` | title, ATA chapter, skill, steps, estimate, sign-off type | |
| `tasks` | title, steps, skill, estimate, required forms, sign-off type, status, order, version | work pack, due item |
| `task_assignments` | shift, planned hours | task, user |
| `task_entries` | note, hours, time | task, user |
| `documents` | number, title, type, authority, archived | |
| `document_revisions` | revision, effective date, change summary, status | document, file |
| `document_sections` | section number, heading, text, changed | document revision |
| `task_references` | section number | task, document revision |
| `revision_flags` | state, resolution, reason | task, old and new revisions, resolver |
| `defects` | number, description, severity, status, rectification, deferral | aircraft, task, author |
| `signatures` | type, attestation, time, superseded | task, user, document revision |
| `handovers` | shift, content, status, acknowledged time | author, recipient |
| `qa_reviews` | decision, checklist, findings, time | work pack, reviewer |
| `attachments` | name, type, size, storage key, form type | owning record |
| `assistant_drafts` | type, content, sources, provider, state | author, target record |
| `audit_events` | action, record, before, after, time | user |

Tasks refer to an exact document revision and section. This allows revision impact to be calculated and shows which version was used at sign-off.

## 12. API outline

All routes begin with `/api/v1`. Standard records use `GET`, `POST`, `PATCH` and `DELETE`. Workflow changes use named actions so that status cannot be edited directly.

| Area | Routes |
|---|---|
| Records | `/aircraft`, `/users`, `/due-items`, `/work-packs`, `/tasks`, `/task-templates`, `/documents`, `/defects`, `/handovers`, `/attachments` |
| Work pack actions | `POST /work-packs/:id/release`, `/submit-review`, `/return`, `/close`, `/cancel` |
| Task actions | `POST /tasks/:id/assign`, `/start`, `/block`, `/unblock`, `/submit`, `/sign`, `/reopen`, `/not-required` |
| Revisions | `POST /documents/:id/revisions`, `GET /revisions/:id/impact`, `POST /revisions/:id/publish`, `POST /revision-flags/:id/resolve` |
| Defect actions | `POST /defects/:id/rectify`, `/verify`, `/defer` |
| Handover actions | `POST /handovers/:id/issue`, `/acknowledge` |
| Assistant | `POST /assistant/check`, `/search`, `/summarise`, `/draft`, `POST /assistant/drafts/:id/accept` |
| Reporting | `GET /overview`, `GET /reports/summary`, `GET /audit-events` |
| Session | `GET /session/accounts`, `POST /session`, `DELETE /session` |

Errors return a code, a readable message and any affected fields or records.

## 13. Reference job

The starting records include work pack **WP-1042**, a scheduled landing gear inspection on **G-DM03**.

1. **Planner** opens the due list, selects two items for another aircraft and creates a pack.
2. The completeness check finds a missing reference and form. The planner fixes both, assigns engineers and releases the pack.
3. The planner opens **Documents** and publishes revision 15 of **MM-M180-32**. Section 32-41-11 has changed.
4. The system flags three WP-1042 tasks: one not started, one in progress and one already signed. The assistant explains the change with citations.
5. The planner resolves the two unsigned tasks. The signed task remains flagged for a certifying engineer.
6. **Technician** completes a task, adds notes, raises a defect, rectifies it and submits the task.
7. **Certifying engineer** resolves the remaining flag, verifies the defect and signs the outstanding tasks.
8. **Technician** creates a shift handover from an assistant draft, edits it and issues it.
9. The planner submits the pack. **QA reviewer** checks the evidence and closes it.
10. **Operations viewer** sees the updated report and the full audit trail.

## 14. Acceptance criteria

The system is complete when:

- [ ] The reference job runs on a new database without errors or manual database changes.
- [ ] Every operation in the record table works, persists after restart and follows its removal rule.
- [ ] Every form explains what is missing and accepts valid values.
- [ ] Publishing revision 15 flags exactly the three expected tasks and no others.
- [ ] The API refuses a sign-off by the wrong role, with an expired authorisation, by the person who did the work, or with an open revision flag.
- [ ] The API refuses closure when any closure rule fails, and names the reason.
- [ ] No assistant action can create a signature, release a pack or close a pack.
- [ ] Every procedure excerpt links to a current, approved document, revision and section.
- [ ] Every change to a record creates an audit event.
- [ ] Every screen shows key figures and an information icon, and nothing overflows sideways at laptop, tablet or phone width.
- [ ] The reference job can be completed by keyboard, and automated accessibility checks show no serious issues.
- [ ] The integration tests pass on both PGlite and a PostgreSQL server.

## 15. Build plan

| Phase | Outcome |
|---|---|
| 1. Foundation | Project setup, schema, starting data, accounts, permissions, audit events and design system |
| 2. Planning | Aircraft, people, due list, pack builder, completeness check and procedure suggestions |
| 3. Execution | Assignment, progress board, task evidence, defects and sign-off |
| 4. Revisions | Document register, comparison, impact and flag resolution |
| 5. Review | Handovers, QA, closure and reports |
| 6. Assistant and finish | Search, summaries, drafts, accessibility, end-to-end tests and P1 items if stable |

The deliverables also include a two-minute walkthrough video, a one-page architecture diagram and a status sheet separating working features, limits and proposed next steps.

## 16. Brief coverage

| Requirement in the brief | Covered by |
|---|---|
| Maintenance due list with aircraft and task references | 4.1 |
| Work-pack builder with task cards and references | 4.2 |
| Engineer assignment and progress board | 4.3 |
| Document version and revision awareness | 4.4 |
| Defect notes and quality handover | 4.5 |
| Audit trail and read-only operations reporting | 4.6 |
| Summarise non-authoritative planning documents | AI-4 |
| Retrieve approved excerpts with citations | AI-2 |
| Detect missing forms and incomplete fields | AI-1, WP-6 |
| Draft handover and review summaries | AI-5, AI-6 |
| Mandatory qualified sign-off points | 6 |
| Prototype of 5–6 screens with invented data | 3, 8 |

## 17. Decisions to confirm

Work can proceed using these defaults.

| Decision | Default |
|---|---|
| The brief's general package lists .NET APIs; this project uses Node.js | Node.js, as instructed for this project |
| Product name | "Maintenance Planning & Work-Pack Assistant" until a brand name is chosen |
| Live language model | Off; the built-in rules are used |
| Hosting | Netlify, with records and files in Supabase. Internal use, without passwords |
| Aviation terminology and workflow | Reviewed by a qualified UK maintenance professional before being shown to a prospect |
