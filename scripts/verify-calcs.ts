/**
 * Recomputes every worked calculation in the knowledge articles and checks that
 * (a) the arithmetic is right to the precision shown, and
 * (b) the value as printed actually appears in the article.
 *
 * Run with: npm run verify-calcs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Check {
  label: string;
  value: number;
  /** Decimal places used in the article. */
  dp: number;
  /** Text that must appear in the article (defaults to the formatted value). */
  text?: string;
}
interface Calc {
  article: string;
  checks: Check[];
}

const PI = Math.PI;
const rad = (deg: number) => (deg * PI) / 180;

// --- Design -----------------------------------------------------------------
const tie = (() => {
  const NEd = 1.35 * 100 + 1.5 * 60;
  const NplRd = (1000 * 355) / 1.0 / 1000;
  const delta = (160_000 * 3000) / (210_000 * 1000);
  return [
    { label: 'NEd', value: NEd, dp: 0, text: '= 225 kN' },
    { label: 'Npl,Rd', value: NplRd, dp: 0, text: '= 355 kN' },
    { label: 'utilisation', value: NEd / NplRd, dp: 2, text: '225 / 355 = 0.63' },
    { label: 'SLS elongation', value: delta, dp: 2, text: '= 2.29 mm' },
  ];
})();

const loads = (() => {
  const Gk = 5 * 3;
  const Qk = 3 * 3;
  const w610 = 1.35 * Gk + 1.5 * Qk;
  const w610a = 1.35 * Gk + 1.5 * 0.7 * Qk;
  const w610b = 0.925 * 1.35 * Gk + 1.5 * Qk;
  const M = (w: number) => (w * 6 ** 2) / 8;
  return [
    { label: 'Gk', value: Gk, dp: 0, text: '= 15 kN/m' },
    { label: 'Qk', value: Qk, dp: 0, text: '=  9 kN/m' },
    { label: '6.10', value: w610, dp: 2, text: '= 33.75 kN/m' },
    { label: '6.10a', value: w610a, dp: 2, text: '= 29.70 kN/m' },
    { label: '6.10b', value: w610b, dp: 2, text: '= 32.23 kN/m' },
    { label: '6.10b permanent part', value: 0.925 * 1.35 * Gk, dp: 2, text: '18.73' },
    { label: 'M 6.10b', value: M(w610b), dp: 1, text: '= 145.0 kNm' },
    { label: 'M 6.10', value: M(w610), dp: 1, text: '= 151.9 kNm' },
    { label: 'saving %', value: ((M(w610) - M(w610b)) / M(w610)) * 100, dp: 1, text: 'about 4.5%' },
    { label: 'SLS characteristic', value: Gk + Qk, dp: 0, text: '= 24 kN/m' },
    { label: 'SLS quasi-permanent', value: Gk + 0.3 * Qk, dp: 1, text: '= 17.7 kN/m' },
  ];
})();

const concrete = (() => {
  const K = 250e6 / (300 * 500 ** 2 * 32);
  const z = 500 * (0.5 + Math.sqrt(0.25 - K / 1.134));
  const As = 250e6 / (0.87 * 500 * z);
  const A = 0.4 * 1.0;
  const Z = (0.4 * 1.0 ** 2) / 6;
  const PA = 3000 / A / 1000;
  const PeZ = (3000 * 0.3) / Z / 1000;
  const Mt = (10 * 20 ** 2) / 8;
  const MtZ = Mt / Z / 1000;
  const MsZ = 1200 / Z / 1000;
  return [
    { label: 'K', value: K, dp: 4, text: '= 0.1042' },
    { label: 'z', value: z, dp: 1, text: '= 448.8 mm' },
    { label: 'As', value: As, dp: 0, text: '= 1280 mm²' },
    { label: '3H25', value: 3 * 491, dp: 0, text: '3 × 491 = 1473 mm²' },
    { label: 'Z', value: Z, dp: 4, text: '= 0.0667 m³' },
    { label: 'P/A', value: PA, dp: 1, text: '= 7.5 MPa' },
    { label: 'Pe/Z', value: PeZ, dp: 1, text: '= 13.5 MPa' },
    { label: 'transfer M', value: Mt, dp: 0, text: '= 500 kNm' },
    { label: 'transfer M/Z', value: MtZ, dp: 1, text: 'M/Z = 7.5 MPa' },
    { label: 'transfer top', value: PA - PeZ + MtZ, dp: 1, text: '= 1.5 MPa' },
    { label: 'transfer bottom', value: PA + PeZ - MtZ, dp: 1, text: '= 13.5 MPa (compression)' },
    { label: 'service M/Z', value: MsZ, dp: 1, text: '= 18.0 MPa' },
    { label: 'service top', value: PA - PeZ + MsZ, dp: 1, text: '= 12.0 MPa' },
    { label: 'service bottom', value: PA + PeZ - MsZ, dp: 1, text: '= 3.0 MPa' },
  ];
})();

