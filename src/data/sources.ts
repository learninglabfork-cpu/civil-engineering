/** Human-readable source register for the /sources/ page. Keep in step with SOURCES.md. */

export interface SourceInfo {
  id: string;
  name: string;
  url: string;
  access: string;
  licence: string;
  display: 'Title + publisher’s summary' | 'Title only';
  note?: string;
}

export const IMPORTED: SourceInfo[] = [
  {
    id: 'govuk',
    name: 'GOV.UK (DfT, MHCLG, DESNZ, Defra, Environment Agency, National Highways, NISTA, Planning Inspectorate, Building Safety Regulator, HS2 Ltd, HSE, ORR, Ofwat, Ofgem)',
    url: 'https://www.gov.uk/search/news-and-communications',
    access: 'GOV.UK Search API, with GOV.UK Atom feeds as a fallback',
    licence: 'Open Government Licence v3.0',
    display: 'Title + publisher’s summary',
    note: 'GOV.UK describes the Search API as unsupported, so it may change without notice.',
  },
  {
    id: 'legislation',
    name: 'legislation.gov.uk',
    url: 'https://www.legislation.gov.uk/new',
    access: 'Atom search feeds, filtered by subject',
    licence: 'Open Government Licence v3.0',
    display: 'Title + publisher’s summary',
  },
  {
    id: 'parliament-bills',
    name: 'UK Parliament Bills',
    url: 'https://bills.parliament.uk/',
    access: 'Bills API',
    licence: 'To be confirmed (Open Parliament Licence expected)',
    display: 'Title only',
  },
  {
    id: 'welsh-government',
    name: 'Welsh Government',
    url: 'https://www.gov.wales/announcements',
    access: 'RSS feed',
    licence: 'Open Government Licence v3.0',
    display: 'Title only',
    note: 'The feed has no descriptions.',
  },
  {
    id: 'dfi-ni',
    name: 'Department for Infrastructure (Northern Ireland)',
    url: 'https://www.infrastructure-ni.gov.uk/news',
    access: 'RSS feed',
    licence: 'Open Government Licence v3.0',
    display: 'Title + publisher’s summary',
  },
  {
    id: 'transport-scotland',
    name: 'Transport Scotland',
    url: 'https://www.transport.gov.scot/news/',
    access: 'News list page (title, date and standfirst only; no feed is published)',
    licence: 'Open Government Licence v3.0',
    display: 'Title + publisher’s summary',
  },
  {
    id: 'office-of-rail-and-road',
    name: 'Office of Rail and Road',
    url: 'https://www.orr.gov.uk/search-news',
    access: 'RSS feed',
    licence: 'Open Government Licence v3.0',
    display: 'Title + publisher’s summary',
  },
  {
    id: 'network-rail',
    name: 'Network Rail Media Centre',
    url: 'https://www.networkrailmediacentre.co.uk/',
    access: 'RSS feed',
    licence: '© Network Rail (reuse terms not confirmed)',
    display: 'Title only',
  },
  {
    id: 'bga',
    name: 'British Geotechnical Association',
    url: 'https://www.britishgeotech.org/news/',
    access: 'RSS feed',
    licence: '© British Geotechnical Association',
    display: 'Title only',
  },
];

export interface LinkOnly {
  name: string;
  url: string;
  reason: string;
}

export const LINK_ONLY: LinkOnly[] = [
  { name: 'UK Infrastructure Pipeline (NISTA)', url: 'https://www.gov.uk/government/publications/uk-infrastructure-pipeline', reason: 'The pipeline is an interactive application with no published feed. NISTA announcements still appear through GOV.UK.' },
  { name: 'National Infrastructure Planning', url: 'https://national-infrastructure-consenting.planninginspectorate.gov.uk/', reason: 'No feed, and the site asks automated agents not to crawl it. Decisions still appear through GOV.UK and legislation.gov.uk.' },
  { name: 'Scottish Government news', url: 'https://www.gov.scot/news/', reason: 'The site blocks automated requests.' },
  { name: 'HSE press releases', url: 'https://press.hse.gov.uk/', reason: 'Press releases are not offered for automated reuse. HSE items on GOV.UK are included.' },
  { name: 'Ofwat news', url: 'https://www.ofwat.gov.uk/', reason: 'The site blocks automated requests. Ofwat items on GOV.UK are included.' },
  { name: 'Ofgem news', url: 'https://www.ofgem.gov.uk/news-and-insight/news', reason: 'The published feed is empty. Ofgem items on GOV.UK are included.' },
  { name: 'Institution of Civil Engineers', url: 'https://www.ice.org.uk/news-insight', reason: 'The site blocks automated requests.' },
  { name: 'Institution of Structural Engineers', url: 'https://www.istructe.org/resources/news/', reason: 'The site blocks automated requests.' },
  { name: 'CIHT', url: 'https://www.ciht.org.uk/news/', reason: 'No feed is published.' },
  { name: 'CIRIA', url: 'https://www.ciria.org/CIRIA/News', reason: 'No feed, and the terms do not permit reuse.' },
];
