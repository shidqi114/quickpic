# CLAUDE.md — QuickPic Project Architecture & Operational Guide

Welcome to **QuickPic**! This document provides Claude and autonomous AI agents with a comprehensive mental model of the codebase, business domain, technical architecture, and engineering protocols.

---

## 🎯 1. Executive Summary & Vision

**QuickPic** is an intelligent, multi-tenant automated photobooth ecosystem built for photo entertainment vendors, event agencies, and retail venues managing fleets of physical photobooth kiosks.

- **Unified Fleet Operations:** A single vendor owner can configure, monitor, monetize, and remotely supervise multiple photobooth stations across various malls and venues from a unified dashboard.
- **Physical Kiosk First:** Designed to run on physical touchscreen kiosks (encapsulated via Electron) paired with real hardware: Canon DSLR cameras (via Canon EDSDK) and DNP dye-sublimation photo printers (DNP DS-RX1HS, QW410, Citizen CY-02).
- **Dual Operating Modes:**
  - **Event Mode:** Zero-paywall guest experience for private corporate events, weddings, and parties.
  - **Regular Mode:** Monetized retail experience with simulated QRIS payment, or a price typed by a User who takes cash. A Bypass needs a staff PIN (the Owner sets the PIN; none by default).
- **Resilient Offline Architecture:** If venue Wi-Fi drops, kiosks keep sessions, photos and settings in the browser (`localStorage`, and IndexedDB for photos) without interrupting paying customers.
- **What others don't have:** Then & now, and failed prints that a guest collects at any booth. Read [`docs/competitors.md`](docs/competitors.md) before the website or an advertisement calls anything new or unique.

---

## 🛠️ 2. Technology Stack

| Layer | Technologies | Key Details |
|---|---|---|
| **Core Framework** | Next.js 16 (App Router), React 19, TypeScript | Turbopack compilation, strict Server & Client Components. |
| **Styling & Icons** | Tailwind CSS v4, Lucide React | Blue, black and white, set in Bricolage Grotesque. Kiosk sizes are in `rem` and follow the screen; an Owner's own colours go through [`kioskColors.ts`](src/lib/booth/kioskColors.ts). |
| **Database & Auth** | Firebase (Auth, Firestore) | Free plan: no Firebase Storage, 50k reads a day. Access is decided by `firestore.rules`. |
| **Media CDN** | Cloudinary | Auto-optimized photo strip storage and instant public QR code URLs. |
| **Hardware Bridge** | Local Python Daemon (`hardware-daemon/app.py`) | REST endpoints for Canon EDSDK and DNP spooling. The booth asks port 8000. The installed app runs the daemon on port 47813, or another free one, and maps 8000 to it. |
| **Desktop Wrapper** | Electron | Locked full screen kiosk. Loads its screens from the website, so only `dependencies` in `package.json` (the updater) are packed. Everything the website needs is a `devDependency`. |
| **Testing** | Node.js Test Runner (`--experimental-strip-types`) | Unit tests in `__tests__`; access rules and the cloud store in `__tests__/security`; installing the desktop app in `__tests__/desktop`, which only runs on GitHub (`test-printing.yml`). |
| **Code Intelligence** | Graphify (`graphify-out/graph.json`) | AST-level persistent codebase knowledge graph. |

---

## 🏛️ 3. Multi-Tenant Hierarchy & Database Schema

Every document carries the `ownerId` of the Owner it belongs to. Words such as Owner, User, Role and Bypass are defined in `CONTEXT.md`.

| Collection | Holds |
|---|---|
| `users/{uid}` | Dashboard accounts. A User has the `ownerId` and Role of their Owner's team. |
| `users/{uid}/outlets/main` | The general price (`prices`), copied to the photoboxes that follow it. |
| `users/{uid}/outlets/{outletId}/events/{eventId}` | Templates: the look and mode a photobox can run. |
| `invites`, `roles` | Invited emails, one record per Owner and email; Roles and the pages they open. An invited person joins only when they say yes. |
| `staff`, `staffPins` | Users as booths know them (hashed PIN), for the Owner, admins and their photoboxes; the PIN itself, for the Owner and admins. |
| `booths`, `devices`, `pairingCodes`, `pairingRequests` | Photoboxes and their settings, stamped per field; the paired computer; pairing codes; a computer that waits to be paired by phone. In a booth's record, `help` is what the dashboard's Troubleshoot asks and `checkup` what the booth answers. |
| `frames`, `frameGroups`, `filters`, `vouchers`, `sharing`, `bioPages` | What the Owner sets up in the dashboard. |
| `pickups` | Failed prints that wait for their guest, on any of the Owner's booths. |
| `photo_sessions`, `transactions`, `bypassLog` | What booths write for each guest. The Owner and admins can correct a price a User typed; the first amount and who changed it stay on the sale. Whoever opens the Gallery can delete a guest's photos; the session then keeps only what it counts for (`deletedAt`), and its sale stays. |

