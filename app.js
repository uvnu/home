const TEXT = {
  sv: {
    locale: 'sv-SE', uv: 'UV-index', title: 'UV-index idag i Sverige och världen – uv.nu', locate: 'Min position', switchTo: 'Switch to English', switchLang: 'en',
    search: 'Sök plats', searchLabel: 'Plats. Skriv för att byta.', none: 'Ingen plats hittades.', searching: 'Söker…',
    low: 'Låg UV.', moderate: 'Måttlig UV.', high: 'Hög UV.', 'very-high': 'Mycket hög UV.', extreme: 'Extrem UV.',
    polar: 'Solen går inte upp idag. Inget solskydd behövs.', before: 'Solen har inte gått upp än.', after: 'Solen har gått ner.',
    noNeed: 'Inget solskydd behövs idag.', noMore: 'Inget mer solskydd behövs idag.', protect: (a, b) => `Skydda dig kl. ${a}–${b}.`,
    now: 'Lokal tid nu', chosen: 'Vald tid', reset: 'Visa nu', peak: 'Högst idag', peakAt: (uv, a, b) => `${uv} kl. ${a}–${b}`,
    limit: '3, skydda dig', day: 'UV-index under dagen', hour: 'Välj timme', hourValue: (h, uv) => `Kl. ${h}, UV-index ${uv}`,
    week: 'Högsta UV-index de kommande sju dagarna', today: 'Idag', credit: 'Väderdata från Open-Meteo.com',
    description: 'Se UV-index just nu där du är. Sök på en ort i Sverige eller resten av världen och se när du behöver skydda dig i solen, idag och de kommande sju dagarna.',
    loading: 'Hämtar prognos…', failed: 'Prognosen kunde inte hämtas.', retry: 'Försök igen', searchFailed: 'Sökningen svarar inte just nu. Försök igen om en stund.',
    locating: 'Hämtar din position…', denied: 'Tillåt platsåtkomst i webbläsaren, eller sök på en ort.', noPosition: 'Din position gick inte att hämta. Sök på en ort i stället.',
    script: 'Slå på JavaScript för att se prognosen.',
    install: 'Lägg till uv.nu på hemskärmen', installIos: ['Lägg till på hemskärmen via', 'Dela'], dismiss: 'Dölj tipset', all: 'Alla orter', allHref: 'orter/',
  },
  en: {
    locale: 'en-GB', uv: 'UV index', title: 'UV index today in Sweden and worldwide – uv.nu', locate: 'My location', switchTo: 'Byt till svenska', switchLang: 'sv',
    search: 'Search place', searchLabel: 'Place. Type to change.', none: 'No place found.', searching: 'Searching…',
    low: 'Low UV.', moderate: 'Moderate UV.', high: 'High UV.', 'very-high': 'Very high UV.', extreme: 'Extreme UV.',
    polar: 'The sun doesn’t rise today. No sun protection needed.', before: 'The sun isn’t up yet.', after: 'The sun has set.',
    noNeed: 'No sun protection needed today.', noMore: 'No more sun protection needed today.', protect: (a, b) => `Protect yourself ${a}–${b}.`,
    now: 'Local time now', chosen: 'Selected time', reset: 'Show now', peak: 'Highest today', peakAt: (uv, a, b) => `${uv} at ${a}–${b}`,
    limit: '3, protect yourself', day: 'UV index through the day', hour: 'Choose hour', hourValue: (h, uv) => `${h}:00, UV index ${uv}`,
    week: 'Highest UV index for the next seven days', today: 'Today', credit: 'Weather data by Open-Meteo.com',
    description: 'See the UV index right now where you are. Search for a place in Sweden or anywhere in the world and see when you need sun protection, today and over the next seven days.',
    loading: 'Loading forecast…', failed: 'The forecast could not be loaded.', retry: 'Try again', searchFailed: 'Search isn’t responding right now. Try again in a moment.',
    locating: 'Finding your location…', denied: 'Allow location access in your browser, or search for a place.', noPosition: 'Your location could not be found. Search for a place instead.',
    script: 'Turn on JavaScript to see the forecast.',
    install: 'Add uv.nu to your home screen', installIos: ['Add to Home Screen via', 'Share'], dismiss: 'Hide this tip', all: 'All places', allHref: 'en/places/',
  },
};

