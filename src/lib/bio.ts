/**
 * Link-in-Bio pages: one public page per owner at /l/<slug>.
 * Pure module: unit tests import it directly.
 */
import { isMap, listIn, mapIn, textIn } from './clean.ts';
import { isHttp, profileUrl } from './sharing.ts';

export interface BioLink {
  label: string;
  url: string;
}

export interface BioPage {
  slug: string;
  ownerId: string;
  title: string;
  links: BioLink[];
}

export const SLUG_MIN = 3;
export const SLUG_MAX = 30;
export const MAX_LINKS = 20;
const RESERVED = ['admin', 'api', 'dashboard', 'booth', 'g', 'e', 'l', 'new', 'quickpic'];

/** An address while it is typed: a hyphen at the end may stay until the next letter. */
export function typedSlug(raw: string): string {
  return raw.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-/, '').slice(0, SLUG_MAX);
}

export const normalizeSlug = (raw: string) => typedSlug(raw.trim()).replace(/-$/, '');

/** Why a slug cannot be used, or null. */
export function slugProblem(slug: string): 'short' | 'reserved' | null {
  if (slug.length < SLUG_MIN) return 'short';
  if (RESERVED.includes(slug)) return 'reserved';
  return null;
}

export const bioUrl = (origin: string, slug: string) => `${origin}/l/${slug}`;

/** Why a link would not be shown, or null. An empty row is simply skipped. */
export function linkProblem(link: BioLink): 'label' | 'link' | null {
  const label = link.label.trim();
  const url = link.url.trim();
  if (!label && !url) return null;
  if (!cleanLinks([{ label: 'x', url }]).length) return 'link';
  return label ? null : 'label';
}

/** Keeps links with a label and an http(s) address; adds https:// to a bare domain. */
export function cleanLinks(links: Array<{ label?: string; url?: string }>): BioLink[] {
  const out: BioLink[] = [];
  for (const l of links) {
    const label = (l.label ?? '').trim();
    let url = (l.url ?? '').trim();
    if (!label || !url) continue;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && /^[^\s/]+\.[^\s/]+/.test(url)) url = `https://${url}`;
    if (!isHttp(url)) continue;
    out.push({ label, url });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

/** An address without the parts that lead to the same place: https, www, a slash at the end, a tracking code. */
const place = (url: string) => url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

/** What a page shows: its links, then the Owner's profiles that no link goes to yet. */
export function shownLinks(links: BioLink[], look: { instagram?: string; tiktok?: string } | null): BioLink[] {
  const listed = new Set(links.map((l) => place(l.url)));
  const profiles = [
    { label: 'Instagram', url: profileUrl('instagram', look?.instagram) ?? '' },
    { label: 'TikTok', url: profileUrl('tiktok', look?.tiktok) ?? '' },
  ];
  return [...links, ...profiles.filter((p) => p.url && !listed.has(place(p.url)))];
}

export function toBioPage(raw: unknown, id = ''): BioPage | null {
  if (!isMap(raw) || !textIn(raw.ownerId)) return null;
  const slug = normalizeSlug(textIn(raw.slug) || id);
  if (!slug) return null;
  return {
    slug,
    ownerId: textIn(raw.ownerId),
    title: textIn(raw.title).trim(),
    links: cleanLinks(listIn(raw.links, (l) => ({ label: textIn(mapIn(l).label), url: textIn(mapIn(l).url) }))),
  };
}
