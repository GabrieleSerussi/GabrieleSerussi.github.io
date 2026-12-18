import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getEntry, type CollectionEntry } from 'astro:content';
import { PROFILE_LINKS, clean, inlineMd } from './site';
import { getPapers, paperLinks, paperPath, paperYear, plainAuthor, type Paper } from './papers';

// The CV as one model, built from src/data/cv.yaml, profile.yaml and papers.yaml, and rendered four
// ways: the /cv/ page (HTML), /cv.md (Markdown), /cv.json (JSON Resume) and the PDF (LaTeX, through
// /cv.tex and `npm run cv`). One model means the four can never say different things.

type Profile = CollectionEntry<'profile'>['data'];
export type CvData = CollectionEntry<'cv'>['data'];

/** Where the PDF's LaTeX source is kept, next to the layout it is typeset with. */
export const CV_TEX = 'cv/cv.tex';
export const CV_PREAMBLE = 'cv/preamble.tex';
export const CV_PDF = '/cv.pdf';

export type CvLink = { key: string; label: string; href: string; display: string };
export type CvEducation = CvData['education'][number] & { title: string; when: string };
export type CvJob = CvData['experience'][number] & { when: string };
export type CvGrant = { title: string; funder: string; when: string; pi?: string; role?: string };
export type CvPub = {
  label: string;
  authors: string[];
  title: string;
  venue: string;
  note?: string;
  /** The paper's page on this site, when it has one. */
  page?: string;
  links: { label: string; href: string }[];
  year: number;
};
export type CvPubGroup = { key: string; heading: string; pdfHeading: string; prefix: string; items: CvPub[] };

export type Cv = {
  name: string;
  description: string;
  occupation?: string;
  summary?: string;
  emails: string[];
  links: CvLink[];
  education: CvEducation[];
  experience: CvJob[];
  grants: CvGrant[];
  publications: CvPubGroup[];
  equalContribution: boolean;
};

const period = (start: number, end?: number): string =>
  end === undefined ? `${start} - Present` : start === end ? String(start) : `${start} - ${end}`;

/** The venue as the start of a sentence ("Accepted to ..."), for the page and Markdown. */
export const venueSentence = (venue: string): string => venue.charAt(0).toUpperCase() + venue.slice(1);

/** Ends a sentence with a full stop unless it already has one. */
const stop = (text: string): string => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** "A and B", "A, B, and C". */
export const joinNames = (names: string[]): string =>
  names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;

function venueText(p: Paper, accepted: boolean): string {
  const d = p.data;
  const year = paperYear(d);
  if (d.type === 'preprint') {
    const id = clean(d.links.arxiv)?.match(/abs\/(\d{4}\.\d{4,5})/)?.[1];
    return id ? `arXiv preprint arXiv:${id}, ${year}` : `${d.venue}`;
  }
  const full = clean(d.venue_full) ?? d.venue;
  const withYear = new RegExp(`\\b${year}\\b`).test(full) ? full : `${full}, ${year}`;
  return accepted ? `accepted to the ${withYear.replace(/^Proceedings of the /, '')}` : withYear;
}

const byYear = <T extends { year: number }>(items: T[]): T[] =>
  items.map((item, i) => ({ item, i })).sort((a, b) => b.item.year - a.item.year || a.i - b.i).map((x) => x.item);

