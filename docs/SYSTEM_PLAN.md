# Plan: a working system

26 December 2026. Covers one round of work on the whole product.

## What was asked

1. Remove the showcase functionality and every label that goes with it.
2. Sign in from the home page: click a user, go to the system.
3. A proper dashboard that shows every kind of information.
4. Slimmer, sleeker, slightly larger type.
5. Slightly less compact screens.
6. KPI cards at the top of every screen.
7. An information icon in every screen header.
8. Better buttons.

## 1. Remove the showcase parts

| Now | After |
|---|---|
| Guided tour in the top bar | Removed. The dashboard's "Next for you" list does this job from real records |
| Data reset | Removed, with its permission and API route |
| Buttons that fill in sample data or files | Removed. Forms start with sensible real values instead: next revision number, today's date, the aircraft's base, a suggested pack title |
| Task card autofill | Replaced by a suggested procedure, matched on the task title, that the planner chooses to accept |
| "Continue as another person" buttons | Removed. The screen names who has to act. Changing user is done from the account menu |
| PIN shown in the signing dialog | Never sent to the browser. Set with `SIGNING_PIN` |
| Labels saying the data or assistant is not real | Removed. The front page still says plainly how the assistant works |
| Showcase API routes | `/session` and `/session/accounts` |
| Showcase wording inside records | Changed in the starting records, and by a database migration for existing ones. No record is deleted |

Statements that a signature or closure is **not a release to service** stay. They are facts about the product, not labels.

## 2. Sign in from the home page

- **Sign in** is in the header, the hero and the closing band. All three open the same pop-up.
- The pop-up lists every active person, grouped by role, with one line on what that role does. One click signs in and opens the dashboard.
- A pop-up suits this better than a drop-down: twelve names in five groups need room, it works on a phone, and it holds keyboard focus.
- Opening a saved link while signed out shows the pop-up straight away, then continues to that link.
- The same pop-up is used for **Switch user** in the account menu.

## 3. Dashboard

First item in the menu and the first screen for every role.

| Area | Shows | Leads to |
|---|---|---|
| KPI cards | Overdue, due in 7 days, open packs, awaiting sign-off, open defects, document changes | The filtered list |
| Next for you | The signed-in person's actions, most urgent first | The exact record |
| Due forecast | Overdue plus the next eight weeks | Due list |
| Work packs | Every open pack: stage, tasks done, planned end | The pack |
| Fleet | Each aircraft: overdue, due soon, packs, defects, next due item | Filtered lists |
| Tasks by status | Count for every status | Progress |
| Waiting for signature | Tasks ready to sign, and who did them | The task |
| Defects | Open, to verify, deferred, with the open ones listed | The defect |
| Team | Assigned against available hours, and expired authorisations | Progress |
| Recent activity | Latest audit events | Audit trail |

One API call returns all of it, and the KPI cards on other screens read the same result, so numbers never disagree between screens.

## 4. Type

**Gilda Display** for headings and key figures, **Figtree** for everything else. This replaced Hanken Grotesk after review, for a more elegant look.

| Use | Was | Now |
|---|---|---|
| Body, controls | 14px | 15px |
| Tables, details | 13px | 14px |
| Labels | 12px | 13px |
| Panel headings | 17px bold | 20px serif |
| Page titles | 28px bold | 34px serif |

Nothing is heavier than medium (500).

## 5. Spacing

| Item | Was | Now |
|---|---|---|
| Buttons and inputs | 36px | 40px |
| Table rows | 36px | at least 56px |
| Space between blocks | 12px | 16px |
| Page margin | 24px | 28px |
| Sidebar, top bar | 232px, 60px | 244px, 64px |

This replaces the earlier rule of 12 due-list rows on a small laptop. The list scrolls instead.

## 6. KPI cards

Every card has a label, a number and a note that explains it. Below the number, a line shows the figure on each of the last 30 days, coloured by status: green on track, amber waiting, red late or stopped. The cards themselves all look the same.

The system saves one row of figures each day in `daily_figures`. The invented starting records come with an invented past month, so the lines are full from the first day. A database without the starting records begins its lines on day one. On list screens a card is also a filter: click it to filter, click again to clear.

| Screen | Cards |
|---|---|
| Due list | Overdue · Due in 7 days · Due in 30 days · Not planned |
| Work packs | Open · Draft · In progress · With QA |
| Documents | Approved · Planning only · Draft revisions · Tasks to review |
| Progress | In progress · Blocked · Awaiting sign-off · Unassigned |
| Review | Packs for QA · Open defects · Fixes to verify · Handovers to acknowledge |
| Reports | Packs closed · Tasks complete · Hours logged · Changes this week |
| Aircraft | In service · Overdue items · Open packs · Open defects |
| People | Active · Spare hours · Over capacity · Authorisation expired |
| Work pack | Tasks done · Hours logged · To resolve · Planned end |
| Document | Current revision · Sections · Open tasks · Tasks to review |

## 7. Information icon

A small icon beside each page title opens a short panel: what the screen is for, and what you can do there. It opens by click, tap or keyboard.

## 8. Order of work

1. Snapshot the project and database.
2. API: overview, session routes, wording migration, removals.
3. Shared pieces: type, spacing, KPI cards, information icon, sign-in pop-up.
4. Dashboard, then each screen.
5. Rewrite the browser tests to fill in forms the way a person does.
6. Check at laptop, tablet and phone sizes, plus accessibility.
7. Update the documents.

## Not included

- **Passwords.** Anyone who can open the site can sign in as anyone, as requested. Real accounts are needed before it is reachable by others or holds real records.
- **Personal PINs.** One PIN is shared by all certifying engineers.
- **Real records.** The aircraft, people and packs are still the invented starting set.
