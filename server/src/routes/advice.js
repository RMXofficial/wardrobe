import { Router } from 'express';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { db, itemsWithWear, getSetting, setSetting, localDate } from '../db.js';
import { upload } from './items.js';
import { saveUpload } from '../images.js';
import { shoppingAdvice, evaluatePurchase, planTrip } from '../ai/stylist.js';
import { geocode, getWeather, searchCities, summarise } from '../weather.js';
import { CATEGORIES, OCCASIONS } from '../ai/schemas.js';

export const advice = Router();

advice.get('/shopping', (req, res) => res.json(getSetting(req.user.id, 'last_shopping', null)));

advice.post('/shopping', async (req, res) => {
  const items = itemsWithWear(req.user.id);
  if (!items.length) return res.status(400).json({ error: 'Add some clothes first.' });
  const result = { ...(await shoppingAdvice({ items, profile: getSetting(req.user.id, 'profile', {}) })), at: new Date().toISOString() };
  setSetting(req.user.id, 'last_shopping', result);
  res.json(result);
});

/** "Should I buy this?" — photo of a shop item, judged against the wardrobe. */
advice.post('/purchase', upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Photo required' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wardrobe-'));
  try {
    const { imagePath, dominantHex } = await saveUpload(req.file.buffer, { dir: tmp });
    const candidate = {
      name: req.body.name || 'New item',
      category: CATEGORIES.includes(req.body.category) ? req.body.category : 'top',
      subcategory: '', colors: [{ name: '', hex: dominantHex }], pattern: 'solid', material: '',
      seasons: [], formality: Number(req.body.formality) || 2, styles: [],
    };
    res.json(await evaluatePurchase({ imagePath, candidate, items: itemsWithWear(req.user.id), profile: getSetting(req.user.id, 'profile', {}) }));
  } finally {
    fs.rm(tmp, { recursive: true, force: true }, () => {});
  }
});

advice.post('/trip', async (req, res) => {
  const days = Math.min(14, Math.max(1, Number(req.body.days) || 3));
  const occasions = (req.body.occasions ?? ['casual']).filter((o) => OCCASIONS.includes(o));
  let weather = null, destination = req.body.destination?.trim() || null;
  if (destination) {
    const place = await geocode(destination).catch(() => null);
    if (place) {
      destination = place.label;
      const w = await getWeather(place.lat, place.lon).catch(() => null);
      if (w) weather = summarise(w, days);
    }
  }
  const items = itemsWithWear(req.user.id);
  if (items.length < 2) return res.status(400).json({ error: 'Add some clothes first.' });
  const plan = await planTrip({ items, days, occasions: occasions.length ? occasions : ['casual'], weather, destination, profile: getSetting(req.user.id, 'profile', {}) });
  res.json({ ...plan, weather, destination });
});

// --- wishlist ---
export const wishlist = Router();

wishlist.get('/', (req, res) => res.json(db.prepare("SELECT * FROM wishlist WHERE user_id = ? ORDER BY status = 'want' DESC, created_at DESC, id DESC").all(req.user.id)));

wishlist.post('/', (req, res) => {
  const { name, category = '', reason = '', priority = 'medium', price = null, source = 'manual' } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const { lastInsertRowid } = db.prepare('INSERT INTO wishlist (user_id, name, category, reason, priority, price, source) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.user.id, String(name).slice(0, 200), category, reason, priority, price, source);
  res.status(201).json(db.prepare('SELECT * FROM wishlist WHERE id = ?').get(lastInsertRowid));
});

wishlist.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  for (const f of ['status', 'priority', 'name', 'price'])
    if (f in req.body) db.prepare(`UPDATE wishlist SET ${f} = ? WHERE id = ? AND user_id = ?`).run(req.body[f], id, req.user.id);
  res.json(db.prepare('SELECT * FROM wishlist WHERE id = ? AND user_id = ?').get(id, req.user.id));
});

wishlist.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM wishlist WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.status(204).end();
});

// --- stats ---
export const stats = Router();

stats.get('/', (req, res) => {
  const items = itemsWithWear(req.user.id);
  const byCategory = {};
  const colors = {};
  for (const it of items) {
    byCategory[it.category] = (byCategory[it.category] ?? 0) + 1;
    const c = it.colors[0];
    if (c) colors[c.hex] = { hex: c.hex, name: c.name, count: (colors[c.hex]?.count ?? 0) + 1 };
  }
  const priced = items.filter((i) => i.price != null);
  const totalValue = priced.reduce((s, i) => s + i.price, 0);
  const costPerWear = priced
    .map((i) => ({ id: i.id, name: i.name, thumb: i.thumb, price: i.price, times_worn: i.times_worn, cpw: i.price / Math.max(1, i.times_worn) }))
    .sort((a, b) => b.cpw - a.cpw);
  const logs = db.prepare('SELECT date FROM wear_log WHERE user_id = ? ORDER BY date DESC').all(req.user.id).map((r) => r.date);
  const loggedDays = new Set(logs);
  let streak = 0;
  for (let d = new Date(); loggedDays.has(localDate(d)); d.setDate(d.getDate() - 1)) streak++;
  const worn = items.filter((i) => i.times_worn > 0).length;
  res.json({
    total: items.length,
    byCategory,
    colors: Object.values(colors).sort((a, b) => b.count - a.count).slice(0, 12),
    totalValue,
    costPerWear,
    mostWorn: [...items].sort((a, b) => b.times_worn - a.times_worn).filter((i) => i.times_worn).slice(0, 5),
    neverWorn: items.filter((i) => !i.times_worn),
    utilisation: items.length ? Math.round((worn / items.length) * 100) : 0,
    streak,
    outfits: db.prepare('SELECT COUNT(*) AS n FROM outfits WHERE user_id = ?').get(req.user.id).n,
    inLaundry: items.filter((i) => i.in_laundry).length,
  });
});

// --- profile & weather ---
export const profile = Router();
profile.get('/', (req, res) => res.json(getSetting(req.user.id, 'profile', {})));
profile.put('/', (req, res) => {
  const allowed = ['gender', 'style', 'budget', 'notes', 'lat', 'lon', 'city', 'autoLaundry', 'currency'];
  const p = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  setSetting(req.user.id, 'profile', p);
  res.json(p);
});

export const weather = Router();
weather.get('/', async (req, res) => {
  const p = getSetting(req.user.id, 'profile', {});
  const lat = req.query.lat ?? p.lat, lon = req.query.lon ?? p.lon;
  if (lat == null || lon == null) return res.json(null);
  try { res.json(await getWeather(lat, lon)); } catch { res.json(null); }
});
weather.get('/cities', async (req, res) => res.json(await searchCities(String(req.query.q ?? '')).catch(() => [])));
weather.get('/geocode', async (req, res) => res.json(await geocode(String(req.query.q ?? '')).catch(() => null)));
