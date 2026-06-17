import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Load .env from the project root, not the current working directory, so the
// app picks up config no matter where it's launched from.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(ROOT, '.env') });

export const BOT_TOKEN = process.env.BOT_TOKEN || '';

export const ADMIN_IDS = (process.env.ADMIN_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map(Number);

export const REFRESH_MINUTES = Number(process.env.REFRESH_MINUTES || 20);

export const DB_PATH = process.env.DB_PATH || './data/crewlink.db';

// --- Mini App / web server ---
export const PORT = Number(process.env.PORT || 8080);
// Public HTTPS URL the Mini App is served from (set as the bot's web_app button).
// For local testing, point a tunnel (cloudflared/ngrok) at http://localhost:PORT.
export const PUBLIC_URL = process.env.PUBLIC_URL || '';

// --- AI (Claude) ---
export const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
// User chose Haiku — cheap, fast, fine for CV extraction + application drafting.
export const AI_MODEL = process.env.AI_MODEL || 'claude-haiku-4-5';

// --- Freemium (Telegram Stars) ---
export const FREE_MATCHES = Number(process.env.FREE_MATCHES || 5);
export const PREMIUM_STARS = Number(process.env.PREMIUM_STARS || 50);
export const PREMIUM_DAYS = Number(process.env.PREMIUM_DAYS || 7);

// Source registry. Each source is fetched on every refresh cycle and its
// items are normalized into vacancies. Add/remove freely — the bot adapts.
//
//   type: 'rss'      -> standard RSS feed (url)
//   type: 'telegram' -> public channel web preview t.me/s/<channel>
//   type: 'seed'     -> built-in sample data (offline demo / fallback)
// Each source has a `kind`: 'sea' (at-sea contracts) or 'shore' (onshore jobs
// for seafarers transitioning to land). Defaults to 'sea' when omitted.
export const SOURCES = [
  // --- At-sea: RSS feeds ---
  { type: 'rss', name: 'Maritime Union', url: 'https://maritime-union.com/rss/all', kind: 'sea' },

  // --- At-sea: public Telegram vacancy channels (web preview, per-post links) ---
  { type: 'telegram', name: '@crewingua', channel: 'crewingua', kind: 'sea' },
  { type: 'telegram', name: '@rekamore_su', channel: 'rekamore_su', kind: 'sea' },

  // --- Onshore: shore-based maritime jobs ---
  { type: 'rss', name: 'Maritime Union — Onshore', url: 'https://maritime-union.com/rss/onshore', kind: 'shore' },
  { type: 'rss', name: 'Maritime Union — Careers', url: 'https://maritime-union.com/rss/careers', kind: 'shore' },

  // --- Demo seed: OFF in production (set USE_SEED=1 for offline/dev) so real
  //     users never see fake sample jobs with placeholder links ---
  ...(process.env.USE_SEED === '1'
    ? [
        { type: 'seed', name: 'CrewLink samples', kind: 'sea' },
        { type: 'seed', name: 'CrewLink shore samples', kind: 'shore' },
      ]
    : []),
];

// Don't store or show postings older than this (keeps results actual).
export const MAX_AGE_DAYS = Number(process.env.MAX_AGE_DAYS || 60);
