import type { APIRoute, GetStaticPaths } from 'astro';
import { IS_PRODUCTION } from '../lib/site';
import { cvLatex, loadCv, readPreamble } from '../lib/cv';

// The LaTeX source of the CV PDF, for `npm run cv` (scripts/build-cv.sh). Staging builds only:
// the published site never carries it.
export const getStaticPaths: GetStaticPaths = () => (IS_PRODUCTION ? [] : [{ params: { name: 'cv' } }]);

export const GET: APIRoute = async ({ site }) => {
  const { cv } = await loadCv(site?.href ?? 'https://gabrieleserussi.github.io/');
  return new Response(cvLatex(cv, readPreamble()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
