export const AREAS = [
  {
    id: 'design',
    label: 'Design',
    blurb: 'Limit states, actions, Eurocodes, concrete, steel, soils, foundations and drainage.',
    icon: `<svg viewBox="0 0 120 40" role="img" aria-label="Simply supported beam with a load"><path d="M10 26 H110" stroke="currentColor" stroke-width="3"/><path d="M10 26 l-7 10 h14z M110 26 l-7 10 h14z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M60 4 V22 M55 16 l5 6 5-6" fill="none" stroke="var(--color-accent)" stroke-width="2"/></svg>`,
  },
  {
    id: 'construction',
    label: 'Construction',
    blurb: 'Project stages, CDM duties, temporary works, earthworks, piling, NEC, testing and carbon.',
    icon: `<svg viewBox="0 0 120 40" role="img" aria-label="Embankment cross-section with piles"><path d="M4 32 H116" stroke="currentColor" stroke-width="2"/><path d="M20 32 L45 12 H75 L100 32" fill="none" stroke="currentColor" stroke-width="2"/><path d="M52 12 V38 M68 12 V38" stroke="var(--color-accent)" stroke-width="2"/></svg>`,
  },
  {
    id: 'digital',
    label: 'IFC & digital',
    blurb: 'BIM, ISO 19650, the CDE, IFC 4.3 schema, spatial structure, property sets, alignment, MVD, IDS, bSDD and COBie.',
    icon: `<svg viewBox="0 0 120 40" role="img" aria-label="Tree of linked data nodes"><rect x="50" y="2" width="20" height="10" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="28" width="20" height="10" fill="none" stroke="currentColor" stroke-width="2"/><rect x="50" y="28" width="20" height="10" fill="none" stroke="currentColor" stroke-width="2"/><rect x="86" y="28" width="20" height="10" fill="var(--color-accent)" stroke="var(--color-accent)" stroke-width="2"/><path d="M60 12 V20 M24 20 H96 M24 20 V28 M60 20 V28 M96 20 V28" stroke="currentColor" stroke-width="2" fill="none"/></svg>`,
  },
] as const;

export type AreaId = (typeof AREAS)[number]['id'];
export const AREA_IDS = AREAS.map((a) => a.id) as [AreaId, ...AreaId[]];
export const areaLabel = Object.fromEntries(AREAS.map((a) => [a.id, a.label])) as Record<AreaId, string>;

/** Stable anchor id for a glossary term, shared by the glossary page and article links. */
export function termAnchor(term: string): string {
  return term.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
