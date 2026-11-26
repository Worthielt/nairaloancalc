import type { APIRoute } from 'astro';
import { allPostStubs } from '../lib/wp';
import { SITE } from '../data/site';

export const prerender = false;

/** Dynamic sitemap for blog posts published on the WordPress CMS. Listed in robots.txt. */
export const GET: APIRoute = async () => {
  let urls = `<url><loc>${SITE.url}/blog</loc></url>`;
  try {
    const posts = await allPostStubs();
    urls += posts.map((p) => `<url><loc>${SITE.url}/blog/${p.slug}</loc><lastmod>${p.modified}</lastmod></url>`).join('');
  } catch {
    /* CMS unreachable: return the blog index only */
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
};
