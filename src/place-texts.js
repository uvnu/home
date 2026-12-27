/* The words on the place pages. "on" is true for islands and mountains: på Gotland, on Gotland. */
const sv = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const en = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const PLACE_TEXT = {
  sv: {
    months: sv,
    title: (name) => `UV-index ${name} idag – uv.nu`,
    description: (name, season, max) => `UV-index ${name} just nu, timme för timme och sju dagar framåt. En klar dag når UV-index 3 ${season}, som högst omkring ${max}.`,
    heading: (name, on) => `UV-index ${on ? 'på' : 'i'} ${name} månad för månad`,
    more: 'Läs mer',
    about: (season, months, max) => `En klar dag når UV-index 3 ${season}. Då behöver du skydda dig mitt på dagen. Solen är starkast i ${months}, med UV-index omkring ${max}.`,
    note: 'Beräknat för klar himmel mitt i månaden.',
    allYear: 'hela året', season: (first, last) => `från ${first} till ${last}`, part: (third, month) => `${['början', 'mitten', 'slutet'][third]} av ${month}`, and: 'och',
    municipality: 'Kommun', county: 'Län', country: 'Land', population: 'Invånare 2025', longest: 'Längsta dagen', shortest: 'Kortaste dagen', height: 'Solens höjd mitt på dagen',
    hours: (h, m) => `${h} tim ${m} min`, neverSets: 'Solen går inte ner', neverRises: 'Solen går inte upp',
    near: (name) => `Nära ${name}`, others: 'Fler platser',
    listTitle: 'UV-index på alla orter', listDescription: 'Alla orter med UV-index på uv.nu, län för län och utomlands.', abroad: 'Utomlands',
  },
  en: {
    months: en,
    title: (name) => `UV index ${name} today – uv.nu`,
    description: (name, season, max) => `UV index ${name} right now, hour by hour and for the next seven days. On a clear day the UV index reaches 3 ${season}, and about ${max} at most.`,
    heading: (name, on) => `UV index ${on ? 'on' : 'in'} ${name} month by month`,
    more: 'Read more',
    about: (season, months, max) => `On a clear day the UV index reaches 3 ${season}. You then need protection around midday. The sun is strongest in ${months}, with a UV index of about ${max}.`,
    note: 'Calculated for a clear sky in the middle of the month.',
    allYear: 'all year', season: (first, last) => `from ${first} to ${last}`, part: (third, month) => `${['early', 'mid', 'late'][third]} ${month}`.replace('mid ', 'mid-'), and: 'and',
    municipality: 'Municipality', county: 'County', country: 'Country', population: 'Population 2025', longest: 'Longest day', shortest: 'Shortest day', height: 'Height of the midday sun',
    hours: (h, m) => `${h} h ${m} min`, neverSets: 'The sun doesn’t set', neverRises: 'The sun doesn’t rise',
    others: 'More places in Sweden',
    listTitle: 'UV index by place in Sweden', listDescription: 'Cities and popular places in Sweden with their UV index on uv.nu.',
  },
};
