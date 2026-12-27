// Builds the site in the repository root from src/. Run: node tools/build.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEXT } from '../src/texts.js';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = (p) => readFileSync(path(p), 'utf8');
const write = (p, text) => { mkdirSync(dirname(path(p)), { recursive: true }); writeFileSync(path(p), text); };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// One script and inline CSS, so the page needs as few requests as possible.
const app = read('src/texts.js').replace('export const', 'const') + read('src/app.js').replace(/^import .*\n/, '');
write('app.js', app);
const version = createHash('sha256').update(app).digest('hex').slice(0, 8);

const page = read('src/page.html');
for (const [lang, file, base, url] of [['sv', 'index.html', './', 'https://uv.nu/'], ['en', 'en/index.html', '../', 'https://uv.nu/en/']]) {
  const text = TEXT[lang];
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'uv.nu', url, inLanguage: lang, description: text.description, applicationCategory: 'WeatherApplication', operatingSystem: 'Any', isAccessibleForFree: true });
  const css = read('src/styles.css').replace(/url\((font[^)]*)\)/g, `url(${base}$1)`);
  const manifest = lang === 'sv' ? 'manifest.json' : 'manifest-en.json';
  write(manifest, JSON.stringify({
    id: '/', name: 'uv.nu', short_name: 'uv.nu', description: text.description, lang, start_url: new URL(url).pathname, scope: '/', display: 'standalone',
    background_color: '#ff9a3c', theme_color: '#ffffff',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2) + '\n');
  const values = { ...text, manifest, lang, base, url, version, home: './', other: lang === 'sv' ? 'en/' : '../', otherLang: text.switchLang };
  write(file, page.replace(/\{\{(\w+)\}\}/g, (_, key) => (key === 'ld' ? ld : key === 'css' ? css : esc(values[key]))));
}

// Old town pages forward to the start page with the town chosen.
for (const slug of JSON.parse(read('src/old-addresses.json'))) {
  write(`${slug}/index.html`, `<!DOCTYPE html>
<html lang="sv"><head><meta charset="UTF-8"><title>uv.nu</title><link rel="canonical" href="https://uv.nu/"><meta http-equiv="refresh" content="0; url=/#${slug}"></head><body><a href="/#${slug}">uv.nu</a></body></html>
`);
}

for (const file of ['404.html', 'sw.js', 'places.json', 'font.woff2', 'font-ext.woff2', 'font-license.txt', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'og.png']) copyFileSync(path(`src/${file}`), path(file));
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://uv.nu/sitemap.xml\n');
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://uv.nu/</loc></url>\n  <url><loc>https://uv.nu/en/</loc></url>\n</urlset>\n');
