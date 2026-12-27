// Bygger index.html, en sida per plats i city-pages.json, om/, 404.html och sitemap.xml.
// Kör: node tools/build.mjs   (inga beroenden, kräver Node 18 eller senare)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://uv.nu';
const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const write = (path, text) => { mkdirSync(dirname(join(ROOT, path)), { recursive: true }); writeFileSync(join(ROOT, path), text); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

const pages = read('city-pages.json');
const outline = read('tools/sweden-outline.json');
const bySlug = new Map(pages.map((p) => [p.slug, p]));
const inPlace = (p) => `${p.prep || 'i'} ${p.name}`;
const sv = new Intl.Collator('sv');

/* ---------- Typiskt UV-index per månad ----------
   Uppskattning för klart väder mitt på dagen, från solhöjd och typisk ozonmängd:
   UVI = 12,5 · µ^2,42 · (ozon/300)^-1,23 (Madronich 2007), nedräknat 10 % för partiklar i luften. */
const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const MID_MONTH_DAY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
const RAD = Math.PI / 180;

function noonSunHeight(lat, day) {
  const declination = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365);
  return 90 - Math.abs(lat - declination);
}
function typicalOzone(lat, day) {
  const share = Math.min(1, Math.abs(lat) / 60);
  const [amplitude, peakDay] = lat >= 0 ? [45, 91] : [27, 274];
  return 260 + 78 * share ** 1.3 + amplitude * share ** 1.5 * Math.cos((2 * Math.PI * (day - peakDay)) / 365);
}
function clearSkyUv(lat, day) {
  const mu = Math.sin(noonSunHeight(lat, day) * RAD);
  return mu <= 0 ? 0 : 0.9 * 12.5 * mu ** 2.42 * (typicalOzone(lat, day) / 300) ** -1.23;
}
const monthlyUv = (lat) => MID_MONTH_DAY.map((day) => Math.round(clearSkyUv(lat, day)));
const levelKey = (uv) => (uv < 3 ? 'low' : uv < 6 ? 'moderate' : uv < 8 ? 'high' : uv < 11 ? 'very-high' : 'extreme');

function protectionSeason(values) {
  const risky = values.map((v) => v >= 3);
  if (risky.every(Boolean)) return 'året runt';
  const start = risky.findIndex((r, i) => r && !risky[(i + 11) % 12]);
  if (start < 0) return null;
  let end = start;
  while (risky[(end + 1) % 12]) end += 1;
  return start === end % 12 ? `i ${MONTHS[start]}` : `från ${MONTHS[start]} till ${MONTHS[end % 12]}`;
}

const STOCKHOLM_TOP = Math.max(...monthlyUv(bySlug.get('stockholm').lat));

function yearSection(p) {
  const values = monthlyUv(p.lat);
  const top = Math.max(...values);
  const topMonth = MONTHS[values.indexOf(top)];
  const height = Math.round(Math.max(...MID_MONTH_DAY.map((d) => noonSunHeight(p.lat, d))));
  const season = protectionSeason(values);
  const here = inPlace(p);
  const compare = p.slug === 'stockholm' ? ''
    : top === STOCKHOLM_TOP ? ' Det är ungefär som i Stockholm.'
    : top > STOCKHOLM_TOP ? ` I Stockholm är motsvarande värde ungefär ${STOCKHOLM_TOP}.`
    : ` Det är lägre än i Stockholm, där motsvarande värde är ungefär ${STOCKHOLM_TOP}.`;
  const winter = values.filter((v) => v === 0).length;
  const seasonText = season
    ? `En klar dag kan UV-index ${here} nå 3 eller mer ${season}. Då behöver de flesta skydda sig mitt på dagen.`
    : `UV-index ${here} når sällan 3, ens en klar sommardag.`;
  const winterText = winter ? ` Under ${winter === 1 ? 'en månad' : `${winter} månader`} på vintern är UV-strålningen nära noll.` : '';
  return `<section class="card text-card">
        <h2 class="section-title">UV-index ${esc(here)} under året</h2>
        <p>${esc(seasonText)} Solen står som högst ${height} grader över horisonten, och UV-index blir då ungefär ${top} i ${topMonth}.${esc(compare)}${esc(winterText)}</p>
        <table class="year"><caption>Typiskt högsta UV-index en klar dag</caption>
          <thead><tr>${MONTHS.map((m) => `<th scope="col"><abbr title="${m}">${m.slice(0, 3)}</abbr></th>`).join('')}</tr></thead>
          <tbody><tr>${values.map((v) => `<td><span class="uv-chip" data-level="${levelKey(v)}">${v}</span></td>`).join('')}</tr></tbody></table>
        <p class="fine">Värdena är uppskattade från solens höjd och typisk ozonmängd. Moln sänker dem, snö och hög höjd höjer dem. Prognosen ovan gäller vädret just nu.</p>
      </section>`;
}

