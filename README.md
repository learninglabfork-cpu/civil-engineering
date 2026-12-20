# UK Civil Engineering Hub

A static website with two sections:

- **News.** UK civil engineering, planning and infrastructure policy, imported daily from official open sources and sorted by sub-sector, content type and nation.
- **Foundational Knowledge.** 25 original articles across Design, Construction, and IFC & digital, with worked examples, a glossary and example IFC/IDS files.

It is built with Astro, TypeScript and Tailwind CSS, searched with Pagefind, and deployed to GitHub Pages by GitHub Actions. There is no database, no server, no paid API and no secret.

> **Status.** Every Knowledge article is marked *Draft: awaiting engineer review*. The site gives general information only. It is not a substitute for professional engineering judgement or the current standards.

Read these first:

- [`SOURCES.md`](SOURCES.md): every source considered, its licence, robots.txt position and what the site does with it.
- [`PLAN.md`](PLAN.md): the approved build plan.

## Contents

- [Setup](#setup)
- [Commands](#commands)
- [Deployment](#deployment)
- [How the news pipeline works](#how-the-news-pipeline-works)
- [Adding a news source](#adding-a-news-source)
- [Adding or changing a Knowledge article](#adding-or-changing-a-knowledge-article)
- [Checks](#checks)
- [Link checking](#link-checking)
- [Project layout](#project-layout)

## Setup

You need Node.js 22.12 or later and npm. For the IFC checks you also need Python 3.11 or later.

```bash
npm ci
```

```bash
npm run dev
```

The dev server prints its local address. The site lives under `/civil-engineering/`.

To set up the IFC validation (optional):

```bash
python3 -m venv .venv && . .venv/bin/activate && pip install ifcopenshell ifctester
```

### Environment notes

- **Behind an HTTP proxy.** Node's built-in `fetch` ignores `HTTPS_PROXY` unless you set `NODE_USE_ENV_PROXY=1`. Set it when running `fetch-news` or `check-links` behind a corporate or sandbox proxy.
- **Playwright browser.** The end-to-end tests use Playwright's Chromium. If you already have a matching Chromium elsewhere, point to it with `PW_CHROMIUM_PATH=/path/to/chromium` instead of running `npx playwright install chromium`.
- **Base path.** The site is built for `https://<owner>.github.io/civil-engineering/`. Override this with the `SITE_URL` and `BASE_PATH` environment variables at build time. The deploy workflow sets both from the Pages configuration.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local development server |
| `npm run build` | Static build into `dist/`, then the Pagefind search index |
| `npm run preview` | Serve the built `dist/` |
| `npm run fetch-news` | Fetch new items from every source, then re-classify everything |
| `npm run fetch-news -- --offline` | Re-classify stored items without fetching (use after editing `config/`) |
| `npm run fetch-news -- --only=govuk,orr` | Fetch only the listed adapters (by `id`) |
| `npm run fetch-news -- --full` | Ignore previous run dates and backfill the full 12 months |
| `npm run check` | Type check (`astro check`), lint (ESLint) and unit tests (Vitest) |
| `npm run verify-calcs` | Recompute every worked-example value and confirm the article shows it |
| `python3 scripts/validate-ifc.py` | Validate the example IFC files and run the IDS against them |
| `npm run e2e` | Playwright tests at 375 px and 1440 px (run `npm run build` first) |
| `npm run check-links` | Check every external link in `dist/` and the news data |

## Deployment

The site deploys to GitHub Pages from the `main` branch.

1. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Merge to `main`. The **Deploy** workflow (`.github/workflows/deploy.yml`) then runs the checks, builds the site and publishes it.

Workflows:

| Workflow | Trigger | What it does |
|---|---|---|
| `deploy.yml` | Push to `main`, manual, or called by `update-news.yml` | Check, verify calculations, build, deploy to Pages |
| `update-news.yml` | Daily at 05:23 UTC, or manual (with an optional full refetch) | Fetch news, run the tests, commit changed data as `github-actions[bot]`, then redeploy |
| `ci.yml` | Pull requests and pushes to other branches | Check, verify calculations, build, IFC validation, Playwright tests (screenshots uploaded as an artifact) |
| `link-check.yml` | Weekly, Monday 06:41 UTC, or manual | Full external link check; the report is uploaded as an artifact |

Scheduled workflows run only on the default branch, so the daily news update starts once this code is on `main`.

The action versions in the workflows (`actions/checkout@v5`, `actions/setup-node@v5`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v4`, `actions/deploy-pages@v4`, `actions/upload-artifact@v5`) could not be checked against GitHub from the development environment. If a run fails because a version does not exist, change it to the latest major version shown on that action's GitHub page.

## How the news pipeline works

```
adapters (scripts/adapters/*)  →  data/raw/<adapter>.json   (raw facts, merged across runs)
                               →  classify (config/*.yaml)  →  src/data/news/items.json     (last 12 months)
                                                            →  src/data/news/archive/<year>.json
                                                            →  src/data/news/meta.json      (per-source status)
```

- **Incremental.** Each adapter fetches from its last successful run minus 7 days. A failing source keeps its last good data and is shown with its error on the Sources page. The run fails only if every source fails.
- **Validated.** Every item is checked against a Zod schema (`src/lib/schema.ts`). Invalid items are dropped and listed in `data/excluded.json`, which is not committed.
- **Deduplicated** by canonical URL, then by a normalised title and date.
- **Licences.** For OGL sources, the publisher's own description is shown, trimmed to 40 words and labelled "Publisher's summary". For every other source only the title, publisher and date are shown. No article text is ever stored.
- **Classification** is rule-based and lives in `config/classification.yaml`: keywords for sub-sectors, content types, nations, relevance rules for broad departments, and exclusions. `config/overrides.yaml` corrects individual items by URL.

To fix a misclassified item, add an override, or adjust a keyword, then run:

```bash
npm run fetch-news -- --offline
```

## Adding a news source

1. **Check the source first.** Read its terms, licence and robots.txt, and record the result in `SOURCES.md`. Only import a source whose terms allow it. Keep to its crawl delay. If the licence does not allow reuse of descriptions, set `licence: 'title-only'`.
2. **RSS or Atom feed.** Add an entry to `FEED_SOURCES` in `scripts/adapters/rss.ts`:

   ```ts
   {
     id: 'example-body',            // unique, kebab-case
     name: 'Example Body',          // shown to readers as the publisher
     feedUrl: 'https://example.gov.uk/news/rss.xml',
     homepage: 'https://example.gov.uk/news',
     licence: 'OGL-3.0',            // or 'title-only' when reuse of descriptions is not permitted
     nations: ['scotland'],         // optional: nations implied by the source
     crawlDelaySeconds: 5,          // optional: from robots.txt
   },
   ```

3. **A GOV.UK organisation.** Add `{ slug, name }` to `GOVUK_ORGANISATIONS` in `scripts/adapters/govuk.ts`. Confirm the slug at `https://www.gov.uk/api/organisations/<slug>`. For a large department, also add its slug to `broadOrganisations` in `config/classification.yaml` so that only infrastructure items are kept.
4. **Anything else.** Write an adapter in `scripts/adapters/` that implements `Adapter` from `scripts/lib/types.ts`. Use `fetchText` or `fetchJson` from `scripts/lib/http.ts`. They set the project user agent, keep a delay between requests to the same host (set a longer one with `setHostDelay` if robots.txt asks for it) and retry on failure. Register the adapter in `ADAPTERS` in `scripts/fetch-news.ts`, and add fixture-based tests in `tests/`.
5. **Optional defaults.** Add a default sector and nations for the source under `organisations` in `config/classification.yaml`, for example `example-body: { sector: water, nations: [scotland] }`.
6. **Show it to readers.** Add the source to `IMPORTED` in `src/data/sources.ts`. This drives the Sources page and its attribution. Then fetch only that source:

   ```bash
   npm run fetch-news -- --only=example-body
   ```

7. Check the items it produced in `src/data/news/items.json` and `data/excluded.json` before committing.

## Adding or changing a Knowledge article

Articles are MDX files in `src/content/knowledge/<area>/<slug>.mdx`. The areas are `design`, `construction` and `digital`. Each area has at least eight articles, and `order` must run 1, 2, 3… within the area without gaps; the tests enforce this.

### Frontmatter

The schema is in `src/content.config.ts`, and `astro check` and the build reject anything that does not match.

This excerpt is from `design/limit-state-design.mdx`, shortened:

```yaml
---
title: Limit state design
area: design
order: 1                          # 1, 2, 3… within the area, no gaps
definition: One sentence.         # exactly one sentence
whyItMatters: Why a practising UK engineer needs this.
status: draft                     # change to "reviewed" only after an engineer has reviewed it
lastReviewed: 2026-12-20
related:                          # other article ids
  - design/loads-and-load-combinations
relatedTerms:                     # at least two; each must exist in the glossary
  - Partial factor
  - Characteristic value
references:                       # at least two, https only
  - title: Eurocodes portal
    publisher: European Commission Joint Research Centre
    url: https://eurocodes.jrc.ec.europa.eu/
standards:
  - id: BS EN 1990:2023
    title: Eurocode. Basis of structural and geotechnical design
    url: https://knowledge.bsigroup.com/products/eurocode-basis-of-structural-and-geotechnical-design
    status: current               # current | revision-in-progress | superseded | withdrawn
    note: Where the status came from, and anything the reader should check.
---
```

### Body

Every article has these sections, in this order. The tests check the headings.

1. `## Explanation`, 500–900 words of original text
2. `## Worked example` or `## Practical example`
3. `## Common mistakes`

Rules:

- Write in British English, in your own words. Never reproduce text, tables or figures from BSI, ISO or CEN standards. Describe what a standard covers and link to its product page.
- Do not quote clause numbers, values or dates that you have not confirmed in an open source or on the publisher's product page.
- Check each standard's status on its BSI product page, and give the date you checked it.
- Diagrams are inline SVG with `role="img"`, a `<title>` and description linked by `aria-labelledby`, and colours from the CSS variables, so they work in dark mode.

### Worked calculations

Every number in a worked example must be reproduced in `scripts/verify-calcs.ts`. Add an entry to `CALCS` for the article, with the inputs, the computation and the exact text the article displays. Then run:

```bash
npm run verify-calcs
```

The command fails if a recomputed value does not match, or if the article does not contain the expected text.

### Glossary

Glossary terms live in `src/content/glossary/terms.yaml`. Each term has a definition, the article that explains it and optional `seeAlso` terms. Every `relatedTerms` entry in an article must exist in the glossary, and every `seeAlso` must name another term. The tests check both.

### IFC examples

The example files are in `public/examples/`. If you change one, or an article that refers to IFC entities, run:

```bash
python3 scripts/validate-ifc.py
```

## Checks

Run these before committing:

```bash
npm run check && npm run verify-calcs && npm run build
```

```bash
npm run e2e
```

The end-to-end tests cover these at mobile (375 px) and desktop (1440 px) widths:

- the home page;
- news filters, including combinations, the URL, reload and Clear;
- keyboard-only filtering;
- the sector, policy and archive pages;
- search;
- the skip link and theme toggle;
- an article's draft banner and glossary links;
- the glossary.

They also check that no page scrolls horizontally. Screenshots are saved in `test-results/screenshots/`.

Accessibility was checked during development with axe-core (WCAG 2.2 AA, light and dark modes, both widths) and Lighthouse. These are not part of the automated suite; re-run them after visual changes.

## Link checking

```bash
NODE_USE_ENV_PROXY=1 npm run check-links
```

This checks every external link in the built site and the news data. It sends one request at a time to each host, with a delay between them, and writes `reports/link-check.md` and `reports/link-check.json`. Use `--skip-news` to check only site links, or `--only=<host>` to check one host.

Some hosts block automated requests, so the checker lists their links for manual checking instead of failing:

- iso.org
- buildingSMART sites
- parliament.uk pages (Bills are checked through the Bills API instead)
- architecture.com
- RIBA
- the UK BIM Framework
- steelconstruction.info
- ICE
- IStructE
- Ofwat
- gov.scot
- the National Infrastructure Planning site

Check those links by hand when you review the site.

## Project layout

```
config/                     classification rules and manual overrides
data/raw/                   raw items per adapter (committed, so runs are incremental)
public/examples/            example IFC 4.3 and IDS files
scripts/adapters/           one adapter per source type
scripts/lib/                fetch, parse, classify and validate helpers
scripts/fetch-news.ts       news pipeline entry point
scripts/verify-calcs.ts     worked-example verification
scripts/validate-ifc.py     IFC and IDS validation
scripts/check-links.ts      external link checker
src/content/knowledge/      25 MDX articles
src/content/glossary/       glossary terms
src/data/news/              processed news (current, archive, per-source status)
src/data/sources.ts         source register for the Sources page
src/pages/                  routes
tests/                      unit and content tests (Vitest)
e2e/                        browser tests (Playwright)
```

## Licences and attribution

- News descriptions from GOV.UK, legislation.gov.uk, devolved administrations and regulators are reused under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). UK Parliament Bills are shown by title only until the Open Parliament Licence position for the Bills API is confirmed. Each item links to its publisher.
- Knowledge articles, diagrams and example files are original to this project. Standards are referenced, not reproduced.
- No official logos are used. Nothing on the site implies endorsement by any organisation it links to.
