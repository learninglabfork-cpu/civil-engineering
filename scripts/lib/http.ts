/**
 * Polite HTTP helper used by every adapter.
 * - descriptive user agent (no impersonation of browsers or crawlers)
 * - timeout and limited retries with backoff
 * - per-host minimum interval (honours robots.txt crawl-delay values we record in config)
 */

export const USER_AGENT =
  'UKCivilEngineeringHub-NewsFetcher/1.0 (+https://github.com/learninglabfork-cpu/civil-engineering; daily feed reader)';

const lastRequestAt = new Map<string, number>();
const hostDelayMs = new Map<string, number>();

export function setHostDelay(host: string, seconds: number): void {
  hostDelayMs.set(host, seconds * 1000);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  accept?: string;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  const { timeoutMs = 30_000, retries = 2, accept = '*/*' } = opts;
  const host = new URL(url).host;
  let attempt = 0;
  for (;;) {
    const wait = (hostDelayMs.get(host) ?? 1000) - (Date.now() - (lastRequestAt.get(host) ?? 0));
    if (wait > 0) await sleep(wait);
    lastRequestAt.set(host, Date.now());
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: accept },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (!res.ok) throw new HttpError(`HTTP ${res.status} for ${url}`, res.status);
      return await res.text();
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || attempt >= retries) throw err;
      attempt += 1;
      await sleep(2000 * 2 ** attempt);
    }
  }
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, { accept: 'application/json', ...opts });
  return JSON.parse(text) as T;
}
