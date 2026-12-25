import { test } from 'node:test';
import assert from 'node:assert/strict';

// Point the CLI provider at a missing binary: every AI call must fall back to rules with a warning.
process.env.AI_PROVIDER = 'claude-cli';
process.env.PATH = '/nonexistent';
const { generateOutfits, providerInfo } = await import('../src/ai/stylist.js');

test('falls back to rules when the AI provider fails', async () => {
  assert.equal(providerInfo().provider, 'claude-cli');
  const mk = (id, category, hex) => ({ id, category, name: category, colors: [{ name: '', hex }], pattern: 'solid', seasons: [], formality: 2, styles: [], in_laundry: false, times_worn: 0 });
  const items = [mk(1, 'top', '#ffffff'), mk(2, 'bottom', '#1d2742'), mk(3, 'shoes', '#151515')];
  const r = await generateOutfits({ items, occasion: 'casual', count: 1 });
  assert.equal(r.source, 'rules');
  assert.match(r.warning, /AI unavailable/);
  assert.equal(r.outfits.length, 1);
});
