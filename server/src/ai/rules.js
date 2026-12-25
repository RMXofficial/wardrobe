// Rule-based stylist. Used when no AI provider is configured, and as the
// fallback whenever an AI call fails. Everything here is deterministic apart
// from the random sampling in outfit generation.

import { familyCompat, familyOfHex, itemCompat, itemFamilies, NEUTRALS } from './colors.js';

const OCCASION_FORMALITY = { casual: 2, work: 3, date: 3.5, party: 3.5, formal: 5, sport: 1, travel: 2 };
const DAY = 86_400_000;

function seasonForTemp(t) {
  if (t == null) return null;
  if (t < 8) return 'winter';
  if (t < 17) return 'autumn';
  if (t < 23) return 'spring';
  return 'summer';
}

function fitsWeather(item, weather) {
  const season = seasonForTemp(weather?.temp);
  if (!season || !item.seasons?.length) return true;
  if (item.seasons.includes(season)) return true;
  // spring/autumn are interchangeable for most clothes
  const shoulder = ['spring', 'autumn'];
  return shoulder.includes(season) && item.seasons.some((s) => shoulder.includes(s));
}

function fitsOccasion(item, target) {
  if (['bag', 'accessory'].includes(item.category)) return Math.abs(item.formality - target) <= 2;
  return Math.abs(item.formality - target) <= 1.25;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Score a set of items as an outfit: colour harmony, pattern balance, formality spread, freshness. */
export function scoreOutfit(items, target = 2) {
  let pairs = 0, total = 0;
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) { total += itemCompat(items[i], items[j]); pairs++; }
  let score = pairs ? total / pairs : 1;

  const accents = new Set(items.flatMap((it) => itemFamilies(it).slice(0, 1)).filter((f) => !NEUTRALS.has(f)));
  if (accents.size > 2) score -= 0.25 * (accents.size - 2);

  const patterned = items.filter((it) => it.pattern && it.pattern !== 'solid').length;
  if (patterned > 1) score -= 0.2 * (patterned - 1);

  const fs = items.map((it) => it.formality);
  score -= 0.08 * (Math.max(...fs) - Math.min(...fs));
  score -= 0.05 * Math.abs(fs.reduce((a, b) => a + b, 0) / fs.length - target);

  // gently favour clothes that haven't been worn lately
  const now = Date.now();
  for (const it of items) {
    const days = it.last_worn ? (now - Date.parse(it.last_worn)) / DAY : 60;
    score += Math.min(days, 60) / 60 * 0.04;
    if (it.favorite) score += 0.02;
  }
  return score;
}

function describe(items, weather, occasion) {
  const fams = items.map((it) => itemFamilies(it)[0]);
  const neutral = fams.filter((f) => NEUTRALS.has(f)).length;
  const accent = fams.find((f) => !NEUTRALS.has(f));
  const parts = [];
  if (accent && neutral) parts.push(`${neutral > 1 ? 'Neutral pieces' : 'A neutral base'} let the ${accent} stand out`);
  else if (!accent) parts.push('An all-neutral palette that always looks put together');
  else parts.push(`A confident colour combination built around ${accent}`);
  if (weather?.temp != null) parts.push(`suits ${Math.round(weather.temp)}°C`);
  parts.push(`works for ${occasion}`);
  return parts.join(', ') + '.';
}

const TIPS = [
  'Roll the sleeves once for a relaxed look.',
  'Match your belt to your shoes.',
  'Half-tuck the top to define the waist.',
  'Keep jewellery minimal and let the colours do the work.',
  'Cuff the hem slightly to show off the shoes.',
  'Layer with a scarf in one of the outfit colours if it gets chilly.',
];

const NAMES = {
  casual: ['Easy Weekend', 'Off-Duty Classic', 'Coffee Run', 'Laid-Back Layers'],
  work: ['Office Sharp', 'Meeting Ready', 'Smart Desk Look', 'Monday Mode'],
  date: ['Dinner Date', 'Evening Charm', 'Night Out Smart'],
  party: ['Party Ready', 'Night Out', 'Statement Evening'],
  formal: ['Black Tie Lite', 'Formal Finish', 'Ceremony Ready'],
  sport: ['Active Mode', 'Gym Session', 'Move Comfortably'],
  travel: ['Comfy Traveller', 'Airport Easy', 'On The Go'],
};