/* ---------- Länkar mellan platser ---------- */

function nearest(p, count) {
  const km = (o) => Math.hypot((o.lon - p.lon) * Math.cos(p.lat * RAD), o.lat - p.lat) * 111;
  return pages.filter((o) => o !== p && Boolean(o.country) === Boolean(p.country)).sort((a, b) => km(a) - km(b)).slice(0, count);
}
const linkList = (list, base) => `<ul class="places">${list.map((p) => `<li><a href="${base}${p.slug}/">${esc(p.name)}</a></li>`).join('')}</ul>`;

/* ---------- Startsidans innehåll ---------- */

const MAP_CITIES = [
  ['kiruna', 'r'], ['lulea', 'l'], ['ostersund', 'r'], ['umea', 'l'], ['sundsvall-och-timra', 'l', 'Sundsvall'], ['falun', 'l'],
  ['karlstad', 'l'], ['stockholm', 'r'], ['goteborg', 'r'], ['vaxjo', 'r'], ['visby', 'r'], ['malmo', 'r'],
];

function mapSection() {
  const [, , width, height] = outline.viewBox.split(' ').map(Number);
  const markers = MAP_CITIES.map(([slug, side, short]) => {
    const p = bySlug.get(slug);
    const name = short || p.name;
    const x = ((p.lon - outline.lon0) * outline.scaleX) / width * 100;
    const y = ((outline.lat1 - p.lat) * outline.scaleY) / height * 100;
    return `<a class="marker marker-${side}" href="./${slug}/" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%" data-lat="${p.lat}" data-lon="${p.lon}" data-name="${esc(name)}"><span class="map-value">–</span><span class="map-name">${esc(name)}</span></a>`;
  }).join('\n          ');
  return `<section class="card text-card map-card">
        <div>
          <h2 class="section-title">UV i Sverige idag</h2>
          <p>Kartan visar dagens högsta UV-index. Tryck på en ort för att se timme för timme.</p>
          <p id="map-note" class="fine" role="status"></p>
        </div>
        <div class="map-list">
          <h3>Fler svenska orter</h3>
          ${linkList(pages.filter((p) => !p.country).sort((a, b) => sv.compare(a.name, b.name)), './')}
        </div>
        <div id="sweden-map" class="map">
          <svg viewBox="${outline.viewBox}" aria-hidden="true"><path d="${outline.path}"/></svg>
          ${markers}
        </div>
      </section>`;
}

