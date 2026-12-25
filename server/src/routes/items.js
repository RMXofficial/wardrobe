import { Router } from 'express';
import multer from 'multer';
import { db, hydrate, itemsWithWear } from '../db.js';
import { saveUpload, removeUpload } from '../images.js';
import { analyzeItem, providerInfo } from '../ai/stylist.js';
import { config } from '../config.js';
import path from 'node:path';
import { CATEGORIES } from '../ai/schemas.js';
import * as rules from '../ai/rules.js';

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 50 } });
export const items = Router();

const EDITABLE = ['name', 'category', 'subcategory', 'colors', 'pattern', 'material', 'seasons', 'formality',
  'styles', 'brand', 'price', 'notes', 'favorite', 'status', 'in_laundry'];

function toDb(field, value) {
  if (['colors', 'seasons', 'styles'].includes(field)) return JSON.stringify(value ?? []);
  if (['favorite', 'in_laundry'].includes(field)) return value ? 1 : 0;
  if (field === 'price') return value === '' || value == null ? null : Number(value);
  return value;
}

function getItem(userId, id) {
  return itemsWithWear(userId, { includeInactive: true }).find((i) => i.id === Number(id));
}

function applyAnalysis(id, a, aiTagged) {
  db.prepare(`UPDATE items SET name = ?, category = ?, subcategory = ?, colors = ?, pattern = ?, material = ?,
      seasons = ?, formality = ?, styles = ?, ai_tagged = ? WHERE id = ?`)
    .run(a.name, CATEGORIES.includes(a.category) ? a.category : 'top', a.subcategory, JSON.stringify(a.colors), a.pattern,
      a.material, JSON.stringify(a.seasons), a.formality, JSON.stringify(a.styles), aiTagged ? 1 : 0, id);
}

// --- background AI tagging queue (bulk uploads can be dozens of photos) ---
const queue = [];
let working = false;
let current = null;
async function drain() {
  if (working) return;
  working = true;
  while (queue.length) {
    const id = (current = queue.shift());
    const row = db.prepare('SELECT image, colors FROM items WHERE id = ?').get(id);
    if (!row) continue;
    const hex = JSON.parse(row.colors)[0]?.hex;
    const a = await analyzeItem({ imagePath: path.join(config.uploadsDir, row.image), dominantHex: hex });
    if (a.source === 'ai') applyAnalysis(id, a, true);
    else db.prepare('UPDATE items SET ai_tagged = 2 WHERE id = ?').run(id); // 2 = tried, failed
  }
  working = false;
}

items.get('/', (req, res) => {
  res.json(itemsWithWear(req.user.id, { includeInactive: req.query.all === '1' }));
});

items.get('/tagging', (req, res) => {
  const mine = new Set(db.prepare('SELECT id FROM items WHERE user_id = ? AND ai_tagged = 0').all(req.user.id).map((r) => r.id));
  res.json({ pending: queue.filter((id) => mine.has(id)).length + (working && mine.has(current) ? 1 : 0) });
});

items.get('/:id', (req, res) => {
  const it = getItem(req.user.id, req.params.id);
  it ? res.json(it) : res.status(404).json({ error: 'Not found' });
});

/** Upload one or many photos. Each becomes an item immediately; AI tagging runs in the background. */
items.post('/', upload.array('photos', 50), async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ error: 'No photos uploaded' });
  const created = [];
  for (const file of req.files) {
    try {
      const { imageFile, thumbFile, dominantHex } = await saveUpload(file.buffer);
      const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'top';
      const guess = rules.analyzeItem({ dominantHex, category });
      const { lastInsertRowid } = db.prepare(
        'INSERT INTO items (user_id, image, thumb, name, category, colors) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(req.user.id, imageFile, thumbFile, guess.name, category, JSON.stringify(guess.colors));
      created.push(Number(lastInsertRowid));
    } catch (e) {
      console.warn('upload failed', file.originalname, e.message);
    }
  }
  if (providerInfo().vision) { queue.push(...created); drain(); }
  res.status(201).json(created.map((id) => getItem(req.user.id, id)));
});

items.patch('/:id', (req, res) => {
  const fields = Object.keys(req.body).filter((k) => EDITABLE.includes(k));
  if (fields.length) {
    db.prepare(`UPDATE items SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ? AND user_id = ?`)
      .run(...fields.map((f) => toDb(f, req.body[f])), Number(req.params.id), req.user.id);
  }
  const it = getItem(req.user.id, req.params.id);
  it ? res.json(it) : res.status(404).json({ error: 'Not found' });
});

items.post('/:id/retag', async (req, res) => {
  const row = hydrate(db.prepare('SELECT * FROM items WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id));
  if (!row) return res.status(404).json({ error: 'Not found' });
  const a = await analyzeItem({ imagePath: path.join(config.uploadsDir, row.image), dominantHex: row.colors[0]?.hex });
  if (a.source !== 'ai') return res.status(503).json({ error: a.warning ?? 'AI is not configured' });
  applyAnalysis(row.id, a, true);
  res.json(getItem(req.user.id, row.id));
});

items.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT image, thumb FROM items WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM items WHERE id = ?').run(Number(req.params.id));
  removeUpload(row.image, row.thumb);
  res.status(204).end();
});

/** Photos are private: only the owner can load them. */
export function serveUpload(req, res) {
  const file = path.basename(req.params.file);
  const owned = db.prepare('SELECT 1 FROM items WHERE user_id = ? AND (image = ? OR thumb = ?)').get(req.user.id, file, file);
  if (!owned) return res.status(404).end();
  res.sendFile(path.join(config.uploadsDir, file), { maxAge: '30d', immutable: true, headers: { 'Cache-Control': 'private, max-age=2592000, immutable' } });
}
