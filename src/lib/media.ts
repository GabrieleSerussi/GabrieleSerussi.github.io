import { hasPublicFile } from './site';

type ImageModule = { default: ImageMetadata };

// Images in src/assets are optimized by Astro at build time. Videos live in public/media.
const headshotFiles = import.meta.glob<ImageModule>('../assets/headshot.{jpg,jpeg,png,webp,avif}', { eager: true });
const teaserImages = import.meta.glob<ImageModule>('../assets/teasers/*.{jpg,jpeg,png,webp,avif}', { eager: true });
const logoFiles = import.meta.glob<ImageModule>('../assets/logos/*.{png,webp,avif}', { eager: true });

export type Teaser =
  | { kind: 'video'; sources: { src: string; type: string }[]; poster?: string }
  | { kind: 'image'; image: ImageMetadata }
  | { kind: 'none' };

// Browsers take the first source they can play, so the smallest encodes go first.
const VIDEO_SOURCES = (name: string): [file: string, type: string][] => [
  [`${name}.av1.webm`, 'video/webm; codecs="av01.0.05M.08"'],
  [`${name}.vp9.webm`, 'video/webm; codecs="vp9"'],
  [`${name}.mp4`, 'video/mp4'],
];

/**
 * "teaser" is the short loop for the homepage cards and rows. "full" is an optional longer video
 * for the paper's own page (full.* and full-poster.* in the same folder); without one, the
 * paper page shows the teaser.
 */
export type TeaserVariant = 'teaser' | 'full';

function findVideo(dir: string, name: string, posterName: string): Teaser | undefined {
  const sources = VIDEO_SOURCES(name)
    .filter(([file]) => hasPublicFile(`${dir}/${file}`))
    .map(([file, type]) => ({ src: `/${dir}/${file}`, type }));
  if (sources.length === 0) return undefined;
  const poster = ['jpg', 'webp', 'png'].map((ext) => `${posterName}.${ext}`).find((file) => hasPublicFile(`${dir}/${file}`));
  return { kind: 'video', sources, poster: poster ? `/${dir}/${poster}` : undefined };
}

const baseName = (path: string): string => (path.split('/').pop() ?? '').replace(/\.[^.]+$/, '');

/** public/media/<id>/teaser.* wins; otherwise src/assets/teasers/<id>.* is used as a still. */
/** True when the paper has its own longer video for its page (public/media/<id>/full.*). */
export const hasFullVideo = (id: string): boolean => findVideo(`media/${id}`, 'full', 'full-poster') !== undefined;

export function findTeaser(id: string, variant: TeaserVariant = 'teaser'): Teaser {
  const dir = `media/${id}`;
  const full = variant === 'full' ? findVideo(dir, 'full', 'full-poster') : undefined;
  if (full) return full;
  const video = findVideo(dir, 'teaser', 'poster');
  if (video) return video;
  const match = Object.entries(teaserImages).find(([path]) => baseName(path) === id);
  return match ? { kind: 'image', image: match[1].default } : { kind: 'none' };
}

export const headshot = (): ImageMetadata | undefined => Object.values(headshotFiles)[0]?.default;

const logo = (name: string): ImageMetadata | undefined =>
  Object.entries(logoFiles).find(([path]) => baseName(path) === name)?.[1].default;

/** A wordmark: <name>.png in colour for the light page, <name>-dark.png in white for dark mode. */
export const findLogo = (name: string): { light?: ImageMetadata; dark?: ImageMetadata } => ({
  light: logo(name),
  dark: logo(`${name}-dark`) ?? logo(name),
});

/** A square mark for the experience timeline: <name>-mark.png. */
export const findMark = (name: string): ImageMetadata | undefined => logo(`${name}-mark`);
