// SEO audit of the built site. Run after `npm run build`: node scripts/seo-check.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = 'dist/client';
const files = [];
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? (f !== '_astro' && walk(p)) : f.endsWith('.html') && files.push(p); });
walk(root);

const titles = new Map(), descs = new Map();
let problems = 0;
const flag = (file, msg) => { problems++; console.log(`✗ ${file}: ${msg}`); };
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const dec = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const title = dec(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  const noindex = html.includes('name="robots" content="noindex');
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  const rel = f.slice(root.length).replace(/\\/g, '/');
  if (!title) flag(rel, 'missing <title>');
  else if (title.length > 70) flag(rel, `title ${title.length} chars (>70): ${title}`);
  if (!desc) flag(rel, 'missing meta description');
  else if (!noindex && (dec(desc).length < 70 || dec(desc).length > 165)) flag(rel, `description ${dec(desc).length} chars`);
  if (!canonical && !noindex) flag(rel, 'missing canonical');
  if (canonical && /\.html|\/index$/.test(canonical)) flag(rel, `bad canonical ${canonical}`);
  if (h1 !== 1) flag(rel, `${h1} <h1> tags`);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { flag(rel, 'invalid JSON-LD'); }
  }
  if (!noindex) {
    if (titles.has(title)) flag(rel, `duplicate title with ${titles.get(title)}`); else titles.set(title, rel);
    if (descs.has(desc)) flag(rel, `duplicate description with ${descs.get(desc)}`); else descs.set(desc, rel);
  }
}
console.log(`\nChecked ${files.length} pages — ${problems ? problems + ' problem(s)' : 'no problems'}.`);
process.exit(problems ? 1 : 0);
