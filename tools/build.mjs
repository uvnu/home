// Builds the site in the repository root from src/. Run: node tools/build.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MID_MONTH, clearSkyUv, dayLength, noonHeight } from '../src/sun.js';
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
const styles = (base) => read('src/styles.css').replace(/url\((font[^)]*)\)/g, `url(${base}$1)`);
const RAW = new Set(['ld', 'css', 'own', 'alternates', 'info', 'allHidden']);
const fill = (values) => page.replace(/\{\{(\w+)\}\}/g, (_, key) => (RAW.has(key) ? values[key] : esc(values[key])));
const jsonLd = (data) => JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
const ALTERNATES = '<link rel="alternate" hreflang="sv" href="https://uv.nu/">\n<link rel="alternate" hreflang="en" href="https://uv.nu/en/">\n<link rel="alternate" hreflang="x-default" href="https://uv.nu/">\n';

for (const [lang, file, base, url] of [['sv', 'index.html', './', 'https://uv.nu/'], ['en', 'en/index.html', '../', 'https://uv.nu/en/']]) {
  const text = TEXT[lang];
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
  write(file, fill({
    ...text, manifest, lang, base, url, version, home: './', other: lang === 'sv' ? 'en/' : '../', otherLang: text.switchLang, place: 'Stockholm',
    own: '', alternates: ALTERNATES, info: '', allHidden: lang === 'en' ? ' hidden' : '', css: styles(base),
    ld: jsonLd({ '@type': 'WebApplication', name: 'uv.nu', url, inLanguage: lang, description: text.description, applicationCategory: 'WeatherApplication', operatingSystem: 'Any', isAccessibleForFree: true }),
  }));
}

// One page for each place. Smaller localities can be searched for but have no page yet: lower this to add them.
const SMALLEST = 1000;
const places = JSON.parse(read('src/places.json'));
const oldAddresses = JSON.parse(read('src/old-addresses.json'));
const hasPage = (p) => (!p.small && (p.population ?? SMALLEST) >= SMALLEST) || oldAddresses.includes(p.slug);
const regionOf = (p) => (p.municipality && p.municipality !== p.name ? `${p.municipality}, ${p.region}` : p.region);
const entry = (p) => [p.name, regionOf(p), p.lat, p.lon, p.en ?? 0, p.country ?? 0, hasPage(p) ? p.slug : 0];
const pages = places.filter(hasPage);
const sharesName = (p) => pages.some((q) => q !== p && q.name === p.name);
const fullName = (p) => (sharesName(p) && p.municipality && p.municipality !== p.name ? `${p.name} (${p.municipality})` : p.name);
write('places.json', JSON.stringify(places.map(entry)).replace(/\],\[/g, '],\n[') + '\n');

const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const LEVELS = [[3, '#fff'], [6, '#ffd640'], [8, '#ff9a3c'], [11, '#ff6250'], [Infinity, '#b795ff']];
const DAYS = Array.from({ length: 365 }, (_, i) => i + 1);
const number = new Intl.NumberFormat('sv-SE');
const hours = (h) => { const m = Math.round(h * 60); return m >= 1440 ? 'Solen går inte ner' : m <= 0 ? 'Solen går inte upp' : `${Math.floor(m / 60)} tim ${m % 60} min`; };
const partOfMonth = (day) => {
  const date = new Date(Date.UTC(2027, 0, day)), d = date.getUTCDate();
  return `${d <= 10 ? 'början' : d <= 20 ? 'mitten' : 'slutet'} av ${MONTHS[date.getUTCMonth()]}`;
};

/* What is true for this place: its sun through the year. */
function sunFacts({ lat }) {
  const year = MID_MONTH.map((day) => Math.round(clearSkyUv(lat, day)));
  const strong = DAYS.filter((day) => clearSkyUv(lat, day) >= 3);
  const first = strong.find((day) => !strong.includes(day === 1 ? 365 : day - 1)), last = strong.find((day) => !strong.includes(day === 365 ? 1 : day + 1));
  const heights = DAYS.map((day) => noonHeight(lat, day)), lengths = DAYS.map((day) => dayLength(lat, day));
  const max = Math.max(...year), top = year.flatMap((uv, i) => (uv === max ? [MONTHS[i]] : []));
  return { year, max, top, season: strong.length === 365 ? 'hela året' : `från ${partOfMonth(first)} till ${partOfMonth(last)}`, high: Math.round(Math.max(...heights)), low: Math.max(0, Math.round(Math.min(...heights))), longest: hours(Math.max(...lengths)), shortest: hours(Math.min(...lengths)) };
}