/** The CV model. `base` is the site's address, for the header's homepage link. */
export function buildCv(profile: Profile, papers: Paper[], cv: CvData, base: string): Cv {
  const links: CvLink[] = cv.header_links.flatMap((key) => {
    if (key === 'homepage') return [{ key, label: 'Homepage', href: base, display: base }];
    const href = clean(profile.links[key]);
    if (!href) return [];
    const orcid = key === 'orcid' ? href.match(/orcid\.org\/([\dX-]+)/)?.[1] : undefined;
    const display = orcid ?? href.replace(/[?&]hl=en$/, '');
    return [{ key, label: PROFILE_LINKS[key] ?? key, href, display }];
  });

  const grants = cv.grants.map((g) => {
    const source = profile.grants.find((x) => x.title === g.title);
    return {
      title: g.title,
      funder: source?.funder ?? '',
      when: (source?.when ?? '').replace(/ to /g, ' - '),
      pi: g.pi,
      role: g.role,
    };
  });

  const note = (p: Paper): string | undefined => {
    const parts = [clean(p.data.presentation), clean(cv.paper_notes[p.id])].filter((x): x is string => Boolean(x));
    return parts.length > 0 ? parts.map(stop).join(' ') : undefined;
  };
  const fromPaper = (p: Paper): CvPub => ({
    label: '',
    authors: p.data.authors,
    title: p.data.title,
    venue: venueText(p, cv.accepted.includes(p.id)),
    note: note(p),
    page: paperPath(p.id),
    links: paperLinks(p.data.links),
    year: paperYear(p.data),
  });

  const byId = new Map(papers.map((p) => [p.id, p]));
  const workshopExtras: CvPub[] = cv.workshops.flatMap((w) => {
    if ('paper' in w) {
      const p = byId.get(w.paper);
      if (!p) return [];
      // The paper's links belong to its main version; the workshop entry links to the paper's page only.
      return [{ ...fromPaper(p), venue: `${w.venue}, ${w.year}`, note: undefined, links: [], year: w.year }];
    }
    return [{ label: '', authors: w.authors, title: w.title, venue: `${w.venue}, ${w.year}`, links: paperLinks(w.links), year: w.year }];
  });

  const groupOf = (type: string): CvPub[] => byYear(papers.filter((p) => p.data.type === type).map(fromPaper));
  const groups: CvPubGroup[] = [
    { key: 'journal', heading: 'Journal papers', pdfHeading: 'Journal Papers', prefix: 'J', items: groupOf('journal') },
    { key: 'conference', heading: 'Conference papers', pdfHeading: 'Conference Papers', prefix: 'C', items: groupOf('conference') },
    {
      key: 'workshop',
      heading: 'Workshop papers and presentations',
      pdfHeading: 'Workshop Papers and Presentations',
      prefix: 'W',
      // Workshop versions keep the order of cv.yaml; workshop-only papers from papers.yaml come first.
      items: [...groupOf('workshop'), ...workshopExtras],
    },
    { key: 'preprint', heading: 'Preprints', pdfHeading: 'Preprints', prefix: 'P', items: groupOf('preprint') },
  ]
    .filter((g) => g.items.length > 0)
    .map((g) => ({ ...g, items: g.items.map((item, i) => ({ ...item, label: `${g.prefix}${i + 1}` })) }));

  return {
    name: profile.name,
    description: profile.description,
    occupation: profile.occupation,
    summary: profile.bio?.short,
    emails: cv.emails,
    links,
    education: cv.education.map((e) => ({ ...e, title: `${e.degree} in ${e.field}`, when: period(e.start, e.end) })),
    experience: cv.experience.map((j) => ({ ...j, when: period(j.start, j.end) })),
    grants,
    publications: groups,
    equalContribution: groups.some((g) => g.items.some((p) => p.authors.some((a) => a.trim().endsWith('*')))),
  };
}

/** Loads the data and builds the model. */
export async function loadCv(base: string): Promise<{ cv: Cv; data: CvData; profile: Profile; papers: Paper[] }> {
  const profile = (await getEntry('profile', 'me'))?.data;
  if (!profile) throw new Error('src/data/profile.yaml must start with a "me:" entry.');
  const data = (await getEntry('cv', 'cv'))?.data;
  if (!data) throw new Error('src/data/cv.yaml must start with a "cv:" entry.');
  const papers = await getPapers();
  return { cv: buildCv(profile, papers, data, base), data, profile, papers };
}

// ---------------------------------------------------------------- the lines every format shares

/** The lines under a degree, in CV order. */
export function educationLines(e: CvEducation): string[] {
  const where = `${e.institution}${e.place ? `, ${e.place}` : ''}.${e.lab ? ` ${e.lab}.` : ''}`;
  return [
    where,
    ...(e.research_area ? [`Research area: ${stop(e.research_area)}`] : []),
    ...(e.thesis ? [`Thesis: ${stop(e.thesis)}`] : []),
    ...(e.supervisors.length > 0 ? [`${e.supervisors.length > 1 ? 'Supervisors' : 'Supervisor'}: ${joinNames(e.supervisors)}.`] : []),
    ...(e.gpa ? [`GPA: ${e.gpa}.`] : []),
    ...(e.honors.length > 0 ? [e.honors.map(stop).join(' ')] : []),
  ];
}

export const jobUnit = (j: CvJob): string =>
  `${j.org}${j.org_note ? ` (${j.org_note})` : ''}${j.unit ? `, ${j.unit}` : ''}`;