const homeSections = () => `${mapSection()}
      <section class="card text-card">
        <h2 class="section-title">UV-index utomlands</h2>
        <p>Solen är ofta mycket starkare på resmålet än hemma. Sök på vilken ort som helst i världen, eller välj ett vanligt resmål.</p>
        ${linkList(pages.filter((p) => p.country).sort((a, b) => sv.compare(a.name, b.name)), './')}
      </section>
      <section class="card text-card">
        <h2 class="section-title">Vad betyder UV-index?</h2>
        <p>UV-index visar hur skadlig solens UV-strålning är för huden. Skalan börjar på 0 och är likadan i hela världen.</p>
        <table class="levels"><thead><tr><th scope="col">UV-index</th><th scope="col">Nivå</th><th scope="col">Vad du bör göra</th></tr></thead><tbody>
          <tr><td><span class="uv-chip" data-level="low">0–2</span></td><td>Låg</td><td>De flesta behöver inget skydd.</td></tr>
          <tr><td><span class="uv-chip" data-level="moderate">3–5</span></td><td>Måttlig</td><td>Skydda dig med skugga, kläder och solskyddsmedel mitt på dagen.</td></tr>
          <tr><td><span class="uv-chip" data-level="high">6–7</span></td><td>Hög</td><td>Skydda dig och korta tiden i solen mitt på dagen.</td></tr>
          <tr><td><span class="uv-chip" data-level="very-high">8–10</span></td><td>Mycket hög</td><td>Undvik solen mitt på dagen. Täck huden och sök skugga.</td></tr>
          <tr><td><span class="uv-chip" data-level="extreme">11+</span></td><td>Extrem</td><td>Stanna inne eller i skugga mitt på dagen.</td></tr>
        </tbody></table>
        <h3>När är UV-strålningen starkast i Sverige?</h3>
        <p>Mitt på dagen under sommaren ligger UV-index i Sverige vanligtvis på 4–7. Från november till februari är det under 2, enligt <a href="https://www.smhi.se/kunskapsbanken/meteorologi/uv-stralning/uv-index" rel="noopener">SMHI</a>.</p>
        <h3>Kan man bränna sig när det är molnigt?</h3>
        <p>Ja. Moln släpper igenom ungefär hälften av solstrålarna, och vatten, sand och snö reflekterar ljuset. <a href="https://www.1177.se/liv--halsa/sol-och-varme/sa-skyddar-du-dig-mot-solen/" rel="noopener">1177 har råd om hur du skyddar dig</a>, även för barn.</p>
      </section>`;

/* ---------- Sidmall ---------- */

const FOOTER = (base) => `<footer class="footer">© 2026 uv.nu · <a href="${base}om/">Om uv.nu och integritet</a> · <a href="https://open-meteo.com/" rel="noopener">Weather data by Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.sv" rel="noopener">CC BY 4.0</a>)</footer>`;

function head({ title, description, path, base, ld, robots }) {
  const url = `${SITE}${path}`;
  return `<!DOCTYPE html>
<html lang="sv">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  ${robots ? `<meta name="robots" content="${robots}">` : `<link rel="canonical" href="${url}">`}
  <meta name="theme-color" content="#f7f4ee">
  <meta property="og:site_name" content="uv.nu">
  <meta property="og:locale" content="sv_SE">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${base}icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${base}icon-180.png">
  <link rel="manifest" href="${base}manifest.json">
  <link rel="stylesheet" href="${base}styles.css">${ld ? `
  <link rel="preconnect" href="https://api.open-meteo.com" crossorigin>
  <script type="application/ld+json">${json({ '@context': 'https://schema.org', '@graph': ld })}</script>` : ''}
</head>
<body>
  <div class="page">`;
}
const brand = (base) => `<a class="brand" href="${base}" aria-label="uv.nu startsida"><span class="brand-mark" aria-hidden="true"></span><span><span class="brand-title">uv.nu</span><span class="brand-sub">UV-index i Sverige och världen</span></span></a>`;

