import { createHash } from 'node:crypto';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  pound: '£',
  hellip: '…',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Remove tags, scripts and styles, decode entities and collapse whitespace. */
export function stripHtml(s: string): string {
  return decodeEntities(
    s
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h\d)>/gi, ' ')
      .replace(/<\/?(?:a|b|strong|em|i|span|abbr|small|sup|sub|u)\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

/**
 * Trim a publisher description to at most `maxWords` words.
 * Prefers ending on a sentence boundary if one falls in the last 40% of the allowance.
 * Adds an ellipsis when text was cut.
 */
export function trimWords(text: string, maxWords = 40): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  const cut = words.slice(0, maxWords);
  for (let i = cut.length - 1; i >= Math.floor(maxWords * 0.6); i--) {
    if (/[.!?]["’”)]?$/.test(cut[i] ?? '')) return cut.slice(0, i + 1).join(' ');
  }
  // Leave room for the ellipsis to stay within the word limit (it attaches to the last word).
  return `${cut.join(' ').replace(/[,;:–—-]+$/, '')}…`;
}

export function hashId(input: string): string {
  return createHash('sha1').update(input).digest('hex').slice(0, 16);
}