const $ = (id) => document.getElementById(id);
/* A place is [Swedish name, Swedish region, latitude, longitude, English name or 0, country code or 0, address of its own page or 0, 1 if it also has an English page]. */
const STOCKHOLM = ['Stockholm', 'Stockholms län', 59.33, 18.07, 0, 0, 0];
/* Set on the pages that belong to one place. */
const OWN = JSON.parse(document.documentElement.dataset.place ?? 'null');
const FIRST = 0, LAST = 23;
const pad = (n) => String(n).padStart(2, '0');
const uvText = (uv) => uv === 0 ? '0' : uv.toLocaleString(t().locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const LEVELS = [[3, 'low'], [6, 'moderate'], [8, 'high'], [11, 'very-high'], [Infinity, 'extreme']];
/* The button shows the flag of the language it switches to. */
const FLAGS = {
  en: '<svg viewBox="0 0 60 42" preserveAspectRatio="none" aria-hidden="true"><path fill="#012169" d="M0 0h60v42H0z"/><path stroke="#fff" stroke-width="8.4" d="m0 0 60 42M60 0 0 42"/><path stroke="#c8102e" stroke-width="3.4" d="m0 0 60 42M60 0 0 42"/><path stroke="#fff" stroke-width="14" d="M30 0v42M0 21h60"/><path stroke="#c8102e" stroke-width="8.4" d="M30 0v42M0 21h60"/></svg>',
  sv: '<svg viewBox="0 0 16 10" preserveAspectRatio="none" aria-hidden="true"><path fill="#006aa7" d="M0 0h16v10H0z"/><path fill="#fecc02" d="M5 0h2v10H5zM0 4h16v2H0z"/></svg>',
};
const t = () => TEXT[state.lang];
const nameOf = (p) => state.lang === 'en' && p[4] || p[0];
const countries = new Intl.DisplayNames('en', { type: 'region' });
const detailOf = (p) => state.lang === 'sv' ? p[1] : p[5] ? countries.of(p[5]) : p[1].replace(/s? län$/, ' County');
const COLOURS = { night: '#0b0f1f', winter: '#f3f5f6', low: '#fff', moderate: '#ffd640', high: '#ff9a3c', 'very-high': '#ff6250', extreme: '#b795ff' };
const state = { place: OWN ?? STOCKHOLM, lang: document.documentElement.lang, shown: null, day: null, loadedAt: 0 };

const RAD = Math.PI / 180;
/* Sine of the sun's height. Below zero the sun is down. */
function sunHeight([, , lat, lon], date, hour, offset) {
  const dayOfYear = (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const declination = -23.44 * Math.cos(2 * Math.PI * (dayOfYear + 10) / 365) * RAD;
  const angle = (hour - 12 + (lon - offset * 15) / 15) * 15 * RAD;
  return Math.sin(lat * RAD) * Math.sin(declination) + Math.cos(lat * RAD) * Math.cos(declination) * Math.cos(angle);
}

/* Open-Meteo's hourly value is the mean of the hour before its timestamp, so 13:00 covers 12–13. */
async function fetchForecast([, , latitude, longitude]) {
  const query = new URLSearchParams({ latitude, longitude, hourly: 'uv_index', timezone: 'auto', forecast_days: 8 });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
  const { utc_offset_seconds: offset, hourly } = await response.json();
  const values = hourly.uv_index.slice(1).map((v) => Math.max(0, Math.round((v ?? 0) * 10) / 10));
  const first = Date.parse(hourly.time[0].slice(0, 10));
  return { offset: offset / 3600, days: Array.from({ length: 7 }, (_, i) => ({ date: new Date(first + i * 864e5), uv: values.slice(i * 24, i * 24 + 24) })) };
}

const clock = () => Date.now();

/* Adds what depends on the time right now, on the clock of the place itself. */
function dayNow(place, { offset, days }) {
  const local = new Date(clock() + offset * 36e5);
  const hour = local.getUTCHours();
  const sun = Array.from({ length: 24 }, (_, h) => sunHeight(place, days[0].date, h + .5, offset));
  return { days, sun, uv: days[0].uv, hour, time: pad(hour) + ':' + pad(local.getUTCMinutes()), over: local.toISOString().slice(0, 10) !== days[0].date.toISOString().slice(0, 10) };
}

const levelOf = (uv) => LEVELS.find(([below]) => uv < below);
/* Below 1 the sun is either down (night) or too low to matter (winter light). */
const lookOf = (uv, sun) => sun <= 0 && uv < 1 ? 'night' : uv < 1 ? 'winter' : levelOf(uv)[1];

function advice(uv, hour) {
  const { day } = state;
  const risky = day.uv.flatMap((v, h) => (v >= 3 ? [h] : []));
  let now = t()[levelOf(uv)[1]];
  if (day.sun.every((s) => s <= 0)) return t().polar;
  if (day.sun[hour] <= 0 && uv < 1) now = hour < 12 ? t().before : t().after;
  if (!risky.length) return `${now} ${t().noNeed}`;
  const end = risky.at(-1) + 1;
  return `${now} ${hour >= end ? t().noMore : t().protect(pad(risky[0]), pad(end))}`;
}

/* The page of a place in one language, or nothing. */
const pageOf = (p, lang) => p[6] && (lang === 'sv' ? `${p[6]}/` : p[7] && `en/${p[6]}/`);
const HOME = { sv: './', en: 'en/' };
const go = (address) => { location.href = new URL(address, import.meta.url); };
const onOwnPage = () => Boolean(OWN) && state.place === OWN;

function setLanguage(lang) {
  state.lang = document.documentElement.lang = lang;
  if (!onOwnPage()) document.title = t().title;
  for (const [id, key] of [['t-uv', 'uv'], ['t-locate', 'locate'], ['t-peak', 'peak'], ['t-credit', 'credit'], ['all', 'all'], ['reset', 'reset']]) $(id).textContent = t()[key];
  for (const [id, key] of [['q', 'searchLabel'], ['day', 'day'], ['hour', 'hour'], ['week', 'week'], ['lang', 'switchTo']]) $(id).setAttribute('aria-label', t()[key]);
  $('q').placeholder = t().search;
  $('lang').title = t().switchTo;
  $('lang').lang = t().switchLang;
  $('lang').hreflang = t().switchLang;
  $('lang').href = new URL(onOwnPage() ? pageOf(OWN, t().switchLang) || `en/#${OWN[6]}` : HOME[t().switchLang], import.meta.url);
  $('all').href = new URL(t().allHref, import.meta.url);
  $('lang').innerHTML = FLAGS[t().switchLang];
  $('notice').hidden = true;
  drawTip();
}

function render() {
  const { place } = state;
  $('place').textContent = nameOf(place);
  if (!state.forecast) return;
  const day = state.day = dayNow(place, state.forecast);
  const hour = state.shown ?? day.hour;
  const uv = day.uv[hour];
  const look = lookOf(uv, day.sun[hour]);
  document.body.dataset.level = document.documentElement.dataset.level = look;
  document.querySelector('meta[name="theme-color"]').content = COLOURS[look];
  $('number').textContent = uvText(uv);
  $('advice').textContent = advice(uv, hour);
  $('when').textContent = state.shown === null ? t().now : t().chosen;
  $('clock').textContent = state.shown === null ? day.time : `${pad(hour)}–${pad(hour + 1)}`;
  $('reset').hidden = state.shown === null;
  const max = Math.max(...day.uv), top = day.uv.indexOf(max);
  $('peak').textContent = max === 0 ? '0' : t().peakAt(uvText(max), pad(top), pad(top + 1));
  $('hour').value = hour;
  $('hour').setAttribute('aria-valuetext', t().hourValue(pad(hour), uvText(uv)));
  const short = new Intl.DateTimeFormat(t().locale, { weekday: 'short', timeZone: 'UTC' });
  $('week').innerHTML = day.days.map(({ date, uv: hours }, i) => {
    const peak = Math.max(...hours);
    return `<li><i style="--level:${COLOURS[levelOf(peak)[1]]}"></i><span>${i ? short.format(date).replace('.', '') : t().today}</span><b>${uvText(peak)}</b></li>`;
  }).join('');
  drawChart(hour);
}

function drawChart(selected) {
  const w = $('day').clientWidth, h = $('day').clientHeight, floor = h - 28, top = 14;
  const max = Math.max(4, ...state.day.uv);
  const x = (hour) => (hour - FIRST + .5) / (LAST - FIRST + 1) * w;
  const y = (uv) => floor - uv / max * (floor - top);
  const points = [];
  for (let i = FIRST; i <= LAST; i++) points.push([x(i), y(state.day.uv[i])]);
  let path = `M${points[0]}`;
  /* Monotone curve: smooth, and never above or below the real values. */
  const gap = points[1][0] - points[0][0];
  const rise = points.slice(1).map((p, i) => (p[1] - points[i][1]) / gap);
  const slope = points.map((_, i) => {
    const a = rise[i - 1] ?? 0, b = rise[i] ?? 0;
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    path += `C${x0 + gap / 3},${y0 + slope[i - 1] * gap / 3} ${x1 - gap / 3},${y1 - slope[i] * gap / 3} ${x1},${y1}`;
  }
  const step = w < 500 ? 6 : 3;
  let labels = '';
  for (let i = step; i <= 21; i += step) labels += `<text x="${x(i - .5)}" y="${h - 4}" text-anchor="middle">${pad(i)}</text>`;
  const hour = Math.min(LAST, Math.max(FIRST, selected));
  $('chart').innerHTML = `<line class="base" x1="0" x2="${w}" y1="${floor}" y2="${floor}"/>
    <line class="limit" x1="0" x2="${w}" y1="${y(3)}" y2="${y(3)}"/><text x="0" y="${y(3) - 7}">${w < 500 ? '3' : t().limit}</text>
    <path class="area" d="${path}L${points.at(-1)[0]},${floor}L${points[0][0]},${floor}Z"/><path class="curve" d="${path}"/>${labels}
    <line class="stem" x1="${x(hour)}" x2="${x(hour)}" y1="${y(state.day.uv[hour])}" y2="${floor}"/>
    <circle class="dot" cx="${x(hour)}" cy="${y(state.day.uv[hour])}" r="9"/>`;
}

function showName() {
  const name = nameOf(state.place);
  $('q').value = name;
  $('q').style.setProperty('--chars', Math.max(10, name.length));
}

/* Opens the page of the place, or shows the place here if it has none in this language. */
function open(place) {
  const here = onOwnPage() && place[6] === OWN[6];
  const page = pageOf(place, state.lang);
  if (page && !here) go(page);
  else show(here ? OWN : place);
}

/* Shows a place without a page of its own. A place page then turns into the start page. */
function leaveOwnPage() {
  if (!onOwnPage()) return;
  $('info').remove();
  history.replaceState(null, '', new URL(HOME[state.lang], import.meta.url));
}

async function show(place) {
  if (place !== OWN) leaveOwnPage();
  state.place = place; state.shown = null; state.forecast = null;
  setLanguage(state.lang); showName(); $('q').blur(); $('results').hidden = $('notice').hidden = true;
  render();
  await load();
}

let request = 0;
async function load() {
  const run = ++request;
  document.body.setAttribute('aria-busy', !state.forecast);
  if (!state.forecast) $('advice').textContent = t().loading;
  try {
    const forecast = await fetchForecast(state.place);
    if (run !== request) return;
    state.forecast = forecast; state.loadedAt = Date.now();
    document.body.setAttribute('aria-busy', false);
    render();
  } catch (error) {
    if (run !== request || state.forecast) return;
    console.error(error);
    showFailure();
  }
}

function showFailure() {
  document.body.setAttribute('aria-busy', false);
  const retry = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: t().retry });
  retry.addEventListener('click', load);
  $('advice').replaceChildren(t().failed + ' ', retry);
  $('number').textContent = '–';
  $('clock').textContent = $('peak').textContent = '–';
  $('chart').replaceChildren(); $('week').replaceChildren();
  state.day = null;
}

const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let hits = [], active = 0, searchRun = 0, places = null;

/* The place list is only downloaded when someone searches or shares their position. */
function loadPlaces() {
  places ??= fetch(new URL('places.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`places.json: ${r.status}`); return r.json(); })
    .catch((error) => { places = null; throw error; });
  return places;
}

async function searchWorld(name) {
  const query = new URLSearchParams({ name, count: 6, language: state.lang, format: 'json' });
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
  if (!response.ok) throw new Error(`Place search answered ${response.status}`);
  const { results = [] } = await response.json();
  return results.map((r) => [r.name, [r.admin1, r.country].filter(Boolean).join(', '), round2(r.latitude), round2(r.longitude), 0, 0, 0]);
}

const round2 = (n) => Math.round(n * 100) / 100;
const samePlace = (a, b) => Math.abs(a[2] - b[2]) < .2 && Math.abs(a[3] - b[3]) < .3 && fold(nameOf(a)) === fold(nameOf(b));

async function search() {
  const run = ++searchRun;
  const text = $('q').value.trim(), q = fold(text);
  $('results').hidden = !q;
  hits = []; active = 0;
  if (!q) return;
  let local = [];
  try { local = await loadPlaces(); } catch (error) { console.error(error); }
  if (run !== searchRun) return;
  hits = local.filter((p) => [p[0], p[4]].some((n) => n && fold(n).startsWith(q))).slice(0, 5);
  drawHits(hits.length ? '' : text.length > 1 ? t().searching : t().none);
  if (text.length < 2) return;
  await new Promise((done) => setTimeout(done, 300));
  if (run !== searchRun) return;
  try {
    const world = await searchWorld(text);
    if (run !== searchRun) return;
    for (const place of world) if (hits.length < 6 && !hits.some((hit) => samePlace(hit, place))) hits.push(place);
    drawHits(hits.length ? '' : t().none);
  } catch (error) {
    console.error(error);
    if (run === searchRun && !hits.length) drawHits(t().searchFailed);
  }
}
function drawHits(message = '') {
  const rows = hits.map((p, i) => {
    const b = document.createElement('button'), name = document.createElement('b'), detail = document.createElement('small');
    b.type = 'button'; name.textContent = nameOf(p); detail.textContent = detailOf(p);
    b.setAttribute('aria-selected', i === active);
    b.append(name, detail); b.addEventListener('click', () => open(p));
    return b;
  });
  if (message) rows.push(Object.assign(document.createElement('p'), { textContent: message }));
  $('results').replaceChildren(...rows);
}
let searching = Promise.resolve();
$('q').addEventListener('input', () => { searching = search(); });
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); $('q').blur(); }
  if (!hits.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  active = (active + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
  drawHits();
});
/* Enter picks the marked place, and waits for the answer if there is none yet. */
document.querySelector('.search').addEventListener('submit', async (e) => {
  e.preventDefault();
  const run = searchRun;
  if (!hits.length) await searching;
  if (run === searchRun && $('q').value.trim() && hits[active]) open(hits[active]);
});
/* The place name is the search field: focus empties it, leaving it restores the name. */
$('q').addEventListener('focus', () => { $('q').value = ''; hits = []; loadPlaces().catch(() => {}); });
document.querySelector('.search').addEventListener('focusout', (e) => {
  if (e.currentTarget.contains(e.relatedTarget)) return;
  searchRun += 1; $('results').hidden = true; showName();
});
$('results').addEventListener('mousedown', (e) => e.preventDefault());
function notice(message) { $('notice').textContent = message; $('notice').hidden = !message; }

$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) { notice(t().noPosition); return; }
  notice(t().locating);
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    /* About one kilometre is enough for UV, so the exact position never leaves the browser. */
    const here = [TEXT.sv.locate, '', round2(coords.latitude), round2(coords.longitude), TEXT.en.locate, 0, 0];
    const km = (p) => 111 * Math.hypot(p[2] - here[2], (p[3] - here[3]) * Math.cos(here[2] * RAD));
    try {
      const nearest = (await loadPlaces()).reduce((a, b) => (km(b) < km(a) ? b : a));
      if (km(nearest) < 30) { here[0] = `Nära ${nearest[0]}`; here[4] = `Near ${nearest[4] || nearest[0]}`; }
    } catch (error) { console.error(error); }
    show(here);
  }, (error) => notice(error.code === 1 ? t().denied : t().noPosition), { timeout: 10000, maximumAge: 300000 });
});
$('hour').addEventListener('input', (e) => { if (!state.day) return; state.shown = Number(e.target.value); render(); });
$('reset').addEventListener('click', () => { state.shown = null; render(); });
document.querySelector('.logo').addEventListener('click', (e) => { if (OWN) return; e.preventDefault(); history.replaceState(null, '', location.pathname); show(STOCKHOLM); });

