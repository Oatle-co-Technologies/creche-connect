# Crèche Connect — local first working version

A separate project from Creators, Oatle Kids and the company dashboard. The Little Oaks name and records are fictional development fixtures.

## Run in VS Code

Node.js 24 or newer is required. No dependencies or installation needed.

```
npm run dev
```

Open http://127.0.0.1:4310. Run `npm test` for integration checks.

Local test accounts:

- Staff: `staff@littleoaks.test`
- Parent: `parent@littleoaks.test`
- Password for both: `LittleOaks-local-2026`

These accounts are explicitly for development, not production.

## Implemented

- Public centre page and enquiries saved to the staff inbox.
- Password sign-in, hashed passwords, HTTP-only sessions and sign-out.
- Staff announcements and events, with draft/publish workflow.
- Child-linked parent and staff messages.
- Weekly updates and term report cards, including development areas and teacher comments.
- Draft reports remain staff-only. Publishing makes them available only to the linked parent.
- Browser print / save as PDF for reports.
- SQLite persistence in ignored `data/app.sqlite`.
- Server-side role, centre and child-access checks. Restricted same-origin writes, basic local rate limits and security headers.

## Scope and next steps

This is a locally running foundation. Do not expose this development server publicly or enter real child information yet. It binds to loopback and seeds development credentials. It is not deployed, connected to a GitHub remote, or installable as a PWA yet.

Next: centre onboarding, staff/parent invitations, account recovery, configurable report templates, report editing and review, family links with multiple guardians, production database/hosting, backups, consent/retention processes, notification delivery, PWA installation and cross-device verification. Choose the production identity and storage setup before enrolling real families. Public enquiries are currently for the seeded centre only; the database keeps centre boundaries for private records.

## Project layout

- `server.mjs` — HTTP API, authentication, access checks and SQLite schema.
- `public/` — responsive frontend with no build step.
- `tests/` — API workflow and access-control tests.

The server stores UTC timestamps. Event dates and times currently represent the centre's South African local time. No email, push or calendar invitations are sent.
