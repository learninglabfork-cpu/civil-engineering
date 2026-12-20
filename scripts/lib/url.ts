const TRACKING_PARAMS = /^(utm_[a-z]+|gclid|fbclid|mc_cid|mc_eid|_ga|cmpid)$/i;

/**
 * Canonical form used for deduplication and display:
 * https, lower-case host, no fragment, no tracking parameters, no trailing slash
 * (except for the bare origin), sorted remaining query parameters.
 */
export function canonicalUrl(input: string, base?: string): string {
  const u = new URL(input.trim(), base);
  if (u.protocol === 'http:') u.protocol = 'https:';
  u.hostname = u.hostname.toLowerCase();
  u.hash = '';
  const kept = [...u.searchParams.entries()].filter(([k]) => !TRACKING_PARAMS.test(k));
  kept.sort(([a], [b]) => a.localeCompare(b));
  u.search = '';
  for (const [k, v] of kept) u.searchParams.append(k, v);
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.toString();
}
