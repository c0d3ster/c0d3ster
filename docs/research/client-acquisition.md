# Research: Client acquisition channels

Linear: C0D-5. Written 2026-12-17. Research only: nothing here changes code, defaults or dependencies.

## Summary

The Modernizer's market-discovery pipeline is c0d3ster's primary lead source, and most of the handoff the issue asked about has since been built. Modernizer's `discover-candidates.ts` and `push-run.ts` exist, and c0d3ster already has the ingest routes, `LeadService`, the admin lead map and lead-to-project-request conversion (`docs/prd/lead-map.md`). Paid and marketplace channels (Craigslist, Fiverr, Upwork, Contra, pay-per-lead sites, Meta and Google ads) are a supplement. Run the cheap ones as small, measured experiments and hold off on paid search until the Modernizer pipeline's conversion rate is known.

## Findings

### 1. Primary source: the Modernizer market-discovery pipeline

**Correction to the issue text.** The issue says `scripts/discover-candidates.ts` doesn't exist yet and nothing in c0d3ster consumes its output. Both claims are out of date as of 2026-12-17:

- `c0d3ster/the-modernizer` now has `scripts/discover-candidates.ts`, `scripts/push-run.ts`, `scripts/score-sites.ts` and their tests (last changed 2026-12-14).
- c0d3ster has `src/app/api/discovery/runs` (plus `runs/[id]` asset and site-content routes), `src/app/api/discovery/known`, `src/services/LeadService.ts`, `src/models/leads.ts`, `src/graphql/schema/lead.ts`, `src/apiClients/leadApiClient.ts` and the admin page `src/app/(auth)/dashboard/leads`.

**What the pipeline does** (survey level, per the-modernizer `docs/market-discovery.md`):

1. **Discover.** Google Places API (New) Text Search, one query per vertical per city or ZIP, up to 60 results per query, deduped by `place_id`.
2. **Route by website.** No website goes to `greenfield-leads.csv`. Among businesses with a site, chains and listings under 5 reviews are dropped. A site that can't be scored (dead, parked, a social page, a bot check) goes to `unreachable.csv`. The rest are scored.
3. **Score.** A composite from 0 to 100 (visual design 50%, static HTML, Lighthouse build quality, SEO, accessibility and best practices 10% each). Lower is a better prospect; under 81 is a pitch, 81 to 86 a maybe.
4. **Output.** `candidates.csv` (scored, ranked), `greenfield-leads.csv`, `unreachable.csv`, then `pnpm push-run <dir>` POSTs the run to c0d3ster.

Target verticals in that doc: restaurants, trades (plumber, HVAC, electrician), dental and chiropractic, auto body, small law firms, funeral homes, fitness studios, vets, and landscaping. First market per the PRD: Virginia Beach, then Hampton Roads and Winchester.

**`greenfield-leads.csv` schema** (businesses with no website, so no score):

| Column | Type | Notes |
|---|---|---|
| `business_name` | string | From Places |
| `phone` | string | |
| `address`, `city`, `state` | string | |
| `vertical` | string | Business type of the query that found it |
| `review_count` | number | Proxy for how active the business is |
| `rating` | number | Google rating |
| `place_id` | string | Google Place ID, the dedupe key |
| `latitude`, `longitude` | number | Added after the issue was written, for the map pin |

The issue lists the first nine columns; the current doc appends `latitude` and `longitude`. Modernizer only ever appends columns, so older files still parse.

**Cost.** Text Search with website, phone and rating fields bills at the Enterprise tier: $0.035 a request with the first 1,000 a month free, per the-modernizer doc (checked there on 2026-12-01). A ZIP-split Virginia Beach run is about 160 to 320 requests, so one run a month fits in the free cap. Visual scoring adds about $0.03 per scored site. Greenfield leads cost nothing past discovery, since there's no site to score.

### 2. c0d3ster's side: ingestion and turning leads into work

The issue framed this as "ingest `greenfield-leads.csv`". The design that shipped is different and better: the Modernizer pushes a validated JSON run (`DiscoveryRunExport`, built from all three CSVs) rather than c0d3ster parsing a CSV. The detailed design originally assigned to C0D-8 lives in [`docs/prd/lead-map.md`](../prd/lead-map.md); C0D-8 was closed as answered by it. Summary of what c0d3ster owns:

