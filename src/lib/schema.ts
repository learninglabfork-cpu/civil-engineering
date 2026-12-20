import { z } from 'zod';
import { CONTENT_TYPE_IDS, NATION_IDS, SECTOR_IDS } from './taxonomy.ts';

export const MAX_SUMMARY_WORDS = 40;

const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)) && /^\d{4}-\d{2}-\d{2}T/.test(s), {
  message: 'Expected an ISO 8601 date-time',
});

export const httpsUrl = z
  .url()
  .refine((u) => u.startsWith('https://'), { message: 'Source URLs must use https' });

export const LicenceSchema = z.enum(['OGL-3.0', 'OPL-3.0', 'title-only']);

export const NewsItemSchema = z
  .object({
    id: z.string().regex(/^[a-f0-9]{16}$/),
    title: z.string().min(3).max(300),
    summary: z
      .string()
      .nullable()
      .refine((s) => s === null || s.trim().split(/\s+/).length <= MAX_SUMMARY_WORDS, {
        message: `Summary must be ${MAX_SUMMARY_WORDS} words or fewer`,
      }),
    summaryOrigin: z.enum(['publisher-description']).nullable(),
    sourceId: z.string().min(1),
    sourceName: z.string().min(1),
    url: httpsUrl,
    published: isoDate,
    updated: isoDate.nullable(),
    sectors: z.array(z.enum(SECTOR_IDS)).min(1),
    contentType: z.enum(CONTENT_TYPE_IDS),
    nations: z.array(z.enum(NATION_IDS)).min(1),
    licence: LicenceSchema,
    classification: z.object({
      sectorRules: z.array(z.string()),
      typeRule: z.string(),
      basis: z.enum(['rule', 'default', 'override']),
    }),
  })
  .strict();

export type NewsItem = z.infer<typeof NewsItemSchema>;

export const NewsFileSchema = z.object({
  generatedAt: isoDate,
  items: z.array(NewsItemSchema),
});
export type NewsFile = z.infer<typeof NewsFileSchema>;

export const SourceStatusSchema = z.object({
  name: z.string(),
  lastAttempt: isoDate,
  lastSuccess: isoDate.nullable(),
  lastError: z.string().nullable(),
  fetched: z.number().int().nonnegative(),
  kept: z.number().int().nonnegative(),
});

export const MetaSchema = z.object({
  lastUpdated: isoDate,
  sources: z.record(z.string(), SourceStatusSchema),
});
export type Meta = z.infer<typeof MetaSchema>;
