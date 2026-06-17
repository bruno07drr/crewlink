import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PORT, FREE_MATCHES, PREMIUM_STARS, PREMIUM_DAYS } from './config.js';
import { validateInitData } from './telegram-auth.js';
import {
  ensureUser,
  getUser,
  getProfile,
  setRanks,
  setVessels,
  setSalary,
  setMode,
  setShoreRoles,
  setRegions,
  setLang,
  setNotify,
  getCv,
  saveCv,
  findVacancies,
  getVacancy,
  isPremium,
  premiumUntil,
  addFavorite,
  removeFavorite,
  isFavorite,
  listFavorites,
  stats,
} from './db.js';
import { extractCV, draftApplication, buildDirections, aiEnabled } from './ai.js';
import { extractContacts, applyDestination } from './contacts.js';
import { RANKS, VESSELS, SHORE_ROLES, REGIONS, RANK_LABEL, VESSEL_LABEL, SHORE_LABEL, REGION_LABEL } from './extract.js';

const CATALOG = {
  ranks: RANKS.map((r) => ({ id: r.id, label: r.label })),
  vessels: VESSELS.map((v) => ({ id: v.id, label: v.label })),
  shoreRoles: SHORE_ROLES.map((r) => ({ id: r.id, label: r.label })),
  regions: REGIONS.map((r) => ({ id: r.id, label: r.label })),
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');
const isProd = process.env.NODE_ENV === 'production';

export function createServer(bot) {
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(PUBLIC_DIR));

  // Public health check for hosting platforms (Railway/Render/uptime monitors).
  app.get('/health', (_req, res) => {
    res.json({ ok: true, vacancies: stats().vac, ai: aiEnabled });
  });

  // Auth: validate Telegram initData; in non-prod fall back to a dev user so the
  // Mini App can be opened in a plain browser for testing.
  app.use('/api', (req, res, next) => {
    const initData = req.get('x-init-data') || req.body?.initData || '';
    let user = validateInitData(initData);
    if (!user && !isProd) user = { id: 1, first_name: 'Dev', username: 'dev' };
    if (!user) return res.status(401).json({ error: 'unauthorized' });
    ensureUser(user.id, user.username, 'en'); // English is the default language
    req.uid = user.id;
    req.tgUser = user;
    next();
  });

  app.get('/api/me', (req, res) => {
    const u = getUser(req.uid);
    res.json({
      id: req.uid,
      name: req.tgUser.first_name || '',
      lang: u.lang,
      notify: !!u.notify,
      aiEnabled,
      cv: getCv(req.uid),
      profile: getProfile(req.uid),
      catalog: CATALOG,
      premium: isPremium(req.uid),
      premiumUntil: premiumUntil(req.uid),
      freeMatches: FREE_MATCHES,
      premiumStars: PREMIUM_STARS,
      premiumDays: PREMIUM_DAYS,
    });
  });

  // Free-text story -> structured CV (AI), saved + profile updated for matching.
  app.post('/api/cv/extract', async (req, res) => {
    const text = String(req.body?.text || '').slice(0, 8000);
    if (text.length < 10) return res.status(400).json({ error: 'too_short' });
    const name = String(req.body?.name || req.tgUser.first_name || '');
    const cv = await extractCV(text, name, getUser(req.uid).lang);
    persistCv(req.uid, cv);
    res.json({ cv: getCv(req.uid) });
  });

  // Save an edited CV (and derived matching profile).
  app.post('/api/cv', (req, res) => {
    const cv = req.body?.cv || {};
    persistCv(req.uid, cv);
    res.json({ cv: getCv(req.uid) });
  });

  // Switch career mode: 'sea' (at-sea contracts) or 'shore' (onshore jobs).
  app.post('/api/mode', (req, res) => {
    const mode = req.body?.mode === 'shore' ? 'shore' : 'sea';
    setMode(req.uid, mode);
    res.json({ mode });
  });

  // Switch UI language (en default / uk / ru).
  app.post('/api/lang', (req, res) => {
    const lang = ['en', 'uk', 'ru'].includes(req.body?.lang) ? req.body.lang : 'en';
    setLang(req.uid, lang);
    res.json({ lang });
  });

  // Save / unsave a vacancy.
  app.post('/api/save', (req, res) => {
    const vid = Number(req.body?.vacancyId);
    if (!getVacancy(vid)) return res.status(404).json({ error: 'not_found' });
    if (req.body?.save === false) removeFavorite(req.uid, vid);
    else addFavorite(req.uid, vid);
    res.json({ saved: isFavorite(req.uid, vid) });
  });

  // Saved vacancies.
  app.get('/api/saved', (req, res) => {
    res.json({ items: listFavorites(req.uid).map((v) => cardOf(v, req.uid, {})) });
  });

  // Toggle job alerts (the bot pushes new matching vacancies when on).
  app.post('/api/notify', (req, res) => {
    const on = req.body?.on !== false;
    setNotify(req.uid, on);
    res.json({ notify: on });
  });

  app.get('/api/matches', (req, res) => {
    res.json(computeMatches(req.uid));
  });

  // Draft an application message for one vacancy (gated by the freemium lock).
  app.post('/api/apply', async (req, res) => {
    const vid = Number(req.body?.vacancyId);
    const { items } = computeMatches(req.uid);
    const hit = items.find((m) => m.id === vid);
    if (!hit) return res.status(404).json({ error: 'not_found' });
    if (hit.locked) return res.status(402).json({ error: 'locked' });
    const v = getVacancy(vid);
    const cv = getCv(req.uid) || {};
    const lang = getUser(req.uid).lang;
    const message = await draftApplication(cv, v, lang);
    const contacts = extractContacts(v.raw_text);
    const dest = applyDestination(contacts, v.url, message);
    res.json({ message, contacts, destination: dest, source: v.url });
  });

  // Create a Telegram Stars invoice link for the premium pass.
  app.post('/api/pay', async (req, res) => {
    if (!bot) return res.status(503).json({ error: 'no_bot' });
    try {
      const link = await bot.api.createInvoiceLink(
        'CrewLink Premium',
        `Unlock all matching vacancies & unlimited application drafts for ${PREMIUM_DAYS} days.`,
        `premium:${PREMIUM_DAYS}`,
        '', // provider_token empty for Stars
        'XTR',
        [{ label: `${PREMIUM_DAYS}-day pass`, amount: PREMIUM_STARS }]
      );
      res.json({ link });
    } catch (e) {
      console.error('[pay] invoice failed:', e.message);
      res.status(500).json({ error: 'invoice_failed' });
    }
  });

  return app.listen(PORT, () => console.log(`Mini App server on http://localhost:${PORT}`));
}

