import { describe, expect, it } from 'vitest';
import { classify, compileConfig, compileKeyword, loadClassificationConfig, loadOverrides } from '../scripts/lib/classify.ts';
import { dedupe, mergeRaw, processItems } from '../scripts/lib/pipeline.ts';
import type { RawItem } from '../scripts/lib/types.ts';

const cfg = loadClassificationConfig();
const compiled = compileConfig(cfg);
const now = new Date('2026-12-20T12:00:00Z');

function raw(over: Partial<RawItem> & { title: string }): RawItem {
  return {
    sourceId: 'govuk',
    sourceName: 'Department for Transport',
    url: `https://www.gov.uk/government/news/${over.title.toLowerCase().replace(/\W+/g, '-')}`,
    description: null,
    published: '2026-12-01T09:00:00.000Z',
    updated: null,
    licence: 'OGL-3.0',
    hints: { orgs: ['department-for-transport'] },
    ...over,
  };
}

describe('keyword compilation', () => {
  it('matches whole words case-insensitively', () => {
    const re = compileKeyword('bridge');
    expect(re.test('New Bridge opens')).toBe(true);
    expect(re.test('Bridgend station')).toBe(false);
  });
  it('honours "=" for case-sensitive acronyms', () => {
    const re = compileKeyword('=Act');
    expect(re.test('Building Safety Act')).toBe(true);
    expect(re.test('we must act now')).toBe(false);
  });
  it('supports regular expressions and symbols', () => {
    expect(compileKeyword('=/\\b[AM]\\d{1,4}\\b/').test('A9 dualling')).toBe(true);
    expect(compileKeyword('£').test('£73 bn more')).toBe(true);
    expect(compileKeyword('trunk road').test('trunk  road')).toBe(true);
  });
});

describe('classify', () => {
  it('assigns sectors from title keywords', () => {
    const c = classify(raw({ title: 'A47 junction upgrade and new bridge open' }), compiled);
    expect(c.relevant).toBe(true);
    if (c.relevant) {
      expect(c.sectors).toContain('highways');
      expect(c.sectors).toContain('bridges-structures');
      expect(c.basis).toBe('rule');
    }
  });
  it('drops broad-department items with no infrastructure link', () => {
    const c = classify(raw({ title: 'Minister visits school', description: 'A visit to discuss careers.' }), compiled);
    expect(c).toEqual({ relevant: false, reason: 'not-infrastructure' });
  });
  it('applies exclusion keywords', () => {
    const c = classify(raw({ title: 'Changes to the driving test booking system' }), compiled);
    expect(c.relevant).toBe(false);
  });
  it('sends uncertain infrastructure items to Cross-sector', () => {
    const c = classify(raw({ title: 'Infrastructure skills update' }), compiled);
    expect(c.relevant && c.sectors).toEqual(['cross-sector']);
  });
  it('uses the organisation default sector for specialist bodies', () => {
    const c = classify(raw({ title: 'Annual report published', hints: { orgs: ['national-highways'] } }), compiled);
    expect(c.relevant && c.sectors).toEqual(['highways']);
    expect(c.relevant && c.basis).toBe('default');
    expect(c.relevant && c.nations).toEqual(['england']);
  });
  it('classifies content type by title keyword, then document type', () => {
    const planning = classify(raw({ title: 'Development consent decision for new runway' }), compiled);
    expect(planning.relevant && planning.contentType).toBe('planning');
    const policy = classify(raw({ title: 'Rail network changes', hints: { orgs: ['department-for-transport'], docType: 'open_consultation' } }), compiled);
    expect(policy.relevant && policy.contentType).toBe('policy');
    const funding = classify(raw({ title: '£200 million for local roads' }), compiled);
    expect(funding.relevant && funding.contentType).toBe('funding');
  });
  it('infers nations from keywords and source hints', () => {
    const scot = classify(raw({ title: 'Rail electrification in Scotland' }), compiled);
    expect(scot.relevant && scot.nations).toEqual(['scotland']);
    const wales = classify(raw({ title: 'New flood defences', hints: { orgs: ['welsh-government'], nations: ['wales'] } }), compiled);
    expect(wales.relevant && wales.nations).toEqual(['wales']);
  });
});

describe('dedupe', () => {
  it('merges records with the same canonical URL, preferring one with a description', () => {
    const a = raw({ title: 'Bridge works', url: 'http://www.gov.uk/government/news/bridge-works/', hints: { orgs: ['national-highways'] } });
    const b = raw({ title: 'Bridge works', url: 'https://www.gov.uk/government/news/bridge-works?utm_source=x', description: 'Desc', updated: '2026-12-05T00:00:00.000Z' });
    const out = dedupe([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0]?.description).toBe('Desc');
    expect(out[0]?.url).toBe('https://www.gov.uk/government/news/bridge-works');
    expect(out[0]?.hints.orgs.sort()).toEqual(['department-for-transport', 'national-highways']);
    expect(out[0]?.updated).toBe('2026-12-05T00:00:00.000Z');
  });
  it('drops items with unusable URLs', () => {
    expect(dedupe([raw({ title: 'x', url: 'mailto:someone' })])).toHaveLength(0);
  });
  it('mergeRaw lets the newer fetch win', () => {
    const merged = mergeRaw([raw({ title: 'Old title', url: 'https://www.gov.uk/a' })], [raw({ title: 'New title', url: 'https://www.gov.uk/a/' })]);
    expect(merged.map((m) => m.title)).toEqual(['New title']);
  });
});

describe('processItems', () => {
  it('trims summaries, respects licences, splits archive and validates', () => {
    const long = Array.from({ length: 80 }, () => 'bridge').join(' ');
    const res = processItems(
      [
        raw({ title: 'Bridge strengthening scheme', description: long }),
        raw({ title: 'Rail station upgrade', sourceId: 'network-rail', sourceName: 'Network Rail', licence: 'title-only', description: 'Should not show', url: 'https://www.networkrailmediacentre.co.uk/news/a', hints: { orgs: ['network-rail'] } }),
        raw({ title: 'Old motorway scheme', published: '2025-06-01T00:00:00.000Z' }),
        raw({ title: 'Future-dated motorway item', published: '2027-06-01T00:00:00.000Z' }),
      ],
      cfg,
      [],
      now,
    );
    expect(res.invalid).toEqual([]);
    expect(res.current).toHaveLength(2);
    const bridge = res.current.find((i) => i.title.startsWith('Bridge'))!;
    expect(bridge.summary!.split(' ')).toHaveLength(40);
    expect(bridge.summaryOrigin).toBe('publisher-description');
    expect(res.current.find((i) => i.sourceId === 'network-rail')!.summary).toBeNull();
    expect(res.archive.map((i) => i.title)).toEqual(['Old motorway scheme']);
    expect(res.excluded.map((e) => e.reason)).toContain('future-dated');
  });
  it('applies manual overrides', () => {
    const url = 'https://www.gov.uk/government/news/minister-visits-school';
    const res = processItems(
      [raw({ title: 'Minister visits school' }), raw({ title: 'Bridge scheme', url: 'https://www.gov.uk/b' })],
      cfg,
      [
        { url, sectors: ['rail'], contentType: 'policy' },
        { url: 'https://www.gov.uk/b', exclude: true },
      ],
      now,
    );
    expect(res.current).toHaveLength(1);
    expect(res.current[0]).toMatchObject({ sectors: ['rail'], contentType: 'policy', classification: { basis: 'override' } });
  });
  it('loads the shipped overrides file', () => {
    expect(Array.isArray(loadOverrides())).toBe(true);
  });
});
