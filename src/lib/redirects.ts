/**
 * Permanent (301) redirects from the old Hostinger AI Builder URLs, so existing
 * Google rankings and shared links carry over. Used by the Node server
 * ([...legacy].astro) and written into .htaccess for static hosting.
 */
import { TOOLS } from './tools';

export const REDIRECTS: Record<string, string> = {
  '/faq': '/#faq',
  '/login': '/saved',
  '/signup': '/saved',
  '/files': '/saved',
  '/guides/how-loan-interest-is-calculated': '/guides/flat-vs-reducing-balance',
  '/tools/insurance': '/calculators',
};
for (const t of TOOLS) for (const old of t.legacy ?? []) if (old !== '/') REDIRECTS[old] = `/calculators/${t.slug}`;
