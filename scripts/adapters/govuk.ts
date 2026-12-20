/**
 * GOV.UK adapter.
 *
 * Primary: the Search API (https://www.gov.uk/api/search.json). GOV.UK describes this API
 * as unsupported, so everything that depends on its shape lives in this file. If it fails
 * for an organisation, the adapter falls back to the public Atom feed for that organisation's
 * news and communications, which covers recent items only.
 *
 * Licence: Open Government Licence v3.0 (https://www.gov.uk/help/terms-conditions).
 */
import { fetchJson, fetchText } from '../lib/http.ts';
import { parseDate } from '../lib/dates.ts';
import { parseFeed } from '../lib/feed.ts';
import type { Adapter, AdapterContext, RawItem } from '../lib/types.ts';

export const GOVUK_ORGANISATIONS: { slug: string; name: string }[] = [
  { slug: 'department-for-transport', name: 'Department for Transport' },
  { slug: 'ministry-of-housing-communities-local-government', name: 'Ministry of Housing, Communities and Local Government' },
  { slug: 'department-for-energy-security-and-net-zero', name: 'Department for Energy Security and Net Zero' },
  { slug: 'department-for-environment-food-rural-affairs', name: 'Department for Environment, Food & Rural Affairs' },
  { slug: 'environment-agency', name: 'Environment Agency' },
  { slug: 'national-highways', name: 'National Highways' },
  { slug: 'national-infrastructure-and-service-transformation-authority', name: 'National Infrastructure and Service Transformation Authority' },
  { slug: 'planning-inspectorate', name: 'Planning Inspectorate' },
  { slug: 'building-safety-regulator', name: 'Building Safety Regulator' },
  { slug: 'high-speed-two-limited', name: 'HS2 Ltd' },
  { slug: 'health-and-safety-executive', name: 'Health and Safety Executive' },
  { slug: 'office-of-rail-and-road', name: 'Office of Rail and Road' },
  { slug: 'the-water-services-regulation-authority', name: 'Ofwat' },
  { slug: 'ofgem', name: 'Ofgem' },
];

const SUPERGROUPS = ['news_and_communications', 'policy_and_engagement', 'guidance_and_regulation'];

/** Document types that are never news, even inside the supergroups above. */
const SKIP_DOC_TYPES = new Set([
  'national_statistics_announcement',
  'official_statistics_announcement',
  'statistics_announcement',
  'foi_release',
  'transparency',
  'correspondence',
  'form',
  'world_news_story',
  'fatality_notice',
  'speech',
]);

const FIELDS = ['title', 'description', 'link', 'public_timestamp', 'updated_at', 'content_store_document_type', 'organisations'];
const PAGE_SIZE = 100;
const MAX_PAGES = 40;

interface SearchResult {
  title?: string;
  description?: string | null;
  link?: string;
  public_timestamp?: string;
  updated_at?: string;
  content_store_document_type?: string;
  organisations?: { slug?: string; title?: string }[];
}
interface SearchResponse {
  results: SearchResult[];
  total: number;
}

export function searchUrl(slug: string, since: Date, start: number): string {
  const p = new URLSearchParams();
  p.set('filter_organisations', slug);
  for (const g of SUPERGROUPS) p.append('filter_content_purpose_supergroup[]', g);
  p.set('filter_public_timestamp', `from:${since.toISOString().slice(0, 10)}`);
  p.set('order', '-public_timestamp');
  p.set('count', String(PAGE_SIZE));
  p.set('start', String(start));
  for (const f of FIELDS) p.append('fields[]', f);
  return `https://www.gov.uk/api/search.json?${p.toString()}`;
}

/** Map one Search API result to a RawItem. Returns null for unusable results. */
export function mapSearchResult(r: SearchResult, org: { slug: string; name: string }): RawItem | null {
  if (!r.title || !r.link || !r.public_timestamp) return null;
  if (r.content_store_document_type && SKIP_DOC_TYPES.has(r.content_store_document_type)) return null;
  if (!r.link.startsWith('/')) return null; // external links are not GOV.UK pages
  const published = parseDate(r.public_timestamp);
  if (!published) return null;
  const updated = parseDate(r.updated_at ?? null);
  const orgs = new Set([org.slug, ...(r.organisations ?? []).map((o) => o.slug ?? '').filter(Boolean)]);
  return {
    sourceId: 'govuk',
    // The lead organisation is listed first; fall back to the organisation we queried.
    sourceName: r.organisations?.[0]?.title?.trim() || org.name,
    title: r.title.trim(),
    url: `https://www.gov.uk${r.link}`,
    description: r.description?.trim() || null,
    published,
    // GOV.UK's updated_at changes for minor edits a few minutes after publishing; only keep real updates.
    updated: updated && Date.parse(updated) - Date.parse(published) > 24 * 3600_000 ? updated : null,
    licence: 'OGL-3.0',
    hints: {
      orgs: [...orgs],
      ...(r.content_store_document_type ? { docType: r.content_store_document_type } : {}),
    },
  };
}

async function viaSearch(org: { slug: string; name: string }, ctx: AdapterContext): Promise<RawItem[]> {
  const out: RawItem[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await fetchJson<SearchResponse>(searchUrl(org.slug, ctx.since, page * PAGE_SIZE));
    if (!Array.isArray(res.results)) throw new Error('Unexpected Search API response shape');
    for (const r of res.results) {
      const item = mapSearchResult(r, org);
      if (item) out.push(item);
    }
    if ((page + 1) * PAGE_SIZE >= res.total || res.results.length === 0) break;
  }
  return out;
}

export function atomUrl(slug: string): string {
  return `https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=${encodeURIComponent(slug)}`;
}

export function mapAtom(xml: string, org: { slug: string; name: string }, since: Date): RawItem[] {
  return parseFeed(xml)
    .filter((e) => e.title && e.link && e.published && Date.parse(e.published) >= since.getTime())
    .map((e) => ({
      sourceId: 'govuk',
      sourceName: org.name,
      title: e.title,
      url: e.link,
      description: e.description || null,
      published: e.published!,
      updated: null,
      licence: 'OGL-3.0' as const,
      hints: { orgs: [org.slug] },
    }));
}

export const govukAdapter: Adapter = {
  id: 'govuk',
  name: 'GOV.UK',
  homepage: 'https://www.gov.uk/search/news-and-communications',
  async fetch(ctx) {
    const all: RawItem[] = [];
    let failures = 0;
    for (const org of GOVUK_ORGANISATIONS) {
      try {
        const items = await viaSearch(org, ctx);
        ctx.log(`  ${org.slug}: ${items.length} via Search API`);
        all.push(...items);
      } catch (err) {
        ctx.log(`  ${org.slug}: Search API failed (${(err as Error).message}); trying Atom feed`);
        try {
          const items = mapAtom(await fetchText(atomUrl(org.slug)), org, ctx.since);
          ctx.log(`  ${org.slug}: ${items.length} via Atom fallback`);
          all.push(...items);
        } catch (err2) {
          failures += 1;
          ctx.log(`  ${org.slug}: Atom fallback failed too (${(err2 as Error).message})`);
        }
      }
    }
    if (failures === GOVUK_ORGANISATIONS.length) throw new Error('All GOV.UK organisations failed');
    return all;
  },
};
