// Builds the site in the repository root from src/. Run: node tools/build.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MID_MONTH, clearSkyUv, dayLength, noonHeight } from '../src/sun.js';
import { PLACE_TEXT } from '../src/place-texts.js';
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
const RAW = new Set(['ld', 'css', 'own', 'alternates', 'info']);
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
    own: '', alternates: ALTERNATES, info: '', css: styles(base),
    ld: jsonLd({ '@type': 'WebApplication', name: 'uv.nu', url, inLanguage: lang, description: text.description, applicationCategory: 'WeatherApplication', operatingSystem: 'Any', isAccessibleForFree: true }),
  }));
}

// One page for each place. Smaller localities can be searched for but have no page yet: lower this to add them.
const SMALLEST = 1000;
const places = JSON.parse(read('src/places.json'));
const oldAddresses = JSON.parse(read('src/old-addresses.json'));
const hasPage = (p) => (!p.small && (p.population ?? SMALLEST) >= SMALLEST) || p.english || oldAddresses.includes(p.slug);
const regionOf = (p) => (p.municipality && p.municipality !== p.name ? `${p.municipality}, ${p.region}` : p.region);
const entry = (p) => [p.name, regionOf(p), p.lat, p.lon, p.en ?? 0, p.country ?? 0, hasPage(p) ? p.slug : 0, ...(p.english ? [1] : [])];
const pages = places.filter(hasPage);
const sharesName = (p) => pages.some((q) => q !== p && q.name === p.name);
const fullName = (p) => (sharesName(p) && p.municipality && p.municipality !== p.name ? `${p.name} (${p.municipality})` : p.name);
write('places.json', JSON.stringify(places.map(entry)).replace(/\],\[/g, '],\n[') + '\n');

const LEVELS = [[3, '#fff'], [6, '#ffd640'], [8, '#ff9a3c'], [11, '#ff6250'], [Infinity, '#b795ff']];
const DAYS = Array.from({ length: 365 }, (_, i) => i + 1);

/* What is true for this place: its sun through the year. */
function sunFacts({ lat }) {
  const year = MID_MONTH.map((day) => Math.round(clearSkyUv(lat, day)));
  const strong = DAYS.filter((day) => clearSkyUv(lat, day) >= 3);
  const heights = DAYS.map((day) => noonHeight(lat, day)), lengths = DAYS.map((day) => dayLength(lat, day));
  return {
    year, max: Math.max(...year), allYear: strong.length === 365,
    first: strong.find((day) => !strong.includes(day === 1 ? 365 : day - 1)), last: strong.find((day) => !strong.includes(day === 365 ? 1 : day + 1)),
    high: Math.round(Math.max(...heights)), low: Math.max(0, Math.round(Math.min(...heights))), longest: Math.max(...lengths), shortest: Math.min(...lengths),
  };
}

const distance = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
const nameIn = (lang, p) => (lang === 'en' && p.en ? p.en : fullName(p));
const pagesIn = { sv: pages, en: pages.filter((p) => p.english) };
const nearest = (p, lang) => pagesIn[lang].filter((q) => q !== p && Boolean(q.country) === Boolean(p.country)).sort((a, b) => distance(p, a) - distance(p, b)).slice(0, 10);
const link = (lang) => (p) => `<li><a href="../${p.slug}/">${esc(nameIn(lang, p))}</a></li>`;

