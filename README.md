# Crèche Connect — local first working version

A separate project from Creators, Oatle Kids and the company dashboard. The Little Oaks name and records are fictional development fixtures.

## Run in VS Code

Node.js 24 is used for hosted deployment. Run `npm install` once to install the Web Push delivery library.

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

This is a locally running foundation. Do not expose this development server publicly or enter real child information yet. It binds to loopback and seeds development credentials. A hosted development demo is now deployed on Vercel with separate Prisma Postgres storage. A web app manifest and push-only service worker support installation on compatible phones. See hosted deployment below.

Next: centre onboarding, staff/parent invitations, account recovery, configurable report templates, report editing and review, family links with multiple guardians, production database/hosting, backups, consent/retention processes, notification delivery, PWA installation and cross-device verification. Choose the production identity and storage setup before enrolling real families. Public enquiries are currently for the seeded centre only; the database keeps centre boundaries for private records.

## Project layout

- `server.mjs` — HTTP API, authentication, access checks and SQLite schema.
- `public/` — responsive frontend with no build step.
- `tests/` — API workflow and access-control tests.

The server stores UTC timestamps. Event dates and times currently represent the centre's South African local time. External email and push delivery are disabled until notification provider settings and a live HTTPS address are configured. No calendar invitations are sent.

## Public discovery and centre marketing pages

The app now opens with a family-facing discovery experience. Public routes:

- `/` — opening choice, area search and parent/staff access.
- `/discover?area=Pretoria` — published, signed-up centres matching an area/suburb or city.
- `/centres/little-oaks` — shareable centre marketing page and enquiry form.
- `/workspace/public-page` — staff-only centre page editor.

Staff can edit their own centre's hero headline, introduction, story, area, contact details, hours, ages, learning highlights and theme colour. The hero photograph is uploaded separately, resized in the browser to a maximum 1800px dimension and saved locally. Photograph changes take effect when uploaded; other page details use the Save action. The theme's button text switches between dark and light for contrast.

Only centres with `registered=1` and `published=1` appear in public search or public profile endpoints. The staff visibility checkbox changes publication, not registration. Registration is server-controlled; self-service centre registration and approval are not implemented yet. All three seeded centres are fictional registered examples for local testing, not real businesses. Existing private data is preserved.

Enquiries specify the selected public centre and appear only in that centre's staff inbox. Photographs are served only for published registered profiles (or the owning signed-in staff member). Image files are stored under ignored `data/uploads/`. Replaced images are not publicly accessible, but local file cleanup/retention still needs a production policy. The supplied illustration in `public/learning-space.svg` is an original sample placeholder, not a centre photograph.

API tests cover public listing filters, hidden/unregistered exclusions, enquiry routing, profile ownership, invalid uploads, persistence and unpublished photo access, along with the existing private report workflow.

## Google Maps discovery (optional)

Discovery includes a separate external-search section. Its Google Maps link works without an API key or billing integration. In-app results remain inactive until the server is configured.

To activate live in-app results:

1. Enable Places API (New) in the selected Google Cloud project with billing/trial access.
2. Create a dedicated key restricted to Places API (New); apply an appropriate server IP restriction for the deployment. Do not reuse a browser key or broaden another app's key.
3. Copy `.env.example` to `.env` and enter the key locally as `GOOGLE_MAPS_API_KEY`. Never paste it into chat or commit it.
4. Restart `npm run dev` so Node loads `.env`.
5. Configure Google Cloud quotas and billing alerts as well as the application's daily request limit.

Live searches are explicitly requested with “Show Google Maps listings here”. No requests are made while typing or simply viewing a search page. One request returns up to 10 matches; it does not guarantee every crèche or an exact suburb boundary. The server defaults to 100 attempts per South African calendar day and 15 per client per ten minutes. The local daily counter is persistent but is not a monetary budget, and it does not cover other uses of the Google Cloud project. Production requires provider-side quotas, distributed abuse controls and an appropriate billing decision.

Google names and addresses are not imported into SQLite, logged or cached. Only request counters and staff-provided Place IDs are stored. Google listings have separate source labels, Google Maps attribution, supplied third-party attribution and direct contact/details links to Google Maps. Permanently closed entries and exact linked Place IDs are excluded. Add the centre's Google Place ID in its staff editor to suppress its duplicate external listing; automatic business matching and ownership verification are not implemented. No private workspace data is sent to Google.

