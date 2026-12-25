import { Router } from 'express';
import { db, hydrate, itemsWithWear, getSetting, localDate } from '../db.js';
import { generateOutfits } from '../ai/stylist.js';
import { getWeather } from '../weather.js';
import { OCCASIONS } from '../ai/schemas.js';

export const outfits = Router();

/** Keep only item ids that belong to this user (never trust ids from the client). */
function ownedIds(userId, ids) {
  const mine = new Set(db.prepare('SELECT id FROM items WHERE user_id = ?').all(userId).map((r) => r.id));
  return [...new Set(ids.map(Number))].filter((id) => mine.has(id));
}


function listOutfits(userId) {
  return db.prepare('SELECT * FROM outfits WHERE user_id = ? ORDER BY favorite DESC, created_at DESC, id DESC').all(userId).map(hydrate);
}

outfits.get('/', (req, res) => res.json(listOutfits(req.user.id)));

outfits.post('/generate', async (req, res) => {
  const { occasion = 'casual', count = 3, anchorId = null } = req.body;
  const profile = getSetting(req.user.id, 'profile', {});
  const lat = req.body.lat ?? profile.lat, lon = req.body.lon ?? profile.lon;
  let weather = null;
  if (lat != null && lon != null) weather = await getWeather(lat, lon).catch(() => null);
  const items = itemsWithWear(req.user.id);
  if (items.length < 2) return res.status(400).json({ error: 'Add at least a top and a bottom (or a dress) first.' });
  const result = await generateOutfits({
    items, occasion: OCCASIONS.includes(occasion) ? occasion : 'casual',
    count: Math.min(6, Math.max(1, Number(count))), anchorId: anchorId ? Number(anchorId) : null, weather, profile,
  });
  res.json({ ...result, weather });
});

outfits.post('/', (req, res) => {
  const { name = '', item_ids, occasion = '', reasoning = '', tip = '', source = 'manual' } = req.body;
  if (!Array.isArray(item_ids) || !item_ids.length) return res.status(400).json({ error: 'item_ids required' });
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO outfits (user_id, name, item_ids, occasion, reasoning, tip, source) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, name, JSON.stringify(ownedIds(req.user.id, item_ids)), occasion, reasoning, tip, source);
  res.status(201).json(hydrate(db.prepare('SELECT * FROM outfits WHERE id = ?').get(lastInsertRowid)));
});

outfits.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user.id;
  if ('favorite' in req.body) db.prepare('UPDATE outfits SET favorite = ? WHERE id = ? AND user_id = ?').run(req.body.favorite ? 1 : 0, id, uid);
  if ('name' in req.body) db.prepare('UPDATE outfits SET name = ? WHERE id = ? AND user_id = ?').run(String(req.body.name), id, uid);
  const row = db.prepare('SELECT * FROM outfits WHERE id = ? AND user_id = ?').get(id, uid);
  row ? res.json(hydrate(row)) : res.status(404).json({ error: 'Not found' });
});

outfits.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM outfits WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.status(204).end();
});

// --- wear log ---
export const wear = Router();

wear.get('/', (req, res) => {
  const from = req.query.from ?? '0000', to = req.query.to ?? '9999';
  res.json(db.prepare('SELECT * FROM wear_log WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC').all(req.user.id, from, to).map(hydrate));
});

wear.post('/', (req, res) => {
  const { item_ids, outfit_id = null, date = localDate(), note = '' } = req.body;
  if (!Array.isArray(item_ids) || !item_ids.length) return res.status(400).json({ error: 'item_ids required' });
  const ids = ownedIds(req.user.id, item_ids);
  if (!ids.length) return res.status(400).json({ error: 'Unknown items' });
  const { lastInsertRowid } = db.prepare('INSERT INTO wear_log (user_id, date, outfit_id, item_ids, note) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, date, outfit_id, JSON.stringify(ids), note);
  if (getSetting(req.user.id, 'profile', {}).autoLaundry)
    db.prepare(`UPDATE items SET in_laundry = 1 WHERE id IN (${ids.map(() => '?').join(',')}) AND category IN ('top','bottom','dress')`).run(...ids);
  res.status(201).json(hydrate(db.prepare('SELECT * FROM wear_log WHERE id = ?').get(lastInsertRowid)));
});

wear.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM wear_log WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.status(204).end();
});
