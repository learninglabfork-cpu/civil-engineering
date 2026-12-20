# Build plan: UK Civil Engineering Hub

Status: **approved with defaults on 20 December 2026 and built**. Decision 1: OGL publisher summaries only. Decision 2: minimal Transport Scotland adapter. Decision 3: GitHub Pages via Actions. See `README.md` for how to run it and `SOURCES.md` for the source research.

## Sitemap

```
/                               Home: latest by sub-sector, policy highlight, three knowledge entry points
/news/                          All news, newest first; filters ?sector=…&type=…&nation=… (combinable, in URL)
/news/sector/<sector-slug>/     One page per sub-sector (10), same filters for type and nation
/news/policy/                   "Latest policy": type = Policy & regulation (+ Standards & guidance)
/news/archive/                  Items older than 12 months, by year/month
/knowledge/                     Overview of the three areas
/knowledge/design/              8 articles
/knowledge/construction/        8 articles
/knowledge/digital/             8 IFC & digital articles
/knowledge/<area>/<slug>/       Article pages
/glossary/                      A–Z, terms link to articles
/search/                        Pagefind (also opened from header shortcut)
/sources/                       Sources, licences, link-only news pages, OGL attribution
/about/                         Purpose, review status, disclaimer, accessibility statement
```

Filters work without JavaScript as plain links: sector pages are static, and the `/news/` filters progressively enhance a static list with `data-` attributes and `URLSearchParams`.

## Data model

`src/data/news/items.json`, archive files `src/data/news/archive/<year>.json`, and `src/data/news/meta.json`, all validated by a shared Zod schema in `src/lib/schema.ts`:

```ts
NewsItem {
  id: string                 // sha1 of canonical URL
  title: string
  summary: string | null     // ≤ 40 words; null when licence/description doesn't allow
  summaryOrigin: 'publisher-description-ogl' | null
  sourceId: string           // e.g. 'govuk', 'orr-rss'
  sourceName: string         // publishing body, e.g. 'National Highways'
  url: string                // canonical: https, no utm_*, no fragment, no trailing slash
  published: string          // ISO 8601 UTC
  updated: string | null
  sectors: Sector[]          // ≥1; 'cross-sector' when uncertain
  contentType: ContentType
  nations: Nation[]          // 'england' | 'scotland' | 'wales' | 'northern-ireland' | 'uk-wide'
  licence: 'OGL-3.0' | 'OPL-3.0' | 'link-only'
  classification: { rule: string; confidence: 'rule' | 'default' | 'override' }
}
meta.json: { lastUpdated, sources: { [id]: { lastSuccess, lastError, itemCount } } }
```

Classification lives in `config/classification.yaml`. It holds keyword rules per sector and content type with weights, exclusion rules, per-organisation defaults for nation and sector, and a minimum score. Manual overrides go in `config/overrides.yaml`, keyed by URL, where you can force sector, type or nation, or exclude an item. Every item records which rule classified it, and that is shown on hover on the item, so the classification can be checked.

Knowledge articles live in `src/content/knowledge/<area>/*.mdx`. The Zod frontmatter fields are: title, area, definition (one sentence), status (`draft` | `reviewed`, default `draft`), lastReviewed, related[], references[] (title, publisher, url; minimum 2), standards[] (id, title, url, currency: `current` | `revision-in-progress` | `superseded`, note). The article body follows a fixed section order: Why it matters, Explanation, Example, Common mistakes, Related terms. Glossary terms are in `src/content/glossary/*.yaml`.

## Pipeline (`npm run fetch-news`)

- `scripts/fetch-news.ts` runs one adapter per source (`scripts/adapters/*.ts`). Adapters share a fetch helper with a timeout, retries, a descriptive user agent, robots crawl-delay and one request at a time per host.
- If an adapter fails, the pipeline logs a warning and keeps that source's last good items.
- Processing order: canonicalise the URL, deduplicate (preferring the richer record), apply relevance rules, classify, apply overrides, trim the summary to 40 words at a word boundary with an ellipsis, then validate with Zod and write the JSON files.
- On the first run, GOV.UK is backfilled for 12 months using `filter_public_timestamp`. The other sources only expose their latest items. Items older than 12 months move to the archive files and are never deleted.
- GitHub Actions runs daily at 06:17 UTC and on manual dispatch. It runs fetch-news, then tests, then the build. If the data changed, it commits the change and deploys to GitHub Pages. No secrets are needed beyond the built-in `GITHUB_TOKEN`.

## Stages and checks

1. **Scaffold and data pipeline**: Astro, strict TypeScript, Tailwind, ESLint, Vitest. Adapters, classification, deduplication and date parsing, with unit tests that use recorded fixtures. First real fetch.
2. **News UI**: list, filters, sector pages, policy view, archive, "Last updated" time, home page.
3. **Knowledge**: 24 MDX articles, SVG diagrams, IFC snippets, a script that checks the worked calculations, and the glossary.
4. **Search and polish**: Pagefind, dark mode, accessibility, the link checker (with a manual-check list), Playwright at 375 px and 1440 px, Lighthouse, and the README.

`npm run check` runs astro check, ESLint and Vitest after each stage.

## Source problems found

- **Not usable for automated import**: Scottish Government (bot challenge), Ofwat (403), ICE and IStructE (403), CIRIA (restrictive terms), CIHT (no feed), National Infrastructure Planning (robots.txt blocks AI agents; no feed), NISTA pipeline (interactive app only), HSE press site (unreachable; `/PRESS` disallowed), Ofgem (empty feed). These appear as link-only on `/sources/`. GOV.UK still covers Ofwat, Ofgem, HSE, NISTA and Planning Inspectorate output.
- **Scotland coverage is thin.** Only Transport Scotland can be imported (see decision 2).
- **The GOV.UK Search API is unsupported.** It is isolated in its own adapter, with the GOV.UK Atom feeds as an automatic fallback.
- **High volume from the large departments.** Relevance rules will drop most items. I will report the precision I get on the first run.
- **Licences to confirm**: the Open Parliament Licence and Network Rail's terms, which could not be opened from the sandbox.

## Decisions needed

1. **Summaries.** Your rules say both "write summaries in your own words" and "base automated summaries on the source's own description". I propose this split:
   - Automated news summaries reuse the publisher's description for OGL sources only. They are trimmed to 40 words and labelled "Publisher's summary", with OGL attribution.
   - All other sources show the title only.
   - All Knowledge text is original.

   The alternative is to show titles only for all news.
2. **Transport Scotland.** It has no feed, but it is OGL and its robots.txt allows `/news/`. Should I add a minimal list-page adapter that reads only the title, link and date? The alternative is to leave it link-only.
3. **Hosting.** Should I deploy to GitHub Pages from this repository? This needs Pages enabled with the "GitHub Actions" source.
