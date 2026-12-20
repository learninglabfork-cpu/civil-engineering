const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
  january: 0, february: 1, march: 2, april: 3, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

/**
 * Parse the date formats seen in our sources and return ISO 8601 UTC, or null.
 * - ISO 8601 (with or without offset/fraction): 2026-12-04T16:12:37.982197Z, 2026-12-18T11:36:20.569+00:00
 * - ISO without zone: 2026-12-18T13:24:22.4583298 (Parliament API; treated as UK local time)
 * - RFC 822/1123: Fri, 18 Dec 2026 13:55:01 +0000, also "… 15:52:00 Z" and "GMT"/"BST"
 * - Day month year: "18 Dec 2026", "Published: 7 December 2026" (treated as UK local midnight)
 */
export function parseDate(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim().replace(/^(published|updated|last updated)\s*:?\s*/i, '');
  if (!s) return null;

  // ISO 8601
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i);
  if (iso) {
    const [, y, mo, d, h = '00', mi = '00', se = '00', zone] = iso;
    if (zone) {
      const z = zone.toUpperCase() === 'Z' ? 'Z' : zone.length === 5 ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone;
      return valid(new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}${z}`));
    }
    return ukLocal(+y!, +mo! - 1, +d!, +h, +mi, +se);
  }

  // RFC 822
  const rfc = s.match(
    /^(?:[a-z]{3},?\s+)?(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(Z|GMT|UTC|UT|BST|[+-]\d{4})?$/i,
  );
  if (rfc) {
    const [, d, mon, y, h, mi, se = '00', zone = 'Z'] = rfc;
    const m = MONTHS[mon!.toLowerCase()];
    if (m === undefined) return null;
    const z = zone.toUpperCase();
    const offsetMin =
      z === 'Z' || z === 'GMT' || z === 'UTC' || z === 'UT'
        ? 0
        : z === 'BST'
          ? 60
          : (z.startsWith('-') ? -1 : 1) * (parseInt(z.slice(1, 3), 10) * 60 + parseInt(z.slice(3, 5), 10));
    return valid(new Date(Date.UTC(+y!, m, +d!, +h!, +mi!, +se) - offsetMin * 60_000));
  }

  // "18 Dec 2026" / "7 December 2026"
  const dmy = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?\s+(\d{4})$/i);
  if (dmy) {
    const m = MONTHS[dmy[2]!.toLowerCase()];
    if (m === undefined) return null;
    return ukLocal(+dmy[3]!, m, +dmy[1]!, 0, 0, 0);
  }
  return null;
}

function valid(d: Date): string | null {
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Last Sunday of a month, as a UTC day number. */
function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/** Convert a UK wall-clock time to UTC (BST runs from 01:00 UTC on the last Sunday of March to the last Sunday of October). */
export function ukLocal(y: number, m: number, d: number, h: number, mi: number, s: number): string | null {
  const asUtc = Date.UTC(y, m, d, h, mi, s);
  const bstStart = Date.UTC(y, 2, lastSunday(y, 2), 1);
  const bstEnd = Date.UTC(y, 9, lastSunday(y, 9), 1);
  const inBst = asUtc - 3600_000 >= bstStart && asUtc - 3600_000 < bstEnd;
  return valid(new Date(inBst ? asUtc - 3600_000 : asUtc));
}

export function monthsAgo(now: Date, months: number): Date {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}
