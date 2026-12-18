import type { CollectionEntry } from 'astro:content';
import { IS_PRODUCTION, findTodos, hasPublicFile } from './site';
import { findLogo, findMark, findTeaser, headshot } from './media';
import { isAuthor } from './papers';
import { CV_TEX, pdfIsCurrent, type Cv, type CvData } from './cv';

export type Issue = { where: string; message: string };

type Input = {
  profile: CollectionEntry<'profile'>['data'];
  papers: CollectionEntry<'papers'>[];
  news: CollectionEntry<'news'>[];
  cv?: Cv;
  cvData?: CvData;
};

/** Everything that must be true before launch. Staging lists these; production refuses to build. */
export function collectIssues({ profile, papers, news, cv, cvData }: Input): Issue[] {
  const issues: Issue[] = [];
  const add = (where: string, message: string): void => {
    issues.push({ where, message });
  };
  const todos = (where: string, value: unknown): void => {
    for (const path of findTodos(value)) {
      add(where, path === 'teaser' ? 'delete the teaser line; teasers are found by file name' : `${path} still says TODO`);
    }
  };

  todos('profile.yaml', profile);
  if (!headshot()) add('src/assets', 'add your headshot as headshot.jpg, a square photo');
  if (profile.cv && !hasPublicFile(profile.cv)) add('public', `add your CV at public${profile.cv}`);
  for (const logo of profile.logos) {
    if (!findLogo(logo.file).light) add('src/assets/logos', `add ${logo.file}.png for ${logo.label}`);
  }
  for (const t of profile.timeline) {
    if (t.logo && !findMark(t.logo)) add('src/assets/logos', `add ${t.logo}-mark.png for ${t.org}`);
  }
  const ids = new Set(papers.map((p) => p.id));
  for (const pillar of profile.research.pillars) {
    for (const id of pillar.papers) {
      if (!ids.has(id)) add('profile.yaml', `research pillar "${pillar.title}" lists "${id}", which isn't in papers.yaml`);
    }
  }

  for (const paper of papers) {
    const where = `papers.yaml, ${paper.id}`;
    const d = paper.data;
    todos(where, d);
    if (findTodos(d.authors).length === 0 && !isAuthor(d.authors, profile.name)) {
      add(where, `the author list doesn't include ${profile.name}`);
    }
    if (!d.abstract) add(where, `add the published abstract for its page at /research/${paper.id}/`);
    if (d.selected) {
      if (!d.tldr) add(where, 'selected papers need a one-sentence tldr');
      if (d.emphasis === 'lead' && !d.hook) add(where, 'lead papers need a one-line hook for their highlight card');
      if (d.emphasis !== 'brief' && findTeaser(paper.id).kind === 'none') {
        add(where, `lead and standard papers need a teaser in public/media/${paper.id}/ or src/assets/teasers/${paper.id}.png`);
      }
    }
  }

  for (const item of news) todos(`news.yaml, ${item.id}`, item.data);

  // The CV: every paper it names exists, and the PDF was typeset from the current data.
  if (cvData && cv) {
    todos('cv.yaml', cvData);
    const named = [
      ...cvData.accepted,
      ...Object.keys(cvData.paper_notes),
      ...cvData.workshops.flatMap((w) => ('paper' in w ? [w.paper] : [])),
    ];
    for (const id of named) if (!ids.has(id)) add('cv.yaml', `"${id}" isn't in papers.yaml`);
    for (const g of cvData.grants) {
      if (!profile.grants.some((x) => x.title === g.title)) add('cv.yaml', `grant "${g.title}" isn't one of profile.yaml's grants`);
    }
    if (!pdfIsCurrent(cv)) {
      add('public/cv.pdf', `the CV PDF is older than the data: run \`npm run cv\` and commit ${CV_TEX} and public/cv.pdf`);
    }
  }

  return issues;
}

export function enforce(issues: Issue[]): void {
  if (!IS_PRODUCTION || issues.length === 0) return;
  const list = issues.map((i) => `  - ${i.where}: ${i.message}`).join('\n');
  throw new Error(`The production build stopped because ${issues.length} item(s) need attention:\n${list}`);
}