function forecastPage({ base, path, title, description, h1, place, home, crumb, sections, ld }) {
  const page = { base, home, title, place: { name: place.name, lat: place.lat, lon: place.lon, prep: place.prep } };
  return `${head({ title, description, path, base, ld })}
    <div id="install-banner" class="banner" hidden>
      <div><strong>Lägg till uv.nu på hemskärmen</strong><div id="install-copy" class="banner-copy"></div></div>
      <button id="install-btn" class="ghost-btn" type="button" hidden>Installera</button>
      <button id="install-close" class="text-btn" type="button">Stäng</button>
    </div>
    <header class="topbar">
      ${brand(base)}
      <div class="topbar-actions">
        <button id="location-btn" class="pill-btn" type="button" aria-haspopup="dialog"><span class="muted">Sök plats</span><span id="location-label" class="value">${esc(place.name)}</span></button>
        <button id="gps-btn-top" class="pill-btn" type="button">Min position</button>
      </div>
    </header>
    <main>${crumb ? `
      <nav class="crumb" aria-label="Brödsmulor"><a href="${base}">UV-index idag</a> <span aria-hidden="true">›</span> ${esc(place.name)}</nav>` : ''}
      <section id="hero" class="card hero">
        <div class="hero-top"><h1 id="page-title" class="page-title">${esc(h1)}</h1><span id="local-time" class="eyebrow"></span></div>
        <div class="hero-main">
          <div>
            <div id="uv-number" class="uv-number">–</div>
            <p id="hero-status" class="hero-status">Hämtar prognos…</p>
            <p id="hero-copy" class="hero-copy" role="status"><noscript>Slå på JavaScript för att se prognosen.</noscript></p>
          </div>
          <dl class="hero-stats">
            <div class="stat-row"><dt>Skydd idag</dt><dd id="protect-value">–</dd></div>
            <div class="stat-row"><dt>Högst idag</dt><dd id="peak-value">–</dd></div>
            <div class="stat-row"><dt>Moln nu</dt><dd id="cloud-value">–</dd></div>
          </dl>
        </div>
        <div class="scale" aria-hidden="true">
          <div class="scale-track"><span id="scale-marker" class="scale-marker" hidden></span></div>
          <div class="scale-labels"><span><b>0–2</b>Låg</span><span><b>3–5</b>Måttlig</span><span><b>6–7</b>Hög</span><span><b>8–10</b>Mycket hög</span><span><b>11+</b>Extrem</span></div>
        </div>
        <p class="source-line">Från UV-index 3 behöver de flesta skydda sig. <a href="https://open-meteo.com/" rel="noopener">Weather data by Open-Meteo.com</a></p>
      </section>
      <section class="card">
        <div class="chart-head"><h2 class="section-title">Timme för timme</h2><span id="chart-note" class="chart-note"></span></div>
        <div id="chart-bars" class="chart-wrap"></div>
      </section>
      <section class="card">
        <h2 class="section-title">Kommande dagar</h2>
        <ol id="days" class="days"></ol>
      </section>
      <section class="card">
        <h2 class="section-title">Råd för idag</h2>
        <div id="tips-grid" class="tips-grid"></div>
      </section>
      ${sections}
    </main>
    ${FOOTER(base)}
  </div>
  <dialog id="search-overlay" class="sheet" aria-labelledby="search-title">
    <div class="sheet-head"><h2 id="search-title" class="sheet-title">Välj plats</h2><button id="search-close" class="icon-btn" type="button" aria-label="Stäng">×</button></div>
    <div class="sheet-body">
      <form id="search-form" class="search-input-row"><input id="search-input" class="search-input" type="search" aria-label="Sök ort" placeholder="Sök ort, stadsdel eller resmål" autocomplete="off" enterkeyhint="search"><button id="gps-btn" class="ghost-btn" type="button">Min position</button></form>
      <div id="search-results" class="search-results" aria-live="polite"></div>
    </div>
  </dialog>
  <script>window.UVNU_PAGE = ${json(page)};</script>
  <script src="${base}sweden-search.js" defer></script>
  <script src="${base}app.js" defer></script>
</body>
</html>
`;
}

const app = { '@type': 'WebApplication', '@id': `${SITE}/#app`, name: 'uv.nu', url: `${SITE}/`, inLanguage: 'sv', applicationCategory: 'WeatherApplication', operatingSystem: 'Any', isAccessibleForFree: true };

/* ---------- Skriv filerna ---------- */