const distance = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
const nearest = (p) => pages.filter((q) => q !== p && Boolean(q.country) === Boolean(p.country)).sort((a, b) => distance(p, a) - distance(p, b)).slice(0, 10);
const list = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} och ${words.at(-1)}` : words[0]);
const link = (p) => `<li><a href="../${p.slug}/">${esc(fullName(p))}</a></li>`;

function info(p, sun) {
  const facts = [
    p.municipality && ['Kommun', p.municipality], [p.country ? 'Land' : 'Län', p.region], p.population && ['Invånare 2025', number.format(p.population)],
    ['Längsta dagen', sun.longest], ['Kortaste dagen', sun.shortest], ['Solens höjd mitt på dagen', `${sun.low}–${sun.high}°`],
  ].filter(Boolean);
  return `  <section class="info" id="info">
    <h2>UV-index ${esc(p.name)} månad för månad</h2>
    <ol class="year">${sun.year.map((uv, i) => `<li><i style="--level:${LEVELS.find(([below]) => uv < below)[1]}"></i><span>${MONTHS[i].slice(0, 3)}</span><b>${uv}</b></li>`).join('')}</ol>
    <p>En klar dag når UV-index 3 ${sun.season}. Då behöver du skydda dig mitt på dagen. Solen är starkast i ${list(sun.top)}, med UV-index omkring ${sun.max}. <small>Beräknat för klar himmel mitt i månaden.</small></p>
    <dl class="facts">${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    <h2>${p.country ? 'Fler platser' : `Nära ${esc(p.name)}`}</h2>
    <ul class="near">${nearest(p).map(link).join('')}</ul>
  </section>
`;
}

for (const p of pages) {
  const sun = sunFacts(p), url = `https://uv.nu/${p.slug}/`;
  const name = fullName(p);
  const title = `UV-index ${name} idag – uv.nu`;
  const description = `UV-index ${name} just nu, timme för timme och sju dagar framåt. En klar dag når UV-index 3 ${sun.season}, som högst omkring ${sun.max}.`;
  write(`${p.slug}/index.html`, fill({
    ...TEXT.sv, title, description, manifest: 'manifest.json', lang: 'sv', base: '../', url, version, home: '../', other: `../en/#${p.slug}`, otherLang: 'en', place: p.name,
    own: ` data-place="${esc(JSON.stringify(entry(p)))}"`, alternates: '', info: info(p, sun), allHidden: '', css: styles('../'),
    ld: jsonLd({ '@type': 'WebPage', name: title, url, description, inLanguage: 'sv', isPartOf: { '@type': 'WebSite', name: 'uv.nu', url: 'https://uv.nu/' }, about: { '@type': 'Place', name: p.name, geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } } }),
  }));
}

// Every page in one list, by county and then abroad, so that people and search engines can find them.
const byName = (a, b) => a.name.localeCompare(b.name, 'sv');
const group = (heading, of) => `<h2>${heading}</h2>\n    <ul class="near">${of.sort(byName).map(link).join('')}</ul>`;
const counties = [...new Set(pages.filter((p) => !p.country).map((p) => p.region))].sort((a, b) => a.localeCompare(b, 'sv'));
write('orter/index.html', `<!DOCTYPE html>
<html lang="sv" data-level="low">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>UV-index på alla orter – uv.nu</title>
<meta name="description" content="Alla orter med UV-index på uv.nu, län för län och utomlands.">
<link rel="canonical" href="https://uv.nu/orter/">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<style>${styles('../')}</style>
</head>
<body>
<div class="site">
  <header><a class="logo" href="../">uv.nu</a></header>
  <main class="info">
    <h1>UV-index på alla orter</h1>
    ${[...counties.map((county) => group(county, pages.filter((p) => !p.country && p.region === county))), group('Utomlands', pages.filter((p) => p.country))].join('\n    ')}
  </main>
</div>
</body>
</html>
`);

// Two old addresses named two towns each. They lead to the first of them.
for (const [from, to] of [['upplands-vasby-och-sollentuna', 'upplands-vasby'], ['sundsvall-och-timra', 'sundsvall']]) {
  write(`${from}/index.html`, `<!DOCTYPE html>
<html lang="sv"><head><meta charset="UTF-8"><title>uv.nu</title><link rel="canonical" href="https://uv.nu/${to}/"><meta http-equiv="refresh" content="0; url=/${to}/"></head><body><a href="/${to}/">uv.nu</a></body></html>
`);
}

for (const file of ['404.html', 'sw.js', 'font.woff2', 'font-ext.woff2', 'font-license.txt', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'og.png']) copyFileSync(path(`src/${file}`), path(file));
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://uv.nu/sitemap.xml\n');
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'en/', 'orter/', ...pages.map((p) => `${p.slug}/`)].map((p) => `  <url><loc>https://uv.nu/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`${pages.length} place pages of ${places.length} places`);
