# Design Decisions (interface)

A log of design decisions for the Fatabyyano fact-checker's interface. Newest decisions go at the bottom. Backend and fact-checking decisions are logged in `DECISIONS.md` of `Eilaf649/fatabyyano-factchecker` (DEFAME).

Scope for now: the **log-in** and **fact-check** screens. Trending and management come later.

---

## 1. Verdicts use Fatabyyano's six labels plus NEI
- **Date:** 2026-11-24
- **Decision:** The verdict values are `false`, `altered`, `misleading`, `missing_context`, `true`, `satire` and `nei` (not enough information; a human decides). They replace the old `true`, `false`, `misleading`, `partly_true` and `unverifiable`. Each has its own colour token (`--verdict-*` in `src/styles.css`). The hues follow fatabyyano.net (its red "false" and magenta "misleading" badges; its success, warning, sub-accent and muted tokens), darkened so white badge text has a contrast of at least 4.5:1. "Altered" is purple because its colour on fatabyyano.net could not be read. DEFAME's labels map one-to-one (`mapDefameVerdict`); a submission whose claims are both true and false becomes `misleading` (Fatabyyano's definition of a mix of accurate and inaccurate). Old rows still display: `unverifiable` as NEI and `partly_true` as misleading. No database change: `verdict` is a text column.
- **Options:** (a) keep the old five values and map Fatabyyano's labels onto them; (b) use Fatabyyano's six labels plus NEI.
- **Reason:** Eilaf chose (b): the interface must show the same labels the backend and Fatabyyano's fact-checkers use.

## 2. The browser reaches the fact-check backend through the app's server
- **Date:** 2026-11-24
- **Decision:** Browser → the app's TanStack server functions → DEFAME's FastAPI (as `src/lib/ai/defame.server.ts` already does).
- **Options:** (a) through the app's server; (b) the browser calls FastAPI directly.
- **Reason:** Eilaf chose (a): the DEFAME API key stays on the server and no CORS setup is needed.

## 3. Live progress arrives through Supabase Realtime
- **Date:** 2026-11-24
- **Decision:** The backend writes each stage, Reviewer check and pause to Supabase tables; the chat subscribes to them.
- **Options:** (a) Supabase Realtime; (b) DEFAME's `/status` WebSocket passed through; (c) polling every few seconds.
- **Reason:** Eilaf chose (a): a page refresh loses nothing, and history, reports and the future dashboard read the same rows. The backend needs Supabase's service key (server-side only).

## 4. One session in the sidebar is one claim
- **Date:** 2026-11-24
- **Decision:** Each session holds one claim with its steps, verdict, review and report.
- **Options:** (a) one claim per session; (b) one chat with several claims.
- **Reason:** Eilaf chose (a): it maps cleanly to the `claims` and `reports` tables and to per-claim statistics.

## 5. Roles: fact-checker and manager
- **Date:** 2026-11-24
- **Decision:** Rename the roles `staff` → `fact_checker` and `admin` → `manager` (a migration on `app_role`).
- **Options:** (a) rename; (b) keep admin and staff; (c) add a separate reviewer role.
- **Reason:** Eilaf chose (a): it matches the proposal; managers will also get the dashboard later.

## 6. Mode and model are chosen in a picker next to Send
- **Date:** 2026-11-24
- **Decision:** A picker beside the Send button, like Claude's model picker, always shows the mode. The modes are the backend's: `auto` (no pauses), `disagreement` (pause when the agent and the Reviewer disagree, and at NEI) and `supervised` (also after the first plan); see DEFAME's decision #43. The model choice sits in the same picker and only appears once there are two or more models. The `+` menu holds tools and attachments.
- **Options:** (a) picker next to Send; (b) inside the `+` menu.
- **Reason:** Eilaf chose (a): the mode matters for every claim, so it must stay visible.

