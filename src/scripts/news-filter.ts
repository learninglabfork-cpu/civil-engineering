/**
 * Client-side filtering for /news/. Filters are combinable and stored in the URL:
 *   ?sector=rail&type=policy&nation=scotland&q=bridge&page=2
 * The server-rendered list (latest items) remains for visitors without JavaScript.
 */
import { contentTypeLabel, nationLabel, sectorLabel, type ContentTypeId, type NationId, type SectorId } from '../lib/taxonomy.ts';

interface Rec {
  i: string;
  t: string;
  s: string | null;
  u: string;
  n: string;
  p: string;
  d: string | null;
  c: SectorId[];
  y: ContentTypeId;
  a: NationId[];
}

const PAGE_SIZE = 30;
const root = document.querySelector<HTMLElement>('[data-news-filter]');

if (root) {
  const base = root.dataset.base ?? '';
  const form = root.querySelector<HTMLFormElement>('form')!;
  const list = root.querySelector<HTMLElement>('[data-results]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const more = root.querySelector<HTMLElement>('[data-pager]')!;
  const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });
  let data: Rec[] = [];

  const read = () => {
    const p = new URLSearchParams(location.search);
    return {
      sector: p.get('sector') ?? '',
      type: p.get('type') ?? '',
      nation: p.get('nation') ?? '',
      q: (p.get('q') ?? '').trim(),
      page: Math.max(1, parseInt(p.get('page') ?? '1', 10) || 1),
    };
  };

  const write = (state: ReturnType<typeof read>, push: boolean) => {
    const p = new URLSearchParams();
    if (state.sector) p.set('sector', state.sector);
    if (state.type) p.set('type', state.type);
    if (state.nation) p.set('nation', state.nation);
    if (state.q) p.set('q', state.q);
    if (state.page > 1) p.set('page', String(state.page));
    const url = `${location.pathname}${p.toString() ? `?${p}` : ''}`;
    if (push) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  };

  const syncForm = (s: ReturnType<typeof read>) => {
    (form.elements.namedItem('sector') as HTMLSelectElement).value = s.sector;
    (form.elements.namedItem('type') as HTMLSelectElement).value = s.type;
    (form.elements.namedItem('nation') as HTMLSelectElement).value = s.nation;
    (form.elements.namedItem('q') as HTMLInputElement).value = s.q;
  };

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  const card = (r: Rec): HTMLElement => {
    const art = el('article', 'py-4 border-b border-[var(--color-rule)] last:border-b-0');
    const m = el('p', 'label flex flex-wrap gap-x-2 gap-y-1 mb-1 normal-case tracking-normal');
    m.append(el('span', 'font-semibold text-[var(--color-ink)]', r.n), el('span', '', '·'));
    const t = el('time', '', fmt.format(new Date(r.p)));
    t.dateTime = r.p;
    m.append(t);
    if (r.d) m.append(el('span', '', '·'), el('span', '', `Updated ${fmt.format(new Date(r.d))}`));
    m.children[1]?.setAttribute('aria-hidden', 'true');
    const h = el('h2', 'font-semibold leading-snug text-lg');
    const a = el('a', 'hover:underline', r.t);
    a.href = r.u;
    a.rel = 'noopener';
    a.append(el('span', 'sr-only', ` (opens ${new URL(r.u).hostname})`));
    h.append(a);
    art.append(m, h);
    if (r.s) {
      const s = el('p', 'mt-1.5 text-[0.95rem]');
      s.append(el('span', 'label mr-1', 'Publisher’s summary:'), document.createTextNode(r.s));
      art.append(s);
    }
    const chips = el('ul', 'mt-2 flex flex-wrap gap-1.5');
    chips.setAttribute('aria-label', 'Classification');
    for (const c of r.c) {
      const li = el('li');
      const ca = el('a', 'chip', sectorLabel[c]);
      ca.href = `${base}/news/sector/${c}/`;
      li.append(ca);
      chips.append(li);
    }
    const ty = el('li');
    ty.append(el('span', 'chip', contentTypeLabel[r.y]));
    chips.append(ty);
    for (const n of r.a) {
      const li = el('li');
      li.append(el('span', 'chip', nationLabel[n]));
      chips.append(li);
    }
    art.append(chips);
    return art;
  };

  const render = (focusResults = false, initial = false) => {
    const s = read();
    syncForm(s);
    const terms = s.q.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = data.filter(
      (r) =>
        (!s.sector || r.c.includes(s.sector as SectorId)) &&
        (!s.type || r.y === s.type) &&
        (!s.nation || r.a.includes(s.nation as NationId)) &&
        terms.every((t) => `${r.t} ${r.s ?? ''} ${r.n}`.toLowerCase().includes(t)),
    );
    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    const page = Math.min(s.page, pages);
    const slice = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    // With no filters, the server-rendered first page is already correct: keep it, so the
    // page's largest paint is not replaced after the index loads.
    const unfiltered = !s.sector && !s.type && !s.nation && terms.length === 0 && page === 1;
    if (!(initial && unfiltered)) {
      list.replaceChildren(...slice.map(card));
      if (slice.length === 0) list.append(el('p', 'py-6', 'No items match these filters. Try removing one.'));
    }
    status.textContent = `${matches.length} item${matches.length === 1 ? '' : 's'} found${pages > 1 ? `, page ${page} of ${pages}` : ''}.`;

    more.replaceChildren();
    if (pages > 1) {
      const mk = (label: string, target: number, rel: string) => {
        const b = el('button', 'btn', label);
        b.type = 'button';
        b.dataset.rel = rel;
        b.addEventListener('click', () => {
          write({ ...read(), page: target }, true);
          render(true);
        });
        return b;
      };
      more.append(page > 1 ? mk('← Newer', page - 1, 'prev') : el('span'));
      more.append(el('p', 'label', `Page ${page} of ${pages}`));
      more.append(page < pages ? mk('Older →', page + 1, 'next') : el('span'));
    }
    if (focusResults) {
      status.focus();
      status.scrollIntoView({ block: 'start' });
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    write(
      {
        sector: String(fd.get('sector') ?? ''),
        type: String(fd.get('type') ?? ''),
        nation: String(fd.get('nation') ?? ''),
        q: String(fd.get('q') ?? '').trim(),
        page: 1,
      },
      true,
    );
    render();
  });
  // Apply select changes immediately; text search applies on submit (Enter) or after a pause.
  form.querySelectorAll('select').forEach((sel) => sel.addEventListener('change', () => form.requestSubmit()));
  let timer: number | undefined;
  form.querySelector('input[name="q"]')?.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const fd = new FormData(form);
      write({ ...read(), q: String(fd.get('q') ?? '').trim(), page: 1 }, false);
      render();
    }, 350);
  });
  root.querySelector('[data-clear]')?.addEventListener('click', () => {
    write({ sector: '', type: '', nation: '', q: '', page: 1 }, true);
    render();
  });
  window.addEventListener('popstate', () => render());

  const load = () =>
    fetch(`${base}/news/index.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: Rec[]) => {
        data = json;
        root.dataset.ready = 'true';
        render(false, true);
      })
      .catch(() => {
        status.textContent = 'Filters could not be loaded. Showing the latest items; browse by sector below.';
      });
  // The full index is only needed for filtering. Load it straight away if the URL already asks
  // for a filter; otherwise wait until the page has finished loading so it does not delay first paint.
  const p = new URLSearchParams(location.search);
  const wanted = ['sector', 'type', 'nation', 'q', 'page'].some((k) => p.get(k));
  if (wanted || document.readyState === 'complete') load();
  else window.addEventListener('load', () => setTimeout(load, 0), { once: true });
}
