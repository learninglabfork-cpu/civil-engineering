import type { APIRoute } from 'astro';
import { news, toIndex } from '../../lib/news.ts';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(news.map(toIndex)), { headers: { 'Content-Type': 'application/json' } });