- **Ingest.** `POST /api/discovery/runs` with a bearer token (`DISCOVERY_INGEST_TOKEN`), zod validation against a vendored schema, upsert on `place_id` in one transaction. Re-pushing a run is a no-op; a new run moves the old score to `previous_score` and never touches a lead's status or activity.
- **Known-leads lookup.** `POST /api/discovery/known` lets the Modernizer skip re-scoring leads already worked or recently scored.
- **Working leads.** The admin map at `dashboard/leads` (markers by kind and score, filters, near me, tap to call, directions) and a status trail: `new`, `visited`, `pitched`, `follow_up`, `request_sent`, `won`, `not_interested`, `do_not_contact`, `invalid`.
- **Conversion.** `convertLeadToProjectRequest` creates an unowned project request pre-filled from the lead; `sendProjectRequestEmail` sends the claim email, and claiming moves the lead to `won`. From there the normal project request flow and provisioning (`GitHubService`, `VercelService`, `NeonService`) take over.

**Greenfield leads in particular.** They arrive with lead kind `greenfield` and show as green diamonds on the map. Two things differ from scored leads:

- No before/after demo is possible. The pitch is examples of similar sites already built and "your competitors are findable online and you're not".
- There's no site to pull an email from, so `email` is empty until you get one in person or by phone. The request email can't go out without it. In practice greenfield leads are worked by visit or phone, then converted.

**Compliance.** The PRD flags that calling business numbers is generally allowed but texting or autodialed calls to mobile numbers need consent under the TCPA, and Virginia has its own telephone solicitation law. That is still an open question (PRD question 7); get a legal check before any calling or texting campaign. In-person visits have no such constraint, which is one reason the map is built for walking a city.

### 3. Supplementary channels

All prices below are from the sources listed and change often; confirm on the platform before spending.

| Channel | How it works | Cost | Fit for c0d3ster |
|---|---|---|---|
| Craigslist (Services) | Post an ad; buyers contact you | $5 per post in the US, set by area, no subscription | Cheap local test. Low trust and spam-heavy audience, but the same small-business owners the Modernizer targets do browse it. |
| Fiverr | Buyers find and order your gig | Seller pays 20% of every order including tips; buyer pays about a 5.5% service fee plus a small-order fee (amounts reported inconsistently) | Pushes toward fixed, low-price packages. Poor fit for custom builds, fine for a tightly scoped "starter site" gig as a funnel. |
| Upwork | Bid on posted jobs | Freelancer fee 0% to 15% shown per contract; Connects spent per proposal, $0.15 each past 10 free a month; Freelancer Plus subscription (price reported as $14.99 to $19.99 a month) | Larger, more serious buyers than Fiverr, but heavy bidding competition. Costs a few dollars a proposal plus the fee. |
| Contra | Portfolio plus invoicing; clients pay through it | No commission. Free plan charges the client a per-payment fee (reported $15 to $29); Contra Pro is $29 a month or $199 a year and waives it | Good as a portfolio and invoicing layer with no cut. Inbound volume is low for local small businesses. |
| Bark | Buyers post a request; pros buy credits to respond | Credit price varies by country (about $1.85 to $2.35 reported); a web design lead is usually 5 to 20 credits. Credits now expire faster for some regions | Pay-per-lead with no win guarantee. Mixed reviews on lead quality. Test with one small credit pack at most. |
| Thumbtack | Pay per lead, with a max lead price setting | Varies by job type; third-party range $10 to $80+ per lead. No published web design figure found | Same risk profile as Bark. Unverified for web design. |
| Meta (Facebook/Instagram) ads | Targeted ads, lead forms | All-industry average cost per lead $27.66 in WordStream's 2025 report (from $3.16 for restaurants to $76.71 for dentists); no business-services figure found | Can target local business owners by interest and location, but they aren't searching for a site when they see the ad. Better for retargeting visitors to the c0d3ster site than for cold leads. |
| Google Search ads | Bid on keywords like "web design near me" | Average CPC $5.42 across all industries in WordStream's 2026 report; no web-design-specific figure found (Keyword Planner gives live estimates) | Catches high-intent buyers, but competes with national agencies and site builders. Easy to spend $50 to $100 a day with nothing to show. |
| Google Local Services Ads | Pay per lead, Google-verified badge | Pay per lead, varies by category | No evidence web design is an eligible category; listed categories are in-person trades and professional services. Not a channel for c0d3ster itself, though it may be a talking point for trade clients. |

**What the paid channels have in common.** Every one of them costs money per contact before you know whether the contact converts. The Modernizer pipeline is the opposite: the cost per lead is cents, every lead is pre-qualified (an active business with a dated site or none), and the score gives a concrete pitch. The paid channels compete for buyers who already decided they want a website, which is a different and smaller pool than businesses that need one but haven't looked.

## Recommendation

This is a recommendation, not a decision.

