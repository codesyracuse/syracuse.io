# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

syracuse.io is the front door to Syracuse's tech community: monthly meetups, a local Slack, and a monthly email. It's run by CODE Syracuse, a 501(c)(3). The site is static Astro on Cloudflare Workers. What the site is for, and how to judge a change to it, is in `docs/goal.md`; read it before changing pages or adding features. The site itself is the record of copy and page structure; there is no separate spec.

## Commands

```bash
npm run build        # Build to ./dist/ (client output is dist/client)
npm run preview      # Serve the build locally at http://localhost:4321
npm run lint         # ESLint and Prettier check
npm run format       # Prettier --write
npm test             # Playwright: builds, previews, then runs unit + e2e
npx playwright test tests/e2e/home.spec.ts   # one file
npx playwright test --project=unit           # logic tests only, no browser
```

`npm run dev` works (it runs in workerd, like the build). Tests always build and preview rather than use the dev server; run them with `CI=true npm test` so Playwright starts its own server instead of reusing one on :4321. If dev shows `process is not defined`, that's Astro's logger hiding a real error inside workerd: run `astro dev logs` or build + preview to find it.

Playwright needs Chromium once: `npx playwright install chromium`.

Astro 7.4+ backgrounds `astro dev` and `astro preview` on its own when it detects an AI agent (`AI_AGENT`, `CLAUDECODE`). Agents should pass `--ignore-lock` to keep them in the foreground, and stop leftovers with `astro dev stop` / `astro preview stop`. The Playwright `webServer` command already does this.

## Architecture

### Rendering

`output: "static"`, prerendered in workerd (the adapter default) with the `nodejs_compat` flag in `wrangler.jsonc`, which the iCal parser needs. Images are optimized at build time (`imageService: "compile"`). Don't switch to `prerenderEnvironment: "node"`: it splits dev across two runtimes and breaks the `/_image` endpoint (`Could not import cloudflare:workers`). A daily CI run rebuilds and deploys so the next event, the job board and expiring sponsors stay current without commits. URLs have no trailing slash or extension (`build.format: "file"`); use `cleanPath()` from `src/lib/site.ts` on `Astro.url.pathname`, which includes `.html` at build time.

### Events

