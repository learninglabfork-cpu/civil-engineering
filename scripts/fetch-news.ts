/**
 * npm run fetch-news [-- --offline] [-- --only=govuk,orr] [-- --full]
 *
 * 1. Runs each adapter (one per source). A failing adapter logs a warning and its
 *    last good raw data in data/raw/<id>.json is kept.
 * 2. Rebuilds the processed news from all stored raw data: deduplicate, classify,
 *    override, validate, split into the 12-month window and the archive.
 *
 * --offline  skip fetching; re-classify stored raw data only (use after editing config/).
 * --only     fetch only the listed adapters.
 * --full     ignore previous success dates and backfill the full 12-month window.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { MetaSchema, NewsFileSchema, type Meta, type NewsItem } from '../src/lib/schema.ts';
import { govukAdapter } from './adapters/govuk.ts';
import { legislationAdapter } from './adapters/legislation.ts';
import { parliamentAdapter } from './adapters/parliament.ts';
import { FEED_SOURCES, feedAdapter } from './adapters/rss.ts';
import { transportScotlandAdapter } from './adapters/transport-scotland.ts';
import { loadClassificationConfig, loadOverrides } from './lib/classify.ts';
import { monthsAgo } from './lib/dates.ts';
import { mergeRaw, processItems } from './lib/pipeline.ts';
import type { Adapter, RawItem } from './lib/types.ts';

export const ADAPTERS: Adapter[] = [
  govukAdapter,
  legislationAdapter,
  parliamentAdapter,
  ...FEED_SOURCES.map(feedAdapter),
  transportScotlandAdapter,
];

const RAW_DIR = 'data/raw';
const OUT_DIR = 'src/data/news';
const ARCHIVE_DIR = join(OUT_DIR, 'archive');
const WINDOW_MONTHS = 12;
/** Overlap with the previous successful run, to catch late-indexed items. */
const OVERLAP_DAYS = 7;

const RawFileSchema = z.object({
  lastSuccess: z.string().nullable(),
  items: z.array(z.any()),
});

function readJson<T>(path: string, schema: z.ZodType<T>): T | null {
  if (!existsSync(path)) return null;
  const parsed = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!parsed.success) {
    console.warn(`⚠ ${path} failed validation and will be ignored: ${parsed.error.message}`);
    return null;
  }
  return parsed.data;
}

function writeJson(path: string, data: unknown): void {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const offline = args.includes('--offline');
  const full = args.includes('--full');
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const now = new Date();
  const windowStart = monthsAgo(now, WINDOW_MONTHS);

  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(ARCHIVE_DIR, { recursive: true });

  const prevMeta = readJson(join(OUT_DIR, 'meta.json'), MetaSchema);
  const meta: Meta = { lastUpdated: now.toISOString(), sources: { ...(prevMeta?.sources ?? {}) } };
  let anySuccess = false;

  if (!offline) {
    for (const adapter of ADAPTERS) {
      if (only && !only.includes(adapter.id)) continue;
      const rawPath = join(RAW_DIR, `${adapter.id}.json`);
      const stored = readJson(rawPath, RawFileSchema);
      const lastSuccess = full ? null : stored?.lastSuccess;
      const since = lastSuccess
        ? new Date(Math.max(windowStart.getTime(), Date.parse(lastSuccess) - OVERLAP_DAYS * 86_400_000))
        : windowStart;
      console.log(`→ ${adapter.name} (since ${since.toISOString().slice(0, 10)})`);
      const prev = meta.sources[adapter.id];
      try {
        const fresh = await adapter.fetch({ now, since, log: (m) => console.log(m) });
        const merged = mergeRaw((stored?.items ?? []) as RawItem[], fresh);
        writeJson(rawPath, { lastSuccess: now.toISOString(), items: merged });
        meta.sources[adapter.id] = {
          name: adapter.name,
          lastAttempt: now.toISOString(),
          lastSuccess: now.toISOString(),
          lastError: null,
          fetched: fresh.length,
          kept: 0,
        };
        anySuccess = true;
        console.log(`  ✓ ${fresh.length} fetched, ${merged.length} stored`);
      } catch (err) {
        const msg = (err as Error).message;
        console.warn(`  ⚠ ${adapter.name} failed: ${msg}. Keeping last good data.`);
        meta.sources[adapter.id] = {
          name: adapter.name,
          lastAttempt: now.toISOString(),
          lastSuccess: prev?.lastSuccess ?? stored?.lastSuccess ?? null,
          lastError: msg.slice(0, 300),
          fetched: 0,
          kept: prev?.kept ?? 0,
        };
      }
    }
  }

  // Rebuild processed output from all stored raw data.
  const raws: RawItem[] = [];
  for (const f of readdirSync(RAW_DIR).filter((f) => f.endsWith('.json'))) {
    const stored = readJson(join(RAW_DIR, f), RawFileSchema);
    if (stored) raws.push(...(stored.items as RawItem[]));
  }
  const result = processItems(raws, loadClassificationConfig(), loadOverrides(), now, WINDOW_MONTHS);

  for (const id of Object.keys(meta.sources)) {
    const s = meta.sources[id]!;
    s.kept = result.current.filter((i) => i.sourceId === id).length;
  }

  const file = NewsFileSchema.parse({ generatedAt: now.toISOString(), items: result.current });
  writeJson(join(OUT_DIR, 'items.json'), file);

  const byYear = new Map<string, NewsItem[]>();
  for (const item of result.archive) {
    const y = item.published.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), item]);
  }
  for (const f of readdirSync(ARCHIVE_DIR)) rmSync(join(ARCHIVE_DIR, f));
  for (const [year, items] of byYear) {
    writeJson(join(ARCHIVE_DIR, `${year}.json`), NewsFileSchema.parse({ generatedAt: now.toISOString(), items }));
  }

  // Only advance "last updated" when something was actually fetched.
  if (offline || !anySuccess) meta.lastUpdated = prevMeta?.lastUpdated ?? meta.lastUpdated;
  writeJson(join(OUT_DIR, 'meta.json'), MetaSchema.parse(meta));

  const reasons = new Map<string, number>();
  for (const e of result.excluded) reasons.set(e.reason, (reasons.get(e.reason) ?? 0) + 1);
  writeJson('data/excluded.json', {
    generatedAt: now.toISOString(),
    counts: Object.fromEntries([...reasons].sort((a, b) => b[1] - a[1])),
    invalid: result.invalid,
    items: result.excluded,
  });

  console.log(
    `\nKept ${result.current.length} current and ${result.archive.length} archived items; excluded ${result.excluded.length}; invalid ${result.invalid.length}.`,
  );
  if (result.invalid.length > 0) console.warn('⚠ Some items failed validation; see data/excluded.json');
  if (!offline && !anySuccess) {
    console.error('✗ Every source failed. Existing data has been kept.');
    process.exitCode = 1;
  }
}

await main();
