import { describe, expect, it } from 'vitest';
import { monthsAgo, parseDate } from '../scripts/lib/dates.ts';

describe('parseDate', () => {
  it.each([
    ['2026-12-04T16:12:37.982197Z', '2026-12-04T16:12:37.000Z'],
    ['2026-12-18T11:36:20.569+00:00', '2026-12-18T11:36:20.000Z'],
    ['2026-06-18T11:36:20+01:00', '2026-06-18T10:36:20.000Z'],
    ['2026-06-18T11:36:20+0100', '2026-06-18T10:36:20.000Z'],
    ['2026-12-18', '2026-12-18T00:00:00.000Z'],
  ])('parses ISO 8601 %s', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it('treats zone-less ISO times as UK local time (GMT in winter, BST in summer)', () => {
    expect(parseDate('2026-12-18T13:24:22.4583298')).toBe('2026-12-18T13:24:22.000Z');
    expect(parseDate('2026-07-01T13:00:00')).toBe('2026-07-01T12:00:00.000Z');
  });

  it.each([
    ['Fri, 18 Dec 2026 13:55:01 +0000', '2026-12-18T13:55:01.000Z'],
    ['Fri, 18 Dec 2026 15:52:00 Z', '2026-12-18T15:52:00.000Z'],
    ['Wed, 01 Jul 2026 09:00:00 GMT', '2026-07-01T09:00:00.000Z'],
    ['Wed, 01 Jul 2026 10:00:00 BST', '2026-07-01T09:00:00.000Z'],
    ['Wed, 01 Jul 2026 10:00:00 +0100', '2026-07-01T09:00:00.000Z'],
    ['1 Jul 2026 10:00 -0500', '2026-07-01T15:00:00.000Z'],
  ])('parses RFC 822 %s', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it.each([
    ['Published: 4 Dec 2026', '2026-12-04T00:00:00.000Z'],
    ['7 December 2026', '2026-12-07T00:00:00.000Z'],
    ['15 July 2026', '2026-07-14T23:00:00.000Z'],
    ['1st March 2026', '2026-03-01T00:00:00.000Z'],
  ])('parses day–month–year %s as UK midnight', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it('handles the BST changeover boundaries', () => {
    // 2026: BST starts 29 March 01:00 UTC, ends 25 October 01:00 UTC.
    expect(parseDate('2026-03-29T00:30:00')).toBe('2026-03-29T00:30:00.000Z');
    expect(parseDate('2026-03-29T03:00:00')).toBe('2026-03-29T02:00:00.000Z');
    expect(parseDate('2026-10-25T03:00:00')).toBe('2026-10-25T03:00:00.000Z');
  });

  it.each([null, undefined, '', 'not a date', '32 Foo 2026', 'Mon, 18 Xyz 2026 10:00:00 Z'])(
    'returns null for %s',
    (input) => {
      expect(parseDate(input)).toBeNull();
    },
  );
});

describe('monthsAgo', () => {
  it('subtracts calendar months', () => {
    expect(monthsAgo(new Date('2026-12-20T00:00:00Z'), 12).toISOString()).toBe('2025-12-20T00:00:00.000Z');
  });
});
