/**
 * Adapters for sources that publish a plain RSS or Atom feed.
 * Each definition records the licence decision from SOURCES.md.
 */
import { fetchText, setHostDelay } from '../lib/http.ts';
import { parseFeed } from '../lib/feed.ts';
import type { NationId } from '../../src/lib/taxonomy.ts';
import type { Adapter, Licence, RawItem } from '../lib/types.ts';

export interface FeedSourceDef {
  id: string;
  name: string;
  feedUrl: string;
  homepage: string;
  licence: Licence;
  nations?: NationId[];
  crawlDelaySeconds?: number;
}

export const FEED_SOURCES: FeedSourceDef[] = [
  {
    id: 'welsh-government',
    name: 'Welsh Government',
    feedUrl: 'https://www.gov.wales/announcements/rss',
    homepage: 'https://www.gov.wales/announcements',
    licence: 'OGL-3.0',
    nations: ['wales'],
  },
  {
    id: 'dfi-ni',
    name: 'Department for Infrastructure (NI)',
    feedUrl: 'https://www.infrastructure-ni.gov.uk/rss.xml',
    homepage: 'https://www.infrastructure-ni.gov.uk/news',
    licence: 'OGL-3.0',
    nations: ['northern-ireland'],
    crawlDelaySeconds: 5,
  },
  {
    id: 'office-of-rail-and-road',
    name: 'Office of Rail and Road',
    feedUrl: 'https://www.orr.gov.uk/rss.xml',
    homepage: 'https://www.orr.gov.uk/search-news',
    licence: 'OGL-3.0',
  },
  {
    id: 'network-rail',
    name: 'Network Rail',
    feedUrl: 'https://www.networkrailmediacentre.co.uk/feed/rss',
    homepage: 'https://www.networkrailmediacentre.co.uk/',
    licence: 'title-only',
  },
  {
    id: 'bga',
    name: 'British Geotechnical Association',
    feedUrl: 'https://www.britishgeotech.org/feed/',
    homepage: 'https://www.britishgeotech.org/news/',
    licence: 'title-only',
  },
];

export function mapFeedXml(xml: string, def: FeedSourceDef, since: Date): RawItem[] {
  return parseFeed(xml)
    .filter((e) => e.title && e.link && e.published && Date.parse(e.published) >= since.getTime())
    .map((e) => ({
      sourceId: def.id,
      sourceName: def.name,
      title: e.title,
      url: e.link,
      // Descriptions are only stored when the licence permits reuse. Title-only sources are
      // classified on their title alone, so stored data never holds text we may not reuse.
      description: def.licence === 'title-only' ? null : e.description || null,
      published: e.published!,
      updated: e.updated,
      licence: def.licence,
      hints: { orgs: [def.id], ...(def.nations ? { nations: def.nations } : {}) },
    }));
}

export function feedAdapter(def: FeedSourceDef): Adapter {
  if (def.crawlDelaySeconds) setHostDelay(new URL(def.feedUrl).host, def.crawlDelaySeconds);
  return {
    id: def.id,
    name: def.name,
    homepage: def.homepage,
    async fetch(ctx) {
      return mapFeedXml(await fetchText(def.feedUrl, { accept: 'application/rss+xml, application/atom+xml, application/xml' }), def, ctx.since);
    },
  };
}