function buildOne(pool, { occasion, weather, anchor, used }) {
  const tops = pool.filter((i) => i.category === 'top');
  const bottoms = pool.filter((i) => i.category === 'bottom');
  const dresses = pool.filter((i) => i.category === 'dress');
  const shoes = pool.filter((i) => i.category === 'shoes');
  const outer = pool.filter((i) => i.category === 'outerwear');
  const extras = pool.filter((i) => ['bag', 'accessory'].includes(i.category));

  const base = [];
  const useDress = anchor?.category === 'dress' || (dresses.length && (!tops.length || !bottoms.length || Math.random() < 0.25));
  if (anchor && ['top', 'bottom', 'dress'].includes(anchor.category)) base.push(anchor);
  if (useDress && !base.some((i) => i.category !== 'dress')) {
    if (!base.length) { if (!dresses.length) return null; base.push(pick(dresses)); }
  } else {
    if (!base.some((i) => i.category === 'top')) { if (!tops.length) return null; base.push(pick(tops)); }
    if (!base.some((i) => i.category === 'bottom')) { if (!bottoms.length) return null; base.push(pick(bottoms)); }
  }
  const outfit = [...base];
  if (anchor && !outfit.includes(anchor)) outfit.push(anchor);
  if (shoes.length && !outfit.some((i) => i.category === 'shoes')) outfit.push(pick(shoes));
  const cold = weather?.temp != null ? weather.temp < 16 || (weather.rain_chance ?? 0) > 60 : false;
  if (outer.length && cold && !outfit.some((i) => i.category === 'outerwear')) outfit.push(pick(outer));
  if (extras.length && Math.random() < 0.5) outfit.push(pick(extras));

  const target = OCCASION_FORMALITY[occasion] ?? 2;
  let score = scoreOutfit(outfit, target);
  for (const it of outfit) if (used.has(it.id) && it !== anchor) score -= 0.12 * used.get(it.id);
  return { items: outfit, score };
}

/**
 * Make an AI-suggested outfit wearable: add shoes if missing, and a coat when it's cold or rainy.
 * Small models often return just "top + bottom".
 */
export function completeOutfit(itemIds, items, weather) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const chosen = itemIds.map((id) => byId.get(id)).filter(Boolean);
  const has = (c) => chosen.some((i) => i.category === c);
  const free = items.filter((i) => !i.in_laundry && !itemIds.includes(i.id));
  const bestMatch = (category) => free.filter((i) => i.category === category)
    .map((i) => ({ i, score: scoreOutfit([...chosen, i]) })).sort((a, b) => b.score - a.score)[0]?.i;
  const cold = weather?.temp != null && (weather.temp < 16 || (weather.rain_chance ?? 0) > 60);
  const add = [];
  if (!has('shoes')) { const s = bestMatch('shoes'); if (s) add.push(s.id); }
  if (cold && !has('outerwear')) { const o = bestMatch('outerwear'); if (o) add.push(o.id); }
  return [...itemIds, ...add];
}

export function generateOutfits({ items, occasion = 'casual', weather = null, count = 3, anchorId = null, used = new Map(), seen = new Set() }) {
  const target = OCCASION_FORMALITY[occasion] ?? 2;
  const available = items.filter((i) => !i.in_laundry);
  let pool = available.filter((i) => fitsOccasion(i, target) && fitsWeather(i, weather));
  // if filters are too strict for a small wardrobe, relax them
  if (!pool.some((i) => i.category === 'top' || i.category === 'dress')) pool = available;
  const anchor = anchorId ? available.find((i) => i.id === anchorId) ?? null : null;
  if (anchor && !pool.includes(anchor)) pool.push(anchor);

  const results = [];
  for (let n = 0; n < count; n++) {
    let best = null;
    for (let attempt = 0; attempt < 250; attempt++) {
      const cand = buildOne(pool, { occasion, weather, anchor, used });
      if (!cand) break;
      const key = cand.items.map((i) => i.id).sort((a, b) => a - b).join(',');
      if (seen.has(key)) continue;
      if (!best || cand.score > best.score) best = { ...cand, key };
    }
    if (!best) break;
    seen.add(best.key);
    for (const it of best.items) used.set(it.id, (used.get(it.id) ?? 0) + 1);
    results.push({
      name: pick(NAMES[occasion] ?? NAMES.casual),
      item_ids: best.items.map((i) => i.id),
      reasoning: describe(best.items, weather, occasion),
      tip: pick(TIPS),
    });
  }
  return { outfits: results };
}

function countBy(items, fn) {
  const m = {};
  for (const it of items) { const k = fn(it); m[k] = (m[k] ?? 0) + 1; }
  return m;
}

