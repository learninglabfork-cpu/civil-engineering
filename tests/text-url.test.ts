import { describe, expect, it } from 'vitest';
import { decodeEntities, hashId, stripHtml, trimWords } from '../scripts/lib/text.ts';
import { canonicalUrl } from '../scripts/lib/url.ts';

describe('canonicalUrl', () => {
  it('upgrades to https, lower-cases host, strips fragment and trailing slash', () => {
    expect(canonicalUrl('http://WWW.GOV.UK/government/news/x/#top')).toBe('https://www.gov.uk/government/news/x');
  });
  it('removes tracking parameters and sorts the rest', () => {
    expect(canonicalUrl('https://www.gov.wales/a?utm_source=rss&b=2&utm_medium=x&a=1')).toBe('https://www.gov.wales/a?a=1&b=2');
  });
  it('keeps the bare origin slash', () => {
    expect(canonicalUrl('https://bills.parliament.uk/')).toBe('https://bills.parliament.uk/');
  });
  it('resolves relative URLs against a base', () => {
    expect(canonicalUrl('/news/x/', 'https://www.transport.gov.scot')).toBe('https://www.transport.gov.scot/news/x');
  });
  it('throws on garbage', () => {
    expect(() => canonicalUrl('not a url')).toThrow();
  });
});

describe('text helpers', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('A &amp; B &#163;5 &#x2019; &pound;')).toBe('A & B £5 ’ £');
  });
  it('strips tags and scripts', () => {
    expect(stripHtml('<p>Hello <b>world</b></p><script>x()</script><p>Next</p>')).toBe('Hello world Next');
  });
  it('leaves short text untouched', () => {
    expect(trimWords('One two three.', 40)).toBe('One two three.');
  });
  it('trims to the word limit with an ellipsis', () => {
    const long = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');
    const out = trimWords(long, 40);
    expect(out.split(' ')).toHaveLength(40);
    expect(out.endsWith('…')).toBe(true);
  });
  it('prefers a sentence boundary late in the allowance', () => {
    const s = `${Array.from({ length: 30 }, () => 'word').join(' ')}. ${Array.from({ length: 30 }, () => 'more').join(' ')}`;
    const out = trimWords(s, 40);
    expect(out.endsWith('word.')).toBe(true);
    expect(out.split(' ')).toHaveLength(30);
  });
  it('produces stable 16-character ids', () => {
    expect(hashId('https://www.gov.uk/x')).toMatch(/^[a-f0-9]{16}$/);
    expect(hashId('https://www.gov.uk/x')).toBe(hashId('https://www.gov.uk/x'));
  });
});
