# PRD: Lead Map

Status: draft, 2026-11-23, updated 2026-12-01 (issues created in Linear project Lead Map, P-C0D-2). Owner: c0d3ster admin. First market: Virginia (Virginia Beach first, then Hampton Roads and Winchester).

Inputs this builds on:

- the-modernizer `docs/prd/lead-map.md`: the modernizer's side of this PRD (export payload, coverage, skip rule, milestones). It replaced the earlier research doc, whose recommendation (option A: a local CLI that pushes runs here) this PRD adopts.
- the-modernizer `docs/market-discovery.md`: Places discovery, composite score, CSV contracts.
- Linear C0D-8 (handoff design) and C0D-5 (acquisition channels). This PRD answers most of C0D-8's questions; see "Linear mapping".

## Problem

The Modernizer can find local businesses and score how dated their sites are, but its output is three CSVs on a laptop. c0d3ster, where leads turn into project requests, projects and invoices, knows nothing about them. There is no way to see leads by location, plan a day of in-person visits, track who was pitched, or turn a won lead into a client.

## Goals

1. See every lead for a city on a map (scored, greenfield, dead site, parked domain, social page, unreachable), ranked by how good a prospect it is.
2. Work a city in person from a phone: near me, tap to call, directions, set a status, write a note.
3. Re-scan a city without losing visit history (upsert on Google `place_id`).
4. Turn a won lead into a c0d3ster project request with its score and detected features carried over.
5. Keep discovery costs visible per run.

## Non-goals (v1)

- Starting scans from the website (option B in the original research). Runs stay a local CLI.
- Cold email or SMS outreach. The Modernizer's outreach package (its task #9) and deliverability decisions stay separate. The one email c0d3ster sends a lead is the project request email, after you've talked to the business and it's interested (see Conversion).
- Multi-user sales teams, assignment, or territories.
- Showing scores or the map to clients. Admin only.
- Making The Modernizer a standalone product.

## Users

- **Admin (you)**, on a laptop to plan a city and on a phone while walking it.
- Later, possibly a `developer` helping with outreach (open question).

## How leads are discovered (the-modernizer)

