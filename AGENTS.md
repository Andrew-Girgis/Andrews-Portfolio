# AGENTS.md

Guidance for coding agents and AI code reviewers working on this repo.

The project has two deployables:

1. **Site**: an Astro v5 static site with React islands, hosted on Netlify at `girg.is`.
2. **`sierra-api`**: a Cloudflare Worker (Hono) in `api/` that powers live Sierra chat and Cal.com booking. Netlify proxies the API routes listed in `netlify.toml` to it. The Worker still serves an AI greeting, but the v4 site doesn't request it.

## Commands

Use a current Node 22 release to match CI. Install dependencies separately at the repo root (`SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm ci` to use prebuilt sharp binaries) and in `api/` (`npm ci`).

### Site (repo root)

- `npm run dev`: Astro dev server on **port 8080** with simulated chat. `PUBLIC_CHAT_DEMO=false npm run dev` uses the live chat client and proxies `/api/` to `http://localhost:8788` (`astro.config.mjs`).
- `npm run build`: static Astro build to `dist/`, without a Netlify adapter.
- `npm run preview`: preview the production build
- `npm run lint`: ESLint (`eslint.config.js`) skips generated output, including `.astro/`, `.netlify/`, `.wrangler/` and `dist/`.
- `npm run knowledge:reindex`: prepares Sierra's RAG index from `api/knowledge/manifest.json`. The default dry run calls Cohere with `COHERE_API_KEY` and writes files to `api/knowledge/generated/`. For an offline dry run, use `npm run knowledge:reindex -- --skip-embed`. Never apply those files: the vectors contain only zeros.
  - `--apply` replaces the D1 knowledge tables, upserts the vectors and deletes vectors whose chunks are no longer in the corpus. `--local` targets local D1 only, not Vectorize.
- `npm run test` has no root test suite and exits with an error by design.

### Worker (`cd api`)