`google-places.mjs` uses Google's Text Search (New), requesting only the fields displayed. Tests use mocked responses; they do not consume Google usage. Real credential/billing verification is a separate step. The local `/privacy` and `/terms` pages describe this development behaviour and link to Google's policies; operator-specific production documents are still needed.

### Local activation verified — November 20, 2026

Connected to the existing Oatle Technologies Google Cloud project under the requested business account. Places API (New) was enabled with user approval on the existing trial; billing was not upgraded. Google's setup flow generated a key, subsequently restricted to Places API (New). The key is kept only in ignored, permission-restricted `.env`, loaded by the server. Local Google search limit: **20 attempts per South African day**. A real Garsfontein query returned 10 external listings successfully. The displayed trial banner reported 10 days remaining at setup; continued service after the trial requires a separate billing decision. Provider-side quotas/IP restrictions still need deployment-specific configuration before public launch.

## Centre homepage content

Little Oaks' marketing homepage now includes section navigation, the existing hero/story/highlights, an editable daily rhythm, a visit invitation and expandable FAQs. Daily rhythm and FAQs are stored separately in `centre_marketing`; only Little Oaks gets fictional sample content. Other centres do not inherit another centre's story or timetable. Staff can edit the optional sections under Public page, using `title | description` or `question | answer` per line, or leave them blank to hide them. Profile validation rejects incomplete content before saving. Section anchors support direct links and browser navigation without reloading the page.

Verified: API persistence/ownership and invalid input checks, native FAQ expansion, direct section navigation, and no horizontal overflow at 320px. Existing private workflows and Google adapter tests still pass.

## Pricing, meals and parent reviews

Every signed-up centre's marketing template has Fees, Food menu and Reviews sections and navigation links. Staff edit pricing and weekly meals under Public page. Prices are ZAR amounts with monthly, termly or once-off periods and optional inclusions/extra-cost notes. Menu entries support breakfast, lunch and snack for each weekday, plus dietary notes. Blank menu days are omitted. Centres without published fee/menu information show an enquiry prompt instead of invented content.

Little Oaks has explicitly illustrative fees, five menu days and two fictional sample reviews. New fields are backfilled only when absent, preserving existing staff-written data. Other centres never inherit Little Oaks' prices, menus or testimonials.

Linked parents can submit one review per centre, choose a public display name, rate 1–5 and explicitly consent to publication. Reviews start pending; staff use the Reviews workspace to approve or reversibly hide them. Editing an approved review returns it to pending and removes it from public totals until approval. Public results expose no parent account IDs, email addresses or child details. Public copy states that reviews are moderated selections. Fictional examples are separately labelled and never enter rating counts or averages. These are app reviews, not imported Google reviews.

Validated server-side price/menu inputs, parent eligibility, centre isolation, consent, pending/approved/hidden transitions, edit resubmission and sample-rating exclusion. Also verified in an isolated browser test copy: staff fee/menu save, parent sign-in return to the review section, submission, staff approval and public rating. Narrow public layouts fit 320px without horizontal overflow. The temporary test copy did not alter the main local app's review records. No production deployment performed.

## Three website starting styles

Staff can choose Nature & Nurture, Playful Beginnings or Modern Little Minds under Public page. The options apply different typography, shapes, colours and hero composition, with an unsaved preview. Staff can independently adjust accent colour, heading font (system font choices), light website background and split/photo-background hero layout. Background validation preserves readable text; accent text is darkened separately when needed for contrast. Save public page persists the design for that centre without changing other centres or content sections.

A centre can upload up to four additional photographs. The hero and extra photographs form a manual Previous/Next slideshow and a lazy-loaded public gallery. There is no automatic playback and no whole-site image preloading. Uploads resize to a maximum 1800px dimension and save immediately; design settings require Save. Removing an extra photograph removes it from public access; local files are retained for future cleanup policy. Unpublished galleries are accessible only to their owning staff. Gallery photo access and ownership use the same centre boundaries as hero uploads.

Validation covers per-centre design persistence, invalid styles/dark backgrounds, upload limits, gallery preservation during style changes, removal and publication access. Browser checks covered live previews, saved photo-background style, multi-photo upload, Next control, preserved fees/menu/review sections and 320px layouts in an isolated test copy. The primary Little Oaks page retains its current design until staff choose and save another.

