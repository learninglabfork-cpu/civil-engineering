import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { runChecks } from '../scripts/verify-calcs.ts';

const ROOT = join(import.meta.dirname, '..');
const KNOWLEDGE = join(ROOT, 'src/content/knowledge');

interface Article {
  id: string;
  fm: Record<string, any>;
  body: string;
}

const articles: Article[] = readdirSync(KNOWLEDGE).flatMap((area) =>
  readdirSync(join(KNOWLEDGE, area))
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => {
      const raw = readFileSync(join(KNOWLEDGE, area, f), 'utf8');
      const [, front, ...rest] = raw.split(/^---$/m);
      return { id: `${area}/${f.replace(/\.mdx$/, '')}`, fm: parse(front!), body: rest.join('---') };
    }),
);

const glossary: { term: string; article?: string; seeAlso?: string[] }[] = parse(
  readFileSync(join(ROOT, 'src/content/glossary/terms.yaml'), 'utf8'),
).terms;

/** Words in a section, ignoring code blocks, figures and tags. */
function sectionWords(body: string, heading: string): number {
  const m = body.match(new RegExp(`^## ${heading}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'));
  if (!m) return 0;
  const text = m[1]!
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<figure[\s\S]*?<\/figure>/g, '')
    .replace(/<[^>]+>/g, '');
  return (text.match(/[A-Za-z0-9][\w'’.-]*/g) ?? []).length;
}

describe('knowledge articles', () => {
  it('has at least 8 articles in each of the three areas, ordered 1…n without gaps', () => {
    for (const area of ['design', 'construction', 'digital']) {
      const inArea = articles.filter((a) => a.id.startsWith(`${area}/`));
      expect(inArea.length).toBeGreaterThanOrEqual(8);
      const orders = inArea.map((a) => a.fm.order as number).sort((x, y) => x - y);
      expect(orders, area).toEqual(inArea.map((_, i) => i + 1));
    }
  });

  it.each(articles.map((a) => [a.id, a] as const))('%s has the required structure', (_id, a) => {
    expect(a.fm.status ?? 'draft').toBe('draft');
    expect(a.fm.lastReviewed).toBeTruthy();
    expect(a.fm.references.length).toBeGreaterThanOrEqual(2);
    for (const r of a.fm.references) expect(r.url).toMatch(/^https:\/\//);
    expect(a.body).toMatch(/^## Explanation$/m);
    expect(a.body).toMatch(/^## (Worked|Practical) example$/m);
    expect(a.body).toMatch(/^## Common mistakes$/m);
    const words = sectionWords(a.body, 'Explanation');
    expect(words, `${a.id} explanation is ${words} words`).toBeGreaterThanOrEqual(500);
    expect(words, `${a.id} explanation is ${words} words`).toBeLessThanOrEqual(900);
  });

  it('links related articles that exist', () => {
    const ids = new Set(articles.map((a) => a.id));
    for (const a of articles) for (const r of a.fm.related ?? []) expect(ids, `${a.id} → ${r}`).toContain(r);
  });
});

describe('glossary', () => {
  const terms = new Set(glossary.map((g) => g.term));

  it('defines every related term used by an article', () => {
    const missing = articles.flatMap((a) => (a.fm.relatedTerms as string[]).filter((t) => !terms.has(t)).map((t) => `${a.id}: ${t}`));
    expect(missing).toEqual([]);
  });

  it('points every term at an existing article', () => {
    const ids = new Set(articles.map((a) => a.id));
    for (const g of glossary) if (g.article) expect(ids, g.term).toContain(g.article);
  });

  it('has no duplicate terms and only resolvable see-also links', () => {
    expect(terms.size).toBe(glossary.length);
    for (const g of glossary) for (const s of g.seeAlso ?? []) expect(terms, `${g.term} → ${s}`).toContain(s);
  });
});

describe('worked calculations', () => {
  it('recomputes every value shown in the articles', () => {
    expect(runChecks(ROOT)).toEqual([]);
  });
});

describe('IFC teaching files', () => {
  it.each(['minimal-bridge.ifc', 'minimal-alignment.ifc', 'beams-loadbearing.ids'])('%s exists and is referenced', (f) => {
    expect(existsSync(join(ROOT, 'public/examples', f))).toBe(true);
    expect(articles.some((a) => a.body.includes(`examples/${f}`))).toBe(true);
  });

  it('declares the IFC 4.3 schema', () => {
    for (const f of ['minimal-bridge.ifc', 'minimal-alignment.ifc']) {
      expect(readFileSync(join(ROOT, 'public/examples', f), 'utf8')).toContain("FILE_SCHEMA(('IFC4X3_ADD2'))");
    }
  });
});
