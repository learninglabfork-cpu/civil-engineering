import type { NationId } from '../../src/lib/taxonomy.ts';

/** A licence decision for an item: OGL/OPL allow reuse of the publisher description; title-only does not. */
export type Licence = 'OGL-3.0' | 'OPL-3.0' | 'title-only';

/** What an adapter returns: raw facts from the source, before classification. */
export interface RawItem {
  sourceId: string;
  /** Publishing body shown to readers, e.g. "National Highways". */
  sourceName: string;
  title: string;
  url: string;
  /** Publisher's own description, plain text, untrimmed. Null if none or reuse not permitted. */
  description: string | null;
  published: string;
  updated: string | null;
  licence: Licence;
  /** Source-specific signals used by classification rules. */
  hints: {
    /** Organisation slugs (GOV.UK) or source keys used for per-organisation defaults. */
    orgs: string[];
    /** Document type, e.g. GOV.UK content_store_document_type or legislation type. */
    docType?: string;
    /** Subject categories supplied by the source (legislation.gov.uk). */
    subjects?: string[];
    /** Nations implied by the source itself (devolved administrations). */
    nations?: NationId[];
  };
}

export interface AdapterContext {
  now: Date;
  /** Fetch items published on or after this date. */
  since: Date;
  log: (msg: string) => void;
}

export interface Adapter {
  id: string;
  name: string;
  /** Home or news page for attribution on the Sources page. */
  homepage: string;
  fetch(ctx: AdapterContext): Promise<RawItem[]>;
}
