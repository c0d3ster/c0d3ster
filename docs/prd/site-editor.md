# PRD: Site Editor

Status: active, 2026-12-31. Owner: c0d3ster admin.
Related: nextjs-graphql-template [`docs/prd/site-editor.md`](https://github.com/c0d3ster/nextjs-graphql-template/blob/main/docs/prd/site-editor.md)
Inputs: `src/libs/sitePlans.ts` (plans and prices), `docs/prd/lead-map.md` (R2 files, image copy guardrails), c0d3ster#161 (the public media bucket and site photo import), the Rogue Construction preview (`c0d3ster/rogue-preview`, a static export whose 157 photos still load from the client's old Wix account).

## Summary

An "Edit site" mode on a client's project in c0d3ster. The client's live site loads inside c0d3ster, they click text or a photo, change it, and see the result at once. Publish turns the changes into a pull request on the client's repo, and it goes live when the build passes. The client repo keeps its current format: no CMS, no content database, the code stays the source of truth.

## Problem

The Maintained and Managed plans sell small edits (hours, wording, prices, photo swaps), and today every one of them is an email to the admin, a hand edit and a deploy. Clients wait, and the admin's time per plan dollar gets worse with every site. Generated sites carry a lot of photos (Rogue has 157), all hardcoded in page files and, on Rogue, still hosted by the old provider.

## Goals

1. A client on Maintained or Managed changes text and swaps, adds or removes photos on their own site without the admin.
2. They see each change immediately, before anything is committed.
3. Publishing needs no admin step and can't break the live site: a failed build never merges.
4. A Managed client can ask for bigger changes in plain words (new sections, new pages) and approve the real result before it goes live.
5. Client repos provisioned from the template need no per-site content refactor.
6. Every change is a commit on the client repo, so history and rollback come from git.
7. Client photos live in c0d3ster's storage, not in the repo and not on a previous host.

## Non-goals

- A general CMS, page builder or drag-and-drop layout. Editing is limited to what the page already shows, plus AI requests on Managed.
- Rich text. Text edits are plain text.
- An image cropping tool. The site's own CSS decides how a photo is cropped.
- Sites that aren't a repo from `nextjs-graphql-template` deployed on Vercel. A static export (the current Rogue preview) is not editable until it has its own provisioned repo.
- Editing by anyone other than the project's client and admins.
- Scheduled or seasonal changes that publish themselves.

## Users

- **Client**, usually on a phone, with a live site and a monthly plan.
- **Admin**, who can use every feature on any project, sees failed and flagged changes, and sets a site up for editing.

## Plans

Decided 2026-12-31. Prices and names come from `src/libs/sitePlans.ts`; access is resolved from the project's live subscription (`findLiveSubscription`) and enforced in the service, not only hidden in the UI.

| Capability | Hosted $20 | Maintained $35 | Managed $50 |
|---|---|---|---|
| Open the editor and look around | yes | yes | yes |
| Edit text | no | yes | yes |
| Replace a photo | no | yes | yes |
| Add or remove photos in a gallery | no | yes | yes |
| AI request (new content, sections, pages) | no | no | yes, monthly quota |
| Request a quoted change | yes | yes | yes |

A project with no live subscription gets nothing; admins get everything. Hosted is look-only: content changes stay quoted on that plan, and the editor shows what the higher plans add.

## How editing works

1. **Open.** "Edit site" on the project page opens `dashboard/projects/[slug]/edit`: the live site (`projects.liveUrl`) in an iframe with a side panel. On a phone the panel is a bottom sheet.
2. **Index.** c0d3ster reads the repo's default branch through the GitHub API and builds a manifest of candidate slots: JSX text, string literals in page data, image URLs, and arrays of image items. It re-indexes only when the stored commit differs from the branch head, so there is no webhook.
3. **Bridge.** The client site includes one script served by c0d3ster (`/site-bridge.js`). It does nothing unless the page is framed by c0d3ster and receives a handshake from a c0d3ster origin. In edit mode it reports the text and images actually rendered on the page, highlights the ones that match a slot, and reports clicks.
4. **Match.** A candidate becomes editable only when the bridge sees its value rendered on the page. That keeps class names, config strings and anything not visible out of the editor without rules about which strings are content. The same text in several places offers "change all" or a pick by surrounding text.
5. **Preview.** An edit is sent back to the bridge, which swaps the text or image in the live DOM. Nothing is committed. Pending changes are saved as a draft and re-applied when the page reloads or the client moves to another page.
6. **Publish.** One button turns the draft into one commit on a branch and a pull request. c0d3ster polls the commit's checks while the client waits, merges when they pass, and reports "live" once the production deploy finishes. A failed check or a conflict marks the edit failed, tells the client nothing changed, and notifies the admin.
7. **Undo.** History lists published edits. Reverting one creates a new edit with before and after swapped.

Edits are applied to source by offset, never by a model: the service fetches the file at the manifest's commit, checks the slot still holds the expected value, replaces it with the new value escaped for its context (JSX text, quoted string, template literal), and refuses on a mismatch.

## Photos

Decided 2026-12-31: Cloudflare R2 on a public subdomain, using the public media bucket from c0d3ster#161 (`R2_MEDIA_BUCKET_NAME`, `R2_MEDIA_URL`, `media.c0d3ster.com`), where keys under `sites/` get permanent public links. Editor uploads go through `FileService` to `sites/<projectId>/...` as `files` rows with the existing placements, capped at 10MB and limited to JPEG, PNG and WebP. The site references the public URL, so replacing a photo is a one-string change and repos don't grow. Resizing stays with `next/image` on the client site, which needs the media host in its `remotePatterns` (template repo).

Gallery add and remove work on list slots: an array literal whose items each hold an image URL. Adding clones the last item's shape with the new URL and alt text; removing deletes the item. A gallery written any other way is not a list slot and stays a quoted change or an AI request.

**Photos on a previous host.** Moving a site's existing photos into R2 is part of the general site migration (first used for Rogue), which is built outside this PRD and covers every site that comes in. The editor assumes a site's photos are already in c0d3ster's storage or the repo.

## AI requests (Managed)

Decided 2026-12-31: the AI prompt is the Managed feature, and it can add content, sections and pages, so it changes code rather than slots.

- The client types a request. c0d3ster records it and dispatches a `site-change` workflow on the client repo (the same pattern as `bootstrapRepo`), which runs Claude Code with the request and the repo's rules and opens a pull request. Before dispatching, c0d3ster sets two repo secrets the way `bootstrapRepo` sets `BOOTSTRAP_TOKEN`: a one-hour GitHub App token limited to that repo (Contents and Pull requests write, no Workflows) and the model key. A pull request opened with the workflow's own `GITHUB_TOKEN` would not start CI, which is why the push uses the App token.
- There is no instant preview for a code change. The editor shows progress, then loads the Vercel preview deployment in the iframe. The client chooses "Make it live", "Try again" with a follow-up note, or "Discard".
- c0d3ster checks the diff before offering it. Changes limited to pages, components, styles and public assets go to the client. Anything touching workflows, dependencies, config, env, API routes, auth or data models is held for the admin and never offered to the client.
- The client's text is untrusted input to an agent. The workflow gets only that repo's token and the model key, a turn limit and a timeout, and nothing merges without the diff check and the client's approval.
- Quota: 10 requests per project per month, counted on dispatch (decided 2026-12-31).

## Data model (c0d3ster, Drizzle)

Schema described only; follow CLAUDE.md's migration steps. New file `src/models/siteEditor.ts`, enums derived from type-graphql enums in `src/graphql/schema/siteEditor.ts`.

**`site_manifests`**: id, project_id (unique fk, cascade), commit_sha, slots (json), setup (json: bridge installed, image host allowed, AI workflow present), indexed_at, timestamps. A slot is `{ id, kind: text | image | list, file, start, end, value, context }`.

**`site_edits`**: id, project_id fk, created_by fk users, source (`manual`, `ai`, `revert`), status (`draft`, `publishing`, `awaiting_approval`, `published`, `failed`, `held`, `discarded`), changes (json: slot id, kind, before, after), prompt (text, AI only), base_sha, branch, pr_number, preview_url, error, published_at, timestamps. One open draft per project.

**`files`** and **env**: no change. Site photos use the media bucket, `sites/` keys and env vars added by c0d3ster#161.

## Template repo's part

Work in `nextjs-graphql-template`, needed before the editor works on a real site. Its own PRD holds the units; the contract is repeated here so it is in one place.

- **T1 (template M1.1):** root layout loads `<c0d3ster>/site-bridge.js`, only when the page is framed; a `frame-ancestors` header allows c0d3ster; `next.config.ts` `remotePatterns` includes the media host (`media.c0d3ster.com`).
- **T2 (template M2.1, M2.2):** `.github/workflows/site-change.yml` (workflow_dispatch with `request`, `edit_id` and an optional `branch` for a retry) running `anthropics/claude-code-action`, plus rules for what a site change may touch. The run is named `Site change <edit_id>` and the branch `chore/site-change-<edit_id>`, so c0d3ster can find both. It reads the secrets `SITE_CHANGE_TOKEN` and `ANTHROPIC_API_KEY`.
- Sites provisioned before T1 and T2 get them in a one-time PR each. The manifest's `setup` field tells the editor what a site is missing.

## Rollout

Build and test against a fixture page inside c0d3ster first. Rogue is the first real site. The general site migration, built outside this PRD, gives it a provisioned repo and moves its photos into the public media bucket (c0d3ster#161). Once that and T1 are in, the client gets the editor.

## Milestones

Stacks: `site-editor-core: M1.1 -> M1.2 -> M1.3 -> M1.4 -> M1.5`, `site-editor-ui: M2.1 -> M2.2 -> M2.3 -> M2.4 -> M2.5`, `site-editor-lists: M3.1 -> M3.2`, `site-editor-ai: M4.1 -> M4.2`

### M1: Core

Status: todo
Index a client repo, apply edits to source, publish them as a merged pull request, behind plan checks. No UI.
Acceptance: an admin-only mutation publishes a text change to a test repo and it merges after the checks pass.
Depends on: none
Open decision: none

### M2: Editor

Status: todo
The Edit site page: framed site, click to edit text, replace photos, instant preview, publish and history.
Acceptance: a Maintained client changes a heading and a photo on a fixture site, sees both at once, publishes, and sees them live.
Depends on: M1
Open decision: none

### M3: Galleries

Status: todo
Add and remove photos in list slots.
Acceptance: a Maintained client adds two photos to a gallery and removes one, in one publish.
Depends on: M2
Open decision: none

### M4: AI requests

Status: todo
Managed clients request bigger changes, review the real preview and approve.
Acceptance: a Managed client asks for a new section, sees it on the preview deployment, approves, and it goes live; a request that touches config is held for the admin.
Depends on: M2
Open decision: none

## Proposed issues

- **M1.1 Site editor tables and plan access.** Acceptance: `site_manifests`, `site_edits` and their enums exist per Data model; `src/libs/siteEditorAccess.ts` maps a plan (or none, or admin) to capabilities per the Plans table, with a unit test per row; NEEDS HUMAN for the migration. Depends on: none. Open decision: none.
- **M1.2 Source indexer.** Acceptance: a pure function takes a file path and content and returns text and image slots with offsets and context, for JSX text, string literals in array and object data, and `src` and `alt` values; covers `.tsx` under `src/app` and `src/components`, skipping tests, `api` and `(auth)`; caps files and slots; also reports the three `setup` flags from the root layout, `next.config.ts` and the workflows folder; tests run on fixture pages copied from the template and from a generated site. Depends on: M1.1. Open decision: none.
- **M1.3 Apply edits to source.** Acceptance: a pure function applies a list of changes to a file by offset, last first; escapes for JSX text, single, double and template quotes; rejects a change whose slot no longer holds `before`; plain text only, newlines collapsed, 2,000 character cap; tests cover braces, angle brackets, quotes, backslashes, `${`, emoji, and two changes in one file. Depends on: M1.2. Open decision: none.
- **M1.4 GitHub read and write for client repos.** Acceptance: `GitHubService` can read a branch head, list and fetch files under given paths, create a branch with one commit of several files, open a pull request, read a commit's check and deployment state with its preview URL, merge, and close with branch delete; refuses repos outside `GITHUB_ORG`; commit messages pass the template's commitlint and don't trigger a release; unit tests with mocked fetch cover each call and a failed check. NEEDS HUMAN: confirm `GITHUB_TOKEN` can write contents and pull requests on client repos. Depends on: M1.1. Open decision: none.
- **M1.5 `SiteEditorService` and GraphQL.** Acceptance: `siteEditor(projectId)` returns access, setup, manifest (re-indexed when the branch head moved) and the open draft; `saveSiteDraft`, `publishSiteEdit`, `siteEdit(id)` (advances `publishing` by reading checks, merges on green, marks `failed` with the reason), `discardSiteEdit`, `revertSiteEdit`, `siteEdits(projectId)`; only the project's client and admins, each capability checked against the plan; 10 publishes per project per day; a second publish while one is `publishing` is refused; the admin is emailed on `failed`; codegen committed; unit tests cover each plan, a non-owner, a stale manifest, a conflict, a failed build and the daily cap. Depends on: M1.3, M1.4. Open decision: none.
- **M2.1 Bridge script.** Acceptance: `/site-bridge.js` is inert unless framed and handshaken from an allowed c0d3ster origin (checked on every message); reports rendered text nodes and images (decoding `next/image` URLs) with page path; highlights matched elements; reports clicks; applies and clears preview changes; reports client-side navigation; no dependencies and under 10KB; tests cover a foreign origin, an unframed page, and a text and an image swap. Depends on: M1.5. Open decision: none.
- **M2.2 Edit site page with text editing.** Acceptance: `dashboard/projects/[slug]/edit` frames the live site with the panel; an "Edit site" button on the project page for the client and admins; clicking a highlighted text opens it for editing and the change shows on the page at once; pending changes list with undo; the draft survives reload and page changes; duplicates offer "change all"; a site missing the bridge shows the admin what to install; usable at phone width; component tests against a fixture page. Depends on: M2.1. Open decision: none.
- **M2.3 Replace a photo.** Acceptance: clicking a highlighted image offers upload; the file goes to the media bucket under `sites/<projectId>/` through a presigned upload and is recorded as a project file; type and size are checked server-side; the new photo shows on the page at once; replace is disabled with a reason when the site's `remotePatterns` lacks the host; tests cover a wrong type, an oversize file and a non-owner. Needs c0d3ster#161 merged and its bucket setup done. Depends on: M2.2. Open decision: none.
- **M2.4 Publish and history.** Acceptance: Publish shows building, live or failed without a manual refresh; a failed publish says nothing changed and keeps the draft; history lists published edits with who, when and what; revert publishes the inverse; an admin view lists `failed` and `publishing` edits across projects. Depends on: M2.3. Open decision: none.
- **M2.5 Hosted view and quoted change requests.** Acceptance: a Hosted client can open the editor and see what's editable but not change it, with what Maintained and Managed add; any client can send a "request a change" note from the editor, which emails the admin with the project and page. Depends on: M2.2. Open decision: none.
- **M3.1 List slots in the indexer and applier.** Acceptance: the indexer marks an array literal of image items as a list slot with its items; the applier inserts an item cloned from the last one and removes an item, keeping formatting and trailing commas; tests cover arrays of strings and of objects, an empty result (refused: at least one item stays), and add plus remove in one edit. Depends on: M2.4. Open decision: none.
- **M3.2 Add and remove gallery photos.** Acceptance: selecting a photo in a list slot offers "add photos" (several at once, with alt text) and "remove"; both preview at once and publish with the rest of the draft; capability checked. Depends on: M3.1. Open decision: none.
- **M4.1 Dispatch and track AI requests.** Acceptance: `requestSiteChange(projectId, prompt)` (Managed and admins) records an `ai` edit, enforces the quota, sets the `SITE_CHANGE_TOKEN` and `ANTHROPIC_API_KEY` repo secrets and dispatches `site-change` with the prompt and edit id; `siteEdit(id)` finds the run and the pull request by edit id, runs the diff check, and moves to `awaiting_approval` with the preview URL or to `held`; `approveSiteEdit` merges after checks pass, `retrySiteEdit` dispatches a follow-up on the same branch, `discardSiteEdit` closes it; a site without the workflow reports that instead of dispatching; unit tests with mocked fetch cover the quota, a clean diff, a held diff, a workflow failure and a timeout. Depends on: M2.4. Open decision: none.
- **M4.2 AI request UI.** Acceptance: a prompt box for Managed clients with remaining requests shown; progress while the workflow runs; the preview deployment loads in the frame with "Make it live", "Try again" and "Discard"; a held request tells the client it needs a look from c0d3ster; Maintained clients see the box locked with what Managed adds. Depends on: M4.1. Open decision: none.

## Open questions

1. ~~What does Hosted get?~~ Decided 2026-12-31: look-only editor plus the quoted change request (M2.5).
2. ~~AI quota?~~ Decided 2026-12-31: 10 requests per project per month on Managed.
3. (deferred) A text edit can fail the client repo's CI when a test asserts on page copy. Treat as a failed publish for the admin to fix (current design), or have the template stop asserting on copy? Decide when T1 is written.
4. (deferred) Publishing advances only while someone has the edit open. If clients often close the tab mid-build, add a scheduled job that advances `publishing` edits. Decide after M2.4 from real use.
5. (deferred) HEIC uploads from phones: convert on upload, or reject with a message? Decide in M2.3.
