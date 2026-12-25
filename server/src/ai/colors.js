// Colour helpers shared by the rules engine and image processing.

export const NEUTRALS = new Set(['black', 'white', 'grey', 'beige', 'navy', 'brown', 'denim']);

export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** Map a hex colour to a coarse family name used for matching. */
export function familyOfHex(hex) {
  const hsl = hexToHsl(hex);
  if (!hsl) return 'grey';
  const { h, s, l } = hsl;
  if (l < 0.12) return 'black';
  if (l > 0.85 && s < 0.6) return 'white';
  if (s < 0.12) return l < 0.25 ? 'black' : l > 0.85 ? 'white' : 'grey';
  if (h >= 20 && h < 50 && s < 0.5 && l > 0.6) return 'beige';
  if (h >= 10 && h < 45 && l < 0.45) return 'brown';
  if (h >= 200 && h < 250 && l < 0.3) return 'navy';
  if (h >= 195 && h < 230 && s < 0.45 && l >= 0.3 && l < 0.65) return 'denim';
  if (h < 12 || h >= 340) return l > 0.7 ? 'pink' : 'red';
  if (h < 40) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 160) return 'green';
  if (h < 195) return 'teal';
  if (h < 255) return 'blue';
  if (h < 290) return 'purple';
  return 'pink';
}

const FAMILY_HUE = { red: 0, orange: 25, yellow: 55, green: 120, teal: 180, blue: 220, purple: 275, pink: 320 };

/** Normalise a colour {name, hex} to a family, trusting the name when it is a known family. */
export function familyOf(color) {
  const name = (color?.name ?? '').toLowerCase();
  for (const fam of [...NEUTRALS, ...Object.keys(FAMILY_HUE)]) if (name.includes(fam)) return fam;
  if (/cream|ivory|camel|khaki|tan|sand|nude/.test(name)) return 'beige';
  if (/charcoal|silver|gray/.test(name)) return 'grey';
  if (/burgundy|maroon|wine/.test(name)) return 'red';
  if (/olive|mint|sage|khaki/.test(name)) return 'green';
  if (/jean/.test(name)) return 'denim';
  return familyOfHex(color?.hex);
}

/** 0..1 — how well two colour families sit together. */
export function familyCompat(a, b) {
  if (NEUTRALS.has(a) || NEUTRALS.has(b)) return 1;
  if (a === b) return 0.8;
  const d = Math.abs(FAMILY_HUE[a] - FAMILY_HUE[b]);
  const diff = Math.min(d, 360 - d);
  if (diff <= 60) return 0.7;        // analogous
  if (diff >= 140) return 0.6;       // complementary
  return 0.3;                        // clashes more often than not
}

export function itemFamilies(item) {
  const fams = (item.colors ?? []).map(familyOf);
  if (/jean|denim/i.test(`${item.subcategory} ${item.material} ${item.name}`)) fams.push('denim');
  return fams.length ? [...new Set(fams)] : ['grey'];
}

/** Compatibility between two items' main colours. */
export function itemCompat(a, b) {
  const fa = itemFamilies(a)[0], fb = itemFamilies(b)[0];
  return familyCompat(fa, fb);
}