- `npm run dev`: `wrangler dev` on **port 8788**. `RAG_DB` and `VECTORIZE` are remote even in development (`api/wrangler.toml`).
- `npm run test`: Vitest unit tests (`*.test.ts` next to the source)
- `npm run typecheck`: `tsc --noEmit`
- `npm run test:smoke` / `npm run test:redteam`: hit a running API (`API_BASE_URL`, default `http://localhost:8788/api`)
- `npm run deploy`: `wrangler deploy` (production; don't run it unless asked)
- D1 migrations live in `api/migrations/`. Apply them with `wrangler d1 migrations apply sierra-db`.

## Site architecture

`src/layouts/BaseLayout.astro` wraps every page, including the 404. It owns head metadata, edition controls, margins, navigation, mythology cards and the default page chat. It loads GA only in production outside demo mode.

### Pages and navigation

| Route | Key | Figure | Source under `src/pages/` |
|---|---|---|---|
| `/` | H | Icarus | `index.astro`: bio, `SocialLinks.astro`, inline chat and `SummaryActions.astro` (Ask your AI) |
| `/services/` | S | Sisyphus | `services.astro`: expandable entries for website development and drone photography and videography |
| `/writing/` | W | Odysseus | `writing/index.astro`: groups `writing/*.md` by category, newest first within each group |
| `/projects/` | P | Prometheus | `projects.astro`: expandable entries from `src/data/projects.ts`, filtered with `src/data/projectCategories.ts` |
| `/resources/` | — | Hermes | `[section].astro`: built only when `PUBLIC_FEATURE_RESOURCES` is exactly `"true"` (`src/config/featureFlags.ts`) |
| 404 | — | Ariadne | `404.astro`: large numerals and a drawn thread that links to Home; `noindex`, no chat |

- `src/lib/nav-shortcuts.ts` reads `data-shortcut` from the main links in `BaseLayout.astro`. It skips editable fields, composition, Ctrl/Meta/Alt combinations, open dialogs, the edition picker and the mythology card. W on an article returns to the Writing index.
- Writing always builds. Articles use `src/layouts/Article.astro`. Quote the ISO `date` and set `category` to `publication`, `research` or `essay` for the index. See `README.md` for frontmatter.
- The weekly `update-projects` workflow opens PRs against `src/data/projects.ts`, and Sierra's RAG index reads it.
- Path alias `@/` maps to `src/` (`astro.config.mjs`, `tsconfig.json`).

### Journal editions and artwork

- `src/data/editions.ts` defines four editions (`ink`, `fineliner`, `fresco`, `stipple`). `traitsForFigure()` resolves the art set for each figure. The `drawn` table lists the figures each set covers; the others fall back to `ink`. `stipple` covers all six active site figures (the four main pages plus Resources and the 404). Edition IDs and art folders are different: Fresco uses `atlas` on Home but `ink` on Resources.
- `src/components/Editions.astro` sets the `<html>` data attributes before first paint. It uses `?edition=` if present, otherwise the saved `journal-edition` in `localStorage`. An unknown or retired ID opens Manuscript. The picker updates the URL and emits `journal:edition`. `data-mode` defaults to light; `theme` stores the mode separately.
- `src/styles/journal.css` defines paper, ink, type (Bodoni Moda) and layout. `src/styles/editorial.css` styles the bio and articles. `src/styles/stippling.css` turns rules, underlines and small icons into dots on pages with `stipple` art. PostCSS runs Autoprefixer, not Tailwind (`postcss.config.js`). `SummaryActions.css` uses `public/fonts/handwriting.woff2` for copy feedback.
- `Logo.astro` puts the logo in the toolbar on every page. `src/lib/logo/` animates it with GSAP: `brain.ts` decides how the head moves, `head-svg.ts` draws it, and `dots.ts` loads only when `data-edition` is `stipple`. The logo stays dotted even when a figure falls back to ink. The load animation plays once per session. If the resting pose changes, update the still in `Logo.astro` and `src/styles/logo-dots.svg`.
- `Margins.astro` renders decorative, `aria-hidden` artwork from `public/sketches/`. It checks for optional MP4s in `motion/` at build time. On the 404, `AriadneCrown.astro` draws the constellation Corona Borealis in place of the diagram. `scripts/stipple-diagrams.py` redraws the `sky/` diagrams in dots and `scripts/draw-figure-video.py` renders every `stipple` clip from the finished drawings. Both run locally, with no paid calls. `src/lib/diagram-video.ts` handles playback, edition changes and reduced motion.
- `MythologyPopups.astro` adds a separate button and popover only for figures in `src/data/mythology.ts`. `src/lib/mythology-popups.ts` positions them against the painted figure and handles hover, clicks and Escape. Keep the trigger outside the artwork. Styles are in `src/styles/nav-mythology.css`.

### Inline chat

- Home mounts its own `client:load` chat around the bio. Other pages get `PageChat.astro` below the header by default. `Article.astro` disables that instance and puts one inside the article header instead. The 404 opts out entirely.
- `PageChat.astro` selects the prompt and back label by path. It uses `client:afterload`, registered in `astro.config.mjs` and implemented in `src/lib/client-afterload.ts`, to hydrate after window load and an idle period. `nav-mythology.css` hides the page content while the thread is open.
- `src/config/chatDemo.ts` selects `ChatDemo.tsx` (simulated replies, no API calls) or `JournalChat.tsx` (live Sierra). Both use `JournalInput`, `ConversationLog`, `ReplyLoader` and `usePrefill.ts`. Preserve text and caret position when the island hydrates.
- `JournalChat.tsx` passes an inline view to `src/components/ui/sierrachatbot.tsx`. It streams SSE from `/api/chat` and drives the booking flow through `/api/booking/*`. Booking state types are in `src/lib/sierra-booking.ts`.

### Legacy files

The old React entry points, underscore pages and ASCII hero are gone. `src/components/ui/sierrachatbot.tsx` still contains the floating launcher and welcome bubble, but v4 uses only its inline view. Don't build new work on the launcher. The module still imports `button.tsx` and `input.tsx`. Check live page imports, both chat modes, dynamic artwork paths and the knowledge manifest before removing files.

## Worker architecture (`api/`)

- Entry point `api/src/index.ts` sets up a Hono app with CORS (`ALLOWED_ORIGINS`) and body-size limits.
  - `GET /api/greeting` (`greeting.ts`): short AI greeting for Toronto time and Canadian holidays, cached in KV (`GREETING_CACHE`).
  - `GET /api/health` (`health.ts`)
  - `POST /api/chat` (`chat.ts`): RAG plus OpenAI streaming over SSE. History is stored in D1. `allowsBookingTool()` in `chat.ts` decides whether to offer `offer_booking` from `chat-tools.ts`. Traces go to Langfuse (`langfuse.ts`).
  - `POST /api/booking/drafts`, `.../:draftId/slot`, `.../:draftId/confirm`, `DELETE .../:draftId` (`booking.ts`, `cal.ts`): a draft-based booking flow against the Cal.com API.
- Bindings (`api/wrangler.toml`): D1 `DB` and `RAG_DB` (both `sierra-db`), Vectorize `VECTORIZE` (`sierra-knowledge`, Cohere `embed-v4.0`, 1024-d), KV `GREETING_CACHE`, rate limiters for chat, booking search and booking confirm.
- `RAG_BACKEND = "cloudflare"` is the live path (Cohere + Vectorize + D1). The Supabase path in `chat.ts`/`supabase.ts` is a fallback.
- Abuse controls: per-IP rate limiters, a per-day AI budget (`usage-limits.ts`, table `ai_usage_daily`), and per-session message limits in `chat.ts`.
- **Turnstile** (`turnstile.ts`): Sierra is browser-only. The `requireHuman()` middleware guards `/api/chat` and `/api/booking/*`.
  - A valid `X-Turnstile-Token` header (checked against Cloudflare `siteverify` for action `sierra` and an `ALLOWED_ORIGINS` hostname) verifies the session for 2 hours (table `verified_sessions`).
  - Booking confirm uses `requireHuman({ fresh: true })`, so it needs a new token every time.
  - The client side is `src/lib/turnstile.ts` (an interaction-only widget) plus `sierraFetch` in `sierrachatbot.tsx`, which retries once on `turnstile_required`.
  - Widget: "girg.is Sierra (Spin)", managed mode.
- The system prompt is in `api/src/system-prompt.ts`. User input, history, page metadata and retrieved content are passed to the model as **untrusted data**. Keep it that way.
- `api/knowledge/manifest.json` selects curated files in `api/knowledge/sources/**` plus `src/data/projects.ts`. Update Andrew's desk setup in `api/knowledge/sources/workspace/workspace-setup.md`. Only Sierra uses this document.

## Deployment

- **Netlify** builds the site with `npm run build` and publishes `dist/` (`netlify.toml`). `netlify.toml` proxies `/api/greeting`, `/api/health`, `/api/chat` and `/api/booking/*` to `https://sierra-api.andrew-girgis.workers.dev`. Host and short-link redirects are in `public/_redirects`.
- The **Worker** is deployed manually with `cd api && npm run deploy`. Secrets are set with `wrangler secret put`, never in `wrangler.toml`.
- **GitHub Actions**:
  - `ci.yml` runs two independent Node 22 jobs on pull requests. Both run `npm ci`; only the site install sets `SHARP_IGNORE_GLOBAL_LIBVIPS=1`. The site runs `npm run lint` and `npm run build` at the root. The Worker runs `npm run test` and `npm run typecheck` in `api/`.
  - `release-please.yml` runs on pushes to `main`
  - `update-projects.yml` runs every Monday and opens a PR on `auto/update-projects`
- **Code review** is done by Codex (`chatgpt-codex-connector`); comment `@codex review` on a PR to request one. There is no comment-triggered agent workflow.

## Environment variables and secrets

- Site (build time, public): `PUBLIC_FEATURE_RESOURCES` enables Resources. Chat defaults to demo in dev and live in production. Set `PUBLIC_CHAT_DEMO=false` to test the Worker in dev or `PUBLIC_CHAT_DEMO=true` to build a static demo.
- Worker secrets: `OPENAI_API_KEY`, `COHERE_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL`, `CAL_API_KEY` (or `CAL_COM_API_KEY`), `TURNSTILE_SECRET_KEY`, plus optional `SUPABASE_*` for the fallback. Non-secret vars are under `[vars]` in `api/wrangler.toml`.
- Local Worker dev: put `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (Cloudflare's always-pass test secret) in `api/.dev.vars`, which is gitignored. In dev the site uses the matching test site key automatically, and the smoke/red-team scripts send the dummy token `XXXX.DUMMY.TOKEN.XXXX`.
- Turnstile site key (public): `PUBLIC_TURNSTILE_SITE_KEY`, defaulting to the production key in `src/lib/turnstile.ts`.
- Actions secrets: `OPENAI_API_KEY`, used by `update-projects.yml` (`GITHUB_TOKEN` is automatic).
- Never expose a secret to the client. Only `PUBLIC_*` variables may be read in `src/`.

## Conventions

- **Loose TypeScript on the site** (`noImplicitAny: false`, `strictNullChecks: false`, `noUnusedLocals: false`). ESLint's `@typescript-eslint/no-unused-vars` is off. This is intentional; don't "fix" it by tightening the config.
- Prefer Astro components for anything that doesn't need client-side JS. Use `client:visible` rather than `client:load` for below-the-fold islands.
- Read `DESIGN.md` before you change UI, styles, artwork or motion. It covers editions, colour tokens, type, layout, Stippling and the pre-ship checklist. Update it when the design changes.
- Match the journal aesthetic: use plain headings, the edition's paper and ink tokens, and the artwork in the margins.
- Canadian context: Toronto time zone, Canadian holidays and Canadian spelling in user-facing copy.
- Commit messages and PR titles should follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`) so Release Please can version releases. Don't bump `package.json` `version` by hand.
- `.gitignore` ignores `*.md` except `README.md`, `DESIGN.md`, `AGENTS.md`, `CLAUDE.md`, `SECURITY.md`, `api/knowledge/**/*.md` and `src/pages/writing/*.md`. A new Markdown file outside these exceptions needs an explicit `!` rule to be tracked.