Already built in the-modernizer (`scripts/discover-candidates.ts`, merged plus open PRs #35 and #39):

- **Source:** Google Places API (New) Text Search, one query per vertical per city (`"plumber Virginia Beach VA"`), up to 60 results per query, deduped by `place_id`. Field mask includes website, rating, review count, phone, address and, with #39, `places.location` for lat/lng at no extra request.
- **Output:** `candidates.csv` (has a site, scored), `greenfield-leads.csv` (no site), `unreachable.csv` (site couldn't be scored: dead, parked, a social page, or blocked by a bot check; `site_status` says which).

Needed before a big-city run: split queries by ZIP or neighborhood (or a location-bias grid), because 60 results per query misses most businesses in a city of about 450,000.

Sources considered:

| Source | Role | Cost | Verified? |
|---|---|---|---|
| Google Places API (New) Text Search | Primary | the-modernizer doc says about $0.017 per request with a $200/month credit | **Unverified and likely stale.** Google replaced the flat $200 credit with per-SKU free monthly caps in March 2025, and website, phone and rating fields put requests in the Enterprise tier. Check current Text Search Enterprise pricing before a ZIP-split run, which multiplies request count by the number of ZIPs. |
| Yelp Fusion | Fallback for restaurants | doc says 500 requests/day free | Unverified; Search does not return the website, needs a Details call per business. |
| SerpAPI | Fallback if Places website coverage is poor | doc says about $50/month for 5,000 searches | Unverified. Deferred (the-modernizer Decisions). |
| OpenStreetMap (Overpass) | Not used in v1 | Free | Business coverage and website tags are sparse for small local businesses; possible free supplement later. |

## How each site is scored (the-modernizer)

Reuse as is. No scoring logic moves into c0d3ster.

- **Composite score** (`computeFinalScore`, PR #35), 0 to 100, lower is a better prospect. Weights (`COMPOSITE_WEIGHTS` in `@modernizer/schema`): visual 0.5, static v2 0.1, PSI code 0.1, SEO 0.1, accessibility 0.1, best practices 0.1. Missing signals drop out and the rest are reweighted. `pitch = score < 81` (`PITCH_THRESHOLD`, calibrated on the Site Rating Bench).
- **Visual score** comes from `packages/design-guide` (rubric and per-vertical profiles, 100-point deductions) applied to Playwright screenshots by `packages/discovery/src/visual-score`. It is the one LLM step in scoring.
- **Detected features** (`detectProjectFeatures`: booking, chat, reviews) map onto c0d3ster's project features (see open PR c0d3ster#113), so a lead arrives pre-filled.
- **Contact email** (new, not built): Places doesn't return emails, and discovery doesn't record one today. The browser inspection only describes `mailto:` links as "opens an email" (`detect-features.ts`), and the extractor reads a footer email only for a demo. Inspection should keep the first business address it finds (`mailto:` links, then visible addresses on the homepage and a linked contact page), and the export carries it as `email`.
- **Screenshot and site content** (new, not built; the-modernizer #20): the inspection already has the page open in Playwright, so it keeps the homepage screenshot and captures the site's content from the homepage plus an about and a contact page, using the extractor's deterministic parts (no LLM): name, tagline, headline, about text, logo, up to three hero candidates, photos, brand colors, fonts, nav, footer contact, socials and hours. Images are kept as source URLs, not downloaded. Whether a real logo was found is itself a signal: a lead with no logo is a candidate for logo and branding work, so it's recorded as `hasLogo`.
- **Crawl budget:** homepage plus the browser inspection only (and one linked contact page for the email), not a full-site crawl. Full crawl and extraction happen only for a lead worth a demo (see Outreach handoff).
- **Cost and time** (estimated in the original research, not yet measured on a ZIP-split run): about $0.03 per site for visual scoring, so about $9 for 300 sites; PSI is free with a key (25,000 queries/day per the-modernizer doc) but dominates wall-clock; plan on one to two hours per large-city run.

## Data model (c0d3ster, Drizzle)

Schema described only. Per CLAUDE.md: edit `src/models/**`, then `pnpm db:generate`, rename the migration, fix the journal tag, `pnpm db:migrate`. New file `src/models/leads.ts`, exported from `src/models/index.ts`. Enums derive from type-graphql enums in `src/graphql/schema/lead.ts`, like the existing ones in `src/models/enums.ts`.

**Files:** lead assets share one table with project files. `project_files` is renamed to `files`, with `project_id` and `uploaded_by` made nullable; a file with no `project_id` is admin-only. GraphQL names (`ProjectFile`, `projectFiles`) and R2 keys don't change. One table means no second file model and no loose key columns on leads.

**Enums**

- `lead_kind`: `scored`, `greenfield`, `dead_site`, `parked_domain`, `social_page`, `unreachable`, matching the-modernizer's `LEAD_KINDS`. `dead_site`: the listed site doesn't load (DNS, connection, TLS or an error status). `parked_domain`: the domain resolves to a parking or for-sale page. `social_page`: the listed website is a social profile. `unreachable`: a bot check or rate limit answered, so the site may be fine. The lead's `notes` keep the detail.
- `lead_status`: `new`, `visited`, `pitched`, `follow_up`, `request_sent`, `won`, `not_interested`, `do_not_contact`. `request_sent` means the lead was converted and the project request email went out; it becomes `won` when the owner signs up and claims the request.

**`discovery_runs`**

| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| external_run_id | varchar unique | the-modernizer `runId`, e.g. `virginia-beach-va-2026-11-24`; makes re-push idempotent |
| city, state | varchar | display label; for a circle scan, the city the center falls in |
| area | json | payload `area` (`SearchArea`: city, zips, circle or boundary), so a run's searched area can be redrawn on the map |
| scan_request_id | uuid, nullable (FK added with `scan_requests`) | set when the run came from a map scan request (Map-based scans) |
| ran_at | timestamp | |
| pitch_threshold | integer | stored per run so old scores keep their meaning |
| maybe_threshold | integer | payload `maybeThreshold`; composites from pitch_threshold up to this are maybes, stored per run like pitch_threshold |
| schema_version | integer | payload `version` |
| lead_count, pitch_count, maybe_count, greenfield_count, unreachable_count | integer | |
| found_count, filtered_count, skipped_known_count | integer | coverage funnel, see Run coverage |
| truncated_queries | json | queries that hit the 60-result cap, e.g. `["restaurant 23451 VA"]` |
| cost_usd | decimal(10,2) | model spend reported by the run, nullable |
| pushed_by | uuid fk users, nullable | null in v1: one admin and no token-to-user mapping |
| created_at | timestamp | |

**`leads`**

| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| place_id | varchar unique | upsert key |
| name, vertical, phone, address, city, state | varchar | |
| email | varchar, nullable | found during inspection; can be entered by hand at conversion |
| url | text, nullable | null for greenfield |
| latitude, longitude | double precision, nullable | index on (latitude, longitude); PostGIS not needed at this scale |
| kind | lead_kind | latest run's view |
| review_count | integer | |
| rating | decimal(2,1), nullable | |
| score | decimal(5,2), nullable | latest composite |
| previous_score | decimal(5,2), nullable | composite from the prior run that saw this lead; drives a "changed since last scan" badge |
| pitch | boolean, nullable | |
| signals | json | latest breakdown (`visual`, `staticV2`, `code`, `seo`, `accessibility`, `bestPractices`, `performance`) |
| detected_features | json | `ProjectFeature[]`-compatible |
| notes | text | machine notes from the run, e.g. `no_ssl` |
| screenshot_file_id | uuid fk files, nullable | homepage screenshot from the run, R2 via `FileService` |
| site_content | json, nullable | `LeadSiteContent` from the-modernizer #20: text, contact details, brand colors, fonts, and image URLs (logo, hero candidates, photos). Images stay source URLs until conversion copies the picked ones into R2. Replaced on each re-score |
| has_logo | boolean, nullable | null when not inspected; false suggests logo and branding work |
| status | lead_status, default `new` | denormalized from latest activity for fast filters |
| first_seen_run_id, last_seen_run_id | uuid fk discovery_runs | |
| project_request_id | uuid fk project_requests, nullable | set on conversion |
| created_at, updated_at | timestamp | `$onUpdate` like other tables |

No score history table: scores from runs with different weights or thresholds aren't comparable, so history adds a table and a join for little value. `previous_score` covers "did this site change". If real trends are needed later, keep raw run payloads in R2 and replay them.

**`lead_activity`**: id, lead_id fk, status, note text, created_by fk users, created_at. Append only; the latest row sets `leads.status`.

Re-import rule: an upsert copies the current `score` into `previous_score` (only when the incoming run is a different run than `last_seen_run_id`, so re-pushing the same run is a no-op), then updates `score`, `pitch`, `signals` and the other latest fields; it never touches `status` or activity. A lead missing from a later run stays (it may have closed; mark stale in a later version).

## Ingest (handoff contract)

- the-modernizer defines `DiscoveryRunExport` (zod, `@modernizer/schema`, version 1, shape in the-modernizer's `docs/prd/lead-map.md`) and adds `pnpm push-run <dir>` that builds it from a run's CSVs and POSTs it.
- The payload carries `area: SearchArea`, a discriminated union: `{ kind: 'city', city, state }`, `{ kind: 'zips', zips }`, `{ kind: 'circle', center: { latitude, longitude }, radiusMeters }`, `{ kind: 'boundary', type: 'place' | 'zcta', geoid, name }`. v1 runs only produce `city` and `zips`, but the vendored schema accepts all four, so map-based scans need no schema v2.
- c0d3ster adds a route handler `src/app/api/discovery/runs/route.ts` (not GraphQL: bulk upload, and the CLI stays free of Apollo). It checks `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>` in a new `LeadService`, validates with a vendored copy of the zod schema, and upserts in one transaction.
- Known-leads lookup: `POST /api/discovery/known` with the same token. Body `{ placeIds: string[] }` (max 500 per call); response lists only the ids c0d3ster already has, each with `lastScoredAt`, `score` and `status`. It never returns ids the caller didn't send, so a leaked token can't dump the lead list, and it exposes nothing beyond what the token can already overwrite. The modernizer calls it after the Places search and before scoring.
- Skip rule (modernizer side): a known lead is not re-scored when its `status` is anything but `new` (you've visited, pitched or ruled it out) or it was scored within `--rescore-after` days (default 90). Skipped leads still count in the run summary as `skipped_known_count`. `--rescore` forces a full re-score.
- Offline fallback: `--skip-seen <dir...>` does the same against earlier runs' output folders when c0d3ster is unreachable or not set up yet.
- Screenshot: second step after the run push, `POST /api/discovery/runs/:id/assets` per scored lead with the screenshot, stored through `FileService` to R2 and linked on the lead. Same token. Site content travels in the run push itself. A run too big for one request (Vercel caps bodies at about 4.5MB) is pushed without `siteContent` and with `siteContentDeferred: true` (so a re-seen lead keeps the content it has), then its content follows in batches to `POST /api/discovery/runs/:id/site-content` (`{ leads: [{ placeId, siteContent }] }`, up to 100 leads and 4MB a part, same token). `siteContent` is required and strictly validated: a missing or invalid entry 400s the whole part and writes nothing. Valid entries replace `site_content` only on leads the run last saw, and the place ids it skipped come back. M1 can ship without either; M3 needs them.
- Fallback for the first trip if the page is not ready: import `candidates.csv` (pitch only) and `greenfield-leads.csv` into Google My Maps as two layers.

## Run coverage

Places Text Search returns no total count, so "how many exist" can't be known exactly. What a run can report:

- **Truncated queries:** a query that still returns a `nextPageToken` after its third page (60 results) has more results than it gave. The run lists those queries; any listed query means that vertical in that area needs a finer split (ZIP, neighborhood, narrower term). No truncated queries means the run saw everything Places would show for those searches.
- **Funnel counts per run:** found (raw results across queries), after dedupe, filtered (chains and review-count bounds), skipped as known, scored, unreachable, pitch. Printed at the end of the run, included in `DiscoveryRunExport`, stored on `discovery_runs`, and shown per run on the map page. `discovery_runs.unreachable_count` counts only `unreachable`-kind leads (blocked by a bot check); dead sites, parked domains and social pages are counted by kind from `leads`.

## Map UI (c0d3ster)

- **Route:** `src/app/(auth)/dashboard/leads/page.tsx`, plus `leads/[id]` for a full detail page. Nav item shown only for `admin`/`super_admin`; resolvers and the service call `UserService.checkPermission(user, 'admin')`.
- **Data:** GraphQL `leads(filter)` and `discoveryRuns` queries, `setLeadStatus(leadId, status, note)` and `convertLeadToProjectRequest(leadId)` mutations, through `src/apiClients/leadApiClient.ts`, then `pnpm codegen`.
- **Library:** MapLibre GL JS via `react-map-gl/maplibre`, OpenFreeMap tiles (no key; confirm usage terms before launch), MapTiler free tier as backup. Native clustering from a GeoJSON source, no per-load billing. Rejected: Google Maps JS and Mapbox (per-load billing, keys), Leaflet (weaker clustering and vector styling at thousands of points).
- **Markers** (color-blind safe, readable in sunlight):

| Lead | Shape | Color | Size |
|---|---|---|---|
| Pitch (score < threshold) | filled circle | yellow at 80 to deep red at 0 | grows as score drops |
| Greenfield | diamond | green, darker with more reviews | grows with reviews |
| Dead site, parked domain, social page | diamond | blue, darker with more reviews | grows with reviews |
| Unreachable (blocked by a bot check) | hollow ring | orange | medium |
| Above threshold | small dot | faded gray, hidden by default | small |

  A status badge (visited, won, do not contact) sits on the marker.
- **Phone:** near me (geolocation, list sorted by distance), bottom sheet on tap with name, score, top three problems in plain words, tap to call, Directions (opens Google or Apple Maps), status buttons and a note field.
- **Filters:** run, vertical, kind, score range, status, not visited yet. List view under the map sorted by priority (lowest score, then review count).

## Pipeline and where the Modernizer runs

| Step | Runs where | Cost |
|---|---|---|
| Discover (Places) | the-modernizer CLI, laptop | Places requests, see pricing caveat |
| Score (static, PSI, visual) | the-modernizer CLI, laptop, Playwright | about $0.03 per site (visual LLM) |
| Push | the-modernizer CLI to c0d3ster route | free |
| Map, status, conversion | c0d3ster on Vercel | free tiles |
| Demo for a chosen lead | the-modernizer CLI, on demand | `--local` $0; `--claude` prints its own cost; Lovable uses Lovable credits |

Why not run scans inside c0d3ster now: a city run takes one to two hours, launches Chromium and spends API money, a poor fit for Vercel functions. A later job runner (queue plus a worker running the same CLI and pushing to the same endpoint) can add a "scan this city" button without changing the contract.

## Outreach handoff

- **Scored leads:** from the detail panel, "Generate demo" shows the exact CLI command (`pnpm modernize <url> --local`, or the Lovable mode). v1 is copy and run; a later version can store the generated preview URL on the lead. The pitch is the current-site screenshot next to the modernized home page, using the per-vertical framing in `docs/market-discovery.md` (trades: more leads from Google; professional services: credibility and trust).
- **Greenfield leads:** no demo possible; show similar past work. Framing: your competitors are findable online and you are not.
- **Conversion:** only after you've talked to the business and it's interested. "Convert" creates a `project_requests` row pre-filled from the lead: `projectName` from the business, a description from the site's headline and about text, `features` from `detected_features`, and the score summary plus hours, contact details, socials, colors and fonts in `additionalInfo`. You pick which of the site's images to keep (the logo and first hero candidate are preselected); c0d3ster downloads those into R2 as `files` rows with the request's `project_request_id` and a `placement` (`logo`, `hero` or `gallery`), so storage grows with conversions rather than with every scanned lead. Downloads only accept URLs from the lead's `site_content` and block private addresses; a failed download doesn't block the conversion. Before approval, those files are visible to admins and to the request's owner once claimed; approval sets their `project_id` so they become project files. It then links `leads.project_request_id`. The request is created with no owner (`user_id` null, from C0D-24) and moves to the owner's account when they claim it; it can't be approved before then.
- **Project request email:** sending emails the lead's address, or one you type in the sheet when none was found, and that address becomes the request's `contact_email`. It uses the claim email and claim flow from C0D-24: the link goes to `/dashboard/claim/<token>`, which sends the visitor through Clerk sign-in or sign-up. Claiming requires a verified email matching `contact_email`; a client who signs up with that email without clicking the link is claimed automatically. The token has no expiry and resending reuses it, so every email sent keeps working. Sending sets the lead to `request_sent`; claiming, by either path, sets `won`. No email address means nothing to send.
- **Compliance:** cold-calling business numbers is allowed in general, but texting or autodialed calls to mobile numbers need consent under the TCPA, and Virginia has its own telephone solicitation law. Not verified for this use; get a quick legal check before any calling or texting campaign. `do_not_contact` is a hard status that hides call buttons. In-person visits carry no such constraint.

## Milestones

**M0: Trip fallback (now).** Run Virginia Beach with coordinates (#39 merged), import into Google My Maps. No code in c0d3ster.

**M1: Handoff contract.** the-modernizer: ZIP split, run coverage, `DiscoveryRunExport`, `push-run`, skip known leads. c0d3ster: tables, `LeadService`, ingest route, known-leads lookup. Answers C0D-8.

**M2: Map MVP.** Admin `dashboard/leads` page, markers, filters, detail sheet, near me, status and notes.

**M3: Conversion and pitch.** Site content and screenshot on the lead; convert to project request with picked images copied to R2; project request email and `request_sent`; demo command and stored preview link.

**M4: Later.** Scans from the website (see Map-based scans), then a worker, re-scan cadence, stale leads, more markets.

## Map-based scans (M4)

Pick an area on the leads map and scan it, instead of typing a city or ZIPs into the CLI. c0d3ster owns the picker, the queue and the eventual worker; the-modernizer does the searching (its PRD's "Next phase: map-based scans", tentative N1-N5).

- **Area picker:** on `dashboard/leads`, draw a circle (center plus radius) first, since that matches prospecting around where you're staying. Later, pick a city or ZIP outline (Census `place` and `zcta` boundaries). No counties: Virginia's independent cities (Virginia Beach, Norfolk and about 36 more) belong to no county. Choose verticals; show the cost estimate before queuing.
- **Why the modernizer tiles:** Places Text Search only takes a hard restriction as a rectangle, and city or ZIP names in the query leak past their edges and cap at 60. The modernizer tiles the area's bounding box, splits truncated tiles, and drops leads outside the shape, so any shape gets full coverage.
- **`scan_requests` table:** id, area (json `SearchArea`), verticals (json), status (`queued`, `running`, `done`, `failed`), estimated_cost_usd, error text, requested_by fk users, run_id fk `discovery_runs` nullable, created_at, updated_at.
- **Routes (same `DISCOVERY_INGEST_TOKEN`):** `GET /api/discovery/scan-requests?status=queued` lists work; `PATCH /api/discovery/scan-requests/:id` sets status and error. The pushed run carries the request id and links `run_id`.
- **Runner:** first the laptop CLI pulls queued requests (`pnpm pull-scans`, modernizer N3). Later a worker (queue plus a box running the same command) picks them up with no contract change; a scan takes one to two hours and launches Chromium, so not a Vercel function.
- **Map:** pending and finished scans show as their area outline, with status and a link to the run.

## Linear mapping

| Issue | Status | How it relates |
|---|---|---|
| Lead Map project (P-C0D-2) | Created 2026-12-01 | C0D-9 to C0D-21, mapped per unit under Proposed issues. Stacks: `lead-ingest` (C0D-9 to C0D-12), `lead-map` (C0D-13 to C0D-15), `lead-conversion` (C0D-16, C0D-17, C0D-21), `map-scans` (C0D-18). C0D-19 and C0D-20 wait on the-modernizer N4 and N5. C0D-22 (files table) was folded into C0D-9. Cross-stack order is not enforced by Linear: `lead-conversion` starts only after `lead-ingest` and `lead-map` have merged (C0D-16 needs C0D-13 and C0D-15, C0D-17 needs C0D-10). |
| C0D-8 Design the Modernizer greenfield-leads handoff | Done 2026-12-01 | Closed as answered by this PRD: transport (push to route), ingestion (zod validation), dedupe (`place_id`), data model and ownership are decided here. Compliance stays open as question 7. |
| C0D-5 Research client acquisition channels | Backlog, High | Related. Keep the channel survey; link this PRD for the Modernizer lead source instead of re-researching it. |
| C0D-7 Stripe refunds and disputes | Backlog | Unrelated. |
| C0D-6 Hero video | Backlog | Unrelated. |
| c0d3ster PR #113 project features | Merged 2026-11-24 | Needed for `detected_features` to map cleanly on conversion (M3). |
| the-modernizer PRs #35, #39, #40 | Open | #35 composite score and #39 coordinates are hard prerequisites for M0/M1; #40 is the research input. |

## Proposed issues

c0d3ster (team C0D, Linear ids in brackets):

1. **Generalize `project_files` into `files`, and add lead and discovery run tables.** [C0D-9] Acceptance: `project_files` becomes `files` per Data model, with a test that a non-admin can't resolve a file with no project; `src/models/leads.ts` defines `discovery_runs`, `leads`, `lead_activity` and the two enums as above (including `email`, the screenshot column and `request_sent`; C0D-16 later replaces the logo and hero columns with `site_content`); marked NEEDS HUMAN for migration.
2. **Add `LeadService` with idempotent run ingest.** [C0D-10] Acceptance: pushing the same payload twice leaves one run and unchanged lead counts; a second run moves the old score to `previous_score`, updates `score` and `signals`, and keeps statuses; unit tests cover both.
3. **Add `/api/discovery/runs` ingest route with token auth.** [C0D-11] Acceptance: rejects a missing or wrong `DISCOVERY_INGEST_TOKEN` with 401 and an invalid payload with 400; valid payload calls `LeadService`.
3a. **Add `/api/discovery/known` lookup route.** [C0D-12] Acceptance: same token auth; returns `lastScoredAt`, `score`, `status` only for sent `placeIds` that exist; over 500 ids is a 400; unit tests cover unknown ids, a mixed batch and a bad token.
4. **Add lead GraphQL schema, resolvers and `leadApiClient`.** [C0D-13] Acceptance: admin-only `leads(filter)`, `discoveryRuns`, `setLeadStatus`; non-admin gets a permission error; codegen committed.
5. **Build admin lead map page.** [C0D-14] Acceptance: `dashboard/leads` renders MapLibre with clustered markers per the marker table, filters, and admin-only nav; works at phone width.
6. **Lead detail sheet with near me, call, directions and status.** [C0D-15] Acceptance: tapping a marker shows score, top problems, tel link, maps link, status buttons; status change persists and updates the badge.
8. **Ingest lead site content and store the screenshot.** [C0D-17] Acceptance: the run push's optional `siteContent` and `hasLogo` are stored on the lead and replaced on re-score; token-authed `POST /api/discovery/runs/:id/assets` stores the screenshot through `FileService` and links it on the lead; the detail sheet shows the screenshot, logo, headline, about, socials, hours and colors, and flags `has_logo = false` as a branding opportunity. Unit tests cover ingest with and without site content, a bad token and a re-upload. Depends on 7 (its migration adds `site_content`).
7. **Convert a lead to a project request.** [C0D-16] Acceptance: creates an unowned `project_requests` row from the lead and its site content, copies the images you pick into R2 as request files, links it on the lead, and refuses a second conversion. Owns the migration: `leads.site_content`, dropping the unused `leads.logo_file_id` and `hero_file_id`, `files.project_request_id` and the `logo` placement, NEEDS HUMAN. Runs before 8 (Linear dispatches a stack in creation order); a lead converted before 8 ingests its content gets a request with no images. Approval moves the request's files to the project (see Conversion). Starts only after `lead-ingest` and `lead-map` have merged (needs C0D-13 and C0D-15).
7a. **Send the project request email and track `request_sent`.** [C0D-21] Acceptance: sending requires an email (the lead's, or one typed in the sheet), which becomes the request's `contact_email`; sends the claim email from C0D-24; sets the lead to `request_sent`. Claiming (by the link or by auto-claim on sign-up, both from C0D-24) sets the lead to `won`. The claim columns, claim page and resend already exist from C0D-24: claiming requires a verified email matching `contact_email`, and the link is reusable with no expiry. Unit tests cover no email, a send failure (lead status unchanged) and the lead moving to `won` on both claim paths. Depends on 7.

Tentative, M4 (map-based scans):

12. **Add `scan_requests` table and scan request routes.** [C0D-18] Acceptance: table per Map-based scans, plus the `discovery_runs.scan_request_id` FK to `scan_requests` that C0D-9 deferred, NEEDS HUMAN for migration; token-authed list (queued) and status update routes; a pushed run with a request id links `run_id` and marks the request done; unit tests cover a bad token and the link. Depends on 3.
13. **Circle area picker and scan queue on the leads map.** [C0D-19] Acceptance: admin draws a circle, picks verticals, sees the estimate and queues a request; pending and finished scans render as outlines with status. Depends on 5, 12, and the-modernizer N4 (estimate).
14. **Boundary picker (Census city and ZIP outlines).** [C0D-20] Acceptance: admin picks a city or ZIP area by name and queues it as `area: { kind: 'boundary' }`. Depends on 13 and the-modernizer N5.

the-modernizer (local TASKS.md):

9. **Split Places queries by ZIP or neighborhood for large cities.** Acceptance: a city config with ZIPs runs one query per vertical per ZIP, dedupes by `place_id`, and stops paging when a page is empty.
9a. **Report run coverage.** Acceptance: each query records whether it hit the 60-result cap; the run prints the funnel counts and truncated queries and writes them to a `run-summary.json`; tests with mocked Places pages.
9b. **Skip known leads before scoring.** Acceptance: `--skip-seen <dir...>` drops `place_id`s found in earlier runs' output; with `C0D3STER_URL` and the token set, known leads come from `/api/discovery/known` instead, applying the skip rule (`--rescore-after`, `--rescore`); skipped count reported; tests with mocked fetch and fixture dirs.
10. **Add `DiscoveryRunExport` schema and `push-run` command.** Acceptance: zod schema v1 in `@modernizer/schema`; `pnpm push-run <dir>` builds it from a run's CSVs and POSTs to a configured URL with the token; `--dry-run` writes `leads.json`.
10a. **Capture contact email during inspection.** Acceptance: inspection records the first business email from `mailto:` links, visible text on the homepage, or one linked contact page; `DiscoveryRunExport` carries `email` per lead; tests with fixture pages cover a `mailto:` link, a plain-text address and none. Not yet in the-modernizer's PRD.
10b. **Capture site content per lead** (the-modernizer #20). Acceptance: inspection builds `LeadSiteContent` from the homepage plus an about and a contact page with the extractor's deterministic parts, adds `siteContent` and `hasLogo` to the export, and `push-run` uploads only the screenshot (scored leads, the inspection's desktop JPEG as is; the route takes WebP, PNG or JPEG up to 2MB); image URLs are not downloaded. Tests with fixture pages cover a header logo, an `og:image` hero fallback, no logo, socials and the 32KB cap.
11. **Verify current Places API (New) pricing and update `docs/market-discovery.md`.** Acceptance: doc states the current Enterprise-tier Text Search price and free cap with a source link, and an estimated cost for a ZIP-split Virginia Beach run.

## Open questions

1. ~~Does the business owner get a c0d3ster account at conversion?~~ Decided 2026-12-01: convert only after talking to the business; the request is pre-filled from the lead and stays under the admin until the owner claims it from the project request email.
2. ~~Store screenshots in R2, or link to local files only?~~ Decided 2026-12-01: R2, uploaded by the-modernizer. Revised 2026-12-13: only the screenshot is uploaded at scan time; logo, hero and other images are kept as source URLs in `site_content` and copied into R2 at conversion.
3. Is the visual "why this looks dated" note shown to the business in a pitch, or kept internal?
4. Who else gets access: only you, or developers doing outreach?
5. Re-scan cadence: on demand per city, or periodic?
6. Which Virginia markets after Virginia Beach, and in what order?
7. Legal check on calling and texting rules before any phone campaign.
8. ~~Close C0D-8 as answered by this PRD, or narrow it to compliance?~~ Closed 2026-12-01; compliance stays here as question 7.
9. ~~Where does the claim link land for an owner who already has a c0d3ster account under a different email?~~ Decided 2026-12-01: whoever signs in with the link claims it, whatever their email. The token is single-use.