const steel = (() => {
  const Mc = (1500e3 * 355) / 1.0 / 1e6;
  const Vpl = (3000 * (355 / Math.sqrt(3))) / 1.0 / 1000;
  return [
    { label: 'Mc,Rd', value: Mc, dp: 1, text: '= 532.5 kNm' },
    { label: 'utilisation', value: 300 / Mc, dp: 3, text: '300 / 532.5 = 0.563' },
    { label: 'Vpl,Rd', value: Vpl, dp: 1, text: '= 614.9 kN' },
    { label: 'shear ratio', value: 200 / Vpl, dp: 2, text: '200 / 614.9 = 0.33' },
  ];
})();

const bearing = (() => {
  const q = 19 * 1.0;
  const Nc0 = PI + 2;
  const qult = Nc0 * 60 + q;
  const cud = 60 / 1.4;
  const qd = Nc0 * cud + q;
  const phi = rad(30);
  const Nq = Math.exp(PI * Math.tan(phi)) * Math.tan(rad(45 + 30 / 2)) ** 2;
  const Nc = (Nq - 1) / Math.tan(phi);
  const Ng = 2 * (Nq - 1) * Math.tan(phi);
  return [
    { label: 'q', value: q, dp: 0, text: '= 19 kPa' },
    { label: 'qult', value: qult, dp: 1, text: '= 327.5 kPa' },
    { label: 'cu,d', value: cud, dp: 2, text: '= 42.86 kPa' },
    { label: 'qd', value: qd, dp: 1, text: '= 239.4 kPa' },
    { label: 'qd unrounded', value: qd, dp: 2, text: 'qd = 239.35 kPa' },
    { label: 'Rd', value: qd * 1.5, dp: 1, text: '= 359.0 kN/m' },
    { label: 'Nq', value: Nq, dp: 2, text: '= 18.40' },
    { label: 'Nc', value: Nc, dp: 2, text: '= 30.14' },
    { label: 'Ngamma', value: Ng, dp: 2, text: '= 20.09' },
  ];
})();

const pad = (() => {
  const N = 800 * 1.1;
  const A = N / 200;
  return [
    { label: 'N', value: N, dp: 0, text: '= 880 kN' },
    { label: 'A', value: A, dp: 1, text: '= 4.4 m²' },
    { label: 'B', value: Math.sqrt(A), dp: 2, text: '= 2.10 m' },
  ];
})();

const drainage = (() => {
  const Q = 2.78 * 0.9 * 50 * 0.5;
  const Vin = 0.9 * 5000 * 0.03;
  const Vout = 0.005 * 3600;
  return [
    { label: 'Q', value: Q, dp: 2, text: '= 62.55 l/s' },
    { label: 'V_in', value: Vin, dp: 0, text: '= 135 m³' },
    { label: 'V_out', value: Vout, dp: 0, text: '= 18 m³' },
    { label: 'V_store', value: Vin - Vout, dp: 0, text: '= 117 m³' },
  ];
})();

// --- Construction -----------------------------------------------------------
const cdm = [{ label: 'person days', value: 15 * 40, dp: 0, text: '15 × 40 = 600 person days' }];

const earthworks = (() => {
  const loose = 12_000 * 1.25;
  const compacted = 12_000 * 0.9;
  const deficit = 11_500 - compacted;
  return [
    { label: 'loose', value: loose, dp: 0, text: '= 15 000 m³' },
    { label: 'compacted', value: compacted, dp: 0, text: '= 10 800 m³' },
    { label: 'deficit', value: deficit, dp: 0, text: '= 700 m³ (compacted)' },
    { label: 'import bank', value: deficit / 0.9, dp: 1, text: '= 777.8 m³ (bank)' },
  ];
})();

