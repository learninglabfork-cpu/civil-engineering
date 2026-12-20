/**
 * External link checker.
 *
 * Collects every external https link from the built site (dist/) and from the
 * news data files, then checks that each one resolves. Requests are made one at
 * a time per host with a delay, using HEAD where possible.
 *
 * Some sites block automated requests (bot challenges, robots.txt rules aimed at
 * automated agents, or redirects to hosts that block them). Their links are not
 * fetched: they are listed in the report for manual checking instead.
 *
 * Usage: npm run build && npm run check-links [-- --skip-news] [-- --only=host]
 * Writes reports/link-check.json and reports/link-check.md. Exits 1 on any failure.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const UA = 'UKCivilEngineeringHub-LinkChecker/1.0 (+https://github.com/learninglabfork-cpu/civil-engineering)';
const args = new Set(process.argv.slice(2));
const skipNews = args.has('--skip-news');
const only = [...args].find((a) => a.startsWith('--only='))?.slice(7);

/** Hosts whose links are listed for manual checking rather than fetched. */
export const MANUAL_HOSTS: Record<string, string> = {
  'www.iso.org': 'Cloudflare bot challenge (HTTP 403)',
  'ifc43-docs.standards.buildingsmart.org': 'Cloudflare bot challenge (HTTP 403)',
  'standards.buildingsmart.org': 'Cloudflare bot challenge (HTTP 403)',
  'technical.buildingsmart.org': 'Cloudflare bot challenge (HTTP 403)',
  'www.buildingsmart.org': 'Cloudflare bot challenge (HTTP 403)',
  'search.bsdd.buildingsmart.org': 'buildingSMART service; blocks automated checks',
  'www.parliament.uk': 'Cloudflare bot challenge (HTTP 403)',
  'www.architecture.com': 'Redirects to www.riba.org, which blocks automated checks',
  'www.riba.org': 'Blocks automated checks',
  'www.ukbimframework.org': 'Redirects to a host that blocks automated checks',
  'www.steelconstruction.info': 'Redirects to steelconstruction.info, which blocks automated checks',
  'www.ice.org.uk': 'HTTP 403 to automated requests',
  'www.istructe.org': 'HTTP 403 to automated requests',
  'www.ofwat.gov.uk': 'HTTP 403 to automated requests',
  'www.gov.scot': 'Bot challenge (HTTP 202)',
  'national-infrastructure-consenting.planninginspectorate.gov.uk': 'robots.txt disallows automated agents',
};

/** Bot-challenge pages served with HTTP 403. */
const SOFT_BLOCK = /just a moment|attention required|captcha|access denied/i;
/** A sandbox or corporate proxy refusing the request (not the site itself). */
const PROXY_BLOCK = /not enabled for this session|agent proxy|host not in allowlist/i;
/** Links to files in this repository are checked against the working tree. */
const OWN_REPO = /^https:\/\/github\.com\/learninglabfork-cpu\/civil-engineering\/(?:blob|tree)\/[^/]+\/(.+)$/;

interface Result {
  url: string;
  status: number | null;
  outcome: 'ok' | 'failed' | 'manual';
  note?: string;
  finalUrl?: string;
  foundIn: string[];
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function decode(s: string) {
  return s.replace(/&amp;/g, '&').replace(/&#38;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export function collectLinks(): Map<string, Set<string>> {
  const links = new Map<string, Set<string>>();
  const add = (url: string, where: string) => {
    const u = decode(url).trim();
    if (!/^https?:\/\//.test(u)) return;
    const host = new URL(u).hostname;
    if (host.endsWith('github.io') && u.includes('/civil-engineering')) return; // the site itself
    if (!links.has(u)) links.set(u, new Set());
    links.get(u)!.add(where);
  };
  const dist = join(ROOT, 'dist');
  for (const file of walk(dist).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    const page = file.slice(dist.length).replace(/index\.html$/, '');
    for (const m of html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/g)) add(m[1]!, page);
  }
  if (!skipNews) {
    const newsDir = join(ROOT, 'src/data/news');
    const files = [join(newsDir, 'items.json'), ...walk(join(newsDir, 'archive')).filter((f) => f.endsWith('.json'))];
    for (const f of files) {
      for (const item of JSON.parse(readFileSync(f, 'utf8')).items as { url: string }[]) add(item.url, 'news data');
    }
  } else {
    for (const [u, w] of links) if ([...w].every((p) => p.startsWith('/news/'))) links.delete(u);
  }
  return links;
}

/** Turns a URL into the request that best proves it exists. */
function probeFor(url: string): { url: string; method: 'HEAD' | 'GET'; needsBody: boolean } {
  const u = new URL(url);
  // Parliament's bill pages sit behind a bot challenge; its official API confirms the same bill.
  const bill = u.hostname === 'bills.parliament.uk' && u.pathname.match(/^\/bills\/(\d+)/);
  if (bill) return { url: `https://bills-api.parliament.uk/api/v1/Bills/${bill[1]}`, method: 'GET', needsBody: false };
  // BSI Knowledge returns HTTP 200 with the title "Product not found" for missing products.
  if (u.hostname === 'knowledge.bsigroup.com') return { url, method: 'GET', needsBody: true };
  return { url, method: 'HEAD', needsBody: false };
}

async function request(url: string, method: 'HEAD' | 'GET') {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25_000);
  try {
    return await fetch(url, { method, redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'text/html,application/json;q=0.9,*/*;q=0.8' } });
  } finally {
    clearTimeout(t);
  }
}

