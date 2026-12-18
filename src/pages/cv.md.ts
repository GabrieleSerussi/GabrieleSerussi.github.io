import type { APIRoute } from 'astro';
import { lastUpdated } from '../lib/site';
import { cvMarkdown, loadCv } from '../lib/cv';

// The CV as Markdown, the format AI assistants read most reliably. Same content as /cv/.
export const GET: APIRoute = async ({ site }) => {
  const base = site?.href ?? 'https://gabrieleserussi.github.io/';
  const { cv } = await loadCv(base);
  return new Response(cvMarkdown(cv, base, lastUpdated()), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
