import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function humanDelay(config) {
  await sleep(randomInt(config.instagram.minDelayMs, config.instagram.maxDelayMs));
}

export function normalizeUsername(input) {
  return input
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .trim()
    .toLowerCase();
}

export function profileUrl(username) {
  return `https://www.instagram.com/${normalizeUsername(username)}/`;
}

export function compactText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCompactNumber(value) {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').toLowerCase().replace(/,/g, '').trim();
  const match = text.match(/([\d.]+)\s*([km])?/i);
  if (!match) return 0;
  const base = Number.parseFloat(match[1]);
  if (Number.isNaN(base)) return 0;
  if (match[2] === 'm') return Math.round(base * 1_000_000);
  if (match[2] === 'k') return Math.round(base * 1_000);
  return Math.round(base);
}

export function stableRunId() {
  return `${new Date().toISOString()}-${crypto.randomBytes(4).toString('hex')}`;
}

export async function ensureDir(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

export function uniqueBy(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