## 7. The chat shows four expandable steps
- **Date:** 2026-11-24
- **Decision:** Plan → Evidence → Analysis → Verdict, each a collapsible card; searches, sources and tool results appear inside when expanded.
- **Options:** (a) four big steps; (b) one card per graph node; (c) a progress bar and the final result only.
- **Reason:** Eilaf chose (a): calm by default, full detail one click away, and it still meets FR08 (each stage's output is visible).

## 8. The Reviewer's evaluation is a document review in a panel beside the chat
- **Date:** 2026-11-24
- **Decision:** A "Review" panel opens beside the chat (full screen on mobile) and shows the draft report as a document, in the style of the debrief review view. The Reviewer's evaluations appear as Google Docs–style comments in the margin, anchored to the highlighted text they refer to, and its proposed changes appear as suggestions. The human does not act on comments: human input happens only at the backend's pauses (plan, disagreement, NEI).
- **Options:** where: (a) a panel beside the chat; (b) a separate review page; (c) threads inside the chat. What the human can do with comments: accept or reject suggestions, reply, resolve, add their own; or nothing (pauses only).
- **Reason:** Eilaf chose (a), with comments read-only: the double review is shown where it applies, and the human's role stays limited to the defined pauses.

## 9. "Need your input" is an inline card in the chat
- **Date:** 2026-11-24
- **Decision:** A pause shows as a highlighted card at the end of the conversation with its choices and reason box, and the session gets a badge in the sidebar. It is still there after a refresh.
- **Options:** (a) an inline card; (b) a pop-up dialog.
- **Reason:** Eilaf chose (a): nothing blocks the rest of the app, and it works on mobile and with several waiting claims.

## 10. Reports download as PDF and Markdown, stored with the claim
- **Date:** 2026-11-24
- **Decision:** The backend's `report.pdf` and `report.md` are saved to Supabase Storage, linked to the claim, and downloadable from the chat and the history.
- **Options:** (a) PDF and Markdown, stored; (b) PDF only; (c) generated in the browser.
- **Reason:** Eilaf chose (a): instant, archived downloads; the Markdown is reusable when writing the published article.

## 11. Arabic first, with an English toggle
- **Date:** 2026-11-24
- **Decision:** Right-to-left Arabic by default, with an English toggle (`src/lib/i18n.tsx`). The backend sends label codes; the interface shows their names.
- **Options:** (a) Arabic first; (b) English first; (c) Arabic only.
- **Reason:** Eilaf chose (a): Fatabyyano's fact-checkers work in Arabic, and the English toggle helps demos and examiners.

## 12. Tools in the `+` menu are all on, and can be turned off per claim
- **Date:** 2026-11-24
- **Decision:** Geolocation, the AI and manipulation detectors and the other tools are on by default, as today; switching one off removes it for that claim only (the backend passes the choice to `FactChecker`).
- **Options:** (a) all on, can turn off; (b) all off, can turn on; (c) listed only, no toggles.
- **Reason:** Eilaf chose (a): the planner keeps choosing what fits, and a user can still skip a slow tool.

## 13. Images are uploaded to Supabase Storage first
- **Date:** 2026-11-24
- **Decision:** An attached image goes to the claim-images bucket; the backend receives a link.
- **Options:** (a) Storage first; (b) sent straight to FastAPI.
- **Reason:** Eilaf chose (a): the image is stored once, shows in history and the report, and keeps large files out of the API call.

## 14. No follow-up chat after the verdict, for now
- **Date:** 2026-11-24
- **Decision:** A session ends with the verdict, the report and the review panel.
- **Options:** (a) not for now; (b) follow-up questions answered from that claim's report only.
- **Reason:** Eilaf chose (a): it keeps the first version focused; follow-ups can be added later as their own feature.

## 15. Mobile uses drawers
- **Date:** 2026-11-24
- **Decision:** The sessions sidebar becomes a slide-out drawer, the review panel opens full screen, and the chat, input card and `+` menu stack vertically.
- **Options:** (a) drawers; (b) desktop first, mobile later.
- **Reason:** Eilaf chose (a): NFR06 requires mobile, and retrofitting the layout later costs more.

## 16. The screens read a typed data contract; a demo source stands in for the backend
- **Date:** 2026-11-24
- **Decision:** `src/lib/factcheck/types.ts` defines what the screens read: a run (claim, mode, tools, model, status), its four steps with the Reviewer's status, the pause, the agent's, Reviewer's and final verdicts, the human's decisions, and the draft report with anchored Reviewer comments. The screens get runs from a `FactCheckSource`. For now that is `DemoSource` (`demo-source.ts`), which plays one scripted claim, pauses where the mode says, and keeps runs in this browser's localStorage. A Supabase Realtime source with the same interface replaces it once DEFAME writes runs to Supabase; the screens stay unchanged. The sidebar says "demo data" while the demo source is in use.
- **Options:** (a) contract + demo source now; (b) wait for the backend tables and endpoints first.
- **Reason:** The backend doesn't write steps, pauses or comments to Supabase yet; (a) lets the screens be built and tested now and fixes the shapes the backend must produce (the API contract).

## 17. `/check` is the new fact-check screen; the app's sidebar steps aside there
- **Date:** 2026-11-24
- **Decision:** `/check` (new claim) and `/check/<id>` (one session) show the new workspace. On these routes `AppShell` renders only the page, because the workspace has its own sessions sidebar (logo, new fact-check, previous sessions, user and language). After sign-in everyone goes to `/check`; the dashboard and team pages come later. Aya's research chat (`investigation-workspace.tsx`) stays in the repo, unused, until she decides.
- **Options:** (a) replace `/check`; (b) a new route next to the old chat.
- **Reason:** Eilaf chose (a): one chat screen avoids confusing fact-checkers.

## 18. The default mode is Auto
- **Date:** 2026-11-24
- **Decision:** The mode picker starts at Auto (no pauses), matching the backend's default. At a pause, "/auto" (typed in the plan pause, or the link under any pause card) finishes the claim without pauses; a pause the new mode doesn't have is settled as that mode would (plan kept, disagreement → NEI with "Needs Human Review", NEI left as NEI).
- **Options:** (a) Auto; (b) Disagreement.
- **Reason:** Same behaviour as the backend when nothing is chosen; supervision is a deliberate choice per claim.

## 19. A development-only preview route
- **Date:** 2026-11-24
- **Decision:** `/preview/check` shows the workspace with demo data and no sign-in, for checking layouts. Outside development (`import.meta.env.DEV` false) it returns "not found".
- **Options:** (a) a dev-only route; (b) sign in every time to check a layout change.
- **Reason:** Faster checks of the screens without touching real accounts; it reads no real data.

## 20. The repo must live in a folder without an apostrophe
- **Date:** 2026-11-24
- **Decision:** The local clone is at `C:\dev\fatbyano-factchecking-system`, not under `C:\Users\Eilaf's\`.
- **Options:** none that work: TanStack Router's code splitter writes file paths inside single quotes, so a `'` in the path breaks the generated code (a 500 error on every page).
- **Reason:** Required for the dev server to run.

## 21. The database keeps an archive and model-feedback data, not everything (draft, not applied)
- **Date:** 2026-11-24
- **Decision:** `supabase/migrations/20261124150000_factcheck_archive.sql` matches the latest DEFAME workflow (memory branch: agent and Reviewer must agree, else a human decides or the claim is NEI, DEFAME #43). Kept:
  - `claims` (one row per session) gains the mode, tools, model, agent and Reviewer verdicts, `settled_by` (agreement / human / unresolved), `needs_human_review`, the extra round, run time without human wait, human wait, cost and a small `stats` JSON;
  - `fact_check_steps`: per step and round, a short summary and the Reviewer's status and issues;
  - `evidence_sources`: only the sources the agent kept, with credibility, stance, snippet-only flag and an archived link (FR09);
  - `human_decisions`: every pause, what the human saw and the answer (label + required reason, or feedback), who and when;
  - `review_comments`: the Reviewer's comments anchored to the report;
  - `reports` gains links to `report.md` / `report.pdf` in a private `reports` bucket;
  - `report_feedback`: the fact-checker's endorsement (yes/no, 1–5, comment) for the 70% endorsement goal.
  Not kept: scraped page text, dropped search candidates, prompts and raw model answers, the full reasoning record (it stays in `report.md`), and checkpoints (deleted when a claim finishes, DEFAME #39). The backend writes with the service-role key; signed-in users only read (owner or manager), except their own endorsement. Four tables publish live updates for the chat. LangGraph's own tables (memory store, checkpoints), if created in `public`, are locked to the backend. Tested on an in-memory Postgres with stand-ins for Supabase's auth, storage and realtime: Aya's migrations and this one run, the access rules hold, and the migration can run twice.
- **Options:** (a) store everything DEFAME produces (full record, all search results, prompts); (b) only what the archive and model improvement need; (c) only the final label and report.
- **Reason:** Eilaf asked for (b): an organisational archive plus the signals that show where the model goes wrong (both verdicts, the Reviewer's per-step issues, human overrides with reasons, endorsements), without the cost and privacy risk of storing raw pages and prompts. Not applied yet; see #22 for the project and how it gets applied.

## 22. Database decisions: project, visibility, checkpoints, roles, retention, archiving, applying, answers
- **Date:** 2026-11-24
- **Decision:**
  - **Project:** the live Supabase project is `fdwmnszimvfnzzgpwaba` (the one in `.env`, which has Aya's tables). Aya should confirm that Lovable uses it too.
  - **Visibility:** a fact-check is readable by its owner and by managers (Aya's existing rule), through `can_read_claim()`.
  - **Checkpoints:** stay in DEFAME's `InMemorySaver` for now; a paused claim is lost if the server restarts. LangGraph's tables in `public`, if any, are still locked to the backend.
  - **Roles:** renamed in the same migration: `staff` → `fact_checker`, `admin` → `manager` (enum values renamed, so stored roles and Aya's policies follow; the sign-up function is redefined). The app's role checks and generated types were updated to match. The migration and this code must go live together, or the deployed app would stop recognising managers.
  - **Retention:** finished checks are kept forever (the archive); failed or cancelled runs are deleted after 30 days with everything linked to them (`purge_failed_claims()`, run daily by pg_cron when enabled). The backend removes their Storage files.
  - **Archiving sources:** a Wayback Machine link per kept source, stored in `evidence_sources.archived_url` (written by DEFAME; not built yet).
  - **Applying:** reviewed in a pull request, then run in the SQL Editor of the live project.
  - **Answers at a pause:** browser → app server → FastAPI `/resume`, which checks the answer, writes `human_decisions` and resumes the graph; the browser never writes decisions.
- **Options:** project: fdwmn… / rrsrw… / khfbi… / ask Aya; visibility: owner + managers / whole team / team after finish; checkpoints: Postgres in its own schema / InMemorySaver; roles: rename now / keep / separate migration; retention: finished forever + failed 30 days / everything forever / everything N years; archiving: Wayback / copy in Storage / none yet; applying: PR + SQL Editor / Supabase CLI / Lovable; answers: through FastAPI / the browser writes the row.
- **Reason:** Eilaf chose each first option, except checkpoints (InMemorySaver for now: no DEFAME change needed before the pilot). Tested on an in-memory Postgres with Supabase stand-ins: 21 checks pass (access, roles, retention, constraints, realtime, re-running).

## 23. The screen shows the plan and the final verdict, not live progress; `fact_check_steps` keeps two rows
- **Date:** 2026-11-25
- **Decision:** The fact-check screen shows only two moments where the human can give feedback: the plan (plan pause) and, at the end, the verdict with its analysis. There is no live step-by-step view. `fact_check_steps` stays, but DEFAME writes only the `plan` row (when the plan is made) and the `analysis`/`verdict` rows at the end, each with the Reviewer's status and issues; no row is updated during the run. Realtime on `fact_check_steps` is no longer needed (`claims` and `human_decisions` keep it, so the screen still sees "waiting for you" and "done").
- **Options:** (a) keep the table and write only those rows; (b) drop it, put the plan in `human_decisions.context` and the analysis on `claims` or `reports`; (c) keep live per-step progress (decision #3).
- **Reason:** Eilaf chose (a) for now: no rebuild, and the plan and the Reviewer's per-step issues are still stored for model feedback, even in Auto mode when no pause shows the plan. Supersedes the live-progress part of decision #3 and the four live step cards of decision #7.

## 24. A `verdict` review mode: the human gives feedback on every final verdict (draft migration, not applied)
- **Date:** 2026-11-26
- **Decision:** New review mode `verdict` = the disagreement and NEI pauses **plus** a pause at the final verdict when the agent and the Reviewer **agree**. At that pause the human can confirm (`continue`), override with one of the six labels and a required reason (`label`), keep the label and leave a note for the record (`comment`, text required), or send feedback for one more agent round (`feedback`, reviewed again, once per claim). The other modes are unchanged (the verdict pause is only in `verdict` mode). Migration `20261126100000_verdict_mode.sql` allows the new mode, pause type and action; tested together with the earlier migrations on the in-memory Postgres (25 checks). DEFAME and the interface still need the matching node and screen.
- **Options:** what the human can do: confirm / override with a reason / comment / one more round, or any mix; which modes: only a new `verdict` mode, or also `supervised`. Verdict mode with or without the disagreement and NEI pauses.
- **Reason:** Eilaf chose all four actions, only in a new verdict mode. The disagreement and NEI pauses are included in it (my reading, to confirm) so that a disagreement in verdict mode still reaches a human instead of becoming NEI unseen.

## 25. Connecting the screens to DEFAME: claim flow, screens and the demo source
- **Date:** 2026-11-26
- **Decision:**
  - **Claim flow:** the app's server inserts the `claims` row as the signed-in user, uploads the image to Storage, then calls DEFAME's new endpoints (`/claims/start`, `/claims/{id}/resume`, `/claims/{id}/mode`) with the shared `api-key` header. DEFAME runs claims one at a time from a queue in one worker; a claim waiting at a pause keeps its own FactChecker, so it doesn't block the queue. DEFAME writes to Supabase with supabase-py and the service key, from one listener outside the graph's nodes.
  - **Screens:** cards in the chat: the claim, a plan card (feedback at the plan pause), a status line with elapsed time while DEFAME works (needs a small `phase` field on `claims`, updated once per phase), a verdict card (label, both verdicts, analysis, sources, Reviewer comments, feedback and endorsement), and the review panel for the full report.
  - **Demo source:** removed once the Supabase source works (with the development-only `/preview/check` route, which depends on it).
- **Options:** API: new endpoints with one worker / extend the 8-worker pool; claim row: app as the user / DEFAME with the service key; API auth: shared key / verify the Supabase token; concurrency: one at a time / a few in parallel; waiting claims: own FactChecker / queue waits with a timeout / queue waits; screens: chat cards / two pages; while running: status line + time / spinner; demo source: keep for development / remove.
- **Reason:** Eilaf chose the first option each time, except the demo source (removed: less code to maintain, at the cost of needing DEFAME running for every screen change). The DEFAME-side choices are also logged in DEFAME's DECISIONS.md when that work starts.

## 26. A `phase` column for the status line (draft migration, not applied)
- **Date:** 2026-11-26
- **Decision:** `claims.phase` (planning, gathering_evidence, analysing, reviewing, finalizing; null when not running), set by DEFAME once per phase change and cleared at the end (`20261126110000_claim_phase.sql`). Tested with the earlier migrations on the in-memory Postgres (28 checks).
- **Options:** a phase column / reuse `status` with more values / derive it from `fact_check_steps`.
- **Reason:** Follows decision #25's status line. A separate column keeps `status` simple (running / paused / done / failed) and needs one small write per phase.

## 27. The screens read the real archive; the demo is gone
- **Date:** 2026-11-26
- **Decision:** `SupabaseSource` (`src/lib/factcheck/supabase-source.ts`) replaces the demo source. It reads a run from `claims`, `fact_check_steps`, `human_decisions`, `evidence_sources`, `reports` and the user's own `report_feedback`, and reloads on Realtime changes to the claim, its pauses and its steps. Two server functions (`server.functions.ts`) are the only code that calls DEFAME: `startFactCheck` uploads nothing itself (the browser uploads the image to the user's own `claim-images` folder), creates the claim row as the user, then calls `/claims/start`; `answerPause` checks the user can read the claim, then calls `/claims/{id}/resume` with `decided_by`. The screen shows the claim, a plan card, a status line ("Gathering evidence… 2:14") while DEFAME works, the pause card for any of the four pauses (plan, disagreement, NEI, verdict; it offers exactly the answers DEFAME allows), and at the end a verdict card: final label, both verdicts, how it was settled, the verdict text and the analysis, the sources, the Reviewer's issues, the human's decision or comment, PDF/Markdown downloads and the endorsement (yes/no, 1–5, comment). The review panel anchors each step's Reviewer issues to the start of that step's text, because DEFAME's Reviewer doesn't quote text yet. The mode picker includes `verdict`; geolocation is off by default. Removed: the demo source, the live step cards and the `/preview/check` route. The archive's tables aren't in the generated Supabase types yet, so the source and server functions use an untyped client until the types are regenerated in Lovable.
- **Options:** as decided in #23–#26.
- **Reason:** Implements #23–#26. Not checked end to end yet: that needs a signed-in user, DEFAME running (`python scripts/run_claims_api.py`) and the two new migrations applied.

## 28. The status line is a phase checklist
- **Date:** 2026-11-26
- **Decision:** While a claim is queued, running or paused, the screen shows DEFAME's five phases as a checklist (plan the checks, gather evidence, analyse and judge, the Reviewer's double check, write the report): finished phases ticked, the current one with a spinner (or "waiting for you" at a pause), the rest dashed, with the elapsed time below. It reads only `claims.phase`, so it needs nothing new from DEFAME.
- **Options:** (a) one status line ("Gathering evidence… 2:14"); (b) a checklist of the phases.
- **Reason:** Eilaf asked for (b) during the first real run, modelled on Claude's task list: it shows what is done and what is left at a glance, which matters when a claim takes 6–10 minutes.

## 29. The final design keeps main's look; the connected screens sit inside it
- **Date:** 2026-11-25
- **Decision:** The fact-check screen is ported into main inside the existing app shell (same sidebar, header, nav order and palette); its sessions list is a panel inside the page and the Review opens as a side sheet. The seven verdict labels (#1) use colours from main's palette: the old true/false/misleading/partly/unverifiable tones carry over to true/false/misleading/missing context/NEI, altered uses the deep pink `#a52e7c` and satire the charcoal `#303034`. The old AI investigation chat stays, moved to `/investigate` with its own nav item. Sign-in landing stays as on main (management → Team, fact-checkers → Dashboard). Both role spellings are accepted (`admin`/`staff` and `manager`/`fact_checker`, #5), so the app works with a database before and after the archive migration (#21). The font is Tajawal (Google Fonts) for headings and body.
- **Options:** layout: main's app shell, or the PR's full-screen layout; colours: main's palette, the PR's colours, or keep the old five verdicts; the old chat: replace it, or keep both; roles and sign-in: keep main's, take the PR's, or the migration only.
- **Reason:** Aya chose each option above: the rest of the design (layout, colours, order of items) stays the same.
- **Update (2026-11-28):** Merged with the connected screens (#23–#28): the plan, status, pause and verdict cards and the Supabase source are kept as built, placed in the app shell's layout with the final design's fonts and colours. The final design also adds a profile page, a management area with its own sign-in, a How it works page and the redesigned front page.

## 30. The AI Reviewer can be switched off per claim
- **Date:** 2026-11-28
- **Decision:** The + menu has an "AI Reviewer" switch at the top, on by default; while it is off, a "Reviewer off" badge sits next to the box (clicking it turns the Reviewer back on). The choice is stored in `claims.reviewer_enabled` (migration `20261128100000_reviewer_switch.sql`, default `true`, so older claims stay correct) and sent to DEFAME as `"reviewer": false` (DEFAME DECISIONS.md #47). Without the Reviewer the agent's verdict is final: `settled_by = 'agent'` (now allowed by the check constraint), shown as "Decided by the agent (Reviewer off)". The modes are unchanged; the mode picker notes under Disagreement that it only pauses at NEI when the Reviewer is off. The phase checklist leaves out the Reviewer's step, and the review panel says the Reviewer was off instead of "No Reviewer comments".
- **Options:** switch place: the + menu / the mode picker; default: on / off; with the Reviewer off: keep the modes and let the agent settle / force the verdict mode.
- **Reason:** Eilaf chose the + menu, on by default and keeping the modes: the double review (FR06) stays the normal case, a quick first look is cheaper and faster when needed, and the badge keeps the choice visible so nobody forgets it is off.

## 31. Sources the image search saw but couldn't read
- **Date:** 2026-12-06
- **Decision:** `evidence_sources.seen_only` (migration `20261206100000_seen_only_sources.sql`, default `false`) marks pages where DEFAME's reverse image search found the claim image but couldn't read the page (e.g. Facebook, Instagram, TikTok). The source list shows them with the label "Image seen here, page not read" (Arabic: الصورة ظهرت هنا، لم تُقرأ الصفحة), next to the existing "Snippet only" label.
- **Options:** save them as sources with a label / only mention them in DEFAME's evidence text.
- **Reason:** Eilaf chose to save them (DEFAME DECISIONS.md #51), so fact-checkers can open where the image appeared, often its origin, and check it themselves.

## 32. Review modes are three tick boxes; DEFAME's texts arrive in Arabic
- **Date:** 2026-12-06
- **Decision:** The + menu's review mode is now three tick boxes that can be combined: **After the plan** (بعد الخطة), **After the verdict** (بعد الحكم: NEI or not) and **At a disagreement** (عند الخلاف: the agent and the Reviewer disagree). Nothing ticked is Auto (no pauses), the default. The mode is stored as DEFAME stores it, the ticked choices in that fixed order (`plan,verdict,disagreement`, e.g. `plan,verdict`, or `auto`; `modeOf` / `choicesOf` in `types.ts`), and named by joining the choices ("بعد الخطة + عند الخلاف"). Migration `20261206110000_review_mode_choices.sql` allows the eight combinations in `claims.mode` and `human_decisions.switched_mode_to`; `supervised` stays allowed for older claims and reads as plan + disagreement. The user guide and the How it works page describe the three choices. DEFAME now saves the plan, analysis, justification, Reviewer issues, pause reasoning and the report in Arabic (DEFAME DECISIONS.md #55), so these screens show them as they arrive.
- **Options:** one mode from fixed presets (before: auto, disagreement, supervised, verdict) / tick boxes for each pause.
- **Reason:** Eilaf chose three combinable choices so each box means exactly one stop (DEFAME DECISIONS.md #54).

## 33. Image checks beside the fact-check: OCR, AI detection, provenance and ELA
- **Date:** 2026-12-09
- **Decision:** When a claim with an image is started on the fact-check screen, `startFactCheck` also calls DEFAME's `POST /image-checks/start` (DEFAME DECISIONS.md #56). If that call fails, the fact-check still runs and the section offers "Run image checks". DEFAME saves one row per check in the new `image_checks` table (migration `20261209100000_image_checks.sql`: table, private `image-checks` bucket for the ELA view, read access through `can_read_claim`, live updates). An **Image checks / فحوص الصورة** section (`src/components/image-checks.tsx`, data in `src/lib/factcheck/image-checks.ts`) appears under the claim on `/check/$id` and on the history detail page `/history/$id`. It shows each check's status, provider, score or label, and any error, in Arabic and English:
  - **OCR:** the extracted text in an editable box with Copy and Save correction. Only `edited_text`, `edited_by` and `edited_at` can be written by a signed-in user (column grants plus an RLS policy); the original text is kept.
  - **AI detection:** the provider's label and score, with a note that scores are estimates and may be wrong. Pending results get a "Refresh result" button (`refreshImageChecks`).
  - **Provenance:** recorded C2PA credentials (tool, signer, actions, generative AI or editing flags) or "No credentials found", plus the metadata, explained as provenance metadata and not a judgement.
  - **ELA:** the original and the ELA view side by side, with a note that it is a visual clue for human interpretation. For non-JPEG images it shows "unavailable".
  A banner says these are supporting evidence for review, and that the fact-checker sets the verdict from reliable sources. Nothing here changes the claim's verdict. `runImageChecks` / `refreshImageChecks` first check that the user can read the claim, then call DEFAME with the server-only `DEFAME_API_KEY`. No provider key ever reaches the browser.
- **Options:** run in DEFAME (Python) / in this app's server; pages: `/check` and `/history` / also `/investigate`.
- **Reason:** Eilaf chose DEFAME and `/check` + `/history` (2026-12-09): one place for image logic and provider keys, and the screens only read results with the user's own access rules. Geolocation is unchanged.
- **Setup:** apply the migration before running a DEFAME version with `/image-checks`. The provider keys go in DEFAME's environment (see DEFAME's `.env.example`), not in this app.

## 34. Health Claim and General Claim modes
- **Date:** 2026-12-15
- **Decision:** The composer has a **General claim / Health claim** (ادعاء عام / ادعاء صحي) switch in its control row, beside the + menu (AI Reviewer and tools) and the review mode. General is the default, and the choice is sent to DEFAME as `claim_type` (DEFAME DECISIONS.md #57). Both types keep the claim text, the image and the claim date, and offer the same tools.
  - **Tools:** the + menu's tools gain **Text extraction (OCR)** and **Image checks** (AI detection, credentials, ELA), both on by default. They are for the fact-checker only (#33): `selectedImageChecks` turns them into the `checks` sent to `/image-checks/start`, and `agentTools` keeps them out of the tools sent to `/claims/start`. Geolocation stays off by default. "Run image checks" on a claim later runs the checks chosen at the start, or all of them if none were.
  - **Showing the type:** the workspace header shows the claim's type as a chip (health in red) next to the review mode.
  - **High-impact health claims:** when DEFAME flags a health claim as high impact, the pause card shows a red "High-impact health claim" note with the reason, and the verdict card says it was escalated and a fact-checker must confirm the verdict.
  - **Sources:** each source shows its publisher, the claim part it was used for with the Judge's finding (supports / refutes / doesn't settle), and a collapsible "Relevant passage", besides the existing clickable title, date, credibility and archive link.
  - **Migration** `20261215100000_claim_types.sql` adds `claims.claim_type` (default `general`), `claims.high_impact` / `high_impact_reason`, and `evidence_sources.publisher` / `passage` / `claim_part` / `part_finding`. Columns only: existing claims read as general, no reset.
- **Options:** escalation: every health claim pauses / only flagged ones; OCR: human only / also to the agent; health mode tools: search only / the same as general.
- **Reason:** Eilaf chose only flagged ones, human only, and the same tools (2026-12-15).
- **Tests:** `src/test/claim-types.test.ts`.

## 35. A report page laid out like a published fact-check, and a live "thinking" line
- **Date:** 2026-12-16
- **Decision:**
  - **Report page** `/report/$id` (`src/components/factcheck/fact-check-report.tsx`), opened with the new **Report / التقرير** button on the verdict card. It arranges the saved results in ten sections, each numbered and hidden when it has no data: (1) headline (the verdict's name + the claim, in the label's colour) and metadata (date, claim type, review mode, check ID); (2) the claim (text and image); (3) where it appeared (`source_url` and the platform it's on); (4) claim summary (the core parts of the Judge's table); (5) verification result (final, agent and Reviewer verdicts, who settled it, any confidence, the high-impact and needs-review notes); (6) investigation (each sub-claim with its finding and links to its numbered sources, then the analysis); (7) review notes (the Reviewer's status and issues per step, the fact-checker's decisions, the geolocation result with its precision); (8) sources (numbered, clickable, with publisher, date, stance, credibility and the claim part); (9) conclusion (the justification); (10) a fixed editorial note that automated results need a human's review before publication. Texts are shown as saved: a small renderer handles paragraphs, "- " lists, `**bold**` and links (bare URLs become clickable), without injecting HTML. Arabic is right to left; mixed-language bits are isolated with `<bdi>`.
  - **Download PDF / Print** prints this page: the app shell and the buttons are hidden, A4 margins, sections don't split mid-item, and each source's full address is printed under its title. DEFAME's report files stay available from the Review panel.
  - **Live step:** the status line's headline now shows what DEFAME is doing ("يبحث: <query>", "يزن الأدلة لكل جزء من الادعاء", …) from `claims.current_step` (`LIVE_STEP_NAMES` / `liveStepText` in `names.ts`), with a light shimmer (none with reduced motion). Like before, the line is only shown while the claim is queued, running or paused, so it disappears when the result appears.
  - **Migration** `20261216100000_report_and_live_step.sql` adds `claims.current_step`, `claims.claim_parts` and `claims.geolocation` (jsonb; DEFAME DECISIONS.md #58). Columns only.
- **Options:** report: new page printed to PDF / also restructure DEFAME's PDF; headline: verdict + claim / a model-written headline; live line: each action / phase only.
- **Reason:** Eilaf chose the first option each time (2026-12-16): one layout on screen and on paper with correct right-to-left text, no new wording in the headline, and the action-level line needs only one column.
- **Tests:** `src/test/report.test.tsx`.

## 36. The AI investigation chat is removed
- **Date:** 2026-12-16
- **Decision:** The **AI investigation / تحقيق بالذكاء الاصطناعي** feature is removed: its menu item and dashboard shortcut, the `/investigate` pages, the streaming endpoint `/api/investigation-chat`, its components (`investigation-workspace`, `investigation-review`, `ai-elements/`), the chat library (`src/lib/chat/`, `chat-queries.ts`, `chat.functions.ts`) and its test. Fact-checks go through the DEFAME flow on `/check` only. DEFAME had no code for this feature, so nothing changed there.
- **Table:** migration `20261216110000_drop_investigation_chats.sql` drops `investigation_chats`, permanently deleting any saved chats where it runs (Eilaf confirmed, 2026-12-16). Project `fdwmnszimvfnzzgpwaba` never had the table, so nothing is lost there.
- **Kept:** the npm packages only the chat used (`@ai-sdk/openai-compatible`, `@ai-sdk/react`, `streamdown`, `shiki`, `use-stick-to-bottom`), so the lockfile Lovable relies on is untouched.
- **Reason:** Eilaf asked to remove it (2026-12-16).

## 37. Hive removed from the image checks; ELA note for non-JPEG images
- **Date:** 2026-12-16
- **Decision:** The Image checks section no longer knows Hive; the detector is Reality Defender (DEFAME DECISIONS.md #59). ELA now also appears for PNG, WebP and GIF, with a note that it is less reliable for them.
- **Reason:** Eilaf asked to drop Hive and to have ELA on all image types.

## 38. TruFor in the Image checks section
- **Date:** 2026-12-16
- **Decision:** A fifth image check, **TruFor**, shows the model's integrity score (as an estimate) and its map of suspected areas beside the original image, with a note on how to read it. It runs with the other image checks when the "image checks" tool is on. Migration `20261216120000_trufor_image_check.sql` allows `trufor` in `image_checks.check_type`.
- **Reason:** Eilaf asked for an alternative to ELA that works on every format (DEFAME DECISIONS.md #60). It is shown to the human only, never as a verdict.

## 39. "Start again" on a failed claim
- **Date:** 2026-12-16
- **Decision:** a failed claim shows **ابدأ الفحص من جديد / Start again**. It creates a new claim with the same text, image, review mode, tools, model, Reviewer switch and claim type (`restartFactCheck`), and opens it. The claim date isn't stored, so it isn't carried over. Only the claim's owner can do it (the image is in their folder).
- **Reason:** claims a DEFAME restart interrupted can't go on (DEFAME DECISIONS.md #61); a new claim also avoids mixing the old run's steps with the new one.

## 40. The report page is removed; the Review panel is the report again, organized, with the evidence
- **Date:** 2026-12-15
- **Decision:** the `/report/$id` page and its **Report / التقرير** button (#35) are removed, with its print styles. The **Review / المراجعة** panel keeps its previous look (one document, Reviewer comments in the margin, .md/PDF downloads) but its sections now follow one reading order, each hidden when empty: claim, verdict, **claim parts** (each part with its finding, the core claim marked), plan, **evidence collected** (every source in full: clickable title, publisher, date, credibility, stance, the claim part it supports or refutes and the passage DEFAME took from it; the same rows as the verdict card's Sources list), analysis. The live "thinking" line from #35 stays. DEFAME's downloadable report gets the same order (DEFAME DECISIONS.md #62).
- **Options:** which report: remove the page and organize the Review panel / organize only the PDF / both. Evidence: full details / links only.
- **Reason:** Eilaf asked for the previous format back, only organized, and with the collected evidence (2026-12-15); chose "Both" and full details.
- **Tests:** `src/test/report.test.tsx`.

## 41. GPT-5.6 Luna is the only model offered
- **Date:** 2026-12-15
- **Decision:** `MODELS` lists `gpt_5_6_luna` ("GPT-5.6 Luna") instead of `gpt_5_mini`. **Start again** keeps a claim's model only if it is still offered; otherwise (e.g. the retired GPT-5 mini) it uses today's default.
- **Reason:** OpenAI shut GPT-5 mini down on 2026-12-11 (DEFAME DECISIONS.md #63, which lists the options and prices). Eilaf chose GPT-5.6 Luna (2026-12-15).

## 42. DEFAME's texts shown formatted, with numbered citations, inside their box
- **Date:** 2026-12-15
- **Decision:** a shared `RichText` (`src/components/factcheck/rich-text.tsx`) shows the plan, analysis and verdict (verdict card, plan card, Review panel) and the pause cards' reasoning. It renders paragraphs, "- " lists, Markdown tables and `**bold**` as React elements (no HTML injected). A link `[name](url)` or a bare URL becomes a numbered citation `[n]` that matches the source's number in the Sources lists (now shown on each source), with the source name as its tooltip; a link to a source not in the list shows a small link icon. Each paragraph takes its direction from its own language (`dir="auto"`, start-aligned): Arabic right to left, English left to right. Long words wrap inside the box. In Arabic, DEFAME's English words are shown in Arabic: table headings (Part, Core?, Finding, Key evidence) and values (yes/no, supported/refuted/unverified), "High impact: yes/no", and label codes like `misleading` (shown as the label's name). Action lines like `search(...)` stay left-to-right code. A source without a title shows its site, not its full address. In the Review panel a Reviewer comment now marks the whole step's text (it used to highlight the first sentence). The saved texts are unchanged; the claim itself is still shown exactly as submitted.
- **Options:** citations as numbered links matching the Sources list / clickable source names (Latin-script names like NIH stay in Arabic sentences).
- **Reason:** Eilaf asked for the verdict text to be organized, inside its box, in one language and aligned by language (2026-12-15): links and `**` showed as raw Markdown and long addresses ran outside the card. Eilaf chose numbered links.
- **Tests:** `src/test/report.test.tsx`.

## 43. The plan's actions shown as readable steps
- **Date:** 2026-12-15
- **Decision:** `RichText` groups a block's lines: runs of "- " items become a bulleted list (even after a "Breaking down the claim:" line, which is shown bold as a sub-heading), `#` lines become sub-headings, and DEFAME's actions (`search(query='…', platform='google', …)`, with or without "- ") become a list of steps with an icon: "بحث (Google): «query»", "بحث عكسي عن الصورة (Google)", "تحديد مكان الصورة", manipulation, metadata, OCR and credibility checks; an unknown action shows its name and arguments. The exact command is the step's tooltip. A "# الترجمة" / "# Translation" line (the translation prompt's heading, sometimes echoed by the model) is left out; DEFAME no longer saves it either (DEFAME DECISIONS.md #66).
- **Reason:** Eilaf asked for the plan to be more readable (2026-12-15): the actions showed as raw code with Arabic queries mixed into left-to-right text, and lists broke apart when a line came before them.
- **Tests:** `src/test/report.test.tsx` ("plan layout").

## 44. The Review panel as a formal report
- **Date:** 2026-12-17
- **Decision:** the Review panel opens with a title block ("تقرير التحقق": report ID, date, claim type, review mode, final verdict, how it was settled, and a note that it is an AI draft whose final verdict rests with Fatabyyano's fact-checkers), then numbered sections with a rule under each heading: 1. Executive summary (verdict, status, the justification's first point as the key finding), Claim, Verdict and justification, Claim parts, Plan, Evidence collected, Analysis. Empty sections are hidden and the numbers follow. The settled-by names moved to `SETTLED_NAMES` in `names.ts`, shared with the verdict card. DEFAME now writes the justification and analysis as points (DEFAME DECISIONS.md #67), shown as lists by `RichText`.
- **Reason:** Eilaf asked for the final report to be in points, more structured and in a formal format, on screen and in the download (2026-12-17).
- **Tests:** `src/test/report.test.tsx`.

## 45. Health framework in the interface: tool defaults and exact quotes
- **Date:** 2026-12-19
- **Decision:** choosing Health resets the tools to web search (with reverse image search) only; OCR comes on when an image is attached and goes off when it is removed (`healthDefaultTools`). Every other tool stays available to switch on. Choosing General restores the general defaults. A source with a `quote` (new column `evidence_sources.quote`, migration `20261219100000_source_quote.sql`) shows only that quote, «...», with "Open the page at this passage", a link to the page at the quote (`quoteLink`, a `#:~:text=` text fragment, the same rule as DEFAME's `quote_link`); sources without a quote keep the "Relevant passage" summary. DEFAME's side (trusted health sites first, the herb handbook, verbatim quotes): DEFAME DECISIONS.md #68.
- **Reason:** Eilaf asked (2026-12-19) for all tools to be optional in Health mode with only OCR on when an image is added, and for each source to show only its most relevant text with a direct link to it.
- **Tests:** `src/test/report.test.tsx` ("health framework").

## 46. Trending Topics dashboard
- **Decision:** a new page, `/trending-topics` ("المواضيع الرائجة"), in the menu for every signed-in user. It shows topics getting more attention in GDELT's monitored online news (DEFAME DECISIONS.md #72):
  - **Filters:** past 24 hours / 7 days / 30 days / custom range (UTC dates, up to 31 days within GDELT's last 90), the outlets' country, language (Arabic, English or both), source, and sort.
  - **Signals:** "Trending in monitored news coverage" (GDELT) only. "Trending in Google searches" is listed as not connected; once added it stays a separate signal, never merged into one score.
  - **Each topic:** neutral title and description (Arabic or English), the signal label, the window, the outlets' countries and languages, matching articles in the window, the change against the previous period of the same length (or "Not available", never invented), keywords, first and latest observed, up to 5 article links with dates, and any provider error.
  - **Sort:** "Most increased news coverage" (default), "Most news articles", "Most recently seen".
  - **Shown on every snapshot:** last refresh time (local, with the UTC time and timezone), article sample size, each source's status, data gaps and limitations. A banner says the page measures attention only, does not classify claims or judge truth, and popularity is not evidence. Nothing is labelled "viral".
  - **Refresh:** opening the page or changing a filter asks DEFAME, which reuses a snapshot younger than `TRENDS_CACHE_MINUTES`; "Refresh now" forces a new one. The screen polls the snapshot row while it is running.
  - **Data:** table `trend_snapshots` (migration `20261222100000_trend_snapshots.sql`), readable by any signed-in user, written only by DEFAME. Nothing existing is changed.
- **Options:** GDELT only for now (chosen) / SerpApi Google Trends / the official Google Trends API (alpha, by application). DEFAME API + Supabase (chosen) / interface server functions. On demand + cache (chosen) / scheduled refresh.
- **The old "Trending claims" page** (`/trends`, Firecrawl search + an AI "virality × harm" priority) stays alongside the new one: Eilaf chose (2026-12-22) to keep both pages. Unlike the new page, it picks claims and scores virality, which the new feature's rules forbid.
- **Reason:** Eilaf asked (2026-12-22) for a Trending Topics feature that tracks attention only, with Google Trends and GDELT kept separate, and chose the options above.
- **Tests:** `src/test/trending-topics.test.ts`.

## 47. Separate pages for general and medical claims, and a foldable menu
- **Date:** 2026-12-24
- **Decision:** "AI fact-check" in the menu opens a list with two pages: General claim (`/check?type=general`) and Medical claim (`/check?type=health`). Each page has its own history (filtered by `claims.claim_type`), tool defaults and pause choices; the General/Health switch in the claim box is gone. An opened session's own type wins over the URL, so older links still land on the right page; `/check` without a type is general. The interface now says "Medical claim / ادعاء طبي" where it said "Health claim / ادعاء صحي"; the stored value stays `health`. On desktop the main menu folds to its edge, leaving a thin strip with an arrow that opens it again; the choice is remembered in the browser.
- **Options:** one route with a `type` in the URL (chosen: existing links keep working) / two separate routes.
- **Reason:** Eilaf asked for this (2026-12-24), to keep each AI's history apart and give the check page more room.
- **Tests:** `src/test/claim-types.test.ts`.

## 48. A choice page for the AI fact-check, a wider workspace, and a foldable history
- **Date:** 2026-12-24
- **Decision:** "AI fact-check" opens `/check`, a page with two options, General claim and Health claim; #47's list of the same two options stays under the menu item, opened by the click or by its arrow (the name is "Health claim / ادعاء صحي" again). A claim passed in the URL is carried on to the chosen page. The AI workspace fills the window with small margins (other pages keep theirs), and the claim box and conversation are wider. On desktop the history list folds, with a button in the workspace header to open it again; like the menu, this is remembered in the browser (`useStoredFlag`).
- **Reason:** Eilaf asked for this (2026-12-24).
- **Tests:** `src/test/app-shell.test.tsx`.

## 49. Only web search is on by default
- **Date:** 2026-12-24
- **Decision:** general and health claims both start with web search (with reverse image search, which is part of it) and every other tool off, including OCR when an image is attached. The fact-checker switches on what they need. Replaces the defaults in #45.
- **Reason:** Eilaf asked for this (2026-12-24).
- **Tests:** `src/test/claim-types.test.ts`.

## 50. Pause button and deleting claims
- **Date:** 2026-12-24
- **Decision:** a running check has a "Pause" button under its live step; it stops after the current step and shows "Resume" (`run-pause.tsx`). A pause that waits for a decision keeps its own card. Every claim in the AI workspace's history, and the user's own claims on the history page, have a bin button with a confirmation (`delete-claim.tsx`): deleting is permanent. Both go through the app's server to DEFAME (DEFAME DECISIONS.md #73), which must be running; only the claim's owner can delete it.
- **Options:** delete through DEFAME (chosen: it stops a running check and removes the files) / delete the row from the browser (files would stay behind).
- **Reason:** Eilaf asked for this (2026-12-24).
- **Tests:** `src/test/pause-and-delete.test.tsx`.

## 51. The geolocation result is always shown
- **Date:** 2026-12-25
- **Decision:** when geolocation was switched on for a claim with an image, its result appears in the verdict card and the Review panel (`image-location.tsx`), also when it is inconclusive or failed: the likeliest countries with their shares, marked as a country-level estimate that proves nothing. DEFAME now always runs it when it is on (DEFAME #76).
- **Reason:** Eilaf asked why geolocation did not work and agreed to this (2026-12-25). The result was saved but shown nowhere since the Report page was removed.
- **Tests:** `src/test/report.test.tsx`.

## 52. ELA removed from the image checks
- **Date:** 2026-12-25
- **Decision:** the Error Level Analysis card, its label and its run option are gone (DEFAME #77). ELA results saved for older claims are kept in the database but not shown. Replaces the ELA parts of #33 and #37.
- **Reason:** Eilaf asked for this (2026-12-25).
- **Tests:** `src/test/claim-types.test.ts`.

## 53. Possible places with map links in the geolocation result
- **Date:** 2026-12-28
- **Decision:** the geolocation card also lists up to 3 possible places as Google Maps links (DEFAME #78), best guess first and without percentages, with a note that they are often wrong and that a photo without the screenshot around it works better. Older claims show the countries only.
- **Reason:** Eilaf asked for a tool that finds a specific place (2026-12-28).
- **Tests:** `src/test/report.test.tsx`.

## 54. Landmark name, satellite, Street View and Google Earth links
- **Date:** 2026-12-28
- **Decision:** each possible place in the geolocation card has links to the map, satellite view, Street View and Google Earth; a landmark recognised by Google Vision comes first with its name (DEFAME #79). Extends #53.
- **Options:** links (chosen: free, no key) / a satellite map inside the app (needs a Google key and a billing account).
- **Reason:** Eilaf asked how to use Google Earth or satellite images for the specific place (2026-12-28).
- **Tests:** `src/test/report.test.tsx`.

## 55. Possible places show which tools agree
- **Date:** 2026-12-29
- **Decision:** each possible place in the geolocation card says how many of the 4 tools suggest it, which ones, the clue in the photo, and whether Google Maps knows it (DEFAME #80). A place from the photo's clues opens in Google Maps by its name, since its coordinates are an estimate. Older claims look as before. Extends #53 and #54.
- **Reason:** Eilaf asked for Google Maps, GeoCLIP and StreetCLIP to work together (2026-12-29); in DEFAME's test, places that 2 or more tools suggest were right far more often.
- **Tests:** `src/test/report.test.tsx`.

## 56. Community Forensics card in the image checks
- **Date:** 2026-12-29
- **Decision:** a separate "AI-generated image detection (second opinion)" card beside Reality Defender and TruFor (DEFAME #81), run by the existing "Image checks" switch. It shows the score and the general note that it is an estimate, with no "AI" or "real" label.
- **Database:** `20261229100000_community_forensics_image_check.sql` allows the new `check_type`. Until it is applied the new result cannot be saved, so its card is missing; the other checks are not affected.
- **Options:** its own card (chosen) / inside Reality Defender's card / its own switch. For low scores Eilaf chose the score only, over "Inconclusive" with a warning about compression.
- **Reason:** Eilaf asked for this model and chose these options (2026-12-29).
- **Tests:** `src/test/image-checks.test.tsx`, `claim-types.test.ts`.

## 57. The photo's GPS data and an address search
- **Date:** 2026-12-29
- **Decision:** a place from the photo's own GPS data is shown first in the geolocation card, with a note that anyone can edit it (DEFAME #82). An address search under the card, and on the `/geospatial` page instead of raw JSON, lists up to 5 places with map, satellite, Street View and Google Earth links and OpenStreetMap's credit. It searches only when asked, as OpenStreetMap's policy requires.
- **Reason:** Eilaf asked to add these two parts of ayaT32's `Geolocation-optional` branch (2026-12-29).
- **Limits:** the image half of the `/geospatial` page still calls `/geospatial/verify`, which DEFAME does not have; the page is not in the menu.
- **Tests:** `src/test/address-search.test.tsx`, `report.test.tsx`.

## 58. C2PA and metadata removed from the image checks
- **Date:** 2026-12-29
- **Decision:** the "Provenance and Content Credentials (C2PA)" card, its label and its run option are gone (DEFAME #83). Results saved for older claims are kept in the database but not shown. Replaces the provenance parts of #33.
- **Reason:** Eilaf asked for this (2026-12-29).
- **Tests:** `src/test/claim-types.test.ts`.

## 59. Plain names and scores in words for the image checks
- **Date:** 2026-12-29
- **Decision:** the cards no longer show the tools' names. Reality Defender is "كشف الذكاء الاصطناعي – الفحص الأول" (AI check 1), Community Forensics "الفحص الثاني" (AI check 2) and TruFor "أماكن التعديل في الصورة" (Edited areas in the photo). A score is written as a sentence with its number, e.g. "Few signs of AI (2%)": few below 30%, unclear from 30% to 70%, strong above 70%. A note says that the percentage is not the share of the image that is AI-made or edited, and that no score proves anything. Replaces the score-only display of #56.
- **One language:** a card is all Arabic or all English. The first check's labels are translated; its "AUTHENTIC" is shown as "found no clear signs", never as authentic. The server's error messages are English and name the tools, so the card shows a short reason instead; the full message stays in `image_checks.error`.
- **Options:** the names, the sentence (or the number with a note only) and hiding the tool names were Eilaf's choices (2026-12-29).
- **Limits:** the 30% and 70% limits are ours, not the tools'. In our test, strongly compressed AI images often scored low (DEFAME #81). A technical problem has to be looked up in the database.
- **Tests:** `src/test/image-checks.test.tsx`.

## 60. The image's location in its own box
- **Date:** 2026-12-29
- **Decision:** in the result, the location estimate and the address search are in a bordered box with a title and a status badge, like the image checks' cards. Its content is unchanged. The review panel keeps its own layout.
- **Reason:** Eilaf asked for this (2026-12-29).
- **Tests:** `src/test/image-checks.test.tsx`.

## 61. Trending topics stay for 24 hours
- **Date:** 2026-12-29
- **Decision:** leaving `/trending-topics` and coming back shows the same topics for 24 hours; only the refresh button collects new ones before that (DEFAME #84). The filters and sort are remembered in this browser. While a refresh runs, or if it fails, the last saved topics stay on the page with a short message. Replaces the refresh part of #46.
- **Reason:** Eilaf asked for this (2026-12-29).
- **Limits:** after 24 hours, or for filters not used before, opening the page still collects new topics by itself. Saved topics are shared by all users with the same filters. The older `/trends` page is unchanged and still loses its results.
- **Tests:** `src/test/trending-page.test.tsx`.

## 62. Trending topics from news sites and Google searches, with GDELT as the second choice
- **Date:** 2026-12-29
- **Decision:** the source list on `/trending-topics` has two choices: "News sites and Google searches" (default, DEFAME #85) and "GDELT (slower)". The default shows two separate lists: topics several news headlines share (with the number of articles and sites) and Google's daily trending searches (with rough numbers and countries). They are never merged.
  - The default covers the past 24 hours only and has no change over time, so those choices appear with GDELT only; the user's GDELT choices are kept. The country filter picks the country of the Google searches; without one, six Arab countries are read.
  - Its notes and messages are in the page's language.
- **Reason:** Eilaf asked (2026-12-29) for a faster source as the default while keeping GDELT available.
- **Limits:** the first refresh takes under a minute (22 seconds when tested). An answer for other filters is never shown for the current ones.
- **Tests:** `src/test/trending-page.test.tsx`.

## 63. Trending topics: every supported country, found by typing
- **Date:** 2026-12-29
- **Decision:** the country filter is a list with a search box (`components/country-select.tsx`). It takes the name in Arabic or English, forgiving hamza, ta marbuta and a leading "ال". It lists every country the chosen source supports (`lib/trending/countries.ts`): 125 for Google searches, over 200 for GDELT. The Arab countries come first.
  - Without a choice, Google searches cover the 17 Arab countries Google has, not 6.
  - A country the source doesn't have is not offered; the saved choice is kept for the other source.
- **Reason:** Eilaf asked (2026-12-29) for all countries, with a search by typing.
- **Limits:** Google has no daily trends for some countries, e.g. Sudan, Somalia and Mauritania; GDELT does.
- **Tests:** `src/test/trending-page.test.tsx`.

## 64. The team activity assistant answers real questions
**Replaced by #67.**
- **Date:** 2026-12-29
- **Decision:** `components/team-assistant.tsx` sends the question to DEFAME, whose AI returns filters (DEFAME #87). `lib/team-assistant/answer.ts` then finds the people and counts the checks in plain code, and links the matching claims. The answer always shows whom and which days it counted; the week starts on Sunday.
  - A name matches a first or last name, email or employee ID, or one letter off for names of 4 letters or more. An unknown name or an unclear question gets a message, not the team's total.
  - Only managers can ask; the server checks the role again.
- **Limits:** it counts only checks the account may read. In the current database a manager reads their own and published checks, because `20261123130000_management_all_claim_activity.sql` (all checks) is not in effect. The assistant doesn't change that.
- **Tests:** `src/test/team-assistant.test.tsx`.

## 65. Managers can read every check, but not act on private drafts
- **Date:** 2026-12-29
- **Decision:** `20261229120000_managers_read_all_checks.sql` adds three read rules for the role `manager`: all claims, all reports, all claim photos. It removes nothing and changes no data; the undo is in the file. Eilaf runs it in Supabase.
  - The app's server lets a manager answer pauses, pause or run image checks only on their own claims and published ones (`lib/factcheck/access.ts`). Before, whoever could read a claim could do so, which would now include drafts.
  - It replaces `20261123130000_management_all_claim_activity.sql`, which uses the role's old name `admin` and can't run on the current database.
- **Reason:** Eilaf asked (2026-12-29), so the team assistant and the Management page cover the whole team.
- **What managers see:** drafts appear on the Management page as "Private draft" and in the team assistant. History, Reports and Analytics still show managers published checks only. Assistants connected through the app's MCP tools read with the manager's rights, so they see drafts too.
- **Limits:** the backend already let managers read every check's steps and correct its OCR text.
- **Tests:** `src/test/access.test.ts`. The SQL was not run on a test database.

## 66. Trending topics: one short list
- **Date:** 2026-12-31
- **Decision:** news topics and Google searches are in one list of up to 30 rows instead of two columns (replaces that part of #62). A row shows the title, its source and one or two numbers; a click opens the description, similar searches and links. The number cards, source chips and first/last seen times are gone. The period, missing sites and limits are under "About this data", closed at first.
  - The two sources take turns and rows have no rank number: article counts and search numbers mean different things, so they can't be ranked together.
  - Sudan is in the default source's country list and shows news only, with a line saying why (DEFAME A89).
- **Reason:** Eilaf asked for one list with as little information as possible, the top 30 topics, and Sudan (2026-12-31).
- **Tests:** `src/test/trending-page.test.tsx`, `src/test/trending-topics.test.ts`.

## 67. A help chatbot in the menu instead of the team activity assistant
- **Date:** 2026-12-31
- **Decision:** «المساعد» / "Help" is an icon in the main menu (also when it is folded, and in the header on phones), for everyone. It opens a chat that slides in from the side opposite the menu (`components/help-chat.tsx`). The page stays usable, so steps can be followed while reading them. The conversation is kept while moving between pages and lost on reload or sign-out. The box on the Team activity page and its code are gone (#64).
  - **Its name is Conan** («مساعدك كونان» / "Your assistant Conan"). Eilaf chose the line under the question box: a small bot that is still learning and is sorry in advance for mistakes. It replaces the notice that questions go to OpenAI and shouldn't hold private information; Conan still says that an external AI service answers, if asked.
  - It answers from `lib/help-chat/guide.ts` only; the names of tools, choices and phases there come from the app's own lists. **Change the guide when a screen changes.**
  - The server finds the person's role and drops suggested pages that the role can't open. Sent to the model: the question, up to 4 earlier turns, the page's name without the claim's id, the role and the guide (DEFAME A90).
- **Options:** replace the team questions (chosen, as asked) / keep both in one chat. Searching a person's checks is on the Management page.
- **Reason:** Eilaf asked for it (2026-12-31).
- **Tests:** `src/test/help-chat.test.tsx`.

---

# From Eilaf's version (`main`)

Both versions were written at the same time, so the numbers 46 to 60 exist twice: above for Aya's decisions, below for Eilaf's.

## 46. A pause after the search: check the sources, change the search
- **Date:** 2026-12-21
- **Decision:** a fourth review choice, **After the search** (`search`), for general claims; it is greyed out while Health is chosen. The claim stops once the first searches were read and ranked, and `SearchPauseCard` shows every search with its sources (ticked = used for the verdict) and what the image tools found. The fact-checker can continue, run their own searches (reword one in place or add new ones, at most 3 at a time) or guide the Planner; at most 3 changes per claim.
  - **One rule, stated at the top of the card:** ticked = used for the verdict, unticked = not used; every source starts ticked, and each says which it is. An unticked source offers "Don't show again" and an optional reason. (A first version named *replaced* and *removed* sources and said that a replaced one may come back; Eilaf found that confusing, 2026-12-21. DEFAME still tells them apart, #71 there.)
  - Rewording a search unticks its sources at once, and a line above them says why; sources of other searches stay ticked. At the next pause, a search emptied this way says that the fact-checker chose not to use its sources, not that nothing was found.
  - A removed source offers **This page** (default) or **The whole site**, with the site's address (e.g. jamhara.com), so it is clear that hiding facebook.com hides every Facebook post. A hidden site takes all its sources out; ticking one of them lets the site back in. (Added after a real run: another page of a blocked page's blog appeared.)
  - "Finish this claim without pauses" keeps the changes made to the sources.
- **Code:** the rules are in `src/lib/factcheck/search-pause.ts` (no React), the card in `search-pause-card.tsx`; the frame all pause cards share moved to `pause-frame.tsx`.
- **Database:** `supabase/migrations/20261221100000_search_pause.sql` allows the new mode, pause and action values; no row changes. The new searches and removed sources are saved as text in `human_decisions.feedback`. Until it is applied, a claim with this choice can't be started.
- **Options:** the reworded search's sources unticked at first (chosen) / all ticked / all unticked; blocking a source by giving a reason only / a separate **Don't show again** button (chosen: no hidden rule).
- **Reason:** Eilaf's choices (2026-12-21); DEFAME's side: DEFAME DECISIONS.md #71.
- **Not yet:** the removed sources are listed in the downloaded report, not in the Review panel. The image tools (matches gallery, crop, text removal) come next.
- **Tests:** `src/test/search-pause.test.tsx`.

## 47. A gallery of the images found by reverse image search
- **Date:** 2026-12-21
- **Decision:** at the pause after the search, a reverse image search shows the pictures it found (`image-gallery.tsx`), each linking to its page: "Same image", "Cropped or edited versions", and "Similar images, maybe of something else", which is closed at first. They are for the fact-checker only; the agent never sees them (DEFAME DECISIONS.md #73).
- **Loading:** pictures come straight from their websites, without telling them which page asked (`no-referrer`), and only when scrolled to. If a site blocks it, a note and the link stay.
- **Options:** similar images in their own group / only without matches / never. Loading: from the websites / small copies in Supabase.
- **Reason:** Eilaf's choices: exact and partial matches are rare, similar images are nearly always there but can be mistaken for the same event.
- **Tests:** `src/test/search-pause.test.tsx`.

## 48. A stop button
- **Date:** 2026-12-21
- **Decision:** a check that is queued, running or waiting has a "Stop" button in its header (`stop-button.tsx`). It asks for confirmation, because a stopped check can't be continued. The check is then shown as "Stopped", and "Start again" makes a new one with the same settings.
- **Who:** whoever may read the claim, the same rule as answering a pause.
- **DEFAME:** needs `POST /claims/{id}/stop` (DEFAME DECISIONS.md #74). No migration: the status `cancelled` already existed.
- **Options:** with or without a confirmation; in the header / next to the status line (scrolls out of view).
- **Reason:** Eilaf asked for it.
- **Tests:** `src/test/stop-button.test.tsx`.

## 49. Research only: a check without an AI verdict
- **Date:** 2026-12-21
- **Decision:** the mode menu starts with "What should the AI do?": *Full fact-check* (default) or *Research only*, in which DEFAME searches and writes a neutral summary of the sources, without a verdict, a stance per source or the Reviewer (DEFAME DECISIONS.md #75). It ends as "Research ready" (`research-card.tsx`): summary, sources, report.
- **The fact-checker's own verdict** can be added on that card at any time, with a reason, and changed later; every version is kept in `human_decisions` (`pause = 'research'`) and the latest is the claim's verdict. The database function `add_research_verdict` saves it, so DEFAME need not be running; it refuses full fact-checks. The downloaded report stays the research report.
- **Pauses:** only "After the search" can be ticked with it (Eilaf's choice). A pause that doesn't apply is hidden, not greyed out; the same for "After the search" on health claims.
- **General claims only** (Eilaf's choice): the menu doesn't show the switch for a health claim, and DEFAME refuses it. Switching to Health makes it a full fact-check; the choice comes back with General.
- **No verdict is no longer shown as "Not enough information":** the badge says "No verdict" for claims without one (research only, stopped, still running). NEI means that a check was made and didn't settle the claim.
- **Migration:** `20261221120000_research_only.sql` (one column, one function, one more allowed value). Full fact-checks work without it.
- **Options:** as in DEFAME #75. The switch: in the mode menu / as a fifth tick among the pauses (it isn't a pause) / its own button in the full toolbar.
- **Reason:** Eilaf's choices: the AI does the preliminary searches and the fact-checker decides.
- **Tests:** `src/test/research-only.test.tsx`.

## 50. The image pause: search again with another image
- **Date:** 2026-12-22
- **Decision:** with "After the search" on a general claim with an image, a second pause comes after the reverse image search ("Check the reverse image search results", DEFAME DECISIONS.md #78). It is the search pause's card, with the found images and their pages; instead of new words, "Search with another image" opens an editor (`image-editor.tsx`):
  1. choose the image: the claim's own or one the search found;
  2. crop it by dragging a box, and/or "Remove text": DEFAME finds the text (Google Vision) and the fact-checker clicks the boxes to paint over (they turn red).
  The browser only collects boxes; DEFAME downloads and edits the image, so it also works with images whose website doesn't let them be shown here (those can be searched with as they are). The claim's own image can't be searched unchanged again. At most 3 image searches per claim. The text pause before it says that the reverse image search comes next; without that note it looked as if the claim had none.
- **Migration:** `20261222100000_image_pause.sql` lets `human_decisions` store the `image` pause and answer.
- **Options:** as in DEFAME #78. Where the editing happens: boxes in the browser, edited by DEFAME (works for every image) / edited in the browser on a canvas (impossible for most found images: their websites forbid reading them) .
- **Reason:** Eilaf's choices; DEFAME already holds the claim's image and the Google key.
- **Tests:** `src/test/image-pause.test.tsx`.

## 51. Research only for health claims too
- **Date:** 2026-12-25
- **Decision:** "Research only" is in the mode menu for health claims too (DEFAME DECISIONS.md #79). Its one pause is "After the search", with a health hint ("after the search of trusted health sites"); there is no image step for health claims. A full health check still has no pause after the search (#46). Switching between general and health keeps the chosen output.
- **Options:** as in DEFAME #79.
- **Reason:** Eilaf's choice.
- **Tests:** `src/test/research-only.test.tsx`.

## 52. A repeated image search: newest first, marked
- **Date:** 2026-12-25
- **Decision:** at the image pause, the newest image search comes first. Each is titled with the image it used: "The agent's search for the claim's image", or "Your image search 1: the claim's image, 8 text box(es) removed, cropped". A repeated search says what it found that the earlier ones didn't ("1 new page(s) and 3 new image(s)") or that it found nothing new, and its new images are tagged "New".
- **Options:** newest first, with titles and "New" tags (chosen) / keep the order, add titles and scroll to the new search.
- **Reason:** in a real run the fact-checker's edited image was searched (one new page), but both searches had the same title and the page opened on the first one, so it looked as if the search hadn't run. Eilaf's choice.
- **Tests:** `src/test/image-pause.test.tsx`.

## 53. Block a site for every claim
- **Date:** 2026-12-25
- **Decision:** "Don't show again" on a removed source has three choices: "This page", "The whole site, in this claim" and "The site, in every claim" (DEFAME DECISIONS.md #80). The last needs a reason (at least 3 characters) and says that the whole team is affected. The interface saves it in `blocked_sites` when the answer is sent (`answerPause`); DEFAME gets the site in `block_sites` for this claim and reads the list when each later claim starts. A new page, "Blocked sites" (in the menu for everyone), lists each site with its reason, who blocked it, when and on which claim; the person who blocked it, or a manager, can unblock it (the database enforces this).
- **Migration:** `20261225100000_blocked_sites.sql` adds the table and its access rules.
- **Options:** as in DEFAME #80.
- **Reason:** Eilaf's choices.
- **Tests:** `src/test/search-pause.test.tsx`.

## 54. Confirm the email at sign-up; Google sign-in through Supabase
- **Date:** 2026-12-25
- **Decision:** creating an account sends a confirmation email. The page then says "Check your email", with a button to send the link again (after 60 seconds); signing in before confirming shows the same. The link signs the person in and opens the app ("Your email is confirmed"); an expired or used link says so. Google sign-in uses Supabase's own Google provider (`supabase.auth.signInWithOAuth`) instead of Lovable's broker, which only works for apps on Lovable Cloud. Anyone may still create an account, by email or Google, and gets the fact-checker role (the existing trigger); Google has already checked the address. Existing accounts are unaffected.
- **Settings (not in code, see `SIGN_IN_SETUP.md`):** in Supabase, "Confirm email" on, Gmail SMTP as the sender, the app's address in the redirect URLs, and the Google provider with an OAuth client from Google Cloud Console.
- **Options:** sender: Gmail SMTP with an app password (chosen) / Resend (needs a domain) / Supabase's built-in sender (only to the Supabase team's addresses, a few an hour). Google: Supabase's provider (chosen) / keep Lovable's. Who: anyone (chosen) / invited addresses only / certain domains. After the link: signed in, to the app (chosen) / back to sign in.
- **Reason:** Eilaf's choices. Until now accounts were confirmed automatically (no email), and the Google button could not work with this Supabase project.
- **Tests:** `src/test/sign-up.test.tsx`.

## 55. Hide the Google button until the Google app is published
- **Date:** 2026-12-25
- **Decision:** the sign-in page no longer shows "Continue with Google". The code stays (#54) and comes back with `VITE_GOOGLE_SIGN_IN=true` in `.env` (then restart the dev server). Google is still switched on in Supabase, and the Google Cloud project "Fatabyyano sign-in" stays in Testing.
- **Options:** hide the button behind a setting (chosen) / delete the Google code / keep the button with a test-user list (up to 100 people; anyone else gets Google's "access blocked").
- **Reason:** Google lets anyone sign in only once the app is published, which needs a home page and a privacy policy on a domain the team owns; on localhost it can't be published. Eilaf chose to remove the button rather than show one most people can't use. Turn it back on after hosting: add the two links and the domain on Google's Branding page, publish, set the variable (see `SIGN_IN_SETUP.md`).

## 56. The blocked-sites page is for managers only
- **Date:** 2026-12-26
- **Decision:** only managers see "المواقع المحظورة" (in the menu, the page, and the database's rules) and only they can unblock a site. Fact-checkers can still block a site for every claim at the pause after the search, with a reason (#53); they just don't see the list. Changes #53's rule that the person who blocked a site could unblock it. Migration `20261226100000_blocked_sites_managers.sql`.
- **Options:** only the page (chosen) / blocking and the page (fact-checkers could no longer block for every claim) / only unblocking (everyone sees the list).
- **Reason:** Eilaf's choice: for now, managers look after the team's list.

## 57. Image checks and forensics tools start switched off
- **Date:** 2026-12-26
- **Decision:** on a general claim, the + menu now starts with only web search, reverse image search and OCR on. "فحوص الصورة" (AI detection, C2PA provenance, ELA, TruFor) and the agent's metadata reader and manipulation detector start off; the fact-checker can switch any on per claim. Health claims are unchanged (already off, OCR only with an image). DEFAME does the same when no tools are sent (DEFAME DECISIONS.md #81).
- **Options:** image checks + agent forensics off (chosen) / only the image checks off / everything optional off, OCR too.
- **Reason:** Eilaf's choice, for now: faster and cheaper claims, and fewer results the fact-checker has to weigh.

## 58. The image pause shows a collage's photos and lets the fact-checker fix them
- **Date:** 2026-12-29
- **Decision:** when DEFAME searched each photo of a collage or screenshot on its own (DEFAME DECISIONS.md #91), the image pause groups the found images per photo ("الصورة 2 من 3") and the image editor gets a third tool, "الصور": the photos as numbered boxes; × removes one, dragging marks a missed one (up to 4), "ابحث بالصورة كاملة" searches the whole image instead. The answer carries `panels` (`[]` = the whole image). Marking photos and cropping exclude each other.
- **Options:** fix the photos at the image pause (chosen) / automatic photos only, with the existing crop tool.
- **Reason:** the model's boxes can miss a photo or include the post's text; the fact-checker can see and fix that before spending searches.

## 59. Two pause choices: after the search, after the verdict
- **Date:** 2026-12-29
- **Decision:** the composer offers only "بعد البحث" and "بعد الحكم" (DEFAME DECISIONS.md #93). "بعد الخطة" is gone; "عند الخلاف" is part of "بعد الحكم", whose card shows both verdicts when the agent and the Reviewer disagree ("راجع الحكم: الوكيل والمراجع مختلفان") and asks for the label with a reason. Saved modes with the old choices are read as the new ones (`plan` → nothing, `disagreement`/`supervised` → `verdict`).
- **Reason:** Eilaf's choice: fewer, clearer choices; the plan came before any evidence.

## 60. The image pause shows the image each search was run with
- **Date:** 2026-12-29
- **Decision:** above an image search's results, the image pause shows the image the search was actually run with ("بُحث بهذه الصورة"); for a collage, each photo as it was searched, above what was found for it (DEFAME DECISIONS.md #94). The images come from the claim owner's folder in `claim-images` through signed links (`searched-image.tsx`).
- **Reason:** Eilaf wants to see what was searched, not only the results, especially when the system cut the photos out itself.