/** How many reasonable pairings an item has with the rest of the wardrobe. */
function pairingCount(item, items) {
  const partner = {
    top: ['bottom'], bottom: ['top'], dress: ['shoes', 'outerwear'], outerwear: ['top', 'dress'],
    shoes: ['bottom', 'dress'], bag: ['top', 'dress'], accessory: ['top', 'dress'],
  }[item.category] ?? [];
  return items.filter((o) => o.id !== item.id && partner.includes(o.category)
    && itemCompat(item, o) >= 0.6 && Math.abs(o.formality - item.formality) <= 1.5).length;
}

export function shoppingAdvice({ items }) {
  const now = Date.now();
  const cat = countBy(items, (i) => i.category);
  const buy = [];
  const avoid = [];
  const declutter = [];
  const ids = (list) => list.slice(0, 4).map((i) => i.id);
  const neutralBottoms = items.filter((i) => i.category === 'bottom' && NEUTRALS.has(itemFamilies(i)[0]));
  const tops = items.filter((i) => i.category === 'top');
  const bottoms = items.filter((i) => i.category === 'bottom');

  if (!cat.shoes) buy.push({ name: 'White leather sneakers', category: 'shoes', priority: 'high', reason: 'You have no shoes logged — clean white sneakers go with almost everything casual.', pairs_with_ids: ids(bottoms) });
  if (!cat.outerwear) buy.push({ name: 'Versatile jacket (denim or trench)', category: 'outerwear', priority: 'high', reason: 'Nothing to layer for cooler days.', pairs_with_ids: ids(tops) });
  if ((cat.top ?? 0) > 2.5 * Math.max(1, cat.bottom ?? 0)) buy.push({ name: 'Neutral trousers or dark jeans', category: 'bottom', priority: 'high', reason: `You have ${cat.top} tops but only ${cat.bottom ?? 0} bottoms — one more neutral bottom multiplies your outfits.`, pairs_with_ids: ids(tops) });
  else if (neutralBottoms.length < 2 && bottoms.length) buy.push({ name: 'Black or navy straight trousers', category: 'bottom', priority: 'medium', reason: 'Neutral bottoms make colourful tops easy to wear.', pairs_with_ids: ids(tops) });
  if ((cat.bottom ?? 0) > (cat.top ?? 0) && bottoms.length) buy.push({ name: 'Plain white or grey tee', category: 'top', priority: 'medium', reason: 'More bottoms than tops — basic tees are the cheapest way to add outfits.', pairs_with_ids: ids(bottoms) });
  if (items.filter((i) => i.formality >= 4).length < 2) buy.push({ name: 'Unstructured blazer', category: 'outerwear', priority: 'medium', reason: 'Few dressy pieces — a blazer instantly makes jeans and tees smart-casual.', pairs_with_ids: ids(tops) });
  if (items.filter((i) => i.seasons?.includes('winter')).length < 3) buy.push({ name: 'Warm knit sweater', category: 'top', priority: 'low', reason: 'Winter is thinly covered.', pairs_with_ids: ids(bottoms) });

  // orphans: pieces that don't go with anything you own
  for (const it of items) {
    if (['bag', 'accessory'].includes(it.category)) continue;
    if (pairingCount(it, items) === 0 && buy.length < 8)
      buy.push({ name: `Something to wear with your ${it.name || it.subcategory}`, category: it.category === 'top' ? 'bottom' : 'top', priority: 'low', reason: `"${it.name}" has no matching partner in your wardrobe right now.`, pairs_with_ids: [it.id] });
  }

  const byCatColor = countBy(items, (i) => `${i.category}|${itemFamilies(i)[0]}`);
  for (const [key, n] of Object.entries(byCatColor)) {
    if (n < 3) continue;
    const [c, f] = key.split('|');
    avoid.push({ what: `Another ${f} ${c}`, reason: `You already own ${n}. They will compete for the same outfits.` });
  }
  const patterned = items.filter((i) => i.pattern !== 'solid').length;
  if (patterned > items.length * 0.4) avoid.push({ what: 'More bold patterns', reason: 'Over 40% of your pieces are patterned — solids will make them easier to combine.' });
  if (!avoid.length) avoid.push({ what: 'Trend-only pieces', reason: 'Your wardrobe is balanced; buy pieces that pair with at least 3 things you already own.' });

  for (const it of items) {
    const age = (now - Date.parse(it.created_at + 'Z')) / DAY;
    const idle = it.last_worn ? (now - Date.parse(it.last_worn)) / DAY : age;
    if (idle > 180 && age > 60) declutter.push({ item_id: it.id, reason: it.last_worn ? `Not worn for ${Math.round(idle)} days.` : `Never worn since you added it ${Math.round(age)} days ago.` });
  }

  const summary = `You have ${items.length} pieces: ${Object.entries(cat).map(([k, v]) => `${v} ${k}`).join(', ')}. `
    + (buy.length ? `The biggest gap: ${buy[0].name.toLowerCase()}.` : 'Your basics are covered nicely.');
  return { summary, buy: buy.slice(0, 8), avoid, declutter };
}

