---
name: Maintenance planning
description: A racing green and champagne work desk for aircraft maintenance, with live lines under every key figure.
colors:
  primary: "#1b4d3b"
  primary-dark: "#10352a"
  primary-tint: "#e4ede6"
  lacquer-top: "#164235"
  lacquer-mid: "#0e3026"
  lacquer-low: "#0a251d"
  bar-base: "#143d30"
  bar-top: "#1a4a3a"
  bar-low: "#123a2d"
  button-top: "#23604a"
  button-low: "#174434"
  avatar: "#2c5f4c"
  gold: "#dcc08a"
  gold-ink: "#94743a"
  gold-top: "#ecd9ae"
  gold-low: "#d6b87d"
  gold-hover: "#f4e7c8"
  gold-hover-low: "#e0c690"
  gold-edge: "#f1e2bf"
  champagne: "#e3cd9f"
  champagne-light: "#f8efd9"
  champagne-start: "#ead9b4"
  champagne-end: "#d8bd85"
  bg: "#f4f6f2"
  surface: "#ffffff"
  ink: "#13201a"
  muted: "#55625b"
  line: "#dce2db"
  control: "#7f8c85"
  red: "#a3202c"
  red-tint: "#fcebea"
  red-mark: "#cb3a45"
  amber: "#96480a"
  amber-tint: "#fdeedb"
  amber-mark: "#df8a2b"
  green: "#1a6b40"
  green-tint: "#e0f2e6"
  green-mark: "#2a9a5e"
  neutral: "#56635c"
  neutral-tint: "#ecf0ec"
typography:
  display:
    fontFamily: "Gilda Display, Georgia, serif"
    fontSize: "clamp(38px, 5vw, 68px)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Gilda Display, Georgia, serif"
    fontSize: "34px"
    fontWeight: 400
    lineHeight: "40px"
    letterSpacing: "-0.012em"
  figure:
    fontFamily: "Gilda Display, Georgia, serif"
    fontSize: "36px"
    fontWeight: 400
    lineHeight: "40px"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Gilda Display, Georgia, serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: "27px"
  reading:
    fontFamily: "Figtree Variable, Segoe UI, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "28px"
  body:
    fontFamily: "Figtree Variable, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "22px"
  table:
    fontFamily: "Figtree Variable, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Figtree Variable, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
rounded:
  md: "9px"
  lg: "14px"
  xl: "24px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "28px"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary-dark}"
  button-invert:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary-dark}"
    rounded: "{rounded.md}"
    height: "40px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  frame:
    backgroundColor: "{colors.primary-dark}"
    textColor: "{colors.surface}"
    width: "244px"
---

# Design System: Maintenance planning

## Overview

**Creative North Star: "The private cabin"**

British racing green lacquer, champagne fittings and clean white sheets: the colours of a private jet cabin. The people who buy this already own fine things, so the product should feel like one of them. Colour is rich in the frame and calm where the work happens.

The front page shows three rendered aircraft parts, each once, in one livery: ivory and racing green paint with champagne metal: a turbofan, a landing gear and a propeller. The landing gear demonstrates the product's rule: publish a revision and the parts it governs turn amber.

**Key Characteristics:**
- Green lacquer for the frame, work pack header, table headings and front page
- Champagne for the current place, the main action on green, and one large band on the front page
- One look for every card, with a 30-day line under the number
- Three status colours and no others
- One primary action in each view

## Colors

Chosen for the product owner on 26 December 2026, who gave full freedom after turning down an all-grey version and an earlier blue-green. Do not add hues.

