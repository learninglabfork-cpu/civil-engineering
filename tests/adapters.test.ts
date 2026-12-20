import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atomUrl, mapAtom, mapSearchResult, searchUrl } from '../scripts/adapters/govuk.ts';
import { englishTitle, mapLegislationEntry } from '../scripts/adapters/legislation.ts';
import { mapBill } from '../scripts/adapters/parliament.ts';
import { mapFeedXml, type FeedSourceDef } from '../scripts/adapters/rss.ts';
import { parseTransportScotlandList } from '../scripts/adapters/transport-scotland.ts';
import { parseFeed } from '../scripts/lib/feed.ts';

const fx = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const since = new Date('2025-12-20T00:00:00Z');

describe('feed parser', () => {
  it('parses RSS with CDATA, HTML descriptions and categories', () => {
    const [first] = parseFeed(fx('rss.xml'));
    expect(first?.title).toBe('New bridge & viaduct works start');
    expect(first?.description).toBe('Work starts on a replacement bridge.');
    expect(first?.published).toBe('2026-12-18T15:52:00.000Z');
    expect(first?.categories).toEqual(['Roads']);
  });
  it('parses Atom with HTML summaries', () => {
    const [e] = parseFeed(fx('atom.xml'));
    expect(e?.link).toBe('https://www.gov.uk/government/news/test-motorway-scheme');
    expect(e?.description).toBe('The upgraded junction opens to traffic.');
  });
  it('rejects non-feed documents', () => {
    expect(() => parseFeed('<html><body>Nope</body></html>')).toThrow(/not an RSS or Atom/);
  });
});

describe('GOV.UK adapter', () => {
  const org = { slug: 'national-highways', name: 'National Highways' };
  it('builds a Search API URL with organisation, supergroups, date filter and fields', () => {
    const u = new URL(searchUrl(org.slug, since, 100));
    expect(u.searchParams.get('filter_organisations')).toBe('national-highways');
    expect(u.searchParams.get('filter_public_timestamp')).toBe('from:2025-12-20');
    expect(u.searchParams.get('order')).toBe('-public_timestamp');
    expect(u.searchParams.get('start')).toBe('100');
    expect(u.searchParams.getAll('fields[]')).toContain('description');
  });
  it('maps a search result and uses the lead organisation as source name', () => {
    const item = mapSearchResult(
      {
        title: ' Junction upgrade ',
        description: 'Work begins.',
        link: '/government/news/junction-upgrade',
        public_timestamp: '2026-12-01T09:00:00Z',
        updated_at: '2026-12-01T09:05:00.000+00:00',
        content_store_document_type: 'press_release',
        organisations: [{ slug: 'department-for-transport', title: 'Department for Transport' }],
      },
      org,
    );
    expect(item).toMatchObject({
      title: 'Junction upgrade',
      url: 'https://www.gov.uk/government/news/junction-upgrade',
      sourceName: 'Department for Transport',
      updated: null, // within 24 h of publishing: not a real update
      licence: 'OGL-3.0',
      hints: { docType: 'press_release' },
    });
    expect(item?.hints.orgs).toEqual(['national-highways', 'department-for-transport']);
  });
  it('keeps genuine later updates', () => {
    const item = mapSearchResult(
      { title: 'T', link: '/x', public_timestamp: '2026-11-01T09:00:00Z', updated_at: '2026-12-01T09:00:00Z' },
      org,
    );
    expect(item?.updated).toBe('2026-12-01T09:00:00.000Z');
  });
  it('skips statistics announcements, external links and incomplete results', () => {
    expect(mapSearchResult({ title: 'T', link: '/x', public_timestamp: '2026-12-01T09:00:00Z', content_store_document_type: 'national_statistics_announcement' }, org)).toBeNull();
    expect(mapSearchResult({ title: 'T', link: 'https://elsewhere.test/x', public_timestamp: '2026-12-01T09:00:00Z' }, org)).toBeNull();
    expect(mapSearchResult({ title: 'T', link: '/x' }, org)).toBeNull();
  });
  it('maps the Atom fallback feed', () => {
    expect(atomUrl('national-highways')).toContain('organisations%5B%5D=national-highways');
    const items = mapAtom(fx('atom.xml'), org, since);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ sourceName: 'National Highways', hints: { orgs: ['national-highways'] } });
  });
});

describe('legislation.gov.uk adapter', () => {
  const entries = parseFeed(fx('legislation.xml'));
  it('keeps infrastructure subjects, upgrades links to https, and records subjects', () => {
    const item = mapLegislationEntry(entries[0]!);
    expect(item).toMatchObject({
      title: 'The Test Airport Development Consent Order 2026',
      url: 'https://www.legislation.gov.uk/uksi/2026/9999/made',
      hints: { subjects: ['INFRASTRUCTURE PLANNING'] },
    });
  });
  it('takes the English title from bilingual entries and infers Wales', () => {
    expect(englishTitle(entries[1]!)).toBe('The Test Building (Wales) Regulations 2026');
    expect(mapLegislationEntry(entries[1]!)?.hints.nations).toEqual(['wales']);
  });
  it('drops unrelated subjects', () => {
    expect(mapLegislationEntry(entries[2]!)).toBeNull();
  });
});

describe('Parliament Bills adapter', () => {
  it('titles a bill with its stage and links to the bill page', () => {
    const item = mapBill({
      billId: 1,
      shortTitle: 'Test Railways Bill',
      lastUpdate: '2026-12-17T10:00:00',
      isAct: false,
      billWithdrawn: null,
      currentStage: { description: 'Report stage', house: 'Lords' },
    });
    expect(item).toMatchObject({
      title: 'Test Railways Bill: Report stage (Lords)',
      url: 'https://bills.parliament.uk/bills/1',
      description: null,
      licence: 'title-only',
    });
  });
});

describe('RSS feed adapters', () => {
  const def: FeedSourceDef = { id: 'x', name: 'X', feedUrl: 'https://x.test/feed', homepage: 'https://x.test', licence: 'OGL-3.0', nations: ['wales'] };
  it('filters by date window and carries nations', () => {
    const items = mapFeedXml(fx('rss.xml'), def, since);
    expect(items).toHaveLength(1);
    expect(items[0]?.hints.nations).toEqual(['wales']);
    expect(items[0]?.description).toBe('Work starts on a replacement bridge.');
  });
  it('never stores descriptions for title-only sources', () => {
    const items = mapFeedXml(fx('rss.xml'), { ...def, licence: 'title-only' }, since);
    expect(items[0]?.description).toBeNull();
  });
});

describe('Transport Scotland list parser', () => {
  it('reads title, absolute link, date and standfirst', () => {
    const items = parseTransportScotlandList(fx('transport-scotland.html'));
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'Test dualling milestone reached',
      url: 'https://www.transport.gov.scot/news/test-dualling-milestone/',
      published: '2026-12-04T00:00:00.000Z',
      description: 'Beam installation complete on a new overbridge.',
    });
    expect(items[1]?.description).toBeNull();
    expect(items[1]?.published).toBe('2026-07-14T23:00:00.000Z');
  });
});
