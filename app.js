/* uv.nu – hämtar UV-prognos från Open-Meteo direkt i besökarens webbläsare. */
(function () {
'use strict';

const LEVELS = [
  { below: 3, key: 'low', status: 'Låg UV just nu' },
  { below: 6, key: 'moderate', status: 'Skydda dig i solen' },
  { below: 8, key: 'high', status: 'Skydda dig nu' },
  { below: 11, key: 'very-high', status: 'Starkt skydd behövs' },
  { below: Infinity, key: 'extreme', status: 'Undvik solen' },
];
const PROTECT_FROM = 3;
const FORECAST_DAYS = 6;
const REFRESH_MS = 30 * 60 * 1000;
const STORAGE_KEY = 'uvnu-place';
const PAGE = window.UVNU_PAGE || { base: './', home: true, place: { name: 'Stockholm', lat: 59.3293, lon: 18.0686 } };

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const asset = (path) => PAGE.base + path;
const levelOf = (uv) => LEVELS.find((level) => uv < level.below);
const formatUv = (uv) => uv.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const round2 = (n) => Math.round(n * 100) / 100;
const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const state = { place: PAGE.place, days: null, now: null, loadedAt: 0, request: 0 };

/* ---------- Prognos ---------- */

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} från ${new URL(url, location.href).host}`);
  return response.json();
}

function forecastUrl(places, days, variables) {
  const params = new URLSearchParams({
    latitude: places.map((p) => round2(p.lat)).join(','),
    longitude: places.map((p) => round2(p.lon)).join(','),
    hourly: variables,
    timezone: 'auto',
    forecast_days: days,
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

/* Klockan på platsen, inte på besökarens enhet. */
function placeClock(offsetSeconds) {
  const local = new Date(Date.now() + offsetSeconds * 1000);
  return { date: local.toISOString().slice(0, 10), hour: local.getUTCHours(), minute: local.getUTCMinutes() };
}

/* Open-Meteo anger medelvärdet för timmen FÖRE tidsstämpeln: 13:00 gäller kl. 12–13. */
function groupByDay(json) {
  const days = new Map();
  json.hourly.time.forEach((time, i) => {
    const uv = json.hourly.uv_index[i];
    if (uv === null || uv === undefined) return;
    const start = new Date(`${time}:00Z`);
    start.setUTCHours(start.getUTCHours() - 1);
    const date = start.toISOString().slice(0, 10);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push({
      hour: start.getUTCHours(),
      uv: Math.max(0, Math.round(uv * 10) / 10),
      cloud: json.hourly.cloud_cover ? json.hourly.cloud_cover[i] : null,
    });
  });
  return days;
}

const peakOf = (hours) => hours.reduce((best, h) => (h.uv > best.uv ? h : best), hours[0]);

function protectionWindow(hours) {
  const risky = hours.filter((h) => h.uv >= PROTECT_FROM);
  if (!risky.length) return null;
  return `${pad(risky[0].hour)}–${pad(risky[risky.length - 1].hour + 1)}`;
}

async function loadForecast() {
  const request = ++state.request;
  try {
    const json = await getJson(forecastUrl([state.place], FORECAST_DAYS, 'uv_index,cloud_cover'));
    if (request !== state.request) return;
    state.days = groupByDay(json);
    state.now = placeClock(json.utc_offset_seconds);
    state.loadedAt = Date.now();
    if (!state.days.get(state.now.date)) throw new Error('Prognosen saknar dagens datum');
    render();
  } catch (error) {
    if (request !== state.request) return;
    console.error('UV-prognosen kunde inte hämtas:', error);
    state.days = null;
    renderError();
  }
}

/* ---------- Visning ---------- */

function renderPlaceNames() {
  const { name, prep = 'i' } = state.place;
  $('location-label').textContent = name;
  if (!PAGE.home) return;
  const isDefault = state.place.name === PAGE.place.name && !state.place.phrase;
  const phrase = state.place.phrase || `${prep} ${name}`;
  $('page-title').textContent = isDefault ? 'UV-index idag' : `UV-index ${phrase} idag`;
  document.title = isDefault ? PAGE.title : `UV-index ${phrase} idag – uv.nu`;
}

function heroCopy(current, peak, window, hour) {
  if (peak.uv < PROTECT_FROM) return 'UV-index håller sig under 3 hela dagen. De flesta behöver inget solskydd.';
  const top = `Som högst väntas UV-index ${formatUv(peak.uv)} kl. ${pad(peak.hour)}–${pad(peak.hour + 1)}.`;
  const end = Number(window.slice(-2));
  if (hour >= end) return `Dagens starka sol är över. Skydd rekommenderades kl. ${window}.`;
  return `Skydd rekommenderas kl. ${window}. ${top}`;
}

function tips(current, peak, window) {
  const list = [];
  if (peak.uv < PROTECT_FROM) {
    return [
      ['Inget solskydd behövs', 'UV-index når inte 3 idag, gränsen där de flesta behöver skydda sig.'],
      ['Tänk på snö och vatten', 'Snö, vatten och ljus sand reflekterar solen och gör strålningen starkare.'],
      ['Kolla igen imorgon', 'Molnen styr mycket. Se prognosen för de kommande dagarna ovan.'],
    ];
  }
  list.push(['Sök skugga mitt på dagen', `Solen är starkast kl. ${window} idag. Lägg uteaktiviteter före eller efter om du kan.`]);
  list.push(['Kläder, hatt och solglasögon', 'Täckande kläder skyddar bättre än kräm och behöver inte fyllas på.']);
  list.push(['Solskyddsfaktor 30 eller mer', 'Smörj rikligt innan du går ut och igen efter bad. Barn under ett år ska inte vara i direkt sol.']);
  if (peak.uv >= 8) list[0] = ['Undvik solen mitt på dagen', `UV-index når ${formatUv(peak.uv)}. Håll dig i skugga kl. ${window} så mycket det går.`];
  return list;
}

function render() {
  const hours = state.days.get(state.now.date);
  const current = hours.find((h) => h.hour === state.now.hour) || hours[0];
  const peak = peakOf(hours);
  const window = protectionWindow(hours);
  const level = levelOf(current.uv);

  renderPlaceNames();
  $('hero').dataset.level = level.key;
  $('uv-number').textContent = formatUv(current.uv);
  $('hero-status').textContent = current.uv === 0 ? 'Ingen UV just nu' : level.status;
  $('hero-copy').textContent = heroCopy(current, peak, window, state.now.hour);
  $('protect-value').textContent = window ? `kl. ${window}` : 'Behövs inte';
  $('peak-value').textContent = peak.uv > 0 ? `${formatUv(peak.uv)} kl. ${pad(peak.hour)}` : '0,0';
  $('cloud-value').textContent = current.cloud === null ? '–' : `${Math.round(current.cloud)} %`;
  $('local-time').textContent = `Lokal tid ${pad(state.now.hour)}:${pad(state.now.minute)}`;
  $('scale-marker').style.left = `${Math.min(current.uv, 12) / 12 * 100}%`;
  $('scale-marker').hidden = false;

  renderHours(hours, peak);
  renderDays();
  $('tips-grid').innerHTML = tips(current, peak, window).map(([title, copy]) =>
    `<div class="tip-item"><h3 class="tip-title">${escapeHtml(title)}</h3><p class="tip-copy">${escapeHtml(copy)}</p></div>`).join('');
}

function renderHours(hours, peak) {
  const visible = hours.filter((h) => h.hour >= 5 && h.hour <= 21);
  const top = Math.max(4, peak.uv);
  $('chart-note').textContent = `${state.place.name}, lokal tid`;
  $('chart-bars').innerHTML = `<div class="chart-line" style="bottom:calc(24px + (100% - 48px) * ${PROTECT_FROM / top})"><span>3</span></div>` +
    visible.map((h) => {
      const isNow = h.hour === state.now.hour;
      const label = `Kl. ${pad(h.hour)}–${pad(h.hour + 1)}: UV-index ${formatUv(h.uv)}`;
      const showValue = h === peak || (isNow && Math.abs(h.hour - peak.hour) > 2);
      return `<div class="bar-col${isNow ? ' current' : ''}${showValue ? ' labelled' : ''}" title="${label}">
        <div class="bar-area"><div class="bar" data-level="${levelOf(h.uv).key}" style="height:${h.uv / top * 100}%"><span class="bar-value" aria-hidden="true">${formatUv(h.uv)}</span></div></div>
        <span class="bar-hour" aria-hidden="true">${pad(h.hour)}</span><span class="visually-hidden">${label}</span></div>`;
    }).join('');
}

function renderDays() {
  const weekday = new Intl.DateTimeFormat('sv-SE', { weekday: 'long', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const upcoming = [...state.days].filter(([date, hours]) => date > state.now.date && hours.length >= 20).slice(0, 5);
  $('days').innerHTML = upcoming.map(([date, hours], i) => {
    const day = new Date(`${date}T00:00Z`);
    const peak = peakOf(hours);
    const window = protectionWindow(hours);
    return `<li class="day"><span class="day-name">${i === 0 ? 'Imorgon' : weekday.format(day)}<small>${dayMonth.format(day)}</small></span>
      <span class="uv-chip" data-level="${levelOf(peak.uv).key}">${formatUv(peak.uv)}</span>
      <span class="day-copy">${window ? `Skydd kl. ${window}` : 'Inget skydd behövs'}</span></li>`;
  }).join('');
}

function renderError() {
  renderPlaceNames();
  delete $('hero').dataset.level;
  $('uv-number').textContent = '–';
  $('hero-status').textContent = 'Kunde inte hämta UV-prognosen';
  $('hero-copy').innerHTML = 'Kontrollera din uppkoppling. <button type="button" class="link-btn" id="retry">Försök igen</button>';
  $('retry').addEventListener('click', loadForecast);
  for (const id of ['protect-value', 'peak-value', 'cloud-value']) $(id).textContent = '–';
  $('local-time').textContent = '';
  $('scale-marker').hidden = true;
  $('chart-bars').innerHTML = '<p class="hint">Timprognosen visas när data går att hämta.</p>';
  $('days').innerHTML = '';
}

/* ---------- Sverigekartan (bara startsidan) ---------- */

async function loadMap() {
  const markers = [...document.querySelectorAll('#sweden-map [data-lat]')];
  const places = markers.map((el) => ({ lat: Number(el.dataset.lat), lon: Number(el.dataset.lon) }));
  try {
    const results = await getJson(forecastUrl(places, 2, 'uv_index'));
    results.forEach((json, i) => {
      const hours = groupByDay(json).get(placeClock(json.utc_offset_seconds).date);
      const peak = peakOf(hours);
      markers[i].dataset.level = levelOf(peak.uv).key;
      markers[i].querySelector('.map-value').textContent = formatUv(peak.uv);
      markers[i].setAttribute('aria-label', `${markers[i].dataset.name}: högst UV-index ${formatUv(peak.uv)} idag`);
    });
  } catch (error) {
    console.error('Kartan kunde inte hämtas:', error);
    $('map-note').textContent = 'Kartans värden kunde inte hämtas just nu.';
  }
}

function watchMap() {
  const map = $('sweden-map');
  if (!map) return;
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    loadMap();
  }, { rootMargin: '200px' });
  observer.observe(map);
}

/* ---------- Platser och sökning ---------- */

let searchData = null;
function loadSearchData() {
  searchData ??= (async () => {
    const files = ['sweden-places.json', 'sweden-local-areas-seed.json', 'sweden-local-areas-backlog.json', 'places-abroad-seed.json'];
    const [pages] = await Promise.all([
      getJson(asset('city-pages.json')),
      window.SwedenSearch.loadPlaces(files.map(asset)),
    ]);
    return { pages: new Set(pages.map((page) => page.slug)) };
  })().catch((error) => { searchData = null; throw error; });
  return searchData;
}

function choosePlace(place) {
  if (place.page) { location.href = asset(`${place.page}/`); return; }
  const chosen = { name: place.name, lat: round2(place.lat), lon: round2(place.lon) };
  if (place.phrase) chosen.phrase = place.phrase;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen)); } catch { /* privat läge */ }
  /* Egen position hamnar aldrig i adressfältet, så att den inte råkar delas. */
  const query = place.phrase ? '' : `?${new URLSearchParams({ plats: chosen.name, lat: chosen.lat, lon: chosen.lon })}`;
  if (!PAGE.home) { location.href = asset(query || '?min-position'); return; }
  history.pushState({ place: chosen }, '', location.pathname + query);
  closeSearch();
  showPlace(chosen);
}

function showPlace(place) {
  state.place = place;
  renderPlaceNames();
  $('hero-status').textContent = 'Hämtar prognos…';
  window.scrollTo(0, 0);
  loadForecast();
}

function validPlace(place) {
  return place && place.name && Number.isFinite(place.lat) && Number.isFinite(place.lon)
    && Math.abs(place.lat) <= 90 && Math.abs(place.lon) <= 180;
}

/* Ordning på startsidan: länkad plats, senast valda plats, annars Stockholm. */
function initialPlace() {
  if (!PAGE.home) return PAGE.place;
  const params = new URLSearchParams(location.search);
  if (params.get('lat') && params.get('lon')) {
    const linked = { name: (params.get('plats') || 'Vald plats').slice(0, 80), lat: Number(params.get('lat')), lon: Number(params.get('lon')) };
    if (validPlace(linked)) return linked;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (validPlace(saved)) return saved;
  } catch { /* inget sparat */ }
  return PAGE.place;
}

function localResults(query, pages) {
  return window.SwedenSearch.search(query, { limit: 8 }).map((place) => ({
    name: place.name,
    detail: place.parent_name ? `${place.parent_name}, ${place.county}` : (place.county || place.country_name_sv),
    page: pages.has(place.route_slug) ? place.route_slug : null,
    lat: place.lat, lon: place.lon,
  })).filter((place) => place.page || validPlace(place));
}

async function worldResults(query) {
  const params = new URLSearchParams({ name: query, count: 8, language: 'sv', format: 'json' });
  const json = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
  return (json.results || []).map((r) => ({
    name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '), page: null, lat: r.latitude, lon: r.longitude,
  }));
}

const isDuplicate = (place, others) => others.some((other) =>
  other.name === place.name && (!validPlace(other) || (Math.abs(other.lat - place.lat) < 0.3 && Math.abs(other.lon - place.lon) < 0.5)));

let searchRun = 0;
let shownResults = [];

function drawResults(results, message) {
  shownResults = results;
  $('search-results').innerHTML = results.map((place, i) => `<button class="result-btn" type="button" data-index="${i}">
      <span><span class="result-name">${escapeHtml(place.name)}</span><span class="result-sub">${escapeHtml(place.detail)}</span></span>
      <span class="result-arrow" aria-hidden="true">›</span></button>`).join('')
    + (message ? `<p class="hint">${escapeHtml(message)}</p>` : '');
}

async function runSearch(rawQuery) {
  const run = ++searchRun;
  const query = rawQuery.trim();
  if (query.length < 2) { drawResults([], 'Skriv minst två bokstäver. Du kan söka på orter i hela världen.'); return; }

  let local = [];
  try { local = localResults(query, (await loadSearchData()).pages); } catch (error) { console.error('Platslistan kunde inte läsas:', error); }
  if (run !== searchRun) return;
  drawResults(local, 'Söker i hela världen…');

  await new Promise((resolve) => setTimeout(resolve, 300));
  if (run !== searchRun) return;
  try {
    const world = await worldResults(query);
    if (run !== searchRun) return;
    const all = [...local, ...world.filter((place) => !isDuplicate(place, local))];
    drawResults(all, all.length ? '' : `Ingen plats heter ”${query}”. Prova en större ort i närheten.`);
  } catch (error) {
    console.error('Världssökningen misslyckades:', error);
    if (run === searchRun) drawResults(local, 'Sökningen utanför platslistan fungerar inte just nu. Försök igen om en stund.');
  }
}

function openSearch() {
  $('search-input').value = '';
  runSearch('');
  $('search-overlay').showModal();
  $('search-input').focus();
  loadSearchData().catch(() => {});
}
function closeSearch() { $('search-overlay').close(); }

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371;
}

function useMyPosition(event) {
  const button = event.currentTarget;
  const label = button.textContent;
  const fail = (message) => {
    button.disabled = false; button.textContent = label;
    if (!$('search-overlay').open) openSearch();
    drawResults([], message);
  };
  if (!navigator.geolocation) { fail('Din webbläsare kan inte dela position. Sök på en ort i stället.'); return; }
  button.disabled = true;
  button.textContent = 'Hämtar position…';
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const here = { lat: coords.latitude, lon: coords.longitude };
    let nearest = null;
    try {
      await loadSearchData();
      for (const place of window.SwedenSearch.getPlaces()) {
        if (!validPlace(place) || place.search_hidden) continue;
        const km = distanceKm(here, place);
        if (km < 30 && (!nearest || km < nearest.km)) nearest = { name: place.name, km };
      }
    } catch { /* namnet är bara en hjälp */ }
    button.disabled = false; button.textContent = label;
    choosePlace(nearest
      ? { name: `Nära ${nearest.name}`, phrase: `nära ${nearest.name}`, ...here }
      : { name: 'Min position', phrase: 'där du är', ...here });
  }, (error) => fail(error.code === 1
    ? 'Platsåtkomst är avstängd för uv.nu. Tillåt den i webbläsaren eller sök på en ort.'
    : 'Positionen gick inte att hämta. Sök på en ort i stället.'),
  { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

/* ---------- Installera på hemskärmen ---------- */

function initInstallBanner() {
  try { if (localStorage.getItem('uvnu-hide-install')) return; } catch { return; }
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return;
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
    $('install-copy').textContent = 'Öppna Dela-menyn i Safari och välj ”Lägg till på hemskärmen”.';
    $('install-banner').hidden = false;
    return;
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    $('install-copy').textContent = 'Få UV-index med ett tryck, som en vanlig app.';
    $('install-btn').hidden = false;
    $('install-btn').addEventListener('click', () => { event.prompt(); $('install-banner').hidden = true; }, { once: true });
    $('install-banner').hidden = false;
  }, { once: true });
}

/* ---------- Start ---------- */

$('location-btn').addEventListener('click', openSearch);
$('search-close').addEventListener('click', closeSearch);
$('search-overlay').addEventListener('click', (event) => { if (event.target === $('search-overlay')) closeSearch(); });
$('search-input').addEventListener('input', (event) => runSearch(event.target.value));
$('search-form').addEventListener('submit', (event) => { event.preventDefault(); if (shownResults[0]) choosePlace(shownResults[0]); });
$('search-results').addEventListener('click', (event) => {
  const button = event.target.closest('.result-btn');
  if (button) choosePlace(shownResults[Number(button.dataset.index)]);
});
$('gps-btn').addEventListener('click', useMyPosition);
$('gps-btn-top').addEventListener('click', useMyPosition);
$('install-close').addEventListener('click', () => {
  $('install-banner').hidden = true;
  try { localStorage.setItem('uvnu-hide-install', '1'); } catch { /* privat läge */ }
});
if (PAGE.home) window.addEventListener('popstate', (event) => showPlace(event.state?.place || initialPlace()));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - state.loadedAt > REFRESH_MS) loadForecast();
});
setInterval(() => { if (!document.hidden) loadForecast(); }, REFRESH_MS);

initInstallBanner();
state.place = initialPlace();
if (PAGE.home) history.replaceState({ place: state.place }, '');
renderPlaceNames();
loadForecast();
watchMap();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register(asset('sw.js')).catch(console.error));
}
})();