function describe(p, lang) {
  const text = PLACE_TEXT[lang], sun = sunFacts(p), name = nameIn(lang, p), shortName = lang === 'en' && p.en ? p.en : p.name;
  const part = (day) => { const date = new Date(Date.UTC(2027, 0, day)), d = date.getUTCDate(); return text.part(d <= 10 ? 0 : d <= 20 ? 1 : 2, text.months[date.getUTCMonth()]); };
  const season = sun.allYear ? text.allYear : text.season(part(sun.first), part(sun.last));
  const top = sun.year.flatMap((uv, i) => (uv === sun.max ? [text.months[i]] : []));
  const months = top.length > 1 ? `${top.slice(0, -1).join(', ')} ${text.and} ${top.at(-1)}` : top[0];
  const hours = (h) => { const m = Math.round(h * 60); return m >= 1440 ? text.neverSets : m <= 0 ? text.neverRises : text.hours(Math.floor(m / 60), m % 60); };
  const facts = [
    p.municipality && [text.municipality, p.municipality],
    p.country ? [text.country, p.region] : [text.county, lang === 'en' ? p.region.replace(/s? län$/, ' County') : p.region],
    p.population && [text.population, new Intl.NumberFormat(TEXT[lang].locale).format(p.population)],
    [text.longest, hours(sun.longest)], [text.shortest, hours(sun.shortest)], [text.height, `${sun.low}–${sun.high}°`],
  ].filter(Boolean);
  const info = `  <section class="info" id="info">
    <h2>${esc(text.heading(shortName, p.on))}</h2>
    <ol class="year">${sun.year.map((uv, i) => `<li><i style="--level:${LEVELS.find(([below]) => uv < below)[1]}"></i><span>${text.months[i].slice(0, 3)}</span><b>${uv}</b></li>`).join('')}</ol>
    <details class="more"><summary><span>${text.more}</span><svg viewBox="0 0 14 14" aria-hidden="true"><path d="m2 4.5 5 5 5-5"/></svg></summary><div>
    <p>${text.about(season, months, sun.max)} <small>${text.note}</small></p>
    <dl class="facts">${facts.map(([term, value]) => `<div><dt>${term}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    <h3>${lang === 'en' || p.country ? text.others : esc(text.near(p.name))}</h3>
    <ul class="near">${nearest(p, lang).map(link(lang)).join('')}</ul>
    </div></details>
  </section>
`;
  return { title: text.title(name), description: text.description(name, season, sun.max), info };
}

const addressOf = { sv: (p) => `https://uv.nu/${p.slug}/`, en: (p) => `https://uv.nu/en/${p.slug}/` };
for (const lang of ['sv', 'en']) {
  for (const p of pagesIn[lang]) {
    const { title, description, info } = describe(p, lang), url = addressOf[lang](p), base = lang === 'sv' ? '../' : '../../';
    const other = lang === 'en' ? `../../${p.slug}/` : p.english ? `../en/${p.slug}/` : `../en/#${p.slug}`;
    const alternates = p.english ? `<link rel="alternate" hreflang="sv" href="${addressOf.sv(p)}">\n<link rel="alternate" hreflang="en" href="${addressOf.en(p)}">\n<link rel="alternate" hreflang="x-default" href="${addressOf.sv(p)}">\n` : '';
    write(`${lang === 'sv' ? '' : 'en/'}${p.slug}/index.html`, fill({
      ...TEXT[lang], title, description, manifest: lang === 'sv' ? 'manifest.json' : 'manifest-en.json', lang, base, url, version, home: '../', other, otherLang: TEXT[lang].switchLang,
      place: lang === 'en' && p.en ? p.en : p.name, own: ` data-place="${esc(JSON.stringify(entry(p)))}"`, alternates, info, css: styles(base),
      ld: jsonLd({ '@type': 'WebPage', name: title, url, description, inLanguage: lang, isPartOf: { '@type': 'WebSite', name: 'uv.nu', url: 'https://uv.nu/' }, about: { '@type': 'Place', name: lang === 'en' && p.en ? p.en : p.name, geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } } }),
    }));
  }
}

// Every page in one list for each language, so that people and search engines can find them.
const byName = (lang) => (a, b) => nameIn(lang, a).localeCompare(nameIn(lang, b), 'sv');
const links = (lang, of) => `<ul class="near">${[...of].sort(byName(lang)).map(link(lang)).join('')}</ul>`;
const counties = [...new Set(pages.filter((p) => !p.country).map((p) => p.region))].sort((a, b) => a.localeCompare(b, 'sv'));
const group = (heading, of) => `<h2>${heading}</h2>\n    ${links('sv', of)}`;
const lists = {
  sv: [...counties.map((county) => group(county, pages.filter((p) => !p.country && p.region === county))), group(PLACE_TEXT.sv.abroad, pages.filter((p) => p.country))].join('\n    '),
  en: links('en', pagesIn.en),
};
for (const [lang, base] of [['sv', '../'], ['en', '../../']]) {
  const text = PLACE_TEXT[lang];
  write(`${TEXT[lang].allHref}index.html`, `<!DOCTYPE html>
<html lang="${lang}" data-level="low">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text.listTitle} – uv.nu</title>
<meta name="description" content="${text.listDescription}">
<link rel="canonical" href="https://uv.nu/${TEXT[lang].allHref}">
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<style>${styles(base)}</style>
</head>
<body>
<div class="site">
  <header><a class="logo" href="../">uv.nu</a></header>
  <main class="info">
    <h1>${text.listTitle}</h1>
    ${lists[lang]}
  </main>
</div>
</body>
</html>
`);
}

// Two old addresses named two towns each. They lead to the first of them.
for (const [from, to] of [['upplands-vasby-och-sollentuna', 'upplands-vasby'], ['sundsvall-och-timra', 'sundsvall']]) {
  write(`${from}/index.html`, `<!DOCTYPE html>
<html lang="sv"><head><meta charset="UTF-8"><title>uv.nu</title><link rel="canonical" href="https://uv.nu/${to}/"><meta http-equiv="refresh" content="0; url=/${to}/"></head><body><a href="/${to}/">uv.nu</a></body></html>
`);
}

for (const file of ['404.html', 'sw.js', 'font.woff2', 'font-ext.woff2', 'font-license.txt', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'og.png']) copyFileSync(path(`src/${file}`), path(file));
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://uv.nu/sitemap.xml\n');
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'en/', TEXT.sv.allHref, TEXT.en.allHref, ...pages.map((p) => `${p.slug}/`), ...pagesIn.en.map((p) => `en/${p.slug}/`)].map((p) => `  <url><loc>https://uv.nu/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`${pages.length} place pages, ${pagesIn.en.length} also in English, of ${places.length} places`);
