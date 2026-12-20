import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  CONTENT_TYPE_IDS,
  NATION_IDS,
  SECTOR_IDS,
  type ContentTypeId,
  type NationId,
  type SectorId,
} from '../../src/lib/taxonomy.ts';
import type { RawItem } from './types.ts';

const SectorEnum = z.enum(SECTOR_IDS);
const NationEnum = z.enum(NATION_IDS);

export const ClassificationConfigSchema = z.object({
  titleWeight: z.number().positive(),
  descriptionWeight: z.number().nonnegative(),
  minSectorScore: z.number().positive(),
  maxSectors: z.number().int().positive(),
  sectors: z.partialRecord(SectorEnum, z.array(z.string())),
  infrastructureTerms: z.array(z.string()),
  exclude: z.array(z.string()),
  broadOrganisations: z.array(z.string()),
  organisations: z.record(
    z.string(),
    z.object({ sector: SectorEnum.optional(), nations: z.array(NationEnum).optional() }),
  ),
  nationKeywords: z.partialRecord(NationEnum, z.array(z.string())),
  contentTypes: z.array(
    z.object({
      id: z.enum(CONTENT_TYPE_IDS),
      name: z.string(),
      docTypes: z.array(z.string()).optional(),
      keywords: z.array(z.string()),
      default: z.boolean().optional(),
    }),
  ),
});
export type ClassificationConfig = z.infer<typeof ClassificationConfigSchema>;

export const OverrideSchema = z.object({
  url: z.url(),
  exclude: z.boolean().optional(),
  sectors: z.array(SectorEnum).min(1).optional(),
  contentType: z.enum(CONTENT_TYPE_IDS).optional(),
  nations: z.array(NationEnum).min(1).optional(),
  title: z.string().optional(),
  note: z.string().optional(),
});
export const OverridesFileSchema = z.object({ overrides: z.array(OverrideSchema).default([]) });
export type Override = z.infer<typeof OverrideSchema>;

export function loadClassificationConfig(path = 'config/classification.yaml'): ClassificationConfig {
  return ClassificationConfigSchema.parse(parse(readFileSync(path, 'utf8')));
}

export function loadOverrides(path = 'config/overrides.yaml'): Override[] {
  const parsed = parse(readFileSync(path, 'utf8')) as unknown;
  return OverridesFileSchema.parse(parsed ?? {}).overrides;
}

/** Compile one keyword from the config into a RegExp (see header of classification.yaml). */
export function compileKeyword(keyword: string): RegExp {
  let k = keyword;
  let flags = 'iu';
  if (k.startsWith('=')) {
    k = k.slice(1);
    flags = 'u';
  }
  if (k.length > 2 && k.startsWith('/') && k.endsWith('/')) return new RegExp(k.slice(1, -1), flags);
  const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const start = /^[\p{L}\p{N}]/u.test(k) ? '(?<![\\p{L}\\p{N}])' : '';
  const end = /[\p{L}\p{N}]$/u.test(k) ? '(?![\\p{L}\\p{N}])' : '';
  return new RegExp(`${start}${escaped}${end}`, flags);
}

interface Compiled {
  cfg: ClassificationConfig;
  sectors: [SectorId, { kw: string; re: RegExp }[]][];
  infra: RegExp[];
  exclude: { kw: string; re: RegExp }[];
  nations: [NationId, RegExp[]][];
  types: { id: ContentTypeId; name: string; docTypes: Set<string>; res: RegExp[]; isDefault: boolean }[];
}

export function compileConfig(cfg: ClassificationConfig): Compiled {
  return {
    cfg,
    sectors: (Object.entries(cfg.sectors) as [SectorId, string[]][]).map(([id, kws]) => [
      id,
      kws.map((kw) => ({ kw, re: compileKeyword(kw) })),
    ]),
    infra: cfg.infrastructureTerms.map(compileKeyword),
    exclude: cfg.exclude.map((kw) => ({ kw, re: compileKeyword(kw) })),
    nations: (Object.entries(cfg.nationKeywords) as [NationId, string[]][]).map(([id, kws]) => [
      id,
      kws.map(compileKeyword),
    ]),
    types: cfg.contentTypes.map((t) => ({
      id: t.id,
      name: t.name,
      docTypes: new Set(t.docTypes ?? []),
      res: t.keywords.map(compileKeyword),
      isDefault: Boolean(t.default),
    })),
  };
}