const pile = (() => {
  const Qs = 0.5 * 80 * PI * 0.6 * 15;
  const Qb = 9 * 120 * PI * 0.3 ** 2;
  return [
    { label: 'Qs', value: Qs, dp: 1, text: '= 1131.0 kN' },
    { label: 'Qb', value: Qb, dp: 1, text: '= 305.4 kN' },
    { label: 'Qult', value: Qs + Qb, dp: 1, text: '= 1436.3 kN' },
  ];
})();

const compaction = (() => {
  const rd = 2.1 / 1.09;
  return [
    { label: 'dry density', value: rd, dp: 3, text: '= 1.927 Mg/m³' },
    { label: 'relative compaction', value: (rd / 2.0) * 100, dp: 1, text: '= 96.3%' },
  ];
})();

const carbon = (() => {
  const A = (150 * 300 + 9 * 1500) / 1000;
  const B = (120 * 240 + 6 * 1500) / 1000;
  return [
    { label: 'A concrete', value: (150 * 300) / 1000, dp: 1, text: '= 45.0 tCO₂e' },
    { label: 'A rebar', value: (9 * 1500) / 1000, dp: 1, text: '= 13.5 tCO₂e' },
    { label: 'A total', value: A, dp: 1, text: '= 58.5 tCO₂e' },
    { label: 'B concrete', value: (120 * 240) / 1000, dp: 1, text: '= 28.8 tCO₂e' },
    { label: 'B rebar', value: (6 * 1500) / 1000, dp: 1, text: '=  9.0 tCO₂e' },
    { label: 'B total', value: B, dp: 1, text: '= 37.8 tCO₂e' },
    { label: 'reduction', value: ((A - B) / A) * 100, dp: 1, text: '= 35.4%' },
  ];
})();

export const CALCS: Calc[] = [
  { article: 'design/limit-state-design', checks: tie },
  { article: 'design/loads-and-load-combinations', checks: loads },
  { article: 'design/reinforced-and-prestressed-concrete', checks: concrete },
  { article: 'design/structural-steel', checks: steel },
  { article: 'design/soil-mechanics-and-bearing-capacity', checks: bearing },
  { article: 'design/foundation-types', checks: pad },
  { article: 'design/drainage-and-suds', checks: drainage },
  { article: 'construction/cdm-2015-duties', checks: cdm },
  { article: 'construction/earthworks', checks: earthworks },
  { article: 'construction/piling-and-deep-foundations', checks: pile },
  { article: 'construction/quality-assurance-and-testing', checks: compaction },
  { article: 'construction/whole-life-carbon-pas-2080', checks: carbon },
];

/** Number formatted as in the articles: fixed decimals, thin-space thousands for ≥ 10 000. */
export function fmt(value: number, dp: number): string {
  const s = value.toFixed(dp);
  const [int, dec] = s.split('.');
  const grouped = Math.abs(value) >= 10_000 ? int!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : int!;
  return dec ? `${grouped}.${dec}` : grouped;
}

export function runChecks(root = process.cwd()): string[] {
  const failures: string[] = [];
  for (const calc of CALCS) {
    const body = readFileSync(join(root, 'src/content/knowledge', `${calc.article}.mdx`), 'utf8');
    for (const c of calc.checks) {
      const shown = fmt(c.value, c.dp);
      const text = c.text ?? shown;
      if (!text.includes(shown)) failures.push(`${calc.article}: ${c.label} computes to ${shown}, but the expected text is "${text}"`);
      if (!body.includes(text)) failures.push(`${calc.article}: "${text}" (${c.label}) not found in the article`);
    }
  }
  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = runChecks();
  const total = CALCS.reduce((n, c) => n + c.checks.length, 0);
  if (failures.length) {
    console.error(failures.join('\n'));
    console.error(`\n${failures.length} problem(s) in ${total} checks.`);
    process.exit(1);
  }
  console.log(`All ${total} worked-calculation values verified across ${CALCS.length} articles.`);
}