const homeTitle = 'UV-index idag i Sverige och världen – uv.nu';
const homeDescription = 'Se UV-index just nu där du är. Sök på orter i Sverige och hela världen, med prognos timme för timme och när du behöver solskydd.';
write('index.html', forecastPage({
  base: './', path: '/', home: true, title: homeTitle, description: homeDescription, h1: 'UV-index idag',
  place: { name: 'Stockholm', lat: 59.3293, lon: 18.0686 }, sections: homeSections(),
  ld: [{ '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'uv.nu', url: `${SITE}/`, inLanguage: 'sv', description: homeDescription }, app],
}));

for (const p of pages) {
  const here = inPlace(p);
  const title = `UV-index ${p.name} idag – prognos timme för timme | uv.nu`;
  const description = `UV-index ${here} just nu, dagens högsta värde och prognos för de kommande dagarna. Se vilka timmar du behöver solskydd.`;
  const url = `${SITE}/${p.slug}/`;
  write(`${p.slug}/index.html`, forecastPage({
    base: '../', path: `/${p.slug}/`, home: false, crumb: true, title, description, h1: `UV-index ${here} idag`, place: p,
    sections: `${yearSection(p)}
      <section class="card text-card"><h2 class="section-title">${p.country ? 'Fler resmål' : 'Orter i närheten'}</h2>${linkList(nearest(p, 8), '../')}</section>`,
    ld: [
      { '@type': 'WebPage', '@id': url, url, name: title, description, inLanguage: 'sv', isPartOf: { '@id': `${SITE}/#website` },
        about: { '@type': 'Place', name: p.name, address: p.county || p.country, geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'UV-index idag', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: p.name, item: url }] },
    ],
  }));
}

const simplePage = ({ base, path, title, description, robots, body }) => `${head({ title, description, path, base, robots })}
    <header class="topbar">${brand(base)}</header>
    <main><section class="card text-card">${body}</section></main>
    ${FOOTER(base)}
  </div>
</body>
</html>
`;

write('om/index.html', simplePage({
  base: '../', path: '/om/', title: 'Om uv.nu – datakälla och integritet', description: 'Var UV-prognosen på uv.nu kommer ifrån, hur den ska läsas och vad som händer med din position.',
  body: `<h1 class="page-title">Om uv.nu</h1>
      <p>uv.nu visar UV-index för orter i Sverige och resten av världen. Sidan är gratis och har ingen inloggning.</p>
      <h2>Var siffrorna kommer ifrån</h2>
      <p>Prognosen är öppna data från <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a>, som bygger på nationella vädertjänsters modeller. Den används under licensen <a href="https://creativecommons.org/licenses/by/4.0/deed.sv" rel="noopener">CC BY 4.0</a>. uv.nu avrundar värdena och räknar ut vilka timmar UV-index är 3 eller högre. Sökningen använder även ortnamn från <a href="https://www.geonames.org/" rel="noopener">GeoNames</a>.</p>
      <p>Det är en prognos, inte en mätning. Moln kan ändra UV-index snabbt, och snö, vatten och hög höjd gör strålningen starkare än siffran visar. Sidan ersätter inte medicinsk rådgivning. Läs råden på <a href="https://www.1177.se/liv--halsa/sol-och-varme/sa-skyddar-du-dig-mot-solen/" rel="noopener">1177</a> om du är osäker.</p>
      <h2>Din position och dina uppgifter</h2>
      <p>uv.nu använder inga kakor och ingen besöksstatistik. Platsen du valde senast sparas bara i din egen webbläsare.</p>
      <p>När du visar en prognos skickar din webbläsare platsens koordinater till Open-Meteo, avrundade till ungefär en kilometer. Det gäller också om du trycker på Min position. Sökord skickas till Open-Meteo. De ser din IP-adress, liksom GitHub som levererar sidan. Läs <a href="https://open-meteo.com/en/terms" rel="noopener">Open-Meteos villkor</a>.</p>`,
}));

write('404.html', simplePage({
  base: '/', path: '/404.html', title: 'Sidan finns inte – uv.nu', description: 'Sidan finns inte.', robots: 'noindex',
  body: '<h1 class="page-title">Sidan finns inte</h1><p>Adressen stämmer inte, eller så har sidan flyttats. <a href="/">Se UV-index idag och sök på en ort</a>.</p>',
}));

write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...pages.map((p) => `${p.slug}/`), 'om/'].map((path) => `  <url><loc>${SITE}/${path}</loc></url>`).join('\n')}
</urlset>
`);

console.log(`${pages.length + 3} sidor byggda.`);