1. **Treat the Modernizer pipeline as the main channel.** It's built end to end. The next step is operational, not engineering: run Virginia Beach, work the map in person, and record outcomes with lead statuses so conversion can be measured.
2. **Don't add a separate CSV ingestion task.** The issue suggested flagging "CSV ingestion tooling" as a future Agent-Ready task. It's no longer needed: the push route, known-leads lookup and conversion already exist, and they cover greenfield leads along with scored ones. Any remaining work belongs in the Lead Map project (P-C0D-2), not a new task.
3. **Two candidate tasks worth considering instead:**
   - **Conversion funnel report.** A small admin view or query counting leads per status per run and per kind (scored vs greenfield), so you can compare greenfield conversion with scored-lead conversion and with any paid channel. Status history already exists in `lead_activity`; this is reporting only.
   - **Lead source field on project requests.** Record where each request came from (`lead_map`, `craigslist`, `upwork`, `contra`, `ads`, `referral`, `organic`) so supplementary channels can be judged by won projects, not clicks. Needs a schema change, so it would be a NEEDS HUMAN migration task.
4. **Supplementary channels, cheapest first, each with a fixed budget and stop rule:**
   - Craigslist: a few $5 Services posts in the target cities with links to the portfolio. Stop if nothing converts after a month.
   - Contra: set up a free profile as portfolio and invoicing. No spend.
   - Upwork: use only the 10 free Connects a month on fixed-price small-business site jobs.
   - Fiverr, Bark, Thumbtack: skip for now. Fiverr's 20% cut and price pressure fight custom pricing, and pay-per-lead quality reports are mixed.
   - Meta and Google ads: wait until the lead map has a measured conversion rate and a project price, so there's a target cost per acquisition to compare against. Meta retargeting of site visitors is the cheapest first test when it's time.
5. **Settle compliance before phone outreach at scale.** PRD question 7 (TCPA and Virginia's telephone solicitation law) should be answered before any calling campaign. In-person visits and the request email after a conversation are fine in the meantime.

## Open Questions

1. What's a typical c0d3ster project price for a greenfield small-business site? Without it there's no target cost per acquisition to judge ads or pay-per-lead against.
2. Do greenfield leads convert better or worse than scored leads? Unknown until a city is worked; the funnel report above would answer it.
3. Legal check on calling and texting business numbers (PRD question 7). Not verified here.
4. Is a fixed-price "starter site" package worth offering on Fiverr or Upwork as a funnel, or does it undercut the custom pitch?
5. Current Upwork Freelancer Plus price and Fiverr small-order fee: sources disagree; check the platforms directly.
6. Is web design eligible for Google Local Services Ads or its Performance Max pay-per-lead replacement? No source confirmed it either way.

## Sources

Repo and tracker sources:

- the-modernizer `docs/market-discovery.md` (pipeline, scoring, CSV contracts, Places pricing), read via `gh api` on 2026-12-17: <https://github.com/c0d3ster/the-modernizer/blob/main/docs/market-discovery.md>
- the-modernizer `scripts/push-run.ts` and `scripts/discover-candidates.ts`: <https://github.com/c0d3ster/the-modernizer/tree/main/scripts>
- c0d3ster [`docs/prd/lead-map.md`](../prd/lead-map.md) (handoff design, data model, conversion, compliance)
- Linear C0D-8, closed as answered by the PRD: <https://linear.app/c0d3ster/issue/C0D-8>

Web sources (checked 2026-12-17):

- Craigslist posting fees: <https://www.craigslist.org/about/help/faqs/fees>
- Fiverr fees (third-party summaries; Fiverr's own fee page is the authority): <https://vaultleap.com/blog/fiverr-fees-explained-2026>, <https://hireinsouth.com/post/fiverr-pricing>
- Upwork fees and Connects: <https://www.upwork.com/resources/is-upwork-free>, <https://www.upwork.com/resources/freelancer-plus-guide>
- Contra pricing: <https://contra.com/commission-free>, <https://www.moneycrashers.com/contra-review/>
- Bark credits: <https://help.bark.com/hc/en-us/articles/13346288068892>, <https://help.bark.com/hc/en-ca/articles/18043745477788-Understanding-lead-pricing>
- Thumbtack lead pricing (no web design figure): <https://www.housecallpro.com/resources/what-is-thumbtack-how-it-works/>, <https://community.thumbtack.com/discussion/2397/how-leads-are-priced>
- Meta ads cost per lead: <https://www.wordstream.com/blog/2025-facebook-ads-benchmarks>
- Google Ads CPC: <https://www.wordstream.com/blog/2026-google-ads-benchmarks>
- Google Local Services Ads eligibility: <https://support.google.com/localservices/answer/6224841>, <https://blog.google/outreach-initiatives/small-business/local-services-ads-expands/>

Web search was available. Category-specific figures for web design (Google CPC, Meta CPL for business services, Thumbtack lead price, LSA eligibility) were not found and are marked as such above.
