import { Router } from 'express';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db, claimOrphans } from './db.js';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'wsid';
const SESSION_DAYS = 60;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [, salt, key] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter(([k, v]) => k && v).map(([k, v]) => [k, decodeURIComponent(v)]));
}

function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, expires.toISOString());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, expires, path: '/' });
}

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });

/** Loads req.user from the session cookie (if any). */
export function loadUser(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) {
    const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), new Date().toISOString());
    if (row) req.user = row;
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  next();
}

// Simple in-memory throttle: 10 failed attempts per IP per 15 minutes.
const failures = new Map();
function tooManyFailures(ip) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.since > 15 * 60_000) return false;
  return f.count >= 10;
}
function recordFailure(ip) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.since > 15 * 60_000) failures.set(ip, { count: 1, since: Date.now() });
  else f.count++;
}

export const auth = Router();

auth.get('/me', (req, res) => res.json(req.user ? publicUser(req.user) : null));

auth.post('/register', async (req, res) => {
  if (process.env.REGISTRATION === 'closed') return res.status(403).json({ error: 'Sign-ups are closed' });
  if (tooManyFailures(req.ip)) return res.status(429).json({ error: 'Too many attempts, try again later' });
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const name = String(req.body.name ?? '').trim().slice(0, 60);
  const password = String(req.body.password ?? '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    recordFailure(req.ip);
    return res.status(409).json({ error: 'An account with this email already exists' });
  }
  const first = !db.prepare('SELECT 1 FROM users LIMIT 1').get();
  const { lastInsertRowid } = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
    .run(email, name, await hashPassword(password));
  const id = Number(lastInsertRowid);
  if (first) claimOrphans(id); // data from before accounts existed goes to the first user
  startSession(req, res, id);
  res.status(201).json(publicUser({ id, email, name }));
});

auth.post('/login', async (req, res) => {
  if (tooManyFailures(req.ip)) return res.status(429).json({ error: 'Too many attempts, try again in 15 minutes' });
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !(await verifyPassword(String(req.body.password ?? ''), user.password_hash))) {
    recordFailure(req.ip);
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  failures.delete(req.ip);
  startSession(req, res, user.id);
  res.json(publicUser(user));
});

auth.post('/logout', (req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(COOKIE, { path: '/' });
  res.status(204).end();
});

auth.post('/password', requireUser, async (req, res) => {
  const { current = '', next: nextPassword = '' } = req.body;
  if (!(await verifyPassword(String(current), req.user.password_hash))) return res.status(401).json({ error: 'Current password is wrong' });
  if (String(nextPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(String(nextPassword)), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
  startSession(req, res, req.user.id);
  res.status(204).end();
});

// expired sessions are useless; clear them daily
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString()), 86_400_000).unref();
