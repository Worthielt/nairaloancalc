/**
 * Astro integration: writes .htaccess into the static output so the site also works
 * when the host serves dist/client as plain files (Apache/LiteSpeed, for example
 * Hostinger's static mode):
 *   /about        -> about.html
 *   /calculators/ -> 301 /calculators (canonical URLs have no trailing slash)
 *   old site URLs -> 301 to their new pages
 *   unknown URL   -> 404.html
 * When the Node server runs instead, this file is ignored.
 */
import { writeFileSync } from 'node:fs';

const escapeRe = (s) => s.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&');

export default function htaccess(redirects) {
  return {
    name: 'htaccess',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const rules = Object.entries(redirects).map(
          ([from, to]) => `RewriteRule ^${escapeRe(from.replace(/^\//, ''))}/?$ ${to} [R=301,L,NE]`,
        );
        const lines = [
          '# Generated at build time by scripts/htaccess.mjs. Do not edit by hand.',
          'Options -Indexes -MultiViews',
          'DirectorySlash Off',
          'ErrorDocument 404 /404.html',
          'RewriteEngine On',
          '',
          '# Old site URLs',
          ...rules,
          '',
          '# Drop trailing slashes, except on real folders (the server may add the slash',
          '# to those itself, and stripping it again would loop)',
          'RewriteCond %{REQUEST_FILENAME} !-d',
          'RewriteRule ^(.+)/$ /$1 [R=301,L]',
          '',
          '# Serve /page (and /folder/) from page.html',
          'RewriteCond %{REQUEST_FILENAME} !-f',
          'RewriteCond %{DOCUMENT_ROOT}/$1.html -f',
          'RewriteRule ^(.+?)/?$ /$1.html [L]',
          '',
          '# Cache hashed build assets for a year',
          '<IfModule mod_headers.c>',
          '  <FilesMatch "\\.(css|js|woff2?)$">',
          '    Header set Cache-Control "public, max-age=31536000, immutable"',
          '  </FilesMatch>',
          '</IfModule>',
          '',
        ];
        writeFileSync(new URL('.htaccess', dir), lines.join('\n'));
      },
    },
  };
}
