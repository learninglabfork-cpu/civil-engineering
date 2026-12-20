import itemsFile from '../data/news/items.json';
import metaFile from '../data/news/meta.json';
import { MetaSchema, NewsFileSchema, type NewsItem } from './schema.ts';
import type { ContentTypeId, SectorId } from './taxonomy.ts';

// Validate at build time: a malformed data file fails the build rather than shipping.
export const news: NewsItem[] = NewsFileSchema.parse(itemsFile).items;
export const meta = MetaSchema.parse(metaFile);

const archiveModules = import.meta.glob<{ default: unknown }>('../data/news/archive/*.json', { eager: true });
export const archive: NewsItem[] = Object.values(archiveModules)
  .flatMap((m) => NewsFileSchema.parse(m.default).items)
  .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));

export const POLICY_TYPES: ContentTypeId[] = ['policy', 'standards'];

export const bySector = (sector: SectorId, list: NewsItem[] = news) => list.filter((i) => i.sectors.includes(sector));
export const policyItems = (list: NewsItem[] = news) => list.filter((i) => POLICY_TYPES.includes(i.contentType));

/** Compact record for the client-side filter on /news/. */
export interface IndexRecord {
  i: string; // id
  t: string; // title
  s: string | null; // summary
  u: string; // url
  n: string; // source name
  p: string; // published ISO
  d: string | null; // updated ISO
  c: string[]; // sectors
  y: string; // content type
  a: string[]; // nations
}

export const toIndex = (i: NewsItem): IndexRecord => ({
  i: i.id,
  t: i.title,
  s: i.summary,
  u: i.url,
  n: i.sourceName,
  p: i.published,
  d: i.updated,
  c: i.sectors,
  y: i.contentType,
  a: i.nations,
});
