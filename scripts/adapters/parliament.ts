/**
 * UK Parliament Bills API adapter (https://bills-api.parliament.uk).
 * One item per bill, dated by its latest update and titled with its current stage.
 * Shown as title only: the Open Parliament Licence still needs confirming (see SOURCES.md).
 */
import { fetchJson } from '../lib/http.ts';
import { parseDate } from '../lib/dates.ts';
import type { Adapter, RawItem } from '../lib/types.ts';

interface Bill {
  billId: number;
  shortTitle: string;
  lastUpdate: string;
  isAct: boolean;
  billWithdrawn: string | null;
  currentStage: { description?: string; house?: string } | null;
}
interface BillsResponse {
  items: Bill[];
  totalResults: number;
}

const PAGE = 100;

export function mapBill(b: Bill): RawItem | null {
  const published = parseDate(b.lastUpdate);
  if (!published || !b.shortTitle) return null;
  const stage = b.billWithdrawn ? 'withdrawn' : b.currentStage?.description;
  const house = b.currentStage?.house && b.currentStage.house !== 'Unassigned' ? ` (${b.currentStage.house})` : '';
  return {
    sourceId: 'parliament-bills',
    sourceName: 'UK Parliament',
    title: stage ? `${b.shortTitle}: ${stage}${house}` : b.shortTitle,
    url: `https://bills.parliament.uk/bills/${b.billId}`,
    description: null,
    published,
    updated: null,
    licence: 'title-only',
    hints: { orgs: ['parliament-bills'], docType: 'bill' },
  };
}

export const parliamentAdapter: Adapter = {
  id: 'parliament-bills',
  name: 'UK Parliament Bills',
  homepage: 'https://bills.parliament.uk/',
  async fetch(ctx) {
    const out: RawItem[] = [];
    for (let skip = 0; skip < 2000; skip += PAGE) {
      const res = await fetchJson<BillsResponse>(
        `https://bills-api.parliament.uk/api/v1/Bills?SortOrder=DateUpdatedDescending&Take=${PAGE}&Skip=${skip}`,
      );
      if (!Array.isArray(res.items)) throw new Error('Unexpected Bills API response shape');
      let older = false;
      for (const b of res.items) {
        const item = mapBill(b);
        if (!item) continue;
        if (Date.parse(item.published) < ctx.since.getTime()) {
          older = true;
          break;
        }
        out.push(item);
      }
      if (older || res.items.length < PAGE) break;
    }
    return out;
  },
};
