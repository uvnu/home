# uv.nu

UV-index för Sverige och resten av världen. Statisk sida på GitHub Pages, utan byggsteg vid publicering.

- `app.js` hämtar prognosen från [Open-Meteo](https://open-meteo.com/) i besökarens webbläsare och ritar sidan.
- `sweden-search.js` söker i platslistorna (`*-places.json`, `*-seed.json`). Övriga världen söks via Open-Meteos ortsök.
- `city-pages.json` styr vilka platser som har en egen sida.

## Lägga till en plats

Lägg till platsen i `city-pages.json` och kör `node tools/build.mjs`. Skriptet skriver `index.html`, alla platssidor, `om/`, `404.html` och `sitemap.xml`. Ändra sidornas text och struktur i `tools/build.mjs`, inte i de byggda filerna.

## Data och villkor

Open-Meteo är gratis för icke-kommersiellt bruk, med högst 10 000 anrop per dygn. Gränsen räknas per IP-adress och applikation. Annonser eller prenumerationer räknas som kommersiellt och kräver ett betalt abonnemang. Licensen CC BY 4.0 kräver länken till Open-Meteo bredvid prognosen.

Sveriges kontur kommer från Natural Earth (fri att använda).