export function evaluatePurchase({ candidate, items }) {
  const fam = itemFamilies(candidate)[0];
  const similar = items.filter((i) => i.category === candidate.category && itemFamilies(i)[0] === fam);
  const pairs = items.filter((o) => {
    const partner = {
      top: ['bottom', 'outerwear'], bottom: ['top', 'shoes'], dress: ['shoes', 'outerwear', 'bag'],
      outerwear: ['top', 'bottom', 'dress'], shoes: ['bottom', 'dress'], bag: ['top', 'dress'], accessory: ['top', 'dress'],
    }[candidate.category] ?? [];
    return partner.includes(o.category) && familyCompat(fam, itemFamilies(o)[0]) >= 0.6
      && Math.abs((o.formality ?? 2) - (candidate.formality ?? 2)) <= 1.5;
  });
  const sameCat = items.filter((i) => i.category === candidate.category).length;
  const avgCat = items.length / 7;
  let score = 35 + Math.min(pairs.length, 8) * 7 - similar.length * 18 + (sameCat < avgCat ? 10 : 0);
  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = score >= 65 ? 'buy' : score >= 40 ? 'maybe' : 'skip';
  const headline = { buy: 'Good buy — it fits right in', maybe: 'Could work, but think it over', skip: 'Skip it — it adds little' }[verdict];
  const reason = [
    pairs.length ? `Pairs with ${pairs.length} piece${pairs.length > 1 ? 's' : ''} you own.` : 'Nothing you own pairs well with it yet.',
    similar.length ? `You already have ${similar.length} similar ${fam} ${candidate.category}${similar.length > 1 ? 's' : ''}.` : 'Nothing similar in your wardrobe.',
  ].join(' ');
  return {
    item: candidate,
    verdict, score, headline, reason,
    similar_item_ids: similar.map((i) => i.id),
    pairs_with_ids: pairs.slice(0, 8).map((i) => i.id),
    outfit_ideas: pairs.slice(0, 3).map((p) => `With your ${p.name || p.subcategory}`),
  };
}

export function analyzeItem({ dominantHex, category = 'top' }) {
  const fam = familyOfHex(dominantHex);
  const noun = { top: 'top', bottom: 'bottoms', dress: 'dress', outerwear: 'jacket', shoes: 'shoes', bag: 'bag', accessory: 'accessory' }[category] ?? 'item';
  return {
    name: `${fam[0].toUpperCase()}${fam.slice(1)} ${noun}`,
    category, subcategory: '', colors: [{ name: fam, hex: dominantHex }], pattern: 'solid',
    material: '', seasons: ['spring', 'summer', 'autumn', 'winter'], formality: 2, styles: [],
  };
}

export function planTrip({ items, days = 3, occasions = ['casual'], weather = null }) {
  // one generation call per occasion so the diversity penalty spreads outfits across the trip
  const perOccasion = {};
  for (let d = 0; d < days; d++) { const o = occasions[d % occasions.length]; perOccasion[o] = (perOccasion[o] ?? 0) + 1; }
  const used = new Map(), seen = new Set();
  const pools = Object.fromEntries(Object.entries(perOccasion).map(([o, n]) => [o, generateOutfits({ items, occasion: o, weather, count: n, used, seen }).outfits]));
  const plan = [];
  const packed = new Set();
  for (let d = 0; d < days; d++) {
    const occasion = occasions[d % occasions.length];
    const pool = pools[occasion];
    const outfit = pool.shift() ?? plan[d % Math.max(1, plan.length)];
    if (!outfit) break;
    outfit.item_ids.forEach((id) => packed.add(id));
    plan.push({ label: `Day ${d + 1} - ${occasion}`, item_ids: outfit.item_ids });
  }
  const extras = [];
  if (weather?.rain_chance > 40) extras.push('Umbrella or rain jacket');
  if (weather?.tmax > 24) extras.push('Sunglasses', 'Swimwear');
  if (weather?.tmin != null && weather.tmin < 5) extras.push('Gloves and a beanie');
  return {
    summary: `${packed.size} pieces cover ${days} day${days > 1 ? 's' : ''}${weather?.temp != null ? ` at around ${Math.round(weather.temp)}°C` : ''}.`,
    item_ids: [...packed], days: plan, extras,
    tips: ['Wear your bulkiest shoes and jacket while travelling.', 'Roll clothes instead of folding to save space.'],
  };
}