// ---------- helpers ----------
function persistCv(uid, cv) {
  saveCv(uid, cv);
  if (Array.isArray(cv.ranks)) setRanks(uid, cv.ranks);
  if (Array.isArray(cv.vessels)) setVessels(uid, cv.vessels);
  if (Array.isArray(cv.shore_roles)) setShoreRoles(uid, cv.shore_roles);
  if (Array.isArray(cv.regions)) setRegions(uid, cv.regions);
  if (Number.isFinite(Number(cv.salary_min))) setSalary(uid, Number(cv.salary_min) || 0);
}

// Build the vacancy card object sent to the Mini App.
function cardOf(v, uid, { locked = false, profile = null } = {}) {
  const ranks = JSON.parse(v.ranks || '[]').map((id) => RANK_LABEL[id] || id);
  const title = v.kind === 'shore' ? v.title : ranks.join(', ') || v.title;
  return {
    id: v.id,
    locked,
    saved: isFavorite(uid, v.id),
    title,
    vessel: v.vessel ? VESSEL_LABEL[v.vessel] || v.vessel : null,
    region: v.region ? REGION_LABEL[v.region] || v.region : null,
    salary: v.salary || null,
    source: v.source,
    posted: v.posted_at ? String(v.posted_at).slice(0, 10) : null,
    fit: profile ? fitReason(v, profile) : null,
    url: locked ? null : v.url,
  };
}

function fitReason(v, profile) {
  if (profile.mode === 'shore') {
    const sr = JSON.parse(v.shore_roles || '[]');
    const hit = sr.find((id) => profile.shore_roles.includes(id));
    return hit ? SHORE_LABEL[hit] || hit : null;
  }
  const ranks = JSON.parse(v.ranks || '[]');
  const r = ranks.find((id) => profile.ranks.includes(id));
  const bits = [];
  if (r) bits.push(RANK_LABEL[r] || r);
  if (v.vessel && profile.vessels.includes(v.vessel)) bits.push(VESSEL_LABEL[v.vessel] || v.vessel);
  if (bits.length) return bits.join(' · ');
  if (v.salary && profile.salary_min && v.salary >= profile.salary_min) return 'pay ≥ your target';
  return null;
}

function computeMatches(uid) {
  const profile = getProfile(uid);
  const premium = isPremium(uid);
  // If the user built a profile but we couldn't pin a maritime role, show 0
  // (+ the wider-web search) instead of dumping unrelated senior vacancies.
  const hasCv = !!getCv(uid);
  const roleKnown = profile.mode === 'shore' ? profile.shore_roles.length > 0 : profile.ranks.length > 0;
  const { total, items } = hasCv && !roleKnown ? { total: 0, items: [] } : findVacancies(profile, 60, 0);
  const out = items.map((v, i) => cardOf(v, uid, { locked: !premium && i >= FREE_MATCHES, profile }));
  const result = { total, premium, freeMatches: FREE_MATCHES, mode: profile.mode, items: out };
  if (profile.mode === 'shore') {
    result.directions = buildDirections(profile.shore_roles);
    result.shoreSummary = getCv(uid)?.shore_summary || '';
  }
  result.webSearch = buildWebSearch(profile);
  return result;
}

// Deep links into the wider web (LinkedIn/Indeed/Google Jobs/Faststream), prefilled
// by the user's rank/role. Indeed & LinkedIn block scraping, so we send the user
// there with a ready search instead. Google Jobs also surfaces company career
// pages and local European portals.
function buildWebSearch(profile) {
  const raw =
    profile.mode === 'shore'
      ? (profile.shore_roles[0] && SHORE_LABEL[profile.shore_roles[0]]) || 'maritime'
      : (profile.ranks[0] && RANK_LABEL[profile.ranks[0]]) || 'seafarer';
  const kw = raw.replace(/\s*[/(].*$/, '').trim();
  const q = encodeURIComponent(profile.mode === 'shore' ? kw : `${kw} maritime`);
  return [
    { name: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${q}` },
    { name: 'Indeed', url: `https://www.indeed.com/jobs?q=${q}` },
    { name: 'Google Jobs', url: `https://www.google.com/search?q=${q}%20jobs&ibp=htl;jobs` },
    { name: 'Faststream', url: 'https://www.faststream.com/jobs' },
  ];
}