`firestore.rules` lists the fields and types each record may have, so a new field has to be added there too. The ids of `roles`, `staff`, `staffPins` and `vouchers` start with their Owner's id.

`firestore.indexes.json` lists the indexes for reading records by time. The Gallery reads 60 sessions at a time and has the cloud count its days. Without the indexes the dashboard reads all of an Owner's records instead ([`records.ts`](src/lib/dashboard/records.ts)).

Browser storage:
- `quickpic_store:{path}`: the same documents kept in this browser, used without Firebase settings (demo mode) and for sales, Bypasses and voucher uses until the cloud has them.
- `quickpic_booth_pairing`, `quickpic_booth_fields_{boothId}`: which photobox this computer is, and its settings.
- `quickpic_{frames|filters|vouchers|…}_{ownerId}`: a booth's copy for starting offline.
- `quickpic_media` (IndexedDB): finished sessions that still have files to send, with their photos.
- `quickpic_noted_sale`: the sale of the paid session at hand. If the power goes before the session ends, it's saved at the next start.
- `quickpic_failed_prints`: prints a booth still owes.
- `quickpic_late_prices`: prices typed after a free session, so each session gets one.
- `quickpic_pickups`: the failed prints that this booth told the others about.
- Cookies `quickpic_pass` and `quickpic_home`: only a paired booth gets them ([ADR 0002](docs/adr/0002-only-paired-photoboxes-get-the-booth.md)).

---

## 🔄 4. Kiosk State Machine Flow

The kiosk is [`Photobooth.tsx`](src/app/%28app%29/booth/%5Bkey%5D/Photobooth.tsx). `/booth` shows it to a computer with a pass, and the pairing screen ([`page.tsx`](src/app/%28app%29/booth/page.tsx)) to everybody else.

```mermaid
flowchart TD
    SETUP["First start after installing\n(checks camera, printer and internet)"] --> WELCOME
    WELCOME["WELCOME\n(start screen)"] --> FORM["CUSTOMER_FORM\n(name and WhatsApp, when switched on)"]
    WELCOME -- "guest with a code" --> COLLECT["COLLECT_PRINT\n(a print that failed before)"]
    COLLECT --> WELCOME
    FORM --> MODE{"Mode === 'regular'?"}
    MODE -- Yes --> PAY["PACKAGE_PAYMENT\n(simulated QRIS, voucher or staff PIN,\nor cash typed by a User)"]
    MODE -- No --> OLD["OLD_PHOTO\n(when Then & now is switched on)"]
    PAY --> OLD
    OLD --> CAPTURE["CAMERA_SESSION"]
    CAPTURE -- "no picture came" --> NONE["NO_PHOTOS\n(asks for staff)"]
    CAPTURE --> FRAME["FRAME_PICK"]
    FRAME --> PICK["PHOTO_PICK_SLOTS"]
    PICK --> EDIT["SPLIT_FRAME_EDITOR\n(filters and stickers)"]
    EDIT --> CONSENT["CONSENT_MODAL"]
    CONSENT --> RESULT["RESULT_QR\n(shows the QR and prints at the same time, uploads behind it)"]
    RESULT --> WELCOME
```

