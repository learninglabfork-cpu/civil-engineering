import { NewsItemSchema, type NewsItem } from '../../src/lib/schema.ts';
import { classify, compileConfig, type ClassificationConfig, type Override } from './classify.ts';
import { monthsAgo } from './dates.ts';
import { hashId, trimWords } from './text.ts';
import { canonicalUrl } from './url.ts';
import type { RawItem } from './types.ts';

/** Normalise a raw item's URL; returns null if the URL is unusable. */
export function withCanonicalUrl(item: RawItem): RawItem | null {
  try {
    const url = canonicalUrl(item.url);
    if (!url.startsWith('https://')) return null;
    return { ...item, url };
  } catch {
    return null;
  }
}

/**
 * Deduplicate by canonical URL. When two records share a URL, keep the one with a description,
 * then the earliest published date; merge organisation hints and keep the latest update.
 */
export function dedupe(items: RawItem[]): RawItem[] {
  const byUrl = new Map<string, RawItem>();
  for (const raw of items) {
    const item = withCanonicalUrl(raw);
    if (!item) continue;
    const prev = byUrl.get(item.url);
    if (!prev) {
      byUrl.set(item.url, item);
      continue;
    }
    const preferNew =
      (!prev.description && Boolean(item.description)) ||
      (Boolean(prev.description) === Boolean(item.description) && Date.parse(item.published) < Date.parse(prev.published));
    const base = preferNew ? item : prev;
    const other = preferNew ? prev : item;
    const updates = [base.updated, other.updated].filter((d): d is string => Boolean(d)).sort();
    byUrl.set(item.url, {
      ...base,
      updated: updates.at(-1) ?? null,
      hints: { ...base.hints, orgs: [...new Set([...base.hints.orgs, ...other.hints.orgs])] },
    });
  }
  return [...byUrl.values()];
}

export interface ProcessResult {
  current: NewsItem[];
  archive: NewsItem[];
  excluded: { url: string; title: string; sourceName: string; reason: string }[];
  invalid: { url: string; error: string }[];
}

/** Classify, apply overrides, build summaries, validate, and split into current vs archive. */
export function processItems(
  raws: RawItem[],
  cfg: ClassificationConfig,
  overrides: Override[],
  now: Date,
  windowMonths = 12,
): ProcessResult {
  const compiled = compileConfig(cfg);
  const overrideByUrl = new Map(overrides.map((o) => [canonicalUrl(o.url), o]));
  const cutoff = monthsAgo(now, windowMonths).getTime();
  const result: ProcessResult = { current: [], archive: [], excluded: [], invalid: [] };

  for (const raw of dedupe(raws)) {
    if (Date.parse(raw.published) > now.getTime() + 24 * 3600_000) {
      result.excluded.push({ url: raw.url, title: raw.title, sourceName: raw.sourceName, reason: 'future-dated' });
      continue;
    }
    const ov = overrideByUrl.get(raw.url);
    if (ov?.exclude) {
      result.excluded.push({ url: raw.url, title: raw.title, sourceName: raw.sourceName, reason: 'override' });
      continue;
    }
    const c = classify(raw, compiled);
    if (!c.relevant && !ov) {
      result.excluded.push({ url: raw.url, title: raw.title, sourceName: raw.sourceName, reason: c.reason });
      continue;
    }
    const auto = c.relevant
      ? c
      : { sectors: ['cross-sector' as const], sectorRules: [], contentType: 'project' as const, typeRule: 'override', nations: ['uk-wide' as const], basis: 'default' as const };
    const useSummary = raw.licence !== 'title-only' && Boolean(raw.description);
    const candidate: NewsItem = {
      id: hashId(raw.url),
      title: ov?.title ?? raw.title,
      summary: useSummary ? trimWords(raw.description!, 40) : null,
      summaryOrigin: useSummary ? 'publisher-description' : null,
      sourceId: raw.sourceId,
      sourceName: raw.sourceName,
      url: raw.url,
      published: raw.published,
      updated: raw.updated,
      sectors: ov?.sectors ?? auto.sectors,
      contentType: ov?.contentType ?? auto.contentType,
      nations: ov?.nations ?? auto.nations,
      licence: raw.licence,
      classification: {
        sectorRules: auto.sectorRules,
        typeRule: auto.typeRule,
        basis: ov && (ov.sectors || ov.contentType || ov.nations) ? 'override' : auto.basis,
      },
    };
    const parsed = NewsItemSchema.safeParse(candidate);
    if (!parsed.success) {
      result.invalid.push({ url: raw.url, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      continue;
    }
    (Date.parse(parsed.data.published) >= cutoff ? result.current : result.archive).push(parsed.data);
  }

  const byDateDesc = (a: NewsItem, b: NewsItem) => Date.parse(b.published) - Date.parse(a.published) || a.id.localeCompare(b.id);
  result.current.sort(byDateDesc);
  result.archive.sort(byDateDesc);
  return result;
}

/** Merge newly fetched raw items into a source's stored raw items (the newer fetch wins per URL). */
export function mergeRaw(stored: RawItem[], fresh: RawItem[]): RawItem[] {
  const map = new Map<string, RawItem>();
  for (const i of stored) {
    const c = withCanonicalUrl(i);
    if (c) map.set(c.url, c);
  }
  for (const i of fresh) {
    const c = withCanonicalUrl(i);
    if (!c) continue;
    map.set(c.url, c);
  }
  return [...map.values()].sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
}