## Custom website design enquiries

The staff-only Public page editor includes a Request a custom website design panel for Oatle Technologies. Centre admins can describe a personalised design or redesign and prepare an email to `info@oatle-technologies.co.za`. The email draft includes their centre name, area and brief. The user reviews and sends it in their email app; the application does not transmit messages automatically, store requests, promise a price or create a work order. A direct email link is provided as a fallback. This option is not shown on the public parent-facing marketing page. Browser verification confirmed the intended recipient, subject and brief in the draft link without sending an email.

## Custom reports and activity calendars

Staff can customise weekly and term report templates with ordered written, letter-grade, numeric and custom-choice fields, including required answers. Saved reports retain a snapshot of their field labels and answers when templates change. Existing plain-text reports remain supported. Report drafts remain private until published; linked parents see only their own children's published reports. A print preview provides Print / save as PDF.

Calendar activities include date, time, location and a free, paid or to-be-confirmed cost. Paid costs support per-child, per-family, per-person or total amounts. These are informational fees; no payment collection is implemented. Staff can create a draft activity and linked announcement together, then publish them together. Other notices can optionally link to an existing activity or remain general notices. Linked announcements show the date and cost and open the matching calendar day. Unpublished activities cannot be exposed through published announcements.

Monthly and yearly calendars include printable date grids and activity lists with costs. Staff print copies clearly include drafts; parent copies contain only authorised published activities. Dates default to the South African current month. Verified API validation, publication, centre/child isolation, report snapshots, linked announcements and general notices; browser checks covered custom grades/numbers, report preview, linked activity navigation, monthly and twelve-month yearly previews, and a 320px yearly layout. Browser print-window/printer output was not physically tested. QA used a separate temporary database, leaving the main sample data unchanged.

Calendar readability update: month date boxes now show every activity title, time and cost, rather than counts alone. Year view uses dated activity lists per month for quick scanning and small-screen readability. Printed months use full-width grids containing activity details, and yearly printing starts each month on a separate page. The detailed activity table remains available below each printed grid. Verified using the parent login, including the sample picnic inside its November 27 date box and the yearly activity list. Small screens can scroll the spacious monthly grid sideways or use the yearly list.

Staff can upload an existing yearly calendar PDF (up to 3 MB) in Calendar → School calendar PDFs. One file per year, initially draft; staff can share or hide it. Replacement resets sharing to draft. Parents at the same centre can download shared files to view/print; files are not public and other centres cannot retrieve them. Downloads use attachment disposition and private/no-store caching. Files are signature/EOF checked, not parsed or imported into activity entries; PDF content scanning is not implemented. Old replaced files remain on local disk but are no longer served. API tests cover invalid uploads, parent upload denial, draft privacy, cross-centre publication denial, downloads, hiding and replacement; staff form verified in browser.


## Email and phone notifications

Notifications settings are available to parents and staff. Each channel is off by default and opt-in. Published school announcements fan out once to enrolled parents of that centre. Private messages alert the child’s linked parent or that centre’s staff, excluding the sender. Drafts never alert. Generated activity announcements follow the same publish trigger. Recipients and preferences are checked again at delivery; alerts contain generic text and a sign-in link, never private message bodies, subjects or child names. Repeated publish actions do not create duplicate jobs.

SQLite delivery jobs survive restarts, run every 30 seconds, retry up to five times with backoff and expire after 24 hours. Email uses Brevo with an idempotency key, matching Oatle Kids and the company dashboard. Push uses `web-push`, removes expired device endpoints, and restricts subscription endpoints to supported Apple/Google/Mozilla push services. Jobs can be pending, sent (provider accepted), cancelled, skipped (fictional .test/.invalid email), expired or failed. Multi-device push can repeat on devices that already succeeded when another device fails; there are no delivery/read guarantees or provider bounce webhooks yet. Workers currently assume one server process.