- The order of frame and camera depends on the photobox's flow setting ([`flow.ts`](src/lib/booth/flow.ts)).
- Dashboard changes reach a booth at once, but wait while a guest is in a session ([`useBoothSettings.ts`](src/lib/booth/useBoothSettings.ts)).
- Pairing also reads the booth's settings and frames. The start screen waits until the settings are known ([`SettingsWait.tsx`](src/components/ux/SettingsWait.tsx)): without them a session would be free.
- Pictures go to Cloudinary through `/api/upload`, one file at a time and after the QR is on screen ([`useUploads.ts`](src/lib/booth/useUploads.ts)). The guest opens them at `/g/[id]`.
- A voucher takes money off the sessions, not off extra prints. A guest can add up to 10 extra prints ([`purchase.ts`](src/lib/booth/purchase.ts)).
- A kiosk's clock can be wrong. Use `timeNow()` from [`clock.ts`](src/lib/clock.ts) for every time that is stored or compared with a stored one.
- Photos deleted in the dashboard (`/api/photos`) are deleted on the booth too, also while they still wait to be uploaded ([`deletedSessions.ts`](src/lib/booth/deletedSessions.ts)).
- Tapping the corner of the start screen opens the staff PIN pad, then sessions, settings and **Troubleshoot**.
- Troubleshoot checks the booth, fixes what needs no hands, and gives steps for the rest. Staff open it on the booth, and the dashboard asks for it through the booth's record ([`help.ts`](src/lib/booth/help.ts)). A booth that nobody uses repairs camera, printer and service by itself ([`useSelfRepair.ts`](src/lib/booth/useSelfRepair.ts)). [`troubleshoot.ts`](src/lib/booth/troubleshoot.ts) finds the problem, [`fixes.ts`](src/lib/booth/fixes.ts) looks and repairs. What the dashboard needs too goes in [`checks.ts`](src/lib/booth/checks.ts), because everybody can load the dashboard's code.
- A print that fails becomes a Pickup ([`pickup.ts`](src/lib/booth/pickup.ts)): the guest types its code on any of the Owner's paid booths. The code follows from the session's id, so a booth shows it offline too.
- Then & now ([`thenNow.ts`](src/lib/booth/thenNow.ts), off by default): the old photo is the session's first photo, so it is stored, shown and deleted like the others.
- Smart pick ([`bestShot.ts`](src/lib/booth/bestShot.ts), off by default) marks the sharpest photos and fills the strip in one tap. It judges sharpness only.
- Installing asks nothing. The app pairs through the browser on the same computer that is signed in to the dashboard ([`browser-pairing.js`](electron/browser-pairing.js), [`pairHere.ts`](src/lib/dashboard/pairHere.ts)), or by phone. Then the booth checks itself and starts once guests have what they need ([`useFirstStart.ts`](src/lib/booth/useFirstStart.ts)).
- A session has one clock from the first shot to the QR. The screens before it, and the staff's, go back to the start after five minutes without a touch ([`useLeftAlone.ts`](src/lib/booth/useLeftAlone.ts)).
- [`perf.ts`](src/lib/perf.ts) says how fast each step and page has to answer, and [`docs/response-times.md`](docs/response-times.md) how fast they were. No test enforces it: time a step or page again when you change what it waits for. A booth times its own taps, photos and QR codes ([`useSpeed.ts`](src/lib/booth/useSpeed.ts)).
- Only paired photoboxes get the kiosk's code ([ADR 0002](docs/adr/0002-only-paired-photoboxes-get-the-booth.md)): [`proxy.ts`](src/proxy.ts) checks a signed pass from `/api/booth/pass`. Never import kiosk code into a page that everybody can open; `__tests__/booth-only.test.ts` notices. A copy on another server stamps SAMPLE on its strips ([`genuine.ts`](src/lib/booth/genuine.ts)).

---

## 🗂️ 5. Directory Structure & Key Files

