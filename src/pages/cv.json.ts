import type { APIRoute } from 'astro';
import { lastUpdated } from '../lib/site';
import { cvJsonResume, loadCv } from '../lib/cv';

// The CV in the JSON Resume schema (jsonresume.org), for tools and assistants that parse CVs.
export const GET: APIRoute = async ({ site }) => {
  const base = site?.href ?? 'https://gabrieleserussi.github.io/';
  const { cv } = await loadCv(base);
  return new Response(JSON.stringify(cvJsonResume(cv, base, lastUpdated()), null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
