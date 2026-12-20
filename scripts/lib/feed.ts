import { XMLParser } from 'fast-xml-parser';
import { parseDate } from './dates.ts';
import { decodeEntities, stripHtml } from './text.ts';

export interface FeedEntry {
  title: string;
  link: string;
  description: string;
  published: string | null;
  updated: string | null;
  categories: string[];
  /** Raw parsed node, for source-specific fields. */
  raw: Record<string, unknown>;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  textNodeName: '#text',
  isArray: (name) => ['item', 'entry', 'link', 'category'].includes(name),
  processEntities: true,
  htmlEntities: true,
  stopNodes: ['*.title', '*.description', '*.summary', '*.content', '*.encoded'],
});

const asArray = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

function text(node: unknown): string {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (typeof node === 'object' && '#text' in (node as Record<string, unknown>)) {
    return String((node as Record<string, unknown>)['#text']);
  }
  return '';
}

/** Strip CDATA wrappers that stop-nodes keep verbatim. */
function unCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** Stop-nodes arrive undecoded: decode entities first so escaped HTML (Atom type="html") is stripped too. */
function clean(node: unknown): string {
  return stripHtml(decodeEntities(unCdata(text(node))));
}

function atomLink(links: unknown): string {
  const list = asArray(links as Record<string, string> | Record<string, string>[]);
  const pick =
    list.find((l) => (l['@_rel'] ?? 'alternate') === 'alternate' && (l['@_type'] ?? 'text/html') === 'text/html') ??
    list.find((l) => !l['@_rel']) ??
    list[0];
  return pick?.['@_href'] ?? '';
}

/** Parse RSS 2.0 or Atom 1.0 into a common shape. Throws if the document is neither. */
export function parseFeed(xml: string): FeedEntry[] {
  const doc = parser.parse(xml) as Record<string, any>;
  if (doc.rss?.channel) {
    return asArray(doc.rss.channel.item).map((it: Record<string, unknown>) => ({
      title: clean(it.title),
      link: (asArray(it.link as unknown[]).map(text).find((l) => l.trim()) ?? text(it.guid)).trim(),
      description: clean(it.description ?? it.encoded),
      published: parseDate(text(it.pubDate) || text(it.date)),
      updated: null,
      categories: asArray(it.category as unknown[]).map(text).filter(Boolean),
      raw: it,
    }));
  }
  if (doc.feed) {
    return asArray(doc.feed.entry).map((it: Record<string, unknown>) => ({
      title: clean(it.title),
      link: atomLink(it.link),
      description: clean(it.summary ?? it.content),
      published: parseDate(text(it.published)) ?? parseDate(text(it.updated)),
      updated: parseDate(text(it.updated)),
      categories: asArray(it.category as Record<string, string>[])
        .map((c) => c['@_term'] ?? '')
        .filter(Boolean),
      raw: it,
    }));
  }
  throw new Error('Document is not an RSS or Atom feed');
}
