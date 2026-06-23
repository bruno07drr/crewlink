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

// Dev auth bypass: when '1', API requests with no/invalid Telegram initData fall
// back to a fixed dev user so the Mini App opens in a plain browser / curl for
// testing. SECURE BY DEFAULT — leave this UNSET in production (otherwise anyone
// with the URL can call the API, including paid AI endpoints, as that dev user).
export const ALLOW_DEV_AUTH = process.env.ALLOW_DEV_AUTH === '1';

// --- Job-aggregator APIs (the legal way to pull LinkedIn/Indeed/Google-Jobs &
//     shore maritime office roles — never scrape those sites directly). Each
//     activates only when its key is present; otherwise the source is dormant.
// Adzuna (free, sustainable): https://developer.adzuna.com — broad board
//   aggregation, great for shore roles. Needs an app id + key.
export const ADZUNA_APP_ID = process.env.ADZUNA_APP_ID || '';
export const ADZUNA_APP_KEY = process.env.ADZUNA_APP_KEY || '';
// JSearch (RapidAPI / OpenWeb Ninja): Google-for-Jobs incl. LinkedIn, Indeed,
//   Glassdoor, ZipRecruiter. Free tier ~200 req/month, so it runs on a timer.
export const JSEARCH_KEY = process.env.JSEARCH_KEY || '';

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
// Maritime Union exposes a per-category RSS feed at /rss/<slug> (each ~10 latest
// jobs, posted by the agencies on their board). Pulling a broad set of these —
// not just /rss/all — mirrors their breadth across deck/engine/ratings/catering/
// offshore/cruise/etc. legally via their own feeds (no scraping). Same source
// name → UNIQUE(source, external_id) dedups a job that appears in two categories.
// `kind` here is only a fallback; classifyKind() decides sea vs shore by content.
const MU_FEEDS = [
  ['all', 'sea'],
  ['deck-officers', 'sea'], ['engine-officers', 'sea'],
  ['deck-ratings', 'sea'], ['engine-ratings', 'sea'],
  ['catering-staff', 'sea'], ['electricians-jobboard', 'sea'],
  ['offshore', 'sea'], ['oil-gas', 'sea'], ['tanker-fleet', 'sea'],
  ['passenger-cruise', 'sea'], ['yachts-jobs', 'sea'],
  ['cadets', 'sea'], ['security', 'sea'],
  ['onshore', 'shore'], ['careers', 'shore'],
];

export const SOURCES = [
  // --- Maritime Union: broad per-category RSS coverage ---
  ...MU_FEEDS.map(([slug, kind]) => ({
    type: 'rss',
    name: 'Maritime Union',
    url: `https://maritime-union.com/rss/${slug}`,
    kind,
  })),

  // --- OJ Crew (Offshore & Marine Recruitment): vacancies custom-post-type RSS.
  //     No /vacancies/feed/ route, but the WP CPT feed query works and returns
  //     the ~10 latest postings with direct per-vacancy links + salary in title. ---
  { type: 'rss', name: 'OJ Crew', url: 'https://ojcrew.com/?post_type=vacancies&feed=rss2', kind: 'sea' },

  // --- Port of Opportunities (Rotterdam port cluster) — shore/port-sector roles
  //     (operations, logistics, surveying, technical, commercial) for seafarers
  //     moving ashore. WP custom-post-type feed. ---
  { type: 'rss', name: 'Port of Opportunities', url: 'https://portofopportunities.nl/?post_type=job-offer&feed=rss2', kind: 'shore' },
  // NOTE: seamanjobs.com.ph / pinoyseaman.ph CPT feeds were evaluated but their
  // public feeds are stale (postings dated 2024) — dropped to keep results fresh.
  // maritime-zone.com / yotspot.com block non-browser fetches (Cloudflare 403).
  // Growing PH/India/Indonesia coverage reliably needs active Telegram channels
  // or a per-site scraper (see notes) rather than these stale/blocked feeds.

  // --- At-sea: public Telegram vacancy channels (web preview, per-post links).
  //     Mix of CIS + international/English channels for global reach. ---
  { type: 'telegram', name: '@crewingua', channel: 'crewingua', kind: 'sea' },
  { type: 'telegram', name: '@rekamore_su', channel: 'rekamore_su', kind: 'sea' },
  { type: 'telegram', name: '@marineman_ltd', channel: 'marineman_ltd', kind: 'sea' },
  { type: 'telegram', name: '@marinejobs', channel: 'marinejobs', kind: 'sea' },
  { type: 'telegram', name: '@offshorevacancies', channel: 'offshorevacancies', kind: 'sea' },
  { type: 'telegram', name: '@job_for_seaman', channel: 'job_for_seaman', kind: 'sea' },
  { type: 'telegram', name: '@pervoemorskoe', channel: 'pervoemorskoe', kind: 'sea' },
  { type: 'telegram', name: '@cvcrewcom', channel: 'cvcrewcom', kind: 'sea' },
  { type: 'telegram', name: '@topcrewchannel', channel: 'topcrewchannel', kind: 'sea' },

  // --- Job-aggregator APIs (dormant until keys are set in .env). Adzuna closes
  //     the shore-jobs gap; JSearch pulls Google-for-Jobs (LinkedIn/Indeed/etc.)
  //     on a timer because of its small free quota. classifyKind() decides
  //     sea/shore per posting, so `kind` here is only a fallback. ---
  ...(ADZUNA_APP_ID && ADZUNA_APP_KEY
    ? [
        // Maritime shore roles (superintendent/surveyor/crewing/port/…).
        { type: 'jobapi', provider: 'adzuna', name: 'Adzuna',
          countries: ['gb', 'nl', 'sg', 'de', 'us', 'in', 'pl', 'it'], everyMinutes: 720, kind: 'shore' },
        // Transferable land roles for the "Ashore" hybrid (engineer→technical/
        // industrial, deck→operations/logistics, cook→hospitality). Fewer
        // countries to stay within the API budget; classifier/family decides fit.
        { type: 'jobapi', provider: 'adzuna', name: 'Adzuna Transferable',
          countries: ['gb', 'nl', 'de'],
          queries: ['maintenance engineer', 'mechanical engineer', 'operations manager',
            'logistics coordinator', 'production supervisor', 'facilities manager'],
          everyMinutes: 720, kind: 'shore' },
      ]
    : []),
  ...(JSEARCH_KEY
    ? [{ type: 'jobapi', provider: 'jsearch', name: 'Google Jobs', everyMinutes: 720, kind: 'shore' }]
    : []),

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
