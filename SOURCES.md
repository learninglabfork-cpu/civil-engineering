# Sources

Research and access tests carried out on **20 December 2026** from the development sandbox, using a plain HTTPS client with a descriptive non-browser user agent. "Tested" means the endpoint was fetched and parsed successfully on that date; it is not a guarantee that it will keep working.

Access methods:

- **API**: structured JSON endpoint.
- **Feed**: RSS or Atom.
- **Link only**: no automated reuse. The site's news page is linked from the Sources page but no items are imported.

Display modes for imported items:

- **Title + summary**: the publisher's own description is reused (trimmed to 40 words) under the Open Government Licence v3.0, with attribution.
- **Title only**: the title and link are shown, with no summary, because the licence does not clearly allow reuse of descriptive text or because the feed has no descriptions.

## 1. Sources used by the news pipeline

| # | Source | URL used | Access | Licence / terms | Sub-sectors | Nation(s) | Tested | Display |
|---|---|---|---|---|---|---|---|---|
| 1 | GOV.UK Search API | `https://www.gov.uk/api/search.json` | API (unsupported by GOV.UK) | OGL v3.0 ([terms](https://www.gov.uk/help/terms-conditions)). robots.txt only blocks `/search/all*` and print pages | All | Mostly England or UK-wide | ✅ Filtering by organisation, `order=-public_timestamp`, `filter_public_timestamp=from:YYYY-MM-DD`, and `fields[]` all work. Returns `title`, `description`, `link`, `public_timestamp`, `updated_at`, `content_store_document_type` | Title + summary |
| 1a | GOV.UK Atom feeds (fallback for #1) | `https://www.gov.uk/search/news-and-communications.atom?organisations[]=<slug>` | Feed | OGL v3.0 | All | As above | ✅ National Highways feed parsed | Title + summary |
| 2 | legislation.gov.uk "new legislation" feed | `https://www.legislation.gov.uk/new/data.feed` | Feed (Atom) | OGL v3.0 (site footer). robots.txt: `Crawl-delay: 5` | Planning & consents (DCOs, harbour and transport orders), Building Safety, Water, Highways | All four nations | ✅ 20 entries. Some entries have no title in the feed, so they are skipped | Title + summary (only where a description exists) |
| 3 | UK Parliament Bills API | `https://bills-api.parliament.uk/api/v1/Bills` | API | Open Parliament Licence (expected). ⚠️ The licence page on parliament.uk could not be opened from the sandbox, so this needs confirming before launch | Policy & regulation (bills) | UK | ✅ JSON returned, sorted by last update | Title only (status/stage as metadata) |
| 4 | Welsh Government announcements | `https://www.gov.wales/announcements/rss` | Feed (RSS) | OGL v3.0 ([copyright statement](https://www.gov.wales/copyright-statement)). Logos excluded | All | Wales | ✅ 100 items. Descriptions are empty, so items are title only. Links carry `utm_` parameters, which are stripped for canonical URLs | Title only |
| 5 | Department for Infrastructure (NI) | `https://www.infrastructure-ni.gov.uk/rss.xml` | Feed (RSS) | OGL v3.0 ([Crown copyright page](https://www.infrastructure-ni.gov.uk/articles/crown-copyright-infrastructure)). robots.txt: `Crawl-delay: 5` | Highways, Water, Rail, Ports, Cross-sector | Northern Ireland | ✅ 10 items only. Feed order is not strictly chronological, and descriptions are long, so they are trimmed | Title + summary |
| 6 | Office of Rail and Road | `https://www.orr.gov.uk/rss.xml` | Feed (RSS) | OGL v3.0 (site footer) | Rail, Highways (ORR monitors National Highways) | GB | ✅ 10 items | Title + summary |
| 7 | Network Rail Media Centre | `https://www.networkrailmediacentre.co.uk/feed/rss` | Feed (RSS) | © Network Rail. Not OGL. Terms are hosted on networkrail.co.uk, which the sandbox could not reach. robots.txt allows all | Rail, Bridges & Structures | GB | ✅ 10 items with short descriptions | **Title only** until the terms are confirmed |
| 8 | British Geotechnical Association | `https://www.britishgeotech.org/feed/` | Feed (RSS, WordPress) | © BGA. No reuse licence found | Tunnels & Geotechnical | UK | ✅ 10 items. Many are awards or events, so relevance rules filter them | **Title only** |
| 9 | Transport Scotland news | `https://www.transport.gov.scot/news/` | ⚠️ No feed found. HTML list page only | OGL v3.0 ([terms](https://www.transport.gov.scot/terms-conditions/)). robots.txt allows `/news/` | Highways, Rail, Ports, Bridges | Scotland | ✅ Page fetched; links are server-rendered | **In use** (approved 20 Dec 2026): `scripts/adapters/transport-scotland.ts` reads only the title, link and date from the list page |

### GOV.UK organisations queried (via #1)

All slugs were confirmed through `https://www.gov.uk/api/organisations/<slug>`. The counts show items published from 20 December 2025 to 20 December 2026, before relevance filtering.

| Organisation | Slug | Status on GOV.UK | Items (12 months) |
|---|---|---|---|
| Department for Transport | `department-for-transport` | live | 1,014 |
| Ministry of Housing, Communities and Local Government | `ministry-of-housing-communities-local-government` | live | 1,729 |
| Department for Energy Security and Net Zero | `department-for-energy-security-and-net-zero` | live | 1,403 |
| Defra | `department-for-environment-food-rural-affairs` | live | 2,064 |
| Environment Agency | `environment-agency` | live | 1,550 |
| National Highways | `national-highways` | exempt (own website) | 20 |
| NISTA | `national-infrastructure-and-service-transformation-authority` | live; parents are Cabinet Office and HM Treasury | 51 |
| Planning Inspectorate | `planning-inspectorate` | live | 250 |
| Building Safety Regulator | `building-safety-regulator` | live; parent is **MHCLG** | 72 |
| HS2 Ltd | `high-speed-two-limited` | live | 73 |
| HSE | `health-and-safety-executive` | exempt | 57 |
| ORR | `office-of-rail-and-road` | exempt | 110 (deduplicated against #6) |
| Ofwat | `the-water-services-regulation-authority` | exempt | 49 |
| Ofgem | `ofgem` | exempt | 15 |

Organisational facts confirmed from the GOV.UK Organisations API:

- The National Infrastructure Commission closed on 31 March 2025, and the Infrastructure and Projects Authority closed on 1 April 2025. GOV.UK lists NISTA as the superseding organisation for both.
- The Building Safety Regulator's parent organisation on GOV.UK is MHCLG.

The large departments (DfT, MHCLG, DESNZ, Defra, EA) publish much unrelated material, such as statistics notices, licensing, farming and benefits. The relevance rules (see PLAN) are essential for these organisations.

## 2. Link-only sources (no automated import)

| Source | URL | Reason |
|---|---|---|
| UK Infrastructure Pipeline (NISTA) | https://www.gov.uk/government/publications/uk-infrastructure-pipeline → `https://pipeline.nista.grid.civilservice.gov.uk/` | The pipeline is an interactive web application. No documented API or download was found. NISTA's pipeline announcements still arrive through GOV.UK (#1), for example the press release of 2 December 2026 about the pipeline update |
| National Infrastructure Planning (Planning Inspectorate) | https://national-infrastructure-consenting.planninginspectorate.gov.uk/ | No feed. robots.txt sets `Crawl-delay: 10` and disallows a long list of AI-related agents. NSIP decisions are still covered through GOV.UK (Planning Inspectorate, and DfT/DESNZ decision letters) and legislation.gov.uk (made DCOs) |
| Scottish Government | https://www.gov.scot/news/ | Every request, including robots.txt and the feed URL, returned an HTTP 202 bot challenge. It cannot be fetched without a browser |
| HSE press releases | https://press.hse.gov.uk/ | `hse.gov.uk/news/` redirects to a separate press site that was not reachable from the sandbox, and hse.gov.uk robots.txt disallows `/PRESS`. HSE items on GOV.UK are imported via #1 |
| Ofwat | https://www.ofwat.gov.uk/ | HTTP 403 on every request, including robots.txt (bot protection). GOV.UK items are imported via #1 |
| Ofgem | https://www.ofgem.gov.uk/news-and-insight/news | `/rss.xml` exists but contains no items. GOV.UK items are imported via #1 |
| Institution of Civil Engineers | https://www.ice.org.uk/news-insight | HTTP 403 (bot protection). © ICE |
| Institution of Structural Engineers | https://www.istructe.org/resources/news/ | HTTP 403 (bot protection). © IStructE |
| CIHT | https://www.ciht.org.uk/news/ | No feed found. © CIHT |
| CIRIA | https://www.ciria.org/CIRIA/News | No feed. The terms prohibit reproduction or distribution beyond personal use |

## 3. Reference sources for the Knowledge section

These are cited and linked, never copied. Paid standards (BSI, ISO, CEN) are described in general terms only.

| Source | URL | Notes |
|---|---|---|
| buildingSMART IFC 4.3 documentation | https://ifc43-docs.standards.buildingsmart.org/ | The primary IFC source. robots.txt allows search use but declares `ai-train=no, use=reference` and blocks AI crawlers. The site was unreachable from the sandbox, so links will be checked manually |
| buildingSMART IFC4.3.x-development (GitHub) | https://github.com/buildingSMART/IFC4.3.x-development | The official source repository behind the documentation above. ✅ Readable via raw.githubusercontent.com. © buildingSMART International; formal releases are CC BY-ND 4.0. Used to verify entity names and attributes; descriptions are paraphrased, not reproduced |
| buildingSMART IDS (GitHub) | https://github.com/buildingSMART/IDS | ✅ Readable |
| IfcOpenShell IfcFM (GitHub) | https://github.com/IfcOpenShell/IfcOpenShell/tree/v0.9.0/src/ifcfm | ✅ Readable. LGPL open-source code that builds COBie 2.4 from IFC. Used to confirm COBie worksheet and column names; cited, not copied |
| COBie references (NBIMS-US, WBDG) | https://www.nibs.org/ , https://www.wbdg.org/ | Not reachable from the sandbox. The COBie article relies on BSI product pages and IfcFM instead |
| bSDD | https://www.buildingsmart.org/users/services/buildingsmart-data-dictionary/ | Link only |
| legislation.gov.uk | CDM 2015 (SI 2015/51), Building Safety Act 2022, Building Regulations | OGL. Official text, used to confirm citations |
| GOV.UK / HSE guidance | e.g. HSE L153 (CDM guidance) | OGL |
| BSI / ISO / CEN product pages | e.g. BS EN 1990, ISO 19650 series, ISO 16739-1:2024, PAS 2080 | Linked for "what it covers" only. bsigroup.com and iso.org were not reachable from the sandbox, so links are checked manually and in CI |
| RIBA Plan of Work, NEC, CIRIA SuDS Manual (C753), JRC Eurocodes site | official pages | Link only. Not reachable from the sandbox |

## 4. Sandbox limitations

The development sandbox has an allow-list network. The following hosts could not be tested from it and will be checked by the CI link checker (GitHub Actions has normal internet access) or listed for manual checking: parliament.uk, press.hse.gov.uk, networkrail.co.uk, standards.buildingsmart.org, bsigroup.com, iso.org, architecture.com, neccontract.com, eurocodes.jrc.ec.europa.eu, pipeline.nista.grid.civilservice.gov.uk.

**Update, 20 December 2026.** Once reference hosts were added to the environment, BSI product pages, legislation.gov.uk, GOV.UK and the Parliament Bills API were checked directly; the standards statuses in the Knowledge articles come from those checks. `npm run check-links` still lists a small set of hosts for manual checking because they block automated requests or were unreachable (see `README.md`, "Link checking").
