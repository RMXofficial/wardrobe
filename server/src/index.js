import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import './db.js';
import { items, serveUpload } from './routes/items.js';
import { auth, loadUser, requireUser } from './auth.js';
import { outfits, wear } from './routes/outfits.js';
import { advice, wishlist, stats, profile, weather } from './routes/advice.js';
import { providerInfo } from './ai/stylist.js';

const app = express();
app.set('trust proxy', 'loopback'); // behind nginx in production: req.secure / req.ip come from X-Forwarded-*
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
// API data changes constantly; never let the browser or the PWA service worker serve a stale copy
app.set('etag', false);
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.use(loadUser);
app.get('/api/health', (_req, res) => res.json({ ok: true, ai: providerInfo() }));
app.use('/api/auth', auth);
app.get('/uploads/:file', requireUser, serveUpload);
app.use('/api', requireUser);
app.use('/api/items', items);
app.use('/api/outfits', outfits);
app.use('/api/wear', wear);
app.use('/api/advice', advice);
app.use('/api/wishlist', wishlist);
app.use('/api/stats', stats);
app.use('/api/profile', profile);
app.use('/api/weather', weather);

// Serve the built Angular app (npm run build in ../client) for phone use on the LAN.
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ error: err.message ?? 'Server error' });
});

app.listen(config.port, config.host, () => {
  const ai = providerInfo();
  console.log(`Wardrobe API on http://${config.host}:${config.port}  (AI: ${ai.provider}${ai.model ? ` / ${ai.model}` : ''})`);
});
