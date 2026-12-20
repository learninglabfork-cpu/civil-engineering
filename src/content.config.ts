import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { AREA_IDS } from './lib/knowledge.ts';

const httpsUrl = z
  .url()
  .refine((u) => u.startsWith('https://'), { message: 'References must use https URLs' });

const knowledge = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/knowledge' }),
  schema: z
    .object({
      title: z.string().min(3),
      area: z.enum(AREA_IDS),
      order: z.number().int().min(1).max(8),
      /** One-sentence definition. */
      definition: z
        .string()
        .min(20)
        .refine((s) => (s.match(/[.!?](\s|$)/g) ?? []).length === 1, { message: 'Definition must be exactly one sentence' }),
      whyItMatters: z.string().min(40),
      /** Every article starts as a draft; only the site owner changes this. */
      status: z.enum(['draft', 'reviewed']).default('draft'),
      lastReviewed: z.coerce.date(),
      related: z.array(reference('knowledge')).default([]),
      relatedTerms: z.array(z.string()).min(2),
      references: z
        .array(z.object({ title: z.string(), publisher: z.string(), url: httpsUrl, note: z.string().optional() }))
        .min(2),
      standards: z
        .array(
          z.object({
            id: z.string(),
            title: z.string(),
            url: httpsUrl,
            status: z.enum(['current', 'revision-in-progress', 'superseded', 'withdrawn']),
            note: z.string().optional(),
          }),
        )
        .default([]),
    })
    .strict(),
});

const glossary = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/glossary' }),
  schema: z.object({
    terms: z.array(
      z.object({
        term: z.string(),
        definition: z.string().min(10),
        article: reference('knowledge').optional(),
        anchor: z.string().optional(),
        seeAlso: z.array(z.string()).default([]),
      }),
    ),
  }),
});

export const collections = { knowledge, glossary };