/* Each language has its own address, but switching keeps the chosen place. */
function switchLanguage(lang) {
  setLanguage(lang); showName(); render();
  if (!state.forecast) load();
}
$('lang').addEventListener('click', (e) => {
  if (onOwnPage()) return;
  e.preventDefault();
  const page = pageOf(state.place, t().switchLang);
  if (page) { go(page); return; }
  history.pushState(null, '', $('lang').href);
  switchLanguage(t().switchLang);
});
addEventListener('popstate', () => switchLanguage(location.pathname.includes('/en/') ? 'en' : 'sv'));

/* Keep the clock right, and fetch a new forecast every half hour or when the day changes. */
function tick() {
  if (document.hidden || !state.forecast) return;
  if (state.shown === null) render();
  if (state.day.over || Date.now() - state.loadedAt > 30 * 6e4) load();
}
setInterval(tick, 6e4);
document.addEventListener('visibilitychange', tick);

/* One quiet line on phones about the home screen. It never shows inside the installed app or after it was hidden. */
const TIP_KEY = 'uvnu-tip-hidden';
const phone = matchMedia('(max-width: 720px) and (pointer: coarse)').matches;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = /iPhone|iPod/.test(navigator.userAgent) && !/FBAN|FBAV|Instagram/.test(navigator.userAgent);
let installPrompt = null;