export const jobSupervisors = (j: CvJob): string | undefined =>
  j.supervisors.length > 0 ? `${j.supervisors.length > 1 ? 'Supervisors' : 'Supervisor'}: ${joinNames(j.supervisors)}.` : undefined;

export const grantLine = (g: CvGrant): string =>
  [`${g.funder}: ${g.title}.`, g.pi ? `PI: ${g.pi}.` : '', g.role ?? ''].filter(Boolean).join(' ');

// ---------------------------------------------------------------- HTML (the /cv/ page)

/** Rich text for the page: [label](url) becomes a link. */
export const cvHtml = (text: string): string => inlineMd(text);

// ---------------------------------------------------------------- Markdown (/cv.md)

const MD_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const absolutize = (text: string, base: string): string =>
  text.replace(MD_LINK, (_m, label: string, href: string) => `[${label}](${new URL(href, base).href})`);

/** The sections of the CV as Markdown, without the title block (llms-full.txt reuses them). */
export function cvMarkdownSections(cv: Cv, base: string): string[] {
  const out: string[] = ['## Education', ''];
  for (const e of cv.education) {
    out.push(`### ${e.title}, ${e.institution} (${e.when})`, '');
    out.push(...educationLines(e).slice(1).map((l) => `- ${l}`));
    if (e.lab) out.push(`- Lab: ${e.lab}${e.lab_url ? ` (${e.lab_url})` : ''}`);
    out.push('');
  }
  out.push('## Professional experience', '');
  for (const j of cv.experience) {
    out.push(`### ${j.role}, ${jobUnit(j)} (${j.when})`, '');
    const sup = jobSupervisors(j);
    if (sup) out.push(`- ${sup}`);
    out.push(...j.points.map((p) => `- ${absolutize(p, base)}`), '');
  }
  if (cv.grants.length > 0) {
    out.push('## Research grants', '');
    out.push(...cv.grants.map((g) => `- ${g.when}: ${grantLine(g)}`), '');
  }
  out.push('## Publications', '');
  if (cv.equalContribution) out.push('"*" marks equal contribution.', '');
  for (const g of cv.publications) {
    out.push(`### ${g.heading}`, '');
    for (const p of g.items) {
      // The paper's own links first (project page, then arXiv or the PDF), then its page on this site.
      const links = [
        ...p.links.map((l) => `[${l.label}](${l.href})`),
        ...(p.page ? [`[Page](${new URL(p.page, base).href})`] : []),
      ];
      out.push(
        `- ${p.label}. ${p.authors.join(', ')}. **${p.title}**. ${stop(venueSentence(p.venue))}${p.note ? ` ${p.note}` : ''}${links.length > 0 ? ` ${links.join(' · ')}` : ''}`,
      );
    }
    out.push('');
  }
  return out;
}

export function cvMarkdown(cv: Cv, base: string, updated: Date): string {
  const formats = `[Web page](${new URL('/cv/', base).href}) · [PDF](${new URL(CV_PDF, base).href}) · [JSON Resume](${new URL('/cv.json', base).href})`;
  return [
    `# ${cv.name}: curriculum vitae`,
    '',
    `> ${cv.description}`,
    '',
    `- Email: ${cv.emails.join(', ')}`,
    ...cv.links.map((l) => `- ${l.label}: ${l.key === 'orcid' ? `${l.display} (${l.href})` : l.href}`),
    `- Also available as: ${formats}`,
    `- Last updated: ${updated.toISOString().slice(0, 10)}`,
    '',
    ...cvMarkdownSections(cv, base),
  ].join('\n');
}

// ---------------------------------------------------------------- JSON Resume (/cv.json)

