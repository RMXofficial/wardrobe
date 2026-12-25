import { test } from 'node:test';
import assert from 'node:assert/strict';
import { familyOfHex, familyCompat } from '../src/ai/colors.js';
import { generateOutfits, shoppingAdvice, evaluatePurchase, planTrip } from '../src/ai/rules.js';

let nextId = 1;
const item = (category, name, hex, extra = {}) => ({
  id: nextId++, category, name, subcategory: '', colors: [{ name, hex }], pattern: 'solid', material: '',
  seasons: ['spring', 'summer', 'autumn', 'winter'], formality: 2, styles: [], favorite: false, in_laundry: false,
  times_worn: 0, last_worn: null, created_at: '2026-01-01 00:00:00', ...extra,
});

const wardrobe = [
  item('top', 'white', '#f6f6f4'), item('top', 'black', '#151515'), item('top', 'red', '#b3262e'),
  item('bottom', 'navy', '#1d2742'), item('bottom', 'denim', '#4a6a90'),
  item('shoes', 'white', '#fafafa'), item('outerwear', 'beige', '#d7c3a0'),
];

test('colour families', () => {
  assert.equal(familyOfHex('#151515'), 'black');
  assert.equal(familyOfHex('#f6f6f4'), 'white');
  assert.equal(familyOfHex('#1d2742'), 'navy');
  assert.equal(familyOfHex('#b3262e'), 'red');
  assert.equal(familyCompat('navy', 'red'), 1, 'neutrals go with everything');
  assert.ok(familyCompat('red', 'green') < familyCompat('red', 'orange') + 0.01);
});

test('outfits are complete, distinct and skip laundry', () => {
  const items = [...wardrobe, item('top', 'grey', '#8a8a8a', { in_laundry: true })];
  const laundryId = items.at(-1).id;
  const { outfits } = generateOutfits({ items, occasion: 'casual', count: 3 });
  assert.equal(outfits.length, 3);
  const keys = new Set();
  for (const o of outfits) {
    const cats = o.item_ids.map((id) => items.find((i) => i.id === id).category);
    assert.ok(cats.includes('top') && cats.includes('bottom'), 'has top and bottom');
    assert.ok(!o.item_ids.includes(laundryId), 'laundry item excluded');
    keys.add([...o.item_ids].sort().join());
  }
  assert.equal(keys.size, 3, 'outfits are distinct');
});

test('anchor item appears in every outfit; outerwear added when cold', () => {
  const anchor = wardrobe[2];
  const { outfits } = generateOutfits({ items: wardrobe, occasion: 'casual', count: 2, anchorId: anchor.id, weather: { temp: 5, rain_chance: 0 } });
  for (const o of outfits) {
    assert.ok(o.item_ids.includes(anchor.id));
    assert.ok(o.item_ids.includes(wardrobe[6].id), 'jacket for 5°C');
  }
});

test('shopping advice spots gaps and duplicates', () => {
  const tops = [1, 2, 3, 4].map(() => item('top', 'black', '#151515'));
  const advice = shoppingAdvice({ items: [...tops, item('bottom', 'navy', '#1d2742')] });
  assert.ok(advice.buy.some((b) => b.category === 'shoes'), 'no shoes → buy shoes');
  assert.ok(advice.avoid.some((a) => /black top/.test(a.what)), 'too many black tops');
});

test('purchase check flags duplicates', () => {
  const dup = evaluatePurchase({ candidate: { category: 'top', colors: [{ name: 'red', hex: '#b3262e' }], formality: 2 }, items: [...wardrobe, item('top', 'red', '#b02020')] });
  assert.ok(dup.similar_item_ids.length >= 2);
  assert.notEqual(dup.verdict, 'buy');
});

test('trip plan covers every day with variety', () => {
  const plan = planTrip({ items: wardrobe, days: 4, occasions: ['casual'] });
  assert.equal(plan.days.length, 4);
  assert.ok(new Set(plan.days.map((d) => d.item_ids.join())).size > 1);
  for (const d of plan.days) for (const id of d.item_ids) assert.ok(plan.item_ids.includes(id));
});

test('completeOutfit adds shoes and a coat when cold', async () => {
  const { completeOutfit } = await import('../src/ai/rules.js');
  const [top, bottom, shoes, coat] = [wardrobe[0], wardrobe[3], wardrobe[5], wardrobe[6]];
  assert.deepEqual(completeOutfit([top.id, bottom.id], wardrobe, { temp: 25 }), [top.id, bottom.id, shoes.id]);
  assert.deepEqual(completeOutfit([top.id, bottom.id], wardrobe, { temp: 8 }), [top.id, bottom.id, shoes.id, coat.id]);
});