function tipHidden() { try { return Boolean(localStorage.getItem(TIP_KEY)); } catch { return true; } }
function hideTip() {
  try { localStorage.setItem(TIP_KEY, '1'); } catch { /* private browsing */ }
  drawTip();
}
function drawTip() {
  const visible = phone && !installed && !tipHidden() && Boolean(iphone || installPrompt);
  $('tip').hidden = !visible;
  document.documentElement.classList.toggle('with-tip', visible);
  $('tip-install').hidden = !installPrompt;
  $('tip-install').textContent = t().install;
  $('tip-ios').hidden = Boolean(installPrompt);
  [$('tip-before').textContent, $('tip-after').textContent] = t().installIos;
  $('tip-hide').setAttribute('aria-label', t().dismiss);
}
addEventListener('beforeinstallprompt', (e) => {
  if (!phone) return;
  e.preventDefault(); installPrompt = e; drawTip();
});
addEventListener('appinstalled', hideTip);
$('tip-install').addEventListener('click', async () => {
  const prompt = installPrompt;
  await prompt.prompt();
  await prompt.userChoice;
  installPrompt = null; hideTip();
});
$('tip-hide').addEventListener('click', hideTip);

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register(new URL('sw.js', import.meta.url)).catch(console.error));

new ResizeObserver(() => { if (state.day) drawChart(state.shown ?? state.day.hour); }).observe($('day'));
setLanguage(state.lang);

/* The flag on a place page without an English version leads to uv.nu/en/#torekov. */
async function start() {
  const slug = decodeURIComponent(location.hash.slice(1));
  if (!slug || OWN) return show(state.place);
  const places = await loadPlaces().catch(() => []);
  return open(places.find((p) => p[6] === slug) || STOCKHOLM);
}
start();