/** The CV in the JSON Resume schema (jsonresume.org), which CV tools and assistants can parse. */
export function cvJsonResume(cv: Cv, base: string, updated: Date) {
  const plain = (text: string): string => text.replace(MD_LINK, '$1');
  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: cv.name,
      ...(cv.occupation ? { label: cv.occupation } : {}),
      email: cv.emails[0],
      url: base,
      ...(cv.summary ? { summary: cv.summary } : {}),
      profiles: cv.links
        .filter((l) => l.key !== 'homepage')
        .map((l) => ({ network: l.label, url: l.href })),
    },
    work: cv.experience.map((j) => ({
      name: j.org,
      position: j.role,
      ...(j.url ? { url: j.url } : {}),
      startDate: String(j.start),
      ...(j.end !== undefined ? { endDate: String(j.end) } : {}),
      summary: [j.org_note ? `${j.org} (${j.org_note}).` : '', j.unit ? `${j.unit}.` : '', jobSupervisors(j) ?? ''].filter(Boolean).join(' '),
      highlights: j.points.map(plain),
    })),
    education: cv.education.map((e) => ({
      institution: e.institution,
      ...(e.url ? { url: e.url } : {}),
      area: e.field,
      studyType: e.degree,
      startDate: String(e.start),
      ...(e.end !== undefined ? { endDate: String(e.end) } : {}),
      ...(e.gpa ? { score: e.gpa } : {}),
      ...(e.thesis ? { thesis: e.thesis } : {}),
      ...(e.supervisors.length > 0 ? { supervisors: e.supervisors } : {}),
      ...(e.lab ? { lab: e.lab } : {}),
      ...(e.honors.length > 0 ? { honors: e.honors } : {}),
    })),
    awards: [
      ...cv.grants.map((g) => ({
        title: `Research grant: ${g.title}`,
        date: g.when.split(' - ')[0],
        awarder: g.funder,
        summary: [g.pi ? `PI: ${g.pi}.` : '', g.role ?? ''].filter(Boolean).join(' '),
      })),
      ...cv.education
        .filter((e) => e.honors.length > 0)
        .map((e) => ({
          title: e.honors.join('; '),
          ...(e.end !== undefined ? { date: String(e.end) } : {}),
          awarder: e.institution,
          summary: e.title,
        })),
    ],
    publications: cv.publications.flatMap((g) =>
      g.items.map((p) => ({
        name: p.title,
        publisher: p.venue,
        releaseDate: String(p.year),
        url: p.page ? new URL(p.page, base).href : p.links[0]?.href,
        summary: `${g.heading.replace(/s$/, '')}. Authors: ${p.authors.join(', ')}.${p.note ? ` ${p.note}` : ''}`,
      })),
    ),
    meta: { canonical: new URL('/cv.json', base).href, lastModified: updated.toISOString() },
  };
}

// ---------------------------------------------------------------- LaTeX (the PDF)

const TEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};
const texEscape = (text: string): string =>
  text
    .replace(/[\\&%$#_{}~^]/g, (c) => TEX_ESCAPES[c])
    // A normal space after the full stop of an abbreviation, not the wider one after a sentence.
    .replace(/\b(Prof|Dr|Ph\.D|M\.Sc|B\.Sc)\. /g, '$1.\\ ');

/** Escaped text in which [label](url) becomes an italic label, as paper names are in the CV. */
const tex = (text: string): string => {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(MD_LINK)) {
    out += texEscape(text.slice(last, m.index)) + `\\textit{${texEscape(m[1])}}`;
    last = (m.index ?? 0) + m[0].length;
  }
  return out + texEscape(text.slice(last));
};

/** "Alex M. Bronstein*" -> "A.~M.~Bronstein\eq": initials for given names, the family name in full. */
function texAuthor(author: string): string {
  const star = author.trim().endsWith('*');
  const [first, ...rest] = plainAuthor(author).split(/\s+/);
  const middle: string[] = [];
  while (rest.length > 1 && /^[A-Z]\.$/.test(rest[0])) middle.push(rest.shift() as string);
  const initials = [`${first.charAt(0)}.`, ...middle].join('~');
  return `${initials}~${texEscape(rest.join(' '))}${star ? '\\eq' : ''}`;
}

/** The LaTeX source of the PDF: the preamble in cv/preamble.tex, then the CV. */
export function cvLatex(cv: Cv, preamble: string): string {
  const b: string[] = [];
  b.push('\\begin{center}\\tagpdfsetup{paratag=H1}{\\LARGE\\bfseries ' + texEscape(cv.name.toUpperCase()) + '}\\end{center}');
  b.push('\\vspace{2pt}');
  const header = [
    `\\textbf{Email:} ${cv.emails.map(texEscape).join(', ')}.`,
    ...cv.links.map((l) => (l.key === 'orcid' ? `\\textbf{${l.label}:} ${texEscape(l.display)}.` : `\\textbf{${l.label}:} \\url{${l.display}}`)),
  ];
  b.push(header.join('\\\\\n'));

  b.push('', '\\cvsection{Education}');
  cv.education.forEach((e, i) => {
    if (i > 0) b.push('\\cvgap');
    b.push('\\begin{cvblock}');
    b.push(`\\cvdegree{${texEscape(e.degree)}\\ in ${texEscape(e.field)}}{${e.when}}`);
    b.push(educationLines(e).map(tex).join('\\\\\n'));
    b.push('\\end{cvblock}');
  });

  b.push('', '\\cvsection{Professional Experience}');
  cv.experience.forEach((j, i) => {
    if (i > 0) b.push('\\cvgap');
    b.push(`\\cvjob{${texEscape(j.role)}}{${j.when}}{${tex(jobUnit(j))}}{}`);
    const sup = jobSupervisors(j);
    if (sup) b.push(`\\begin{cvblock}${tex(sup)}\\end{cvblock}`);
    if (j.points.length > 0) {
      b.push('\\begin{cvbullets}', ...j.points.map((p) => `  \\item ${tex(p)}`), '\\end{cvbullets}');
    }
  });

  if (cv.grants.length > 0) {
    b.push('', '\\cvsection{Research Grants}', '\\begin{cvrows}{5.4em}');
    for (const g of cv.grants) {
      const rest = [g.pi ? `PI: ${tex(g.pi)}.` : '', g.role ? tex(g.role) : ''].filter(Boolean).join(' ');
      b.push(`  \\item[${g.when}] ${tex(g.funder)}: \\textit{${tex(g.title)}}.${rest ? ` ${rest}` : ''}`);
    }
    b.push('\\end{cvrows}');
  }

  b.push('', '\\cvsection{Publications}');
  for (const g of cv.publications) {
    b.push(`\\cvsub{${g.pdfHeading}}`, `\\begin{cvpubs}{${g.prefix}}`);
    for (const p of g.items) {
      const authors = joinNames(p.authors.map(texAuthor));
      b.push(`  \\item ${authors}, \\textbf{${tex(p.title)}}, ${tex(stop(p.venue))}${p.note ? ` \\textit{${tex(p.note)}}` : ''}`);
    }
    b.push('\\end{cvpubs}');
  }
  // After the lists: a note between the heading and the first list would let a page break in there.
  if (cv.equalContribution) b.push('\\cvgap', '\\begin{cvblock}', '\\eq\\ Equal contribution.', '\\end{cvblock}');

  return `${preamble.trimEnd()}\n\n\\begin{document}\n\n${b.join('\n')}\n\n\\end{document}\n`;
}

export const readPreamble = (): string => readFileSync(join(process.cwd(), CV_PREAMBLE), 'utf8');

/** True when cv/cv.tex (what the PDF was typeset from) matches the data. */
export function pdfIsCurrent(cv: Cv): boolean {
  const path = join(process.cwd(), CV_TEX);
  return existsSync(path) && readFileSync(path, 'utf8') === cvLatex(cv, readPreamble());
}

// ---------------------------------------------------------------- structured data (schema.org)

/**
 * What the CV adds to the schema.org Person: the degrees as credentials, the universities and
 * companies as alumniOf roles with dates, and the honours as awards.
 */
export function cvPersonFacts(cv: Cv) {
  const done = cv.education.filter((e) => e.end !== undefined);
  return {
    hasCredential: done.map((e) => ({
      '@type': 'EducationalOccupationalCredential',
      name: e.title,
      credentialCategory: 'degree',
      educationalLevel: e.degree,
      recognizedBy: { '@type': 'CollegeOrUniversity', name: e.institution, ...(e.url ? { url: e.url } : {}) },
      dateCreated: String(e.end),
    })),
    alumniOf: [
      ...done.map((e) => ({
        '@type': 'OrganizationRole',
        alumniOf: { '@type': 'CollegeOrUniversity', name: e.institution, ...(e.url ? { url: e.url } : {}) },
        roleName: `${e.degree} student, ${e.field}`,
        startDate: String(e.start),
        endDate: String(e.end),
      })),
      ...cv.experience
        .filter((j) => j.end !== undefined)
        .map((j) => ({
          '@type': 'OrganizationRole',
          alumniOf: { '@type': 'Organization', name: j.org, ...(j.url ? { url: j.url } : {}) },
          roleName: j.role,
          startDate: String(j.start),
          endDate: String(j.end),
        })),
    ],
    honors: cv.education.flatMap((e) => e.honors.map((h) => `${h}, ${e.title}, ${e.institution} (${e.end ?? e.start})`)),
  };
}
