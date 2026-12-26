# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Visitors to the front page**: they meet the product for the first time, usually on a laptop, and sign in from there.
- **Five working roles** in UK line and base maintenance: planner, technician, certifying engineer, QA reviewer and operations viewer. Each opens the system to find their next action and complete it.

## Product Purpose

Turns due maintenance into a work pack, carries it through evidence and qualified sign-off, and closes it after QA. Success is a job going from due item to closed pack without a missed document change.

## Positioning

A revised document identifies every task that relies on the changed sections, and the pack cannot close until a person has resolved each one.

## Operating Context

Planning desk and hangar office, on ordinary laptops at 1366 x 768 and up. Tablets and phones are supported on every screen. A connection is needed: nothing is saved or signed offline.

## Capabilities and Constraints

- Workflow rules are enforced by the API; the interface explains them.
- Every screen starts with key figures about its own records, and an information icon that explains it.
- Working screens are comfortable at 1366 x 650: lists scroll, nothing overflows sideways.
- Sign-in is a pop-up on the front page. One click on a name opens the dashboard. There are no passwords yet.
- The assistant works from fixed rules and text search, not a language model. It finds, checks and drafts. It cannot sign, release or close.
- Signing always needs a person's tick and PIN. Nothing fills them in.
- The product name is undecided. "Maintenance planning" is the working name.

## Brand Commitments

- **Binding, from the user (26 December 2026):** the product must sell an experience of luxury to wealthy aviation clients. The colour scheme is the designer's choice: racing green, champagne and white, after the owner turned down blue and then all-grey. Aircraft pictures are painted in the theme: ivory, racing green and champagne metal. Cards share one look, with a line like a share price below the number, in green, amber or red by status. Type is elegant and luxurious but professional, slim and slightly larger. The front page never repeats a picture. Screens are slightly less compact, never zoomed in. The product is a working system, so nothing is labelled as a showcase. The product must look and feel very professional.
- **Craft references, from the user:** https://ayre-aviation.vercel.app/ and https://parts-desk-rust.vercel.app/

## Evidence on Hand

- Invented starting records in `apps/api/src/db/seedData.ts`; example revision text in `packages/shared/src/constants.ts`.
- There are no customers, testimonials, savings figures or approvals. Never imply any.

## Product Principles

1. Always answer: where am I, what is left, what do I do next?
2. People decide; the system finds, checks and explains.
3. Show the rule beside the action it blocks.
4. Never imply certification, approval or release to service.

## Accessibility & Inclusion

WCAG AA contrast, full keyboard operation, reduced-motion support, and a text label with every status colour.