export type Classification =
  | { relevant: false; reason: string }
  | {
      relevant: true;
      sectors: SectorId[];
      sectorRules: string[];
      contentType: ContentTypeId;
      typeRule: string;
      nations: NationId[];
      basis: 'rule' | 'default';
    };

export function classify(item: RawItem, c: Compiled): Classification {
  const { cfg } = c;
  const title = item.title;
  const desc = item.description ?? '';
  const both = `${title}\n${desc}`;

  for (const { kw, re } of c.exclude) {
    if (re.test(both)) return { relevant: false, reason: `exclude:${kw}` };
  }

  const scores = new Map<SectorId, { score: number; hits: string[] }>();
  for (const [id, kws] of c.sectors) {
    let score = 0;
    const hits: string[] = [];
    for (const { kw, re } of kws) {
      if (re.test(title)) {
        score += cfg.titleWeight;
        hits.push(kw);
      } else if (desc && re.test(desc)) {
        score += cfg.descriptionWeight;
        hits.push(kw);
      }
    }
    if (score > 0) scores.set(id, { score, hits });
  }

  const ranked = [...scores.entries()]
    .filter(([id, s]) => id !== 'cross-sector' && s.score >= cfg.minSectorScore)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, cfg.maxSectors);

  const orgDefaults = item.hints.orgs.map((o) => cfg.organisations[o]).filter((x) => x !== undefined);
  // Relevance-test every item unless a known specialist body (e.g. National Highways, BSR) is attached to it.
  const hasSpecialist = item.hints.orgs.some((o) => cfg.organisations[o] !== undefined && !cfg.broadOrganisations.includes(o));
  const isBroad = !hasSpecialist;
  const crossScore = scores.get('cross-sector')?.score ?? 0;
  const infraHit = c.infra.some((re) => re.test(both)) || crossScore >= cfg.minSectorScore;

  if (isBroad && ranked.length === 0 && !infraHit) {
    return { relevant: false, reason: 'not-infrastructure' };
  }

  let sectors: SectorId[];
  let sectorRules: string[];
  let basis: 'rule' | 'default';
  if (ranked.length > 0) {
    sectors = ranked.map(([id]) => id);
    sectorRules = ranked.map(([id, s]) => `${id}: ${s.hits.join(', ')}`);
    basis = 'rule';
  } else {
    const def = orgDefaults.find((d) => d.sector)?.sector;
    sectors = [def ?? 'cross-sector'];
    sectorRules = [def ? `default for ${item.hints.orgs.join(', ')}` : 'uncertain → cross-sector'];
    basis = 'default';
  }

  let contentType: ContentTypeId = 'project';
  let typeRule = 'project-default';
  // Keyword rules on the title win first (most specific signal), then document type,
  // then keyword rules on the description, then the default.
  const docType = item.hints.docType;
  const byTitle = c.types.find((t) => t.res.some((re) => re.test(title)));
  const byDoc = docType ? c.types.find((t) => t.docTypes.has(docType)) : undefined;
  const byDesc = desc ? c.types.find((t) => t.res.some((re) => re.test(desc))) : undefined;
  const fallback = c.types.find((t) => t.isDefault);
  if (byTitle) {
    contentType = byTitle.id;
    typeRule = `${byTitle.name} (title keyword)`;
  } else if (byDoc) {
    contentType = byDoc.id;
    typeRule = `${byDoc.name} (document type ${docType})`;
  } else if (byDesc) {
    contentType = byDesc.id;
    typeRule = `${byDesc.name} (description keyword)`;
  } else if (fallback) {
    contentType = fallback.id;
    typeRule = fallback.name;
  }

  // Nations: source-implied first, then keywords, then organisation default.
  const found = new Set<NationId>(item.hints.nations ?? []);
  if (found.size === 0) {
    for (const [id, res] of c.nations) if (res.some((re) => re.test(both))) found.add(id);
  }
  if (found.size === 0) {
    for (const d of orgDefaults) for (const n of d.nations ?? []) found.add(n);
  }
  if (found.size === 0) found.add('uk-wide');
  if (found.size > 1) found.delete('uk-wide');
  const order = NATION_IDS;
  const nations = [...found].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  return { relevant: true, sectors, sectorRules, contentType, typeRule, nations, basis };
}
