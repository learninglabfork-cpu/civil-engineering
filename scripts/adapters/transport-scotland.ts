/**
 * Transport Scotland has no feed. Its news list page is server-rendered and covered by
 * the Open Government Licence (https://www.transport.gov.scot/terms-conditions/), and
 * robots.txt allows /news/. This adapter reads only the list pages (title, link, date and
 * the one-line standfirst shown in the list); it never fetches article bodies.
 */
import { fetchText } from '../lib/http.ts';
import { parseDate } from '../lib/dates.ts';
import { stripHtml } from '../lib/text.ts';
import type { Adapter, RawItem } from '../lib/types.ts';

const BASE = 'https://www.transport.gov.scot';
const MAX_PAGES = 25;

export function parseTransportScotlandList(html: string): RawItem[] {
  const out: RawItem[] = [];
  const re = /<a href="(\/news\/[^"?#]+\/)"[^>]*class="[^"]*list__item[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    const [, href, body] = m;
    const title = stripHtml(body!.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const date = parseDate(stripHtml(body!.match(/<span class="updated">([\s\S]*?)<\/span>/)?.[1] ?? ''));
    const desc = stripHtml(body!.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
    if (!title || !date) continue;
    out.push({
      sourceId: 'transport-scotland',
      sourceName: 'Transport Scotland',
      title,
      url: `${BASE}${href}`,
      description: desc || null,
      published: date,
      updated: null,
      licence: 'OGL-3.0',
      hints: { orgs: ['transport-scotland'], nations: ['scotland'] },
    });
  }
  return out;
}

export const transportScotlandAdapter: Adapter = {
  id: 'transport-scotland',
  name: 'Transport Scotland',
  homepage: `${BASE}/news/`,
  async fetch(ctx) {
    const out: RawItem[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const html = await fetchText(page === 1 ? `${BASE}/news/` : `${BASE}/news/?page=${page}`, { accept: 'text/html' });
      const items = parseTransportScotlandList(html);
      if (items.length === 0) {
        if (page === 1) throw new Error('No items found on the news list page: markup may have changed');
        break;
      }
      const recent = items.filter((i) => Date.parse(i.published) >= ctx.since.getTime());
      out.push(...recent);
      if (recent.length < items.length) break;
    }
    return out;
  },
};