## UI checks

Before you report a popup, card or layout change as done, check it in a real browser:

- at 1280×800, a short desktop window, a narrow desktop window and a mobile width
- popups and cards don't cover the artwork
- Escape closes a popup, and it stays closed
- text typed before hydration is kept
- a mobile-only fix leaves the desktop layout unchanged

## Writing style for PRs and comments

Write all PR titles, PR descriptions and comments in ASD-STE100 Simplified Technical English (STE). This rule applies to review comments, replies to review comments and issue comments. It also applies to automated reviewers such as Codex.

- Write short sentences. Use a maximum of 20 words in an instruction and 25 words in a description.
- Write one instruction in each sentence. Use the imperative form, for example "Apply the migration."
- Use the active voice.
- Use one word for one meaning. Use the same term for the same thing each time.
- Write a maximum of six sentences in each paragraph.
- Write file paths, function names, commands and other code names exactly as they are in the code.
- Keep the Conventional Commits prefix (`feat:`, `fix:`) at the start of PR titles.

## Code review guidelines

When reviewing a PR, prioritise in this order:

1. **Security and abuse.** Secrets must stay server-side. Any endpoint that calls a paid API (OpenAI, Cohere) or acts on a third party's behalf (Cal.com bookings, emails, invites) needs rate limiting and abuse protection, and should count against the daily budget *after* cheap validation. Validate request bodies, use parameterised D1 queries, and keep CORS limited to known origins. Workflows triggered by comments or PRs must not expose secrets to untrusted users; pin third-party actions.
2. **Prompt-injection boundaries in Sierra.** Anything from the user, the page or retrieval must be passed as untrusted data, never put into the system prompt. Tool calls (booking) must stay gated on the intent classifier and server-side validation.
3. **Correctness.** Booking drafts must keep their status transitions and idempotency. SSE streams must always end with `done` or `error`. Time zone handling should use `Intl` with an explicit zone.
4. **Performance.** Watch HTML size (don't inline large ASCII/SVG blobs), use Astro image optimisation for photos, hydrate islands as late as possible, and avoid new heavy client dependencies.
5. **Accessibility and SEO.** One `<h1>` per page, alt text, keyboard-reachable controls, `prefers-reduced-motion` for animations, and correct head metadata in `BaseLayout.astro`.
6. **Hygiene.** No new code in legacy files, no committed build output (`dist/`, `.astro/`, `.netlify/`, `.wrangler/`) or `.DS_Store`, and no large media in git.

Don't flag the intentional loose TypeScript settings or unused variables.

Write review comments in STE. See "Writing style for PRs and comments".
