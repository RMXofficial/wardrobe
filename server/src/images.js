import sharp from 'sharp';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { rgbToHex } from './ai/colors.js';

/** Store an uploaded photo as a full-size JPEG and a thumbnail; also guess its main colour. */
export async function saveUpload(buffer, { dir = config.uploadsDir } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const id = crypto.randomUUID();
  const base = sharp(buffer, { failOn: 'none' }).rotate(); // apply EXIF orientation from phone cameras
  const imageFile = `${id}.jpg`;
  const thumbFile = `${id}_t.jpg`;
  await base.clone().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(dir, imageFile));
  await base.clone().resize(480, 480, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(path.join(dir, thumbFile));
  return { imageFile, thumbFile, imagePath: path.join(dir, imageFile), dominantHex: await dominantColor(buffer) };
}

/**
 * Main colour of the garment. Clothes are usually centred and the border is background,
 * so we estimate the background from the border and take the most common other colour in the centre.
 */
export async function dominantColor(buffer) {
  const S = 64;
  const { data } = await sharp(buffer, { failOn: 'none' }).rotate().resize(S, S, { fit: 'fill' })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * S + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };

  const border = [];
  for (let i = 0; i < S; i++) border.push(px(i, 0), px(i, S - 1), px(0, i), px(S - 1, i));
  const bg = [0, 1, 2].map((c) => border.reduce((s, p) => s + p[c], 0) / border.length);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  const bins = new Map();
  for (let y = Math.round(S * 0.2); y < S * 0.8; y++) {
    for (let x = Math.round(S * 0.2); x < S * 0.8; x++) {
      const p = px(x, y);
      if (dist(p, bg) < 30) continue;
      const key = p.map((v) => v >> 5).join(',');
      const b = bins.get(key) ?? { n: 0, sum: [0, 0, 0] };
      b.n++; p.forEach((v, c) => (b.sum[c] += v));
      bins.set(key, b);
    }
  }
  if (!bins.size) return rgbToHex(...bg); // garment is the same colour as the background
  const best = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  return rgbToHex(...best.sum.map((v) => v / best.n));
}

export function removeUpload(...files) {
  for (const f of files) if (f) fs.rm(path.join(config.uploadsDir, path.basename(f)), { force: true }, () => {});
}