### Primary
- **Racing green** (#1b4d3b): main buttons, focus, selected tabs, plain bars. **Deep green** (#10352a): links, icon tiles. **Green tint** (#e4ede6): selected rows, tiles, chips.
- **Lacquer** (`.lacquer`): deep green with a soft light from the top right. Sidebar, work pack header, assistant header, selection bar, front page.
- **Lacquer bar** (`.lacquer-bar`): table headings, with a champagne hairline below.

### Accent
- **Champagne** (#dcc08a): the logo, the current screen in the sidebar, `btn-invert`, icons and initials on green. **Champagne ink** (#94743a): small icons on white cards only, never text.

### Neutral
- **Desk** (#f4f6f2) under **Sheet** (#ffffff); **Ink** (#13201a) with **Muted ink** (#55625b); **Rule** (#dce2db) for dividers and **Control rule** (#7f8c85) for inputs. All lean slightly green, never blue.

### Status
Red: overdue, blocked, late. Amber: due soon, needs review, awaiting sign-off, QA. Green: on track, signed, verified, closed. Neutral: draft, not started, later. Badges use dark text on a tint and always have a word. The brighter `-mark` versions are for lines, bars and dots, never for text.

**The Status Rule.** Red, amber and bright green mean status. They are never decoration. Champagne never means status, which is why amber leans to orange.

## Typography

**Gilda Display** for headings and key figures. It has one weight, so never ask for a bolder one (`font-synthesis: none`). Use `h1`, `h2`, `.serif` or `.display`.

**Figtree** for everything else, at 400 and 500 only. Both are bundled for offline use. References and registrations use tabular digits.

The front page headline alone goes up to 104px. Reading (17px) is for front page text. Sentence case throughout.

## Layout

- 244px sidebar, 64px top bar, 28px page margin, 16px between blocks. Below 1024px the sidebar is a slide-out menu behind the hamburger button.
- Every screen runs in the same order: title with information icon and actions, key figures, filters, records.
- Table rows are at least 56px. Long lists scroll in their panel; on a short window the page scrolls too.
- The front page column is 1320px wide at most.

## Themes

Three colour themes: **Racing green** (the default, described above), **Navy and gold**, and **Navy and gold, dark**. A person picks one from the palette button in the top bar, or from the menu on a phone. The browser remembers it.

- Values are in `styles.css`; the list is in `lib/theme.ts`; `index.html` applies the saved one before the first paint. A new theme needs an entry in all three.
- The navy themes also change the type: Instrument Serif for headings, Instrument Sans for text and JetBrains Mono for reference numbers (`.ref`). Browsers download these only when needed.
- Never write a colour into a component. Use `surface` for panels, `frame` for dark bars and overlays, `on-primary` and `on-gold` for text on those fills, `tip` for tooltips. `white` is only for text and lines on dark frames.
- Red, amber and green keep their meaning in every theme. Printing always uses the default colours.

## Phones

A phone is up to 767px wide, or a short touch screen on its side. CSS uses the `phone:` variant and code uses `usePhone()`; both share one rule.

- **Frame:** 56px lacquer top bar with hamburger or back, screen title, search and account. A fixed bottom bar has four shortcuts that depend on role. The menu holds every screen.
- **Scrolling:** the page scrolls as one. No scroll boxes inside it. Back returns to the same place in a list.
- **Lists:** cards, never tables. Give every `DataTable` a `card`. Key figures sit in one row that swipes sideways.
- **Filters:** search stays visible; everything else goes in the Filters sheet, which slides up and can be dragged away.
- **Actions:** the next action is fixed above the bottom bar, within reach of the thumb. New records use `Fab`.
- **Tasks and forms:** full screen, one column, with the save button fixed at the bottom.
- **Touch:** controls are at least 44px. Fields use 16px text, so iPhones do not zoom in.
- **Photos:** `TakePhoto` opens the camera. Images over 1.5 MB are resized before upload.

## Elevation & Depth

- **Sheet** `0 1px 2px rgb(16 53 42 / 0.06), 0 12px 30px -16px rgb(16 53 42 / 0.3)`: panels and cards.
- **Float** `0 2px 6px rgb(16 53 42 / 0.1), 0 24px 56px -16px rgb(16 53 42 / 0.42)`: menus, side panels, dialogs, confirmations.

## Shapes

9px controls, 14px panels, 24px for the front page demonstration, full rounding for badges and avatars. Sample documents have square corners because they are paper.

## Components

- **Buttons:** 40px, medium weight. 32px inside panels. Primary is racing green with a light top edge. On lacquer use `btn-invert`, in champagne, for the main action and `btn-ghost` for others. `btn-lg` (52px) is for the front page only.
- **Links:** deep green with a fine underline.
- **Badges:** pill, dark text on tint, with a dot in the status colour.
- **Key figures (`Kpis`):** four cards on a screen, six on the dashboard. All are white: champagne icon, label, serif number with a short note beside it, and a line across the full width below. Left aligned, so numbers line up down the page. A card that filters the list shows a green border while it is on; pressing it again clears it.
- **Card lines (`trend`):** the figure on each of the last 30 days, drawn like a share price with a soft fill and a dot on today. Red, amber or green by status; zero is always green. The scale runs from lowest to highest, so it shows movement, not size. Pointing at it gives the day and value, and a text description gives the first, last, lowest and highest. A figure that never moved is a level line.
- **Rows (`cells.tsx`):** aircraft chip, icon tile for the kind of work, title over a detail line, avatar with name, a bar for what is left before the limit, and the date with days left. Alternate rows are tinted, hover tints further, and overdue rows have a light red wash.
- **Panel (`Card`):** white heading with a green tile, a champagne icon and a link to the full list.
- **Information icon (`Info`):** beside every page title. Text lives in `apps/web/src/lib/help.ts`: one sentence on the purpose, three points on use.
- **Sign-in pop-up (`SignInDialog`):** people grouped by role, one click to enter. Also used for Switch user.
- **Due forecast:** filled is planned, pale with an outline is not planned. Red is kept for overdue. Every bar has its number and a tooltip.
- **Record block (`.record`):** ruled cells for facts about a task, pack or defect.
- **Work pack header:** lacquer band with number, aircraft, dates, stage and next step.
- **Side panels:** float 10px from the window edge, with a fixed action bar.
- **Aircraft parts:** `apps/web/public/parts` and `apps/web/public/gear`, rendered from `apps/web/art`. The gear's three amber layers match the three example tasks.

## Do's and Don'ts

### Do:
- **Do** give each view one primary action.
- **Do** put `on-dark` on lacquer areas so the focus ring turns white.
- **Do** colour a card line by the status of the figure.
- **Do** keep the aircraft parts in the livery, with real materials left alone: black tyres, steel fittings. Give each part the paint that stands out on its background.
- **Do** re-render them from `apps/web/art` when they need to change.

### Don't:
- **Don't** use blue, teal or purple, or let the green drift towards them.
- **Don't** use champagne for text on white, or for a status.
- **Don't** give cards, avatars or icon tiles different colours.
- **Don't** use the same aircraft part twice on the front page.
- **Don't** use mono type, or any weight above medium.
- **Don't** imply approval, certification or release to service in copy or imagery.
