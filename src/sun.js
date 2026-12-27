// Sun and clear-sky UV for a place. Only used when the pages are built.
const RAD = Math.PI / 180;

const declination = (day) => {
  const g = 2 * Math.PI * (day - 1) / 365;
  return 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
};

/* Degrees above the horizon in the middle of the day. */
export const noonHeight = (lat, day) => 90 - Math.abs(lat - declination(day) / RAD);

/* Hours from sunrise to sunset, with the usual allowance for refraction and the size of the sun. */
export function dayLength(lat, day) {
  const d = declination(day), l = lat * RAD;
  const c = (Math.sin(-0.833 * RAD) - Math.sin(l) * Math.sin(d)) / (Math.cos(l) * Math.cos(d));
  return c <= -1 ? 24 : c >= 1 ? 0 : 2 * Math.acos(c) / RAD / 15;
}

/* Typical ozone layer in Dobson units by latitude and month, rounded. */
const OZONE = [
  [-60, [300, 290, 285, 285, 295, 305, 310, 305, 290, 300, 325, 315]],
  [-45, [300, 290, 285, 285, 295, 310, 325, 335, 345, 345, 330, 315]],
  [-30, [275, 270, 268, 268, 272, 280, 290, 298, 305, 303, 295, 285]],
  [0, [250, 253, 257, 260, 260, 260, 262, 265, 266, 264, 259, 252]],
  [30, [275, 285, 295, 305, 305, 300, 293, 288, 283, 275, 268, 268]],
  [45, [330, 350, 355, 355, 345, 330, 315, 305, 295, 285, 285, 305]],
  [60, [340, 370, 385, 385, 365, 345, 325, 310, 295, 285, 290, 310]],
  [75, [330, 380, 420, 420, 380, 345, 315, 295, 285, 285, 290, 305]],
];
function ozone(lat, day) {
  const at = Math.min(OZONE.length - 1, Math.max(1, OZONE.findIndex(([l]) => l >= lat)));
  const [[l0, a], [l1, b]] = [OZONE[at - 1], OZONE[at]];
  const share = Math.min(1, Math.max(0, (lat - l0) / (l1 - l0)));
  const month = ((day - 15) / 365 * 12 + 12) % 12, m = Math.floor(month), rest = month - m;
  const of = (row) => row[m] * (1 - rest) + row[(m + 1) % 12] * rest;
  return of(a) * (1 - share) + of(b) * share;
}

/* Madronich's formula for the UV index under a clear sky (Photochemistry and Photobiology, 2007). The factor .88 stands for ordinary haze and brings it in line with the monthly city values of the German radiation protection office, BfS. */
export function clearSkyUv(lat, day) {
  const height = Math.sin(noonHeight(lat, day) * RAD);
  return height <= 0 ? 0 : .88 * 12.5 * height ** 2.42 * (ozone(lat, day) / 300) ** -1.23;
}

export const MID_MONTH = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