```
├── CONTEXT.md                 # The words used for Owner, User, Role, Bypass, prints
├── docs/                      # adr/ has the decisions that are hard to reverse
├── firestore.rules            # Who may read and write what
├── firestore.indexes.json     # Indexes for reading records by time
├── electron/                  # Desktop app: installer, window, updater, pairing, hardware daemon
├── hardware-daemon/           # Python daemon for the Canon camera and the printer
├── scripts/cleanup-expired.mts # Deletes expired pictures, run daily by GitHub Actions
├── __tests__/                 # Unit tests; security/ runs against the Firestore emulator, desktop/ on GitHub
├── public/site/               # The website's drawn guests and pictures of the app
└── src/
    ├── proxy.ts               # Who gets the kiosk; security headers; the desktop app at / → /booth
    ├── app/
    │   ├── (site)/            # The public website: English in (en)/, Indonesian in id/
    │   ├── (app)/             # Everything else. Search engines may only list l/
    │   │   ├── booth/         # The pairing screen; [key]/ has the kiosk, for paired photoboxes only
    │   │   ├── dashboard/     # One folder per dashboard page
    │   │   ├── g/[id]/        # A guest's photos
    │   │   ├── e/[ownerId]/[eventId]/ # Photos of an event guests agreed to share
    │   │   ├── l/[slug]/      # Link page
    │   │   └── error.tsx      # A page that crashed. The kiosk and the dashboard have their own
    │   ├── global-not-found.tsx, robots.ts, sitemap.ts
    │   ├── api/booth/pass/    # Gives a paired photobox the pass that the kiosk needs
    │   ├── api/upload/        # Uploads to Cloudinary
    │   ├── api/photos/        # Deletes one guest's photos there
    │   └── api/event/         # Links to an event's shared photos, for its public page
    ├── components/
    │   ├── site/              # The website's pages and their text (parts.tsx has the building blocks)
    │   ├── dashboard/         # Dashboard building blocks (ui.tsx, fields.tsx, DataTable, Feedback…)
    │   ├── ux/                # Kiosk screens
    │   └── ui/                # Building blocks of the kiosk (kiosk.tsx) and guest pages (guest.tsx), frame preview, stickers
    └── lib/
        ├── cloud/             # Firestore or this browser, behind one store
        ├── booth/             # Kiosk logic, and the data booths and dashboard share
        ├── dashboard/         # Dashboard reads, numbers and access
        ├── hardware/          # Client of the daemon on port 8000
        ├── server/            # Who is calling, who gets the kiosk, what they may upload or delete
        ├── site/              # The website's addresses, titles and facts for search engines
        ├── clean.ts           # Reads one field of a record, whatever is in it
        ├── clock.ts           # The right time, also on a computer whose clock is wrong
        ├── dashStrings.ts     # All dashboard text, English and Indonesian
        ├── day.ts             # Calendar days
        ├── problem.ts         # What went wrong, in terms a person can act on
        ├── sessionRecord.ts   # A session as it is saved and shown
        └── compositor.ts      # Draws the finished strip
```

Every record goes through a `to…` function (`toBooth`, `toSession`, `toTransaction`…) that uses `clean.ts`, so a value of the wrong kind counts as missing and can't break a page.

Dashboard pages read with `useLoad`, show it with `<Ready>`, and save with `act` from `useFeedback`, so loading, errors and unsaved changes look the same everywhere.

The website reads nothing from Firestore and sets no cookies. Its pages are built ahead; only the download page looks up the newest release, once an hour. The privacy page says what visitors leave behind, so change it when that changes. Every page is in both languages; `__tests__/site.test.ts` checks this. What it says about the app must be true today.

---

## ⚡ 6. Essential Commands & Development Workflow

```bash
# Start Next.js development server
npm run dev

# Run full TypeScript typecheck
npx tsc --noEmit

# Run the unit tests
node --experimental-strip-types --test __tests__/*.ts

# Test the Firestore rules and the cloud store (starts the emulator)
npm run test:rules

# Build production Next.js bundle with Turbopack
npm run build

# Update Graphify AST codebase knowledge graph
graphify update .

# Check git status (must be 100% clean before task completion)
git status
```

---

## 🔒 7. Mandatory Engineering & Collaboration Protocol

1. **Role Scope Strictness (`AGENTS.md`):**
   - **UX Engineer:** Owns `app/**/page.tsx` and `components/ux/**`. Never touches `components/ui/**` or `styles/**`.
   - **UI Engineer:** Owns `components/ui/**` and `styles/**`. Never touches `app/**/page.tsx` or creates full-page views.
   - **Back-End Engineer:** Owns `app/api/**`, `lib/**`, and database schemas.
   - **QA Engineer:** Owns `__tests__/**` and enforces mandatory Git verification.
2. **Mandatory Git Commit & Merge to `origin/main`:**
   - Every modification must be committed to Git.
   - Pushing the active worktree branch must immediately be followed by merging and pushing into `origin/main`.
   - The working tree must be clean with zero uncommitted or dangling changes before any task is certified as complete.
3. **Hardware Daemon & Cloud Fallbacks:**
   - Always maintain simulated fallback paths in client and API routes so physical kiosks and local tests never crash if hardware devices or cloud networks are temporarily offline.

---

## Agent skills

### Issue tracker

GitHub Issues on shidqi114/quickpic, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.
