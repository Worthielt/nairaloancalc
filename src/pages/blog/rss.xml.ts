import type { APIRoute } from 'astro';
import { allPostStubs } from '../../lib/wp';
import { SITE } from '../../data/site';

export const prerender = false;
const x = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export const GET: APIRoute = async () => {
  let items = '';
  try {
    const posts = (await allPostStubs()).slice(0, 30);
    items = posts
      .map((p) => `<item><title>${x(p.title)}</title><link>${SITE.url}/blog/${p.slug}</link><guid>${SITE.url}/blog/${p.slug}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate><description>${x(p.excerpt)}</description></item>`)
      .join('');
  } catch {
    /* empty feed if CMS is down */
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${SITE.name} blog</title><link>${SITE.url}/blog</link><description>${x(SITE.description)}</description><language>en-ng</language>${items}</channel></rss>`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
};