async function check(url: string): Promise<Omit<Result, 'foundIn'>> {
  const host = new URL(url).hostname;
  const own = url.match(OWN_REPO);
  if (own) {
    const exists = existsSync(join(ROOT, decodeURIComponent(own[1]!)));
    return { url, status: null, outcome: exists ? 'ok' : 'failed', note: exists ? 'File exists in this repository' : 'File not found in this repository' };
  }
  if (MANUAL_HOSTS[host]) return { url, status: null, outcome: 'manual', note: MANUAL_HOSTS[host] };
  const probe = probeFor(url);
  let lastErr = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let res = await request(probe.url, probe.method);
      if (probe.method === 'HEAD' && [403, 404, 405, 501].includes(res.status)) res = await request(probe.url, 'GET');
      const body = probe.needsBody || res.status === 403 ? await res.text() : '';
      if (res.status === 429 || res.status >= 500) {
        lastErr = `HTTP ${res.status}`;
        await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      if (res.status === 403 && PROXY_BLOCK.test(body)) {
        return { url, status: 403, outcome: 'manual', note: 'Refused by the network proxy where the check ran; re-run elsewhere or check by hand' };
      }
      if (res.status === 403 && (SOFT_BLOCK.test(body) || res.headers.get('cf-mitigated'))) {
        return { url, status: 403, outcome: 'manual', note: 'Bot challenge on this request', finalUrl: res.url };
      }
      if (!res.ok) return { url, status: res.status, outcome: 'failed', note: `HTTP ${res.status}`, finalUrl: res.url };
      if (probe.needsBody && /<title[^>]*>\s*Product not found/i.test(body)) {
        return { url, status: res.status, outcome: 'failed', note: 'BSI page says "Product not found"' };
      }
      return { url, status: res.status, outcome: 'ok', ...(res.url !== url ? { finalUrl: res.url } : {}) };
    } catch (e) {
      lastErr = (e as Error).message;
      const proxyRefused = /403|tunnel|ECONNREFUSED/i.test(String((e as any)?.cause ?? lastErr));
      if (proxyRefused && attempt === 0 && process.env.HTTPS_PROXY) {
        return { url, status: null, outcome: 'manual', note: `Not reachable from this network (${lastErr})` };
      }
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  return { url, status: null, outcome: 'failed', note: lastErr || 'unknown error' };
}

async function main() {
  const links = collectLinks();
  const byHost = new Map<string, string[]>();
  for (const url of links.keys()) {
    const host = new URL(url).hostname;
    if (only && host !== only) continue;
    byHost.set(host, [...(byHost.get(host) ?? []), url]);
  }
  const total = [...byHost.values()].reduce((n, l) => n + l.length, 0);
  console.log(`Checking ${total} external links across ${byHost.size} hosts…`);
  const results: Result[] = [];
  const delayFor = (host: string) => (host.endsWith('gov.uk') ? 250 : 1000);
  await Promise.all(
    [...byHost.entries()].map(async ([host, urls]) => {
      for (const url of urls) {
        const r = await check(url);
        results.push({ ...r, foundIn: [...links.get(url)!].slice(0, 5) });
        if (r.outcome !== 'manual') await new Promise((res) => setTimeout(res, delayFor(host)));
      }
    }),
  );
  results.sort((a, b) => a.url.localeCompare(b.url));
  const failed = results.filter((r) => r.outcome === 'failed');
  const manual = results.filter((r) => r.outcome === 'manual');
  const ok = results.filter((r) => r.outcome === 'ok');

  mkdirSync(join(ROOT, 'reports'), { recursive: true });
  writeFileSync(join(ROOT, 'reports/link-check.json'), JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
  const manualByHost = new Map<string, Result[]>();
  for (const r of manual) {
    const h = new URL(r.url).hostname;
    manualByHost.set(h, [...(manualByHost.get(h) ?? []), r]);
  }
  const md = [
    `# Link check`,
    ``,
    `Checked ${new Date().toISOString()}: ${ok.length} OK, ${failed.length} failed, ${manual.length} for manual checking.`,
    ``,
    `## Failed`,
    ...(failed.length ? failed.map((r) => `- ${r.url} — ${r.note} (in ${r.foundIn.join(', ')})`) : ['None.']),
    ``,
    `## Sites that block automated checks (check these by hand)`,
    ...[...manualByHost.entries()].flatMap(([h, rs]) => [`### ${h} (${rs.length})`, `Reason: ${rs[0]!.note}`, ...rs.map((r) => `- ${r.url}`), '']),
  ].join('\n');
  writeFileSync(join(ROOT, 'reports/link-check.md'), md);

  console.log(`OK: ${ok.length}  Failed: ${failed.length}  Manual: ${manual.length}`);
  for (const r of failed) console.log(`FAIL ${r.url} — ${r.note}`);
  for (const [h, rs] of manualByHost) console.log(`MANUAL ${h}: ${rs.length} link(s) — ${rs[0]!.note}`);
  console.log('Report written to reports/link-check.md');
  if (failed.length) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