Configure server-only values in ignored `.env` using `.env.example`: `APP_PUBLIC_URL` (live HTTPS), `EMAIL_DELIVERY_ENABLED=true`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` (verified sender), `BREVO_SENDER_NAME`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (contact mailto URL). Do not paste keys in chat or Git. No live delivery configuration was added and no external email/push was sent during development. A sender account/domain and hosting must be chosen before live testing. Email addresses come from the account sign-in; production must verify ownership of those addresses before enabling alerts.

Phone alerts are Web Push, not SMS/WhatsApp. Each device connects explicitly via the Notifications page, and the browser asks permission only from that action. iPhone/iPad users need a supported iOS version and must install from Safari to the Home Screen before subscribing. Signing out disconnects the current browser endpoint. The service worker does not cache any pages, reports or messages. The manifest includes simple school placeholder icons; this is not final branding. Physical-device push and actual email delivery remain unverified until deployment and sender configuration. Unit tests use fake transports and integration tests cover notification preference isolation and message enqueue triggers.


### Existing-app infrastructure audit

Local sources reviewed: Oatle Kids (`work/kids-release`), company website/dashboard (`work/oatle-brand-assets`) and Creators (`work/oatle-creators`). Kids uses Vercel frontend, Supabase auth/database/functions and Brevo transactional email with an outbox. Company dashboard uses Next.js, Supabase auth, a separate Python/PostgreSQL backend, Brevo transactional email, Purelymail mailbox integration and Web Push. Creators uses Vercel, Prisma Postgres and Better Auth. These are source/configuration observations, not a fresh live audit of those deployments.

For Crèche Connect, reuse the Vercel + separate Supabase project pattern for hosted database, authentication and private file storage. Reuse Brevo as a provider with this app's own delivery configuration; do not point this app at another app's child records or copy secrets into code. Demo notifications can use `oatle.technologies@gmail.com` as the test recipient. Sender identity must be one already verified in Brevo; a Gmail recipient is not automatically a verified sender. The hosted adapter now uses separate Prisma Postgres, server-side sessions and durable upload records, with Vercel background tasks for notification processing. Local SQLite remains available for development. No existing app resources were changed or cloud projects created during this audit.


## Hosted development demo — November 20, 2026

- App: https://creche-connect-navy.vercel.app
- Vercel project: `creche-connect` in `vinoliamoekwas-projects`.
- Dedicated Prisma Postgres resource: `creche-connect-db`, explicitly provisioned on the **Free** plan in `fra1`. Supabase rejected a third free project; neither existing Supabase app was modified.
- Node.js 24, Vercel API handler `api/index.mjs`, async database operations through `database.mjs`. Existing SQLite mode and local sample data are retained.
- Sample data migrated once from local SQLite in a transaction, without sessions, push subscriptions or pending delivery jobs. `scripts/migrate-postgres.mjs` refuses an already-initialised target. Original local files/database were not deleted.
- For the small demo, uploaded images and PDFs use a private PostgreSQL `uploaded_files` table. Existing access checks run before retrieval; no public bucket is introduced. This is durable but consumes database quota; larger-scale production uploads should move to object storage. PDF uploads are limited to 3 MB for Vercel's request size limit.
- Production database credentials are provisioned by the integration. `APP_PUBLIC_URL` is the stable app address, secure cookies are used, and mutating requests require that origin. Push VAPID keys are unique to this app and stored as environment variables. No secrets are tracked in Git.
- Notification work runs after relevant requests via Vercel `waitUntil`, with a PostgreSQL advisory lock to avoid concurrent workers. The Hobby-compatible daily cron at 06:00 UTC is a recovery trigger; retries otherwise advance with subsequent relevant requests. This free setup does not promise minute-level unattended retries. Email remains disabled until `BREVO_API_KEY`, a verified `BREVO_SENDER_EMAIL` and `EMAIL_DELIVERY_ENABLED=true` are configured.
- The demo explicitly uses fictional sample accounts and does not yet support school onboarding, verified parent invitations, recovery or real-family production use. Push receipt on a physical phone and actual email delivery still require user-side testing/provider setup.

Validation: all automated local privacy/workflow tests pass. Hosted read/write checks covered discovery, centre profile, parent/staff login, private messages, paid activities with linked announcements, draft/publication boundaries, report templates, notification settings and private durable PDF downloads. Disposable hosting-check records were removed after verification. Use `TEST_ORIGIN` with `scripts/hosted-smoke.mjs` for read-only workflow checks plus sample login/logout. `scripts/hosted-write-smoke.mjs` creates named disposable checks and removes only those IDs.

Deploy updates with `vercel deploy --prod --scope vinoliamoekwas-projects --archive=tgz`; wait for Ready and verify the stable alias. Use a separate reviewed migration for future schema changes. Do not rerun the initial migration or one-time hosting-key setup against existing data/devices.

Source repository: https://github.com/Oatle-co-Technologies/creche-connect (private). The README, migration instructions and deployment configuration are saved with the code; environment values, SQLite data and uploads are excluded.

## Phone layout

At widths up to 650px, private workspaces use a fixed bottom bar for Home, Calendar, Messages and Reports, with Notifications and staff tools under More. The menu closes on outside click, navigation or Escape. Safe-area padding keeps content clear of the bar and iPhone home indicator. Forms use larger controls, full-width submit buttons and stacked fields. Phone monthly calendars show dated activity cards with times and fees rather than requiring sideways movement; desktop/tablet and print retain full grids. Printable calendars remain independent of the phone navigation.

Browser checks covered 320px parent Home/Messages/Reports/Calendar, notification access through More, staff report/editor screens and all staff menu destinations. No document overflow was found. A 768px tablet retained desktop navigation and the full calendar. These are browser viewport checks; the physical-phone keyboard and installed-app behaviour still need user-side testing.

## Pickup heads-ups and checked collections

Parents can select a linked child and arrival estimate, then send “I’m on my way”. Staff see today's alerts and can acknowledge them. Cancelling is restricted to the sender. One active alert per child per South African day prevents conflicting active plans; a different collector is directed to contact the school. Today’s alerts refresh every 20 seconds while the relevant screen is visible, without replacing a form or code currently in use. Messages and notifications are linked privately to the collecting account and school staff, not a parent group.

Staff can approve an existing parent/guardian account at their own school for a specific child only after explicitly confirming that identity and collection permission were checked through the school's normal process. Additional collector accounts gain pickup access only; other reports/messages retain their existing family access rules. Parent invitations/account creation are still a separate pending feature. Government ID numbers and ID photographs are not collected by this feature. Approval, revocation, relationship, verifier and timestamps are recorded. Custody/authorisation decisions remain the school's responsibility.

An approved collecting account can show a five-minute, single-use QR or eight-character manual code for an active alert. Codes contain random opaque values, are stored only as hashes, and old unused codes are invalidated when a new one is issued. Staff can photograph/choose a QR image (decoded locally without upload) or enter the short code. They see the approved person and child, then must explicitly confirm identity and permission before collection is recorded. QR alone never confirms collection. Transactional updates, active-alert uniqueness, expiring codes and one collection record per alert protect against duplicate confirmation. Revocation or cancellation makes existing codes unusable. Staff-only scan requests are rate limited.

Collection history records child, collecting account, confirming staff and time. The UI shows seven days; database records are retained for audit rather than silently deleted. A real-school retention/correction policy is required before launch. The current demo does not implement biometric identity checks, government ID verification, custody-order validation, automated child release or claims of guaranteed safety.

Run `npm run build:qr` to rebuild the lazy-loaded client QR tools from `client/pickup-qr.js`. The committed `public/pickup-qr.js` works without a frontend build on deploy. Before deploying this change to an existing hosted database, run `scripts/migrate-pickups.mjs` with that app's production connection; it creates only pickup-related tables/indexes in a transaction. Do not rerun the initial whole-database migration.

Validation: pickup tests cover parent/child and school boundaries, duplicate alerts, actor permissions, school-only collector approval, revocation, replaced/expired codes, explicit identity-check requirement, replay prevention, collection audit fields and recipient-specific notifications. The isolated browser copy verified parent heads-up, staff acknowledgment, approval of a fictional collector, QR rendering, QR image decoding, manual review and staff-confirmed collection. Staff pickup screens fit 320px. Physical phone-camera and live push receipt still need device testing.

Hosted pickup verification also passed using a disposable fictional collector and child: creation, school acknowledgment, approval gate, QR/manual lookup, explicit staff confirmation and replay rejection. `scripts/hosted-pickup-smoke.mjs` removes only its created test IDs. The live parent screen was verified and left without any invented collector approvals on the original sample family.

## Shared demo views and planned Oatle Kids school offering

When `DEMO_MODE=true` (explicitly configured for the hosted demo), the frontend offers Parent view, School staff view and Public website controls. The server switches only to the exact seeded `.test` accounts at Little Oaks, accepts no arbitrary user ID or role, refuses a non-demo signed-in account, replaces the caller's session and uses the same secure cookie rules. The current browser's push subscription is disconnected before changing roles. Different testers retain separate sessions but use the same fictional records; changes are shared. Disable demo mode and remove the seeded public credentials before real-family use. Local mode enables switching unless `DEMO_MODE=false` is set.

Staff Home and More → Oatle Kids for Crèches show a planned school plan. Price, device terms and access are explicitly undecided; there is no checkout, subscription activation or child-account connection. The ordinary Oatle Kids website is linked for reference. Existing Kids subscriptions and its database were not changed.

Validation: switching tests cover fixed identities, unsupported roles, rejection from a non-demo account, old-session invalidation and disabled mode. Browser checks switched between both roles and opened the school-plan preview. The parent route does not expose school-only tools.

## Hosted search request fix

A real production Google search exposed a null `req.socket` in Vercel's request wrapper. The old rate-limit code tried to read `remoteAddress` and failed before calling Google. All request-IP rate-limit keys now use `request-context.mjs`: Vercel's validated client-IP headers on Vercel, the socket locally, and a bounded shared fallback if neither exists. Public search/profile links remain relative to the current hosted origin. Regression tests execute the Google search handler with a null socket and a fake provider response, plus validate header handling without consuming Google usage.


## Automatic area discovery

Submitting an area or opening an area discovery link automatically loads live Google Maps matches alongside signed-up profiles. No second search button is required. Provider results are labelled separately; the current provider page returns up to ten matches, not an exhaustive directory. Errors retain the direct Maps link and a retry action, with existing usage limits unchanged. Navigation IDs prevent an older area's response from replacing a newer search.


## Dashboard, messages, attendance and collection

All parent/staff dashboard routes use a desktop sidebar and a collapsible side menu on small screens. Messages have a selectable list, separate reading pane and expandable composer; selecting a message is a viewing action, not a recipient read receipt.

Attendance is staff-confirmed. Parents linked as the child's primary parent can generate a five-minute single-use arrival QR (or manual code). Staff preview the child/parent, confirm physical arrival, or manually record arrival. First arrival time/staff is preserved on repeated recording. Arrival codes and collection codes have different purpose prefixes and cannot be used interchangeably. Parents see only their own children's attendance; pickup-only delegates do not gain attendance access. The register shows today's arrival and confirmed collection; arrival history is bounded to the latest 300 records. Unrecorded arrival is not automatically labelled absent.

Collection retains the existing school-approved collector flow: collecting parent sends a heads-up and presents their collection QR; school staff read it, verify identity and confirm. The QR dialog now displays the manual fallback immediately, contains QR rendering failures and removes expired artwork. No collector approvals are invented for the existing demo family.

Run `scripts/migrate-attendance.mjs` with the production database connection before deploying to create only the new attendance/arrival-code tables. `scripts/hosted-attendance-smoke.mjs` verifies arrival and collection through hosted endpoints using disposable fictional user/child IDs and removes only its own records.


## Staff appointments with Ntombi

School staff have an Appointments sidebar destination and a dashboard booking button. The form accepts a real contact name/email, meeting subject, date/time in SAST, 30/45/60 minute duration and optional notes. It sends only those details and school name to the existing Oatle Technologies public booking service at `https://www.oatle-technologies.co.za/api/backend/appointments/discovery`. It reuses that service's existing Google Calendar free/busy checks and calendar connection; no Google secrets are copied to the crèche app. This is a meeting with the app operator, not a school-family event, and is kept out of the parent calendar. No video-call link or automatic invitation delivery is promised by this form.

The staff-only endpoint stores a server-claimed request UUID before calling the company service. Repeated submissions of that UUID do not create another external booking. Confirmation requires a company appointment ID and Google event ID; a busy response becomes unavailable, and timeout/error/missing confirmation becomes check-needed. Uncertain attempts are never retried automatically because Google may already have created the appointment. Staff see their own appointment summaries; parent accounts cannot book or list them. The server bounds future dates, duration, text lengths, contact format and booking rate. Do not include private child information in notes. Run `scripts/migrate-appointments.mjs` before deploying to add only the new history table. Tests mock the external booking service and create no actual calendar appointments.
