# Implementation plan: Maintenance Planning & Work-Pack Assistant

Companion to [PRD.md](PRD.md). [SYSTEM_PLAN.md](SYSTEM_PLAN.md) covers the later round: dashboard, sign-in, type and spacing. The PRD says what the system must do; this plan says how it is built, how the design should feel, and how each screen leads to the next.

## 1. Design brief

What was asked for, and how it is applied:

| Request | How it is applied |
|---|---|
| Decent, modern, minimalistic UI | A racing green frame with champagne highlights around white record sheets. The front page shows three aircraft parts: an engine, a landing gear and a propeller |
| Light background, solid primary colour | Off-white `#F4F6F2` with racing green `#1B4D3B` for primary actions, focus and the current location |
| Good font selection and typography | Gilda Display for headings and figures, Figtree for everything else. Working sizes: 36, 34, 20, 15, 14, 13px |
| Not so huge that basic things don't fit, not too compact | 56px rows, 40px controls, 64px top bar. Long lists scroll inside their panel |
| Quick forms | One shared form component. Known values are filled in, related fields follow a choice, and a procedure is suggested for each task |
| Invented starting data, but a system that really operates | Seeded database with real create, edit and delete actions, enforced workflow rules and saved changes |
| Layout and steps synchronise; each screen leads to the next | The guidance system in section 2 |
| Self-explanatory and easy to navigate | Plain labels, an information icon beside every page title, and an explanation wherever an action is unavailable |

## 2. How the screens connect

The interface always answers three questions: *Where am I? What is left? What do I do next?*

```text
 Due list ──► Work pack ──► Progress ──► Sign-off ──► QA review ──► Closed ──► Reports
 (select)     (build,       (assign,     (certifying   (check,       (due items
               complete,     carry out,   engineer)     return or     updated)
               release)      evidence)                  close)
                  ▲              ▲
                  └── Documents ─┘   a new revision flags affected tasks
```

| Guidance element | Where | What it does |
|---|---|---|
| **Next for you** | Top bar, every screen | The signed-in person's most useful next action, linked to the exact record. A menu lists the rest |
| **Stage track** | Every work pack | Plan, Carry out, QA review, Closed, with the current stage marked |
| **Next step** | Every work pack | The one action that moves the pack forward. If it belongs to someone else, it names them |
| **What's left** | Work pack, beside the tasks | A live checklist. Each unmet line links to the task or field that fixes it |
| **Before you can…** | Task panel | Lists what is missing before submitting or signing, so a disabled button is never a mystery |
| **Handoffs** | After key actions | The confirmation links to the following step, for example "Pack released. Assign engineers" |
| **Key figures** | Top of every screen | Numbers about that screen. Many filter the list below |
| **Sidebar groups** | Left | Plan, Carry out, Check, Set up: the order in which the work happens |

A task opens in the same panel wherever it is linked from, and its address can be shared or refreshed.

### Screen by screen

| Screen | Arrive from | Main action | Leads to |
|---|---|---|---|
| Dashboard | Sign-in | Open **Next for you**, or any figure | The record behind it |
| Due list | Dashboard, Next for you | Select items, **Create work pack** | The new work pack |
| Work pack | Due list, Next for you | Fill gaps, **Release pack** | Progress, filtered to this pack |
| Progress | Work pack, Next for you | Assign, carry out, submit, sign | Work pack, for QA submission |
| Documents | Sidebar, any task reference | **Publish revision** | Each affected task |
| Review | Next for you | QA queue, defects, handovers | Work pack, for the closing decision |
| Reports | A closed pack, dashboard | Read figures and audit trail | The filtered records behind each figure |

## 3. Architecture

- `packages/shared`: validation schemas, statuses, permissions, due calculation. Used by both sides, so they cannot disagree.
- `apps/api`: Fastify. Routes check permission and input; services hold workflow rules; each change and its audit event share one transaction.
- `apps/web`: React. A small set of shared components (table, record form, status label, task panel) supplies every screen.
- Database: PostgreSQL schema and migrations from day one. PGlite by default; setting `DATABASE_DRIVER=postgres` and `DATABASE_URL` switches to a server.

### Refinements to the PRD

| PRD | Implementation | Reason |
|---|---|---|
| Separate `task_assignments` table | Assignee and shift stored on the task | One person per task in this version |
| TanStack Table | One small table component | Sorting and filtering are done by the server |
| Repository layer | Services query through Drizzle; only the connection module knows the driver | Less code with the same portability |
| Signed task flag resolved as "updated" | Signed tasks offer "No effect" or "Reopen for rework" | An old signature must not cover new instructions |
| Unchanged sections after a revision | Unsigned tasks move to the new revision automatically, with an audit event | Avoids pointless review work |
| Outcome of a document change | Choosing "Updated" or "Reopen" also replaces the changed steps on the task card, and they must be completed again | The card must match the procedure it cites |
| PIN per account | One PIN, set with `SIGNING_PIN` and never sent to the browser | Personal PINs belong with real accounts |

## 4. Work breakdown

| Step | Build | Finished when |
|---|---|---|
| 1. Foundation | Workspaces, shared rules, schema, migrations, seed, sessions, audit | API starts with the seeded dataset |
| 2. Plan | Due list, work packs, completeness, release, aircraft and people | A pack can be created from due items and released |
| 3. Carry out | Board, assignment, evidence, blocking, defects, sign-off | A task can reach Signed only through every rule |
| 4. Documents | Register, revisions, comparison, impact, flags | Revision 15 flags exactly three tasks |
| 5. Check | QA checks, return, close, handovers, reports, audit | Closing updates the due list |
| 6. Guidance | Next for you, next step, what's left, dashboard | One job can be followed without instructions |
| 7. Assistant | Completeness, cited search, impact, summaries, drafts | Every result shows its sources and needs acceptance |
| 8. Verify | Rule tests on both databases, full story in a browser, fit and accessibility checks | PRD acceptance criteria pass, or gaps are reported |

## 5. Test plan

- **Rules:** due calculation, permissions, release, sign-off, revision impact, QA closure, and record removal through the API.
- **Both databases:** the same tests on PGlite and on a PostgreSQL server.
- **Phone:** one job by touch from due item to closed pack, every screen at four phone sizes, menu, filters, photo resizing.
- **Browser:** one job from sign-in to closure, every form, key figures, sign-in, no sideways overflow at laptop, tablet and phone sizes and automated accessibility checks.
