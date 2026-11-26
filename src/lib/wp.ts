/**
 * Headless WordPress client for the blog.
 * Posts are written at https://cms.nairaloancalc.ng (WordPress) and rendered on nairaloancalc.ng.
 * Set WP_URL in the server environment to override (e.g. for staging).
 */
import { SITE } from '../data/site';

const WP = (process.env.WP_URL || SITE.cmsUrl).replace(/\/$/, '');
const TTL_MS = 5 * 60 * 1000; // new posts appear within 5 minutes
const cache = new Map<string, { at: number; data: unknown; total?: number; pages?: number }>();

export interface Post {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  modified: string;
  author: string;
  image?: { url: string; alt: string; width?: number; height?: number };
  categories: { name: string; slug: string }[];
  seoDescription: string;
}

const strip = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#8217;/g, '’').replace(/&#8211;/g, '–').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const decode = (s: string) => s.replace(/&#8217;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#8211;/g, '–').replace(/&amp;/g, '&').replace(/&#038;/g, '&');

/** Point internal links at the main site; keep media on the CMS. */
const rewrite = (html: string) =>
  html.replace(new RegExp(`href="${WP.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(?!wp-content)`, 'g'), `href="${SITE.url}/blog/`);

function toPost(p: any): Post {
  const media = p._embedded?.['wp:featuredmedia']?.[0];
  const terms: any[] = (p._embedded?.['wp:term'] ?? []).flat();
  const excerpt = strip(p.excerpt?.rendered ?? '');
  return {
    id: p.id,
    slug: p.slug,
    title: decode(strip(p.title?.rendered ?? '')),
    excerpt,
    content: rewrite(p.content?.rendered ?? ''),
    date: p.date_gmt ? p.date_gmt + 'Z' : p.date,
    modified: p.modified_gmt ? p.modified_gmt + 'Z' : p.modified,
    author: p._embedded?.author?.[0]?.name ?? `${SITE.name} editorial team`,
    image: media?.source_url ? { url: media.source_url, alt: media.alt_text || '', width: media.media_details?.width, height: media.media_details?.height } : undefined,
    categories: terms.filter((t) => t?.taxonomy === 'category').map((t) => ({ name: decode(t.name), slug: t.slug })),
    seoDescription: (p.yoast_head_json?.description as string) || excerpt.slice(0, 158),
  };
}

async function get(path: string): Promise<{ data: any; total: number; pages: number }> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL_MS) return { data: hit.data, total: hit.total ?? 0, pages: hit.pages ?? 1 };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`${WP}/wp-json/wp/v2/${path}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`WordPress ${res.status}`);
    const data = await res.json();
    const total = Number(res.headers.get('X-WP-Total') ?? 0);
    const pages = Number(res.headers.get('X-WP-TotalPages') ?? 1);
    cache.set(path, { at: Date.now(), data, total, pages });
    return { data, total, pages };
  } catch (e) {
    if (hit) return { data: hit.data, total: hit.total ?? 0, pages: hit.pages ?? 1 }; // serve stale on error
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const EMBED = '_embed=author,wp:featuredmedia,wp:term';

export async function listPosts(page = 1, perPage = 12) {
  const { data, total, pages } = await get(`posts?status=publish&per_page=${perPage}&page=${page}&${EMBED}`);
  return { posts: (data as any[]).map(toPost), total, pages };
}

export async function getPost(slug: string): Promise<Post | null> {
  const { data } = await get(`posts?slug=${encodeURIComponent(slug)}&${EMBED}`);
  return (data as any[])[0] ? toPost((data as any[])[0]) : null;
}

/** For the blog sitemap and RSS: lightweight list of all posts. */
export async function allPostStubs(): Promise<{ slug: string; modified: string; title: string; excerpt: string; date: string }[]> {
  const out: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, pages } = await get(`posts?status=publish&per_page=100&page=${page}&_fields=slug,modified_gmt,date_gmt,title,excerpt`);
    out.push(...(data as any[]));
    if (page >= pages) break;
  }
  return out.map((p) => ({ slug: p.slug, modified: p.modified_gmt + 'Z', date: p.date_gmt + 'Z', title: decode(strip(p.title?.rendered ?? '')), excerpt: strip(p.excerpt?.rendered ?? '') }));
}
