# Product direction

One application, two connected spaces: a centre's public page for prospective parents and a private workspace for enrolled families and staff. No centre-to-centre community or competing-centre discovery in this initial version.

Reports include both term report cards and weekly updates. Staff save drafts and publish deliberately. Parents see only their own children's published reports. Messages remain linked to the child.

Start with web access; build PWA installation later. App-store publication is not required for launch. Functionality precedes branding and final visual design.

The implementation uses a small, dependency-free local Node/SQLite server to establish working persisted workflows immediately. This is a development foundation, not a completed production service. Production hosting and authentication must be chosen before use with real families.

## Public discovery — November 20, 2026

The user clarified that families should be able to search crèches by area. Public discovery now includes only signed-up centres with published pages. Each centre gets a marketing-style public page, with its own hero photograph and theme colour controlled by its staff. This replaces the earlier assumption of no discovery directory. Private family and staff workspaces remain separate from public listings.

No automatic external listings, competitor imports, paid ranking, real availability claims or public child information. Sample centres are clearly fictional. Production centre registration remains a subsequent step.

## External discovery

The user approved a second discovery source for centres outside the app ecosystem. Google listings stay separate from our signed-up pages and link families to direct Google Maps contact/details. Optional live in-app results require Google Cloud setup; a free outbound area search link works immediately. Do not fabricate external businesses or present Google listings as enrolled centres. Preserve Google attribution and avoid storing provider content.

## Reports and calendar — November 20, 2026

Each centre controls its weekly and term report fields and grading choices. Saved reports keep their original fields and answers. Print previews support paper or PDF without exposing other children's reports.

Activity announcements connect to a calendar event and display the same fee details. General notices need no event. An activity may be free, paid or awaiting confirmation; missing costs must not be represented as free. Monthly and yearly calendars are printable. Fee display does not initiate payments.
