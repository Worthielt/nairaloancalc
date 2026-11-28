// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import htaccess from './scripts/htaccess.mjs';
import { REDIRECTS } from './src/lib/redirects.ts';

// Pages are pre-rendered to static HTML at build time (best for Google and speed).
// Only the blog routes opt out (prerender = false) so posts published on the
// WordPress CMS appear immediately without a rebuild.
export default defineConfig({
  site: 'https://nairaloancalc.ng',
  trailingSlash: 'never',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  // Listen on all interfaces so Hostinger's proxy can reach the app (HOST env still overrides).
  server: { host: true },
  integrations: [
    htaccess(REDIRECTS),
    sitemap({
      filter: (page) => !page.includes('/404') && !page.includes('/saved'),
      changefreq: 'monthly',
      lastmod: new Date(),
    }),
  ],
  build: { format: 'preserve' },
});
