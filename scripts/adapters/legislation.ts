/**
 * legislation.gov.uk adapter: Atom search feeds filtered by title, keeping only
 * instruments whose subject category is infrastructure-related.
 * Licence: Open Government Licence v3.0. robots.txt asks for a 5 s crawl delay.
 */
import { fetchText, setHostDelay } from '../lib/http.ts';
import { parseFeed, type FeedEntry } from '../lib/feed.ts';
import { stripHtml } from '../lib/text.ts';
import type { NationId } from '../../src/lib/taxonomy.ts';
import type { Adapter, RawItem } from '../lib/types.ts';

setHostDelay('www.legislation.gov.uk', 5);

/** Title searches; results are filtered again by subject below. */
export const TITLE_QUERIES = [
  'development consent',
  'harbour',
  'railway',
  'tramway',
  'highway',
  'trunk road',
  'motorway',
  'bridge',
  'tunnel',
  'building safety',
  'building regulations',
  'water',
  'flood',
  'reservoir',
  'infrastructure',
  'nuclear',
];

/** legislation.gov.uk subject categories we treat as relevant (upper case, as published). */
export const RELEVANT_SUBJECTS = [
  'INFRASTRUCTURE PLANNING',
  'HARBOURS, DOCKS, PIERS AND FERRIES',
  'TRANSPORT AND WORKS',
  'TRANSPORT',
  'HIGHWAYS',
  'RAILWAYS',
  'BUILDING AND BUILDINGS',
  'BUILDING SAFETY',
  'WATER',
  'WATER INDUSTRY',
  'WATER RESOURCES',
  'FLOOD RISK MANAGEMENT',
  'LAND DRAINAGE',
  'RESERVOIRS',
  'ENERGY',
  'ELECTRICITY',
  'NUCLEAR ENERGY',
  'TOWN AND COUNTRY PLANNING',
  'PLANNING',
  'COAST PROTECTION',
  'CIVIL AVIATION',
];

const MAX_PAGES = 5;

const TYPE_NATION: Record<string, NationId> = {
  ssi: 'scotland',
  asp: 'scotland',
  wsi: 'wales',
  asc: 'wales',
  anaw: 'wales',
  nisr: 'northern-ireland',
  nia: 'northern-ireland',
};

/** Prefer the English title in bilingual (Welsh) entries. */
export function englishTitle(entry: FeedEntry): string {
  const raw = entry.raw['title'];
  const rawText =
    typeof raw === 'string' ? raw : typeof raw === 'object' && raw ? String((raw as Record<string, unknown>)['#text'] ?? '') : '';
  const en = rawText.match(/<span[^>]*xml:lang="en"[^>]*>([\s\S]*?)<\/span>/);
  return en ? stripHtml(en[1]!) : entry.title;
}

export function mapLegislationEntry(entry: FeedEntry): RawItem | null {
  const title = englishTitle(entry);
  if (!title || !entry.link || !entry.published) return null;
  const url = entry.link.replace(/^http:/, 'https:');
  const m = url.match(/legislation\.gov\.uk\/([a-z]+)\/(\d{4})\/(\d+)/);
  if (!m) return null;
  const type = m[1]!;
  const subjects = entry.categories.map((c) => c.toUpperCase());
  // Subjects look like "HIGHWAYS, ENGLAND" or "WATER INDUSTRY, ENGLAND AND WALES".
  const bases = subjects.map((s) => s.split(',')[0]!.trim());
  if (!bases.some((b) => RELEVANT_SUBJECTS.includes(b))) return null;
  const nations = new Set<NationId>();
  const typeNation = TYPE_NATION[type];
  if (typeNation) nations.add(typeNation);
  for (const s of subjects) {
    const place = s.split(',').slice(1).join(',');
    if (/ENGLAND/.test(place)) nations.add('england');
    if (/WALES/.test(place)) nations.add('wales');
    if (/SCOTLAND/.test(place)) nations.add('scotland');
    if (/NORTHERN IRELAND/.test(place)) nations.add('northern-ireland');
  }
  return {
    sourceId: 'legislation',
    sourceName: 'legislation.gov.uk',
    title,
    url,
    description: entry.description || null,
    published: entry.published,
    updated: null,
    licence: 'OGL-3.0',
    hints: {
      orgs: ['legislation'],
      docType: 'legislation',
      subjects,
      ...(nations.size > 0 ? { nations: [...nations] } : {}),
    },
  };
}

export const legislationAdapter: Adapter = {
  id: 'legislation',
  name: 'legislation.gov.uk',
  homepage: 'https://www.legislation.gov.uk/new',
  async fetch(ctx) {
    const out: RawItem[] = [];
    for (const q of TITLE_QUERIES) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const url = `https://www.legislation.gov.uk/all/data.feed?title=${encodeURIComponent(q)}&sort=published&page=${page}`;
        const entries = parseFeed(await fetchText(url));
        let older = false;
        for (const e of entries) {
          if (!e.published) continue;
          if (Date.parse(e.published) < ctx.since.getTime()) {
            older = true;
            continue;
          }
          const item = mapLegislationEntry(e);
          if (item) out.push(item);
        }
        if (older || entries.length < 20) break;
      }
    }
    ctx.log(`  ${out.length} relevant instruments`);
    return out;
  },
};
