import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PORT, FREE_MATCHES, PREMIUM_STARS, PREMIUM_DAYS, ALLOW_DEV_AUTH } from './config.js';
import { validateInitData } from './telegram-auth.js';
import { securityHeaders, rateLimit } from './security.js';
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
  rankCounts,
} from './db.js';
import { extractCV, draftApplication, buildDirections, aiEnabled } from './ai.js';
import { extractContacts, applyDestination } from './contacts.js';
import {
  RANKS, VESSELS, SHORE_ROLES, REGIONS,
  RANK_LABEL, VESSEL_LABEL, SHORE_LABEL, REGION_LABEL,
  deriveShoreTargets, deriveSeaTargets, shoreFromRank, seaFromShore, rankTier, adjacentRanks,
  familiesForRanks, extractShoreFamily,
} from './extract.js';

const CATALOG = {
  ranks: RANKS.map((r) => ({ id: r.id, label: r.label })),
  vessels: VESSELS.map((v) => ({ id: v.id, label: v.label })),
  shoreRoles: SHORE_ROLES.map((r) => ({ id: r.id, label: r.label })),
  regions: REGIONS.map((r) => ({ id: r.id, label: r.label })),
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');

export function createServer(bot) {
  const app = express();
  app.disable('x-powered-by'); // don't advertise the framework
  app.use(securityHeaders);
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(PUBLIC_DIR));

  // Public health check for hosting platforms (Railway/Render/uptime monitors).
  app.get('/health', (_req, res) => {
    res.json({ ok: true, vacancies: stats().vac, ai: aiEnabled });
  });

  // Auth: validate Telegram initData. The dev-user fallback is gated on an
  // explicit env flag (ALLOW_DEV_AUTH) — OFF by default, so production never
  // grants anonymous access. Enable it only for local browser/curl testing.
  app.use('/api', (req, res, next) => {
    const initData = req.get('x-init-data') || req.body?.initData || '';
    let user = validateInitData(initData);
    if (!user && ALLOW_DEV_AUTH) user = { id: 1, first_name: 'Dev', username: 'dev' };
    if (!user) return res.status(401).json({ error: 'unauthorized' });
    ensureUser(user.id, user.username, 'en'); // English is the default language
    req.uid = user.id;
    req.tgUser = user;
    next();
  });

  // General per-user throttle on the whole API (stops request floods / loops).
  app.use('/api', rateLimit({ windowMs: 60_000, max: 120, name: 'api' }));
  // Costly AI endpoints get a tighter per-minute + per-day cap (cost/DoS guard).
  const aiPerMin = rateLimit({ windowMs: 60_000, max: 8, name: 'ai-min' });
  const aiPerDay = rateLimit({ windowMs: 86_400_000, max: 80, name: 'ai-day' });

  app.get('/api/me', (req, res) => {
    const u = getUser(req.uid);
    // Live headline stats for the welcome screen (the "hook"): total vacancies,
    // sources, distinct roles, and the busiest ranks for a teaser mini-chart.
    const counts = rankCounts();
    const ranked = Object.entries(counts)
      .map(([id, count]) => ({ label: RANK_LABEL[id] || id, count }))
      .sort((a, b) => b.count - a.count);
    const dbStats = stats();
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
      stats: {
        vacancies: dbStats.vac,
        sources: dbStats.bySource.length,
        roles: ranked.length,
        topRanks: ranked.slice(0, 7),
      },
    });
  });

  // Free-text story -> structured CV (AI), saved + profile updated for matching.
  app.post('/api/cv/extract', aiPerMin, aiPerDay, async (req, res) => {
    const text = String(req.body?.text || '').slice(0, 8000);
    if (text.length < 10) return res.status(400).json({ error: 'too_short' });
    const name = String(req.body?.name || req.tgUser.first_name || '');
    const cv = await extractCV(text, name, getUser(req.uid).lang);
    persistCv(req.uid, cv);
    // Return the profile too: ranks/vessels/shore_roles/regions/salary live there,
    // not in the CV text row — the review screen needs them, or a Save would
    // send back empty arrays and wipe the just-extracted profile.
    res.json({ cv: getCv(req.uid), profile: getProfile(req.uid) });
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
    const sort = ['new', 'pay'].includes(req.query.sort) ? req.query.sort : 'best';
    const entry = req.query.entry === '1' || req.query.entry === 'true';
    res.json(computeMatches(req.uid, sort, entry));
  });

  // Live vacancy counts by rank (every rank in the taxonomy, busiest first). No
  // salary figures — just how many relevant jobs are open per role right now.
  app.get('/api/rankstats', (_req, res) => {
    const counts = rankCounts();
    const items = RANKS
      .map((r) => ({ id: r.id, label: r.label, tier: rankTier(r.id), count: counts[r.id] || 0 }))
      .sort((a, b) => b.count - a.count || b.tier - a.tier);
    res.json({ items, totalRoles: items.length, totalVacancies: stats().vac });
  });

  // Draft an application message for one vacancy (gated by the freemium lock).
  app.post('/api/apply', aiPerMin, aiPerDay, async (req, res) => {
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

// Strip board promo tags ("[Hot Job]") and pull the hiring agency out of the
// "… at <Agency>" suffix, so cards credit the agency — never the board we
// aggregate from (it's a competitor; we don't surface its name).
function parseTitle(raw) {
  let t = String(raw || '').replace(/&amp;/g, '&').replace(/^\s*(?:\[[^\]]*\]\s*)+/, '').trim();
  let company = null;
  const m = t.match(/\s+at\s+(.+?)\s*$/i);
  if (m && m[1].trim()) {
    company = m[1].trim().replace(/[.,;:|–-]+$/, '').trim().slice(0, 40) || null;
    t = t.slice(0, m.index).trim();
  }
  return { title: t || String(raw || ''), company };
}

// Build the vacancy card object sent to the Mini App.
function cardOf(v, uid, { locked = false, profile = null } = {}) {
  const ranks = JSON.parse(v.ranks || '[]').map((id) => RANK_LABEL[id] || id);
  const parsed = parseTitle(v.title);
  const title = v.kind === 'shore' ? parsed.title : ranks.join(', ') || parsed.title;
  const c = extractContacts(v.raw_text);
  return {
    id: v.id,
    locked,
    saved: isFavorite(uid, v.id),
    title,
    summary: v.summary || null,
    vessel: v.vessel ? VESSEL_LABEL[v.vessel] || v.vessel : null,
    region: v.region ? REGION_LABEL[v.region] || v.region : null,
    salary: v.salary || null,
    entry: !!v.entry, // posting welcomes no/minimal experience ("старт в должности")
    source: parsed.company, // the hiring agency, or null — never the aggregated board
    posted: v.posted_at ? String(v.posted_at).slice(0, 10) : null,
    matched: profile ? matchedCriteria(v, profile) : [],
    hasContact: !!(c.email || c.telegram), // direct recruiter contact in the posting (vs. apply-on-site)
    url: locked ? null : v.url,
  };
}

// The exact search criteria this vacancy matched (rank/role + vessel + region),
// shown under the title as "found by these words".
function matchedCriteria(v, profile) {
  const out = [];
  if (profile.mode === 'shore') {
    const sr = JSON.parse(v.shore_roles || '[]');
    const targets = profile.shoreTargets || [];
    const hit = sr.find((id) => targets.some((t) => t.id === id)) || sr.find((id) => (profile.shore_roles || []).includes(id));
    if (hit) out.push(SHORE_LABEL[hit] || hit);
  } else {
    const ranks = JSON.parse(v.ranks || '[]');
    const seaT = profile.seaTargets || [];
    const hit = ranks.find((id) => (profile.ranks || []).includes(id)) || ranks.find((id) => seaT.some((t) => t.id === id));
    if (hit) out.push(RANK_LABEL[hit] || hit);
    if (v.vessel && (profile.vessels || []).includes(v.vessel)) out.push(VESSEL_LABEL[v.vessel] || v.vessel);
  }
  if (v.region && (profile.regions || []).includes(v.region)) out.push(REGION_LABEL[v.region] || v.region);
  return out;
}

const targetsToArr = (map) => [...map.entries()].map(([id, weight]) => ({ id, weight }));

function computeMatches(uid, sort = 'best', entry = false) {
  const profile = getProfile(uid);
  const cv = getCv(uid);
  const years = cv?.years || 0;
  // App is free for everyone right now — nothing is locked. (The Stars paywall
  // code is kept dormant for a later launch; just flip this back to isPremium.)
  const premium = true;

  // Build bidirectional target sets and merge them onto the filter:
  //   SHORE targets = explicit shore roles (w3) + roles derived from sea ranks.
  //   SEA targets   = explicit sea ranks (w3) + ranks derived from shore roles.
  const shoreT = new Map();
  for (const r of profile.shore_roles) shoreT.set(r, 3);
  for (const [r, w] of deriveShoreTargets({ ranks: profile.ranks, vessels: profile.vessels, years })) {
    if ((shoreT.get(r) || 0) < w) shoreT.set(r, w);
  }
  const seaT = new Map();
  for (const r of profile.ranks) seaT.set(r, 3);
  // Seniority-flex: also surface same-department neighbouring ranks (a Master ↔
  // yacht First Officer), weighted below the exact ranks so precise hits stay on
  // top. Handles differing country/vessel job titles for the same real role.
  for (const [r, w] of adjacentRanks(profile.ranks)) {
    if ((seaT.get(r) || 0) < w) seaT.set(r, w);
  }
  // Reverse (shore→sea) only for a genuine shore worker with NO sea rank. A
  // seafarer's AI-suggested shore roles must not pull unrelated sea ranks into
  // their results (e.g. a steward/bartender shouldn't match Officer jobs).
  if (profile.ranks.length === 0) {
    for (const [r, w] of deriveSeaTargets({ shoreRoles: profile.shore_roles })) {
      if ((seaT.get(r) || 0) < w) seaT.set(r, w);
    }
  }
  const filter = { ...profile, shoreTargets: targetsToArr(shoreT), seaTargets: targetsToArr(seaT), entry };

  const hasCv = !!cv;
  const vesselsN = (profile.vessels || []).length;
  // Search runs on a HARD criterion — rank/role or vessel type. Region is not a
  // filter (it only sorts), so region alone must not dump every vacancy.
  //  • shore mode needs a role — never dump "all shore" blindly.
  //  • sea mode with no profile at all = open browse of the latest sea jobs.
  //  • sea mode with a CV but no rank/vessel = 0 (don't show unrelated jobs).
  let total = 0;
  let items = [];
  let transferRows = [];
  if (profile.mode === 'shore') {
    // Hybrid Ashore: split shore results into MARITIME roles (carry a maritime
    // shore_role tag) shown first, and TRANSFERABLE land roles (no maritime tag
    // but matching the seafarer's skill family: engine→technical, deck→
    // operations, cook→hospitality) shown in a separate section below.
    const fetched = findVacancies(filter, 400, 0, sort).items;
    const fams = familiesForRanks(profile.ranks);
    const maritimeRows = [];
    for (const v of fetched) {
      if (JSON.parse(v.shore_roles || '[]').length) maritimeRows.push(v);
      // Decide the transferable family from the TITLE (precise) — matching the
      // whole description leaks generic words ("operations", "safety").
      else if (extractShoreFamily(v.title).some((f) => fams.has(f))) transferRows.push(v);
    }
    total = maritimeRows.length;
    items = maritimeRows.slice(0, 120);
  } else if (seaT.size > 0 || vesselsN || !hasCv) {
    ({ total, items } = findVacancies(filter, 120, 0, sort));
  }

  const out = items.map((v, i) => cardOf(v, uid, { locked: !premium && i >= FREE_MATCHES, profile: filter }));
  const result = { total, premium, freeMatches: FREE_MATCHES, mode: profile.mode, items: out };
  if (profile.mode === 'shore') {
    result.transferable = transferRows.slice(0, 60).map((v) => ({ ...cardOf(v, uid, { profile: filter }), transferable: true }));
  }
  if (profile.mode === 'shore') {
    // Directions = derived shore targets, strongest transition first.
    const ids = targetsToArr(shoreT).sort((a, b) => b.weight - a.weight).map((t) => t.id);
    result.directions = buildDirections(ids);
    result.shoreSummary = cv?.shore_summary || '';
  }
  // Tell entry-level sea seekers (catering/ratings/cadets, incl. bartenders →
  // cruise bar crew) what certificates they'll need — they often don't know.
  if (profile.mode === 'sea' && profile.ranks.length) {
    const tier = Math.max(...profile.ranks.map(rankTier));
    if (tier <= 2) result.certHint = true;
  }
  result.webSearch = buildWebSearch(filter);
  return result;
}

// Deep links into the wider web (LinkedIn/Indeed/Google Jobs/Faststream), prefilled
// by the user's rank/role. Indeed & LinkedIn block scraping, so we send the user
// there with a ready search instead. Google Jobs also surfaces company career
// pages and local European portals.
function buildWebSearch(profile) {
  // Never dead-end: the wider-web panel always reflects the person's real
  // background. Even when we have no internal vacancy (e.g. a bartender with no
  // maritime shore role), point them at relevant real openings, never "maritime".
  const topTarget = (arr) => (arr && arr.length ? arr.slice().sort((a, b) => b.weight - a.weight)[0].id : null);
  const shoreKw = profile.shore_roles[0] || topTarget(profile.shoreTargets);
  const seaKw = profile.ranks[0] || topTarget(profile.seaTargets);
  const clean = (id, map) => (id && map[id] ? map[id].replace(/\s*[/(].*$/, '').trim() : '');
  const region = (profile.regions && profile.regions[0] && REGION_LABEL[profile.regions[0]]) || '';
  // Land-transferable keyword for sea trades with no maritime shore role, so a
  // bartender ashore searches real hospitality openings (in their region or
  // worldwide), not "maritime".
  const LAND_KW = { steward: 'bartender hospitality', cook: 'chef cook' };
  let base;
  if (profile.mode === 'shore') {
    base = shoreKw ? clean(shoreKw, SHORE_LABEL) : LAND_KW[seaKw] || clean(seaKw, RANK_LABEL) || 'maritime';
  } else {
    const kw = clean(seaKw, RANK_LABEL) || 'seafarer';
    base = seaKw === 'steward' || seaKw === 'cook' ? `${kw} cruise ship` : `${kw} maritime`;
  }
  const q = encodeURIComponent(region ? `${base} ${region}` : base);
  return [
    { name: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${q}` },
    { name: 'Indeed', url: `https://www.indeed.com/jobs?q=${q}` },
    { name: 'Google Jobs', url: `https://www.google.com/search?q=${q}%20jobs&ibp=htl;jobs` },
    { name: 'Faststream', url: 'https://www.faststream.com/jobs' },
  ];
}
