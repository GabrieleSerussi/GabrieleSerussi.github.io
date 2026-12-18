import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

// Every piece of content lives in src/data/*.yaml. These schemas reject malformed entries at
// build time; src/lib/validate.ts adds the accuracy checks (TODOs, teasers, author lists).

const papers = defineCollection({
  loader: file('src/data/papers.yaml'),
  schema: z.object({
    title: z.string(),
    // Short name for highlight cards, research chips and structured data, e.g. "HERBench".
    short: z.string().optional(),
    authors: z.array(z.string()).min(1),
    venue: z.string(),
    // How the venue presented the work, e.g. "Oral pitch". Only once it is public.
    presentation: z.string().optional(),
    type: z.enum(['conference', 'journal', 'workshop', 'preprint']),
    role: z.enum(['first author', 'co-first author', 'second author', 'middle author', 'last author', 'co-author']),
    theme: z.string().optional(),
    selected: z.boolean().default(false),
    // How much room a selected paper gets: lead papers are highlight cards and full rows,
    // standard papers are full rows with a teaser, brief papers show their short hook in place of
    // the tldr on the homepage.
    emphasis: z.enum(['lead', 'standard', 'brief']).default('standard'),
    // One line for the highlight card: what most makes a reader want to read more.
    hook: z.string().optional(),
    // Task, method and dataset terms for search engines and AI assistants (structured data).
    keywords: z.array(z.string()).default([]),
    // One impact badge, e.g. "11k+ dataset downloads". Keep the source and date in a comment.
    proof: z.string().optional(),
    tldr: z.string().optional(),
    // The published abstract, shown on the paper's own page (/research/<id>/).
    abstract: z.string().optional(),
    abstract_source: z.enum(['CVF', 'OpenReview', 'arXiv', 'IEEE']).optional(),
    // Full venue name and page range, for the Google Scholar citation tags.
    venue_full: z.string().optional(),
    pages: z.string().optional(),
    also_presented: z.string().optional(),
    year: z.number().int().optional(),
    links: z.record(z.string(), z.string()).default({}),
    bibtex: z.string().optional(),
    // Private notes: never shown on the site, but a TODO here still blocks production builds.
    note: z.string().optional(),
    // What the teaser shows, for screen readers. Falls back to a generic description.
    teaser_alt: z.string().optional(),
    // What the paper page's longer video (public/media/<id>/full.*) shows, if there is one.
    full_alt: z.string().optional(),
    // No longer used: teasers are found by file name. Kept so older files still parse.
    teaser: z.string().optional(),
  }),
});

const news = defineCollection({
  loader: file('src/data/news.yaml'),
  schema: z.object({
    date: z.coerce.date(),
    text: z.string(),
  }),
});

const profile = defineCollection({
  loader: file('src/data/profile.yaml'),
  schema: z.object({
    name: z.string(),
    site_title: z.string(),
    tagline: z.string(),
    // The bio under the headline: short paragraphs with [links](url) and **bold**.
    intro: z.array(z.string()).min(1),
    description: z.string().max(170),
    affiliations: z
      .array(
        z.object({
          role: z.string(),
          org: z.string(),
          org_formal: z.string().optional(),
          url: z.string().optional(),
          // The research group inside the organisation, e.g. "INSIGHT Lab" (structured data).
          lab: z.string().optional(),
          // A square mark in src/assets/logos/<mark>-mark.png, shown next to the role under the name.
          mark: z.string().optional(),
          kind: z.enum(['university', 'company']),
        }),
      )
      .min(1),
    logos: z.array(z.object({ file: z.string(), label: z.string(), url: z.string() })).default([]),
    alumni_of: z.union([z.string(), z.array(z.string())]).optional(),
    advisor: z.string().optional(),
    // What you are, in the words an assistant would use: "AI researcher".
    occupation: z.string().optional(),
    // Third-person bios on /bio/ and in llms.txt: the text an assistant can quote as is.
    bio: z.object({ short: z.string(), long: z.string() }).optional(),
    research: z.object({
      lede: z.string(),
      pillars: z
        .array(
          z.object({
            kicker: z.string(),
            title: z.string(),
            text: z.string(),
            papers: z.array(z.string()).default([]),
          }),
        )
        .min(1),
      thread: z.string().optional(),
      // Unpublished projects as open questions: no results, methods, venues or names. Replace each
      // with its paper once it is public.
      in_progress: z.array(z.object({ title: z.string(), text: z.string() })).default([]),
    }),
    timeline: z
      .array(
        z.object({
          org: z.string(),
          // Shown in brackets after the organisation's name, e.g. "acquired by Amazon".
          org_note: z.string().optional(),
          role: z.string(),
          when: z.string(),
          // Short points on the work, shown under the role. [label](url) makes a link.
          points: z.array(z.string()).default([]),
          url: z.string().optional(),
          logo: z.string().optional(),
        }),
      )
      .default([]),
    // Grants and awards under the timeline, newest first. "funder" also goes to structured data.
    grants: z
      .array(
        z.object({
          title: z.string(),
          funder: z.string(),
          when: z.string(),
          text: z.string(),
        }),
      )
      .default([]),
    open_to: z.string().optional(),
    email: z.string().optional(),
    cv: z.string().optional(),
    links: z.record(z.string(), z.string()).default({}),
    // Topics, optionally with a Wikipedia page that pins down which "world model" is meant.
    knows_about: z.array(z.union([z.string(), z.object({ name: z.string(), wikipedia: z.string().url() })])).default([]),
    site_verification: z.object({ google: z.string().optional(), bing: z.string().optional() }).default({}),
    goatcounter: z.string().default(''),
  }),
});

// The CV: /cv/, /cv.md, /cv.json and the PDF are all built from this (see src/lib/cv.ts).
const cv = defineCollection({
  loader: file('src/data/cv.yaml'),
  schema: z.object({
    emails: z.array(z.string()).min(1),
    header_links: z.array(z.string()).default([]),
    education: z.array(
      z.object({
        degree: z.string(),
        field: z.string(),
        institution: z.string(),
        url: z.string().url().optional(),
        place: z.string().optional(),
        lab: z.string().optional(),
        lab_url: z.string().url().optional(),
        start: z.number().int(),
        // No end: in progress.
        end: z.number().int().optional(),
        research_area: z.string().optional(),
        thesis: z.string().optional(),
        supervisors: z.array(z.string()).default([]),
        gpa: z.string().optional(),
        honors: z.array(z.string()).default([]),
      }),
    ),
    experience: z.array(
      z.object({
        role: z.string(),
        org: z.string(),
        org_note: z.string().optional(),
        unit: z.string().optional(),
        url: z.string().url().optional(),
        start: z.number().int(),
        end: z.number().int().optional(),
        supervisors: z.array(z.string()).default([]),
        points: z.array(z.string()).default([]),
      }),
    ),
    grants: z.array(z.object({ title: z.string(), pi: z.string().optional(), role: z.string().optional() })).default([]),
    accepted: z.array(z.string()).default([]),
    paper_notes: z.record(z.string(), z.string()).default({}),
    workshops: z
      .array(
        z.union([
          z.object({ paper: z.string(), venue: z.string(), year: z.number().int() }),
          z.object({
            title: z.string(),
            authors: z.array(z.string()).min(1),
            venue: z.string(),
            year: z.number().int(),
            links: z.record(z.string(), z.string()).default({}),
          }),
        ]),
      )
      .default([]),
  }),
});

export const collections = { papers, news, profile, cv };