Events come from iCal feeds listed in `src/config/events.ts`; adding Luma later means adding a line there. `src/lib/events/` is the pipeline: `parse.ts` (iCal to events), `dedupe.ts` (same Syracuse calendar day + normalized title, prefer the concrete numeric event id, manual entries win), `series-match.ts` (each series' `match` field), `index.ts` (fetch, merge, enrich, and the helpers pages use), `format.ts` (all date formatting, always `America/New_York`). A dead feed or non-calendar response throws and fails the build, so the previous deploy keeps serving. A live feed with nothing upcoming is normal between runs of a series: the build passes, pages show their nothing-scheduled state, and e2e tests of the next date skip (`hasNextEvent()` in `tests/e2e/next-event.ts`), so CI keeps deploying. Pages never hardcode "Meetup"; the label comes from `PROVIDER_LABELS` by provider.

Every upcoming event in an active series gets its own page at `/{series}/{YYYY-MM-DD}` (`src/pages/[series]/[date].astro`), which is what posts, emails and QR codes should link to. Hero buttons, the nav RSVP and event rows link there through `eventLinkAttrs()`, untracked; the page's own "RSVP on …" buttons (`rsvpOptions()`, which adds the UTM params) are the tracked `rsvp_click`. An event with no page links straight to its platform via `rsvpUrl()` and is tracked there. Dedupe keeps one RSVP link per platform from every merged entry, so a manual `events` file with the feed event's exact title and day can add a Luma link (or a `TBD(mike)` placeholder until the listing exists) and a note, its body, shown as "This month" on the page.

Meetup's feed has no `LOCATION`; the venue comes from the event's series.

### Content (markdown, `src/content/`, schemas in `src/content.config.ts`)

| Collection | One file is                             | Notes                                                                           |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| `series`   | a meetup series                         | Builds `/{slug}` only when `active: true`. Body is the page prose.              |
| `venues`   | a place we meet                         | Not a directory.                                                                |
| `sponsors` | a host, event sponsor or annual partner | `start`/`end` windows; expired ones disappear at build.                         |
| `photos`   | a photo                                 | `show` lists where it appears; captions always carry month + year.              |
| `events`   | a manual event                          | Overrides the feed for the same day and title; can add `rsvp` links and a note. |

Date-only YAML values (`event_date: 2026-10-13`) parse as UTC midnight. Compare them with `calendarDay()` / `localDateKey()` from `lib/events/format.ts`, never as instants.

Anything with nothing to show renders nothing (no "0 jobs", no empty sections). Jobs is hidden from the nav when no job is active.

### Jobs (not in this repo)

Job listings are never committed. The `jobs` collection's loader (`src/lib/jobs-source.ts`) reads a CSV at build time from `JOBS_CSV_URL`: the "publish to web" CSV of the curated tab of the jobs spreadsheet, with columns `title, company, location, work_mode, url, added, long_distance, promoted` (`added` is `YYYY-MM-DD`; the yes/no columns take `yes`) and, optionally, `pay` (`$92k-$160k`, `$20-$28/hr`) and `clearance` (`Secret clearance`, `US citizens only`), filled in only when the employer's posting states them. The rest are optional too: `posted` (the day the employer posted it, `YYYY-MM-DD`; blank when their page doesn't say, never the day we found it), `job_type` (`full-time`, `part-time`, `contract`, `temporary`, `internship`), `description`, `company_url`, `company_bio` and `closed_on`. Curation happens in the spreadsheet; the site shows every row that tab returns. Rows missing a required field, or whose `url` isn't http(s), are skipped; a missing column, an HTML answer or a failed fetch fails the build, so the previous deploy keeps serving. Unset, there are no jobs. A role drops off 60 days after `added` as a safety net; promoted roles come first, then newest. `/jobs` groups roles into "Around Syracuse" and "Worth the drive" (`long_distance`). In CI `JOBS_CSV_URL` is a repository variable passed to production and preview builds; the e2e build uses made-up roles from `tests/fixtures/jobs.ts`. Parsing is in `src/lib/jobs-csv.ts` with unit tests.

A role with a `description` gets its own page at `/jobs/{company}-{title}` (`src/pages/jobs/[slug].astro`), and the board links there; a role without one links straight to the employer's posting. The description is our own summary, never copied text, in plain text with `## ` headings and `- ` lists (`src/lib/job-description.ts`); its first paragraph is the meta description. The page carries `JobPosting` markup for Google's job search only when `jobPostingJsonLd()` has everything Google requires, including `posted`. Pay stays out of the markup because Google takes `baseSalary` only from employers. A role that leaves the board takes its page with it, and the address answers 404 through `src/pages/jobs/404.astro` (Cloudflare serves the nearest `404.html`), which is how Google wants closed jobs handled; don't redirect old job addresses to `/jobs`.

A role with a `closed_on` date (`YYYY-MM-DD`, the day its listing was found gone) stays on the board with a "Closed" tag, below the open roles and out of the counts. It has no apply link, no `JobPosting` markup and no sitemap entry. The spreadsheet decides when it comes down, at the weekly refresh; 10 days after `closed_on` it drops off anyway, in case a refresh is missed. A `closed_on` that isn't a date hides the row, so a closed role never shows as open.

### Placeholders (`TBD(mike)`)

Facts only Mike can supply render as a visible placeholder via `<Tbd value label />` (or the literal string `TBD(mike)` in content and `src/lib/site.ts`). `src/integrations/build-guard.mjs` runs after every build: it always fails on an incomplete HTML page, and with `STRICT_TBD=1` it fails if any `TBD(mike)` remains. CI sets `STRICT_TBD=1` only for the production deploy, so previews can carry placeholders but production cannot.

### Analytics

`src/scripts/analytics.ts` loads GA4 and the Google Ads tag only when `PUBLIC_GA_MEASUREMENT_ID` / `PUBLIC_ADS_ID` are set at build time, after page load, and never when Do Not Track or Global Privacy Control is on. Conversions are `rsvp_click`, `slack_click`, `email_signup`, `sponsor_contact`, fired from `data-track` attributes (and any link to `/slack`); `job_click` (with `company`) is a plain GA event for any link to an employer's posting. Ads labels come from `PUBLIC_ADS_CONVERSIONS`, JSON like `{"rsvp_click":"AW-123/abc"}`. In CI all three are GitHub repository variables, passed only to the production build. `src/scripts/join-form.ts` submits the /join form and dispatches `syracuse:track` (`join_signup`, plus `email_signup` when the email box is ticked). Keep `/privacy` in sync with whatever is loaded.

### /join

The only on-demand routes are `POST /api/join` (`src/pages/api/join.ts`) and `/api/join/review` (`src/pages/api/join/review.ts`), both `prerender = false`; everything else stays static. The logic is in `src/lib/join/handle.ts`, which takes a `fetch` so unit tests never reach Buttondown, Turnstile, Slack or Resend. A filled honeypot field or a submit under 2.5 s gets a fake "thanks". With `TURNSTILE_SECRET_KEY` set, the token must verify. Newsletter signups from an Eastern browser time zone (`src/lib/join/eastern.ts`) go straight to Buttondown's API, which sends its confirmation email; Slack requests, other time zones and anything Buttondown blocks become a Slack message (the review queue) posted to `SLACK_REVIEW_WEBHOOK_URL`, which can be an incoming webhook or a Workflow Builder webhook trigger; a trigger also gets each detail as its own variable (`email`, `wants`, `reasons`, `time_zone`, `location`, `newsletter`, `heard`, `ties`, plus `text` and `review_url`). With `JOIN_REVIEW_SECRET` set, each message links to `/api/join/review?t=...`, a signed link that expires after 30 days (`src/lib/join/token.ts`), so nothing is stored between the message and the click. Opening it only shows the request; its Approve and Deny buttons POST, so Slack's link previews can't act on it. The page also shows what's public about the address (`src/lib/join/lookup.ts`): Gravatar, GitHub (profile email, then commit author email), a disposable-domain list and the domain's MX record, all under one 4 s deadline, and nothing found is stored. Keep `/privacy` in sync with what it checks. Approve adds newsletter requests to Buttondown and emails Slack requests the invite link through Resend's API (`src/lib/join/review.ts`, `src/lib/join/resend.ts`), from `JOIN_EMAIL_FROM` (default `CODE Syracuse <hi@syracuse.io>`, whose domain must be verified in Resend), with an idempotency key so a second press doesn't send twice. If `RESEND_API_KEY` or `SLACK_INVITE_URL` is missing or the send fails, the page offers the reviewer the same email ready to send instead. An incoming webhook also gets a short note saying what happened, including whether the invite was emailed. Nobody gets the Slack invite link without a reviewer's Approve. If the queue or Buttondown isn't configured, the person is told to email us rather than being dropped. Secrets are Worker secrets (`wrangler secret put`), locally `.dev.vars`: `BUTTONDOWN_API_KEY`, `SLACK_REVIEW_WEBHOOK_URL`, `JOIN_REVIEW_SECRET`, `SLACK_INVITE_URL`, `RESEND_API_KEY`, `JOIN_EMAIL_FROM` (optional), `GITHUB_TOKEN` (optional, a token with no scopes; without it the review page skips GitHub), `TURNSTILE_SECRET_KEY` (optional). `PUBLIC_TURNSTILE_SITE_KEY` is a build-time repository variable. Never post to Buttondown from the page itself.

### Redirects and deploy

Exact redirects are in `astro.config.mjs` (`/slack` goes to `/join?want=slack`; the Slack invite link is never in the repo, only in the `SLACK_INVITE_URL` Worker secret that the review page reads). Wildcards are in `public/_redirects`; the adapter appends its own rules to that file. `wrangler.jsonc` sets `not_found_handling: "404-page"`. CI (`.github/workflows/ci.yml`) lints, builds, tests, and deploys `dist/server/wrangler.json` on pushes to `main` and on a daily schedule. Same-repo pull requests upload a non-strict preview version (`--preview-alias pr-{number}`) and comment the preview URL on the PR. A `keepalive` job re-enables the workflow on each scheduled run, because GitHub disables schedules in public repos after 60 idle days.

### Brand and styling

The brand kit is `docs/brand/` (December 2026): read `BRAND.md` and look at `preview.png` before any UI or styling work, and check the result against its section 9 (patterns to avoid). If `BRAND.md` marks something Open, ask instead of deciding. The kit stays exactly as delivered; Prettier ignores it.

- **Colors** come from the kit, not from this repo: `tailwind.config.mjs` reads `docs/brand/tokens.json` for the Tailwind names (`paper`, `cream`, `sand`, `amber`, `orange`, `ember`, `rust`, `brown`, `muted`, `espresso`) and `src/styles/global.css` imports `tokens.css` for the `--cs-*` variables. Don't add colors. A lighter tint is an opacity on a token (`text-cream/70`, `border-cream/20`). Anything on an orange or amber fill is espresso. No white, no black.
- **Light and dark:** the site follows the visitor's system setting (`prefers-color-scheme`); there is no toggle. Anything that sits on the page background uses a role name, not a kit name, and `tailwind.config.mjs` maps each role to a light and a dark kit color: `page` (paper / espresso), `band` (sand / brown, the mid-page band and closing contact strips), `ink` (espresso / cream: text, rules, card borders; hairlines are `border-ink/20`), `soft` (muted / cream at 70%, secondary text), `link` (rust / amber, links and accent text). The header, hero and footer are espresso in both modes and keep the kit names (`bg-espresso`, `text-cream`, `text-amber`). So `text-espresso` in a page body is a bug unless it sits on an orange or amber fill. Print is always light.
- **Logos** are imported straight from `docs/brand/logos/`; never redraw or recolor them. The brackets lockup is the site logo (header, favicon, `og.png`). The codesyracuse lockup appears where the nonprofit is named: footer, `/codes`, the printed `/sponsor` packet. A logo for dark backgrounds that can be printed carries `logo-on-dark` and sits next to a hidden `logo-print` light version.
- **Names:** prefer "CODE Syracuse" for the nonprofit in copy, with the legal name "Coalition of Digital Engagement in Syracuse, Inc." where one is needed. "CODES" is the casual short form and is fine where it already is (the `/codes` URL and nav link, the JSON-LD alternate name); don't hunt it down.
- **The kit governs look, not content.** Its notes on wording, page structure and calls to action (the names table, section 8) are background. Copy, navigation and layout are decided here and change over time.
- **Type:** JetBrains Mono (self-hosted through `@fontsource/jetbrains-mono`, weights 500 and 700) for nav, buttons, labels, dates and data, section headings (`.section-title`) and the big hero dates (`.date-display`). Prose and page titles are Archivo (`@fontsource-variable/archivo`, one variable file covering every weight), which Mike picked in December 2026 for the body face the brand guide leaves Open. The fontsource files leave out ← and →, so `src/assets/fonts/` holds those two glyphs cut from each font and `global.css` adds them to the two families; keep it that way or every arrow falls back to a device font. Archivo's word space is narrow, more so in bold, so `global.css` adds word spacing for prose and headings and resets it for mono.
- **Devices:** the three bands (`.bands`, in `BaseLayout` under the dark header and hero) appear once per page and nowhere else. `.bar-list` gives a list the short rounded bars as markers.
- `public/og.png` is drawn by `node scripts/make-og.mjs`; rerun it after a brand or tagline change. `favicon.svg`, `favicon.png` and `codesyracuse-icon.png` are copies from the kit; `apple-touch-icon.png` is the brackets mark on a paper square.

Tailwind 3.

`/sponsor` doubles as the printable sponsorship packet. The `@media print` block in `global.css` hides navigation, turns the dark bands light and keeps `.tier` cards whole; a link with `data-print-url` prints that URL after itself. The community numbers on `/codes` and `/sponsor` are `COMMUNITY_STATS` in `src/lib/site.ts`, rounded down with an "as of" month; bump them by hand.

## Gotchas

- If you delete the **last** file in a content folder, also delete `node_modules/.astro/data-store.json`; otherwise the old entry lingers locally (CI is unaffected).
- Astro trims whitespace at line breaks next to inline elements; use `{" "}` where Prettier splits a sentence around a link or component.
- Keep `@astrojs/cloudflare` current with Astro's minor version. Adapter 14.1 under Astro 7.4 silently stopped emitting build-time images, so `<Image>` pointed at `/_image`, which 404s on this static deploy. A home test checks that the photo is a built `/_astro/*.webp` file that loads.

## Adding things

- **A series:** add `src/content/series/{slug}.md` (copy `open-hack.md`) and, if it meets somewhere new, a `venues` file. Set `match` so feed events are assigned to it. It gets its own page at `/{slug}` and a card on home.
- **A host or sponsor:** add `src/content/sponsors/{slug}.md`; set `kind`, and `event_date` for an event sponsor.
- **A job:** add it to the jobs spreadsheet and include it in the curated tab; the next daily build picks it up. Never add job data to this repo.
