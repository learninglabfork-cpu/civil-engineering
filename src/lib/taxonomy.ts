/** Shared taxonomy for the news section. Used by the pipeline and the site. */

export const SECTORS = [
  { id: 'highways', label: 'Highways & Roads' },
  { id: 'rail', label: 'Rail' },
  { id: 'bridges-structures', label: 'Bridges & Structures' },
  { id: 'tunnels-geotechnical', label: 'Tunnels & Geotechnical' },
  { id: 'water', label: 'Water & Wastewater' },
  { id: 'flood-coastal', label: 'Flood & Coastal' },
  { id: 'energy-nuclear', label: 'Energy & Nuclear' },
  { id: 'ports-airports', label: 'Ports & Airports' },
  { id: 'buildings-safety', label: 'Buildings & Building Safety' },
  { id: 'cross-sector', label: 'Cross-sector' },
] as const;

export const CONTENT_TYPES = [
  { id: 'project', label: 'Project development' },
  { id: 'planning', label: 'Planning & consents' },
  { id: 'policy', label: 'Policy & regulation' },
  { id: 'funding', label: 'Funding & pipeline' },
  { id: 'standards', label: 'Standards & guidance' },
] as const;

export const NATIONS = [
  { id: 'england', label: 'England' },
  { id: 'scotland', label: 'Scotland' },
  { id: 'wales', label: 'Wales' },
  { id: 'northern-ireland', label: 'Northern Ireland' },
  { id: 'uk-wide', label: 'UK-wide' },
] as const;

export type SectorId = (typeof SECTORS)[number]['id'];
export type ContentTypeId = (typeof CONTENT_TYPES)[number]['id'];
export type NationId = (typeof NATIONS)[number]['id'];

export const SECTOR_IDS = SECTORS.map((s) => s.id) as [SectorId, ...SectorId[]];
export const CONTENT_TYPE_IDS = CONTENT_TYPES.map((s) => s.id) as [ContentTypeId, ...ContentTypeId[]];
export const NATION_IDS = NATIONS.map((s) => s.id) as [NationId, ...NationId[]];

const lookup = <T extends { id: string; label: string }>(list: readonly T[]) =>
  Object.fromEntries(list.map((x) => [x.id, x.label])) as Record<T['id'], string>;

export const sectorLabel = lookup(SECTORS);
export const contentTypeLabel = lookup(CONTENT_TYPES);
export const nationLabel = lookup(NATIONS);
