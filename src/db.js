import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DB_PATH } from './config.js';
import { rankTier, classifyKind, extractShoreRoles, extractRanks, extractVessel, extractRegion, extractEntry, isRelevantShoreJob, looksLikeScam } from './extract.js';

// Resolve the DB path against the project root, not the current working
// directory — so the bot finds the same database no matter where it's launched.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = isAbsolute(DB_PATH) ? DB_PATH : resolve(ROOT, DB_PATH);
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY,           -- telegram user id
    username    TEXT,
    lang        TEXT NOT NULL DEFAULT 'uk',
    notify      INTEGER NOT NULL DEFAULT 1,     -- 1 = push matching jobs
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id     INTEGER PRIMARY KEY REFERENCES users(id),
    ranks       TEXT NOT NULL DEFAULT '[]',     -- JSON array of canonical rank ids
    vessels     TEXT NOT NULL DEFAULT '[]',     -- JSON array of canonical vessel ids
    salary_min  INTEGER NOT NULL DEFAULT 0,     -- USD/month, 0 = any
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS vacancies (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    source       TEXT NOT NULL,
    external_id  TEXT NOT NULL,
    url          TEXT NOT NULL,
    title        TEXT NOT NULL,
    raw_text     TEXT NOT NULL DEFAULT '',
    ranks        TEXT NOT NULL DEFAULT '[]',    -- JSON array, extracted
    vessel       TEXT,                          -- canonical vessel id or NULL
    salary       INTEGER NOT NULL DEFAULT 0,    -- USD/month, 0 = unknown
    posted_at    TEXT,                          -- ISO date
    fetched_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(source, external_id)
  );
  CREATE INDEX IF NOT EXISTS idx_vac_posted ON vacancies(posted_at DESC);

  CREATE TABLE IF NOT EXISTS favorites (
    user_id     INTEGER NOT NULL REFERENCES users(id),
    vacancy_id  INTEGER NOT NULL REFERENCES vacancies(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, vacancy_id)
  );

  CREATE TABLE IF NOT EXISTS sent (
    user_id     INTEGER NOT NULL,
    vacancy_id  INTEGER NOT NULL,
    PRIMARY KEY (user_id, vacancy_id)
  );

  -- AI-generated CV (structured profile) from the user's free-text story.
  CREATE TABLE IF NOT EXISTS cv (
    user_id     INTEGER PRIMARY KEY REFERENCES users(id),
    name        TEXT NOT NULL DEFAULT '',
    summary     TEXT NOT NULL DEFAULT '',
    years       INTEGER NOT NULL DEFAULT 0,
    english     TEXT NOT NULL DEFAULT '',
    certificates TEXT NOT NULL DEFAULT '[]',  -- JSON array
    last_vessels TEXT NOT NULL DEFAULT '[]',  -- JSON array
    contacts    TEXT NOT NULL DEFAULT '{}',   -- JSON object {email,phone,telegram}
    shore_summary TEXT NOT NULL DEFAULT '',
    raw_text    TEXT NOT NULL DEFAULT '',
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Premium pass purchased with Telegram Stars.
  CREATE TABLE IF NOT EXISTS entitlements (
    user_id       INTEGER PRIMARY KEY REFERENCES users(id),
    premium_until TEXT
  );
`);

// Migrations for the "career mode" (sea vs shore). ALTER throws if the column
// already exists — guard each so it's idempotent on an existing database.
for (const sql of [
  "ALTER TABLE profiles ADD COLUMN mode TEXT NOT NULL DEFAULT 'sea'",
  "ALTER TABLE profiles ADD COLUMN shore_roles TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE vacancies ADD COLUMN kind TEXT NOT NULL DEFAULT 'sea'",
  "ALTER TABLE vacancies ADD COLUMN shore_roles TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE cv ADD COLUMN shore_summary TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE vacancies ADD COLUMN region TEXT",
  "ALTER TABLE profiles ADD COLUMN regions TEXT NOT NULL DEFAULT '[]'",
  // AI vacancy understanding: a one-line plain-English summary + a flag so each
  // posting is read by Claude only once (then cached in the row).
  "ALTER TABLE vacancies ADD COLUMN summary TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE vacancies ADD COLUMN ai_tagged INTEGER NOT NULL DEFAULT 0",
  // Required identity/contact fields so an employer can actually reply.
  "ALTER TABLE cv ADD COLUMN first_name TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cv ADD COLUMN last_name TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cv ADD COLUMN nationality TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cv ADD COLUMN country TEXT NOT NULL DEFAULT ''",
  // Timestamp when the user accepted the Terms / data-processing consent.
  "ALTER TABLE cv ADD COLUMN consent_at TEXT",
  // Entry-level / "старт в должности": 1 = posting welcomes no/min experience.
  "ALTER TABLE vacancies ADD COLUMN entry INTEGER NOT NULL DEFAULT 0",
]) {
  try {
    db.exec(sql);
  } catch {
    /* column already exists */
  }
}

// ---------- users ----------
const _getUser = db.prepare('SELECT * FROM users WHERE id = ?');
const _insUser = db.prepare(
  'INSERT OR IGNORE INTO users (id, username, lang) VALUES (?, ?, ?)'
);
const _insProfile = db.prepare('INSERT OR IGNORE INTO profiles (user_id) VALUES (?)');

export function ensureUser(id, username, lang = 'uk') {
  _insUser.run(id, username || null, lang);
  _insProfile.run(id);
  return _getUser.get(id);
}
export function getUser(id) {
  return _getUser.get(id);
}
const _setLang = db.prepare('UPDATE users SET lang = ? WHERE id = ?');
export function setLang(id, lang) {
  _setLang.run(lang, id);
}
const _setNotify = db.prepare('UPDATE users SET notify = ? WHERE id = ?');
export function setNotify(id, on) {
  _setNotify.run(on ? 1 : 0, id);
}

// ---------- profile ----------
const _getProfile = db.prepare('SELECT * FROM profiles WHERE user_id = ?');
export function getProfile(id) {
  const p = _getProfile.get(id) || { ranks: '[]', vessels: '[]', salary_min: 0, mode: 'sea', shore_roles: '[]', regions: '[]' };
  return {
    ranks: JSON.parse(p.ranks),
    vessels: JSON.parse(p.vessels),
    salary_min: p.salary_min,
    mode: p.mode || 'sea',
    shore_roles: JSON.parse(p.shore_roles || '[]'),
    regions: JSON.parse(p.regions || '[]'),
  };
}
const _setRanks = db.prepare(
  "UPDATE profiles SET ranks = ?, updated_at = datetime('now') WHERE user_id = ?"
);
const _setVessels = db.prepare(
  "UPDATE profiles SET vessels = ?, updated_at = datetime('now') WHERE user_id = ?"
);
const _setSalary = db.prepare(
  "UPDATE profiles SET salary_min = ?, updated_at = datetime('now') WHERE user_id = ?"
);
export function setRanks(id, ranks) {
  _setRanks.run(JSON.stringify(ranks), id);
}
export function setVessels(id, vessels) {
  _setVessels.run(JSON.stringify(vessels), id);
}
export function setSalary(id, salary) {
  _setSalary.run(salary, id);
}
const _setMode = db.prepare("UPDATE profiles SET mode = ?, updated_at = datetime('now') WHERE user_id = ?");
export function setMode(id, mode) {
  _setMode.run(mode === 'shore' ? 'shore' : 'sea', id);
}
const _setShoreRoles = db.prepare(
  "UPDATE profiles SET shore_roles = ?, updated_at = datetime('now') WHERE user_id = ?"
);
export function setShoreRoles(id, roles) {
  _setShoreRoles.run(JSON.stringify(roles || []), id);
}
const _setRegions = db.prepare(
  "UPDATE profiles SET regions = ?, updated_at = datetime('now') WHERE user_id = ?"
);
export function setRegions(id, regions) {
  _setRegions.run(JSON.stringify(regions || []), id);
}

// ---------- vacancies ----------
const _insVac = db.prepare(`
  INSERT INTO vacancies (source, external_id, url, title, raw_text, ranks, vessel, salary, posted_at, kind, shore_roles, region, entry)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source, external_id) DO NOTHING
`);
const _getVac = db.prepare('SELECT * FROM vacancies WHERE id = ?');

// Returns the inserted vacancy row if it is new, otherwise null.
export function upsertVacancy(v) {
  // Anti-scam gate: never ingest fake-credential / "buy documents" / pay-to-hire posts.
  if (looksLikeScam(`${v.title || ''}\n${v.rawText || ''}`)) return null;
  const res = _insVac.run(
    v.source,
    v.externalId,
    v.url,
    v.title.slice(0, 400),
    (v.rawText || '').slice(0, 4000),
    JSON.stringify(v.ranks || []),
    v.vessel || null,
    v.salary || 0,
    v.postedAt || null,
    v.kind === 'shore' ? 'shore' : 'sea',
    JSON.stringify(v.shoreRoles || []),
    v.region || null,
    v.entry ? 1 : 0
  );
  if (res.changes > 0) {
    return _getVac.get(res.lastInsertRowid);
  }
  return null;
}
export function getVacancy(id) {
  return _getVac.get(id);
}

// AI tagging: rows are read once by Claude, then their tags are cached here.
const _untagged = db.prepare(
  "SELECT id, title, raw_text FROM vacancies WHERE ai_tagged = 0 ORDER BY COALESCE(posted_at, fetched_at) DESC LIMIT ?"
);
const _updTags = db.prepare(`
  UPDATE vacancies
  SET kind = ?, ranks = ?, vessel = ?, shore_roles = ?, region = ?, summary = ?, entry = ?, ai_tagged = 1
  WHERE id = ?
`);
export function selectUntagged(limit = 50) {
  return _untagged.all(limit);
}
export function updateVacancyTags(id, t) {
  // The AI read it and judged it a scam (fake docs / pay-to-hire) — drop it, don't store.
  if (t.is_scam) {
    _delVacById.run(id);
    return;
  }
  _updTags.run(
    t.kind === 'shore' ? 'shore' : 'sea',
    JSON.stringify(t.ranks || []),
    t.vessel || null,
    JSON.stringify(t.shoreRoles || []),
    t.region || null,
    t.summary || '',
    t.entry ? 1 : 0,
    id
  );
}
export function untaggedCount() {
  return db.prepare('SELECT COUNT(*) AS n FROM vacancies WHERE ai_tagged = 0').get().n;
}

// Filtered, paginated browse. filter = { ranks:[], vessels:[], salary_min }
// Rank is the hard filter (it's what you can actually be hired as); vessel type
// and salary rank the results rather than excluding them.
export function findVacancies(filter, limit = 5, offset = 0, sort = 'best') {
  const rows = db
    .prepare(
      "SELECT * FROM vacancies WHERE COALESCE(posted_at, fetched_at) >= datetime('now', '-90 days') ORDER BY COALESCE(posted_at, fetched_at) DESC LIMIT 1500"
    )
    .all();
  const matched = rows.filter((r) => matchesRow(r, filter));
  // Score-sort first so dedup keeps the best of near-duplicate postings.
  matched.sort((a, b) => scoreRow(b, filter) - scoreRow(a, filter));
  // Collapse near-duplicate postings (same role/vessel/salary/title) across channels.
  const seen = new Set();
  const deduped = [];
  for (const r of matched) {
    const ranks = JSON.parse(r.ranks || '[]').sort().join(',');
    const title = (r.title || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40);
    const key = `${r.kind}|${r.vessel || ''}|${r.salary || 0}|${ranks}|${title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(r);
  }
  // Final display order:
  //   'best' (default) = relevance + freshness blended, so the strongest fits
  //          that are also recent float to the top (a great match posted today
  //          beats an equal match from six weeks ago).
  //   'new'  = strictly newest first.
  //   'pay'  = highest salary first, relevance as tie-breaker.
  const dateOf = (r) => new Date(r.posted_at || r.fetched_at || 0).getTime() || 0;
  const ageDays = (r) => (Date.now() - dateOf(r)) / 86400000;
  const recencyBonus = (r) => { const a = ageDays(r); return a <= 7 ? 3 : a <= 21 ? 2 : a <= 45 ? 1 : 0; };
  if (sort === 'new') deduped.sort((a, b) => dateOf(b) - dateOf(a));
  else if (sort === 'pay') deduped.sort((a, b) => (b.salary || 0) - (a.salary || 0) || scoreRow(b, filter) - scoreRow(a, filter));
  else deduped.sort((a, b) => (scoreRow(b, filter) + recencyBonus(b)) - (scoreRow(a, filter) + recencyBonus(a)) || dateOf(b) - dateOf(a));
  return { total: deduped.length, items: deduped.slice(offset, offset + limit) };
}

// filter.shoreTargets / filter.seaTargets are [{ id, weight }] built by the
// server from the transition matrices (explicit choices = weight 3, primary
// transition = 2, secondary = 1). When present they drive matching; the legacy
// flat ranks/shore_roles lists are the fallback.
const inTargets = (id, targets) => targets.some((t) => t.id === id);

export function matchesRow(row, filter) {
  const mode = filter.mode || 'sea';
  if ((row.kind || 'sea') !== mode) return false;

  // Each criterion the user specified is a HARD filter (AND). Rank/role gates
  // first, then vessel (sea only) and region — so "bulk" returns only bulk,
  // never tankers, and a region pick returns only that region.
  if (mode === 'shore') {
    // Shore is an EXPLORE-land mode: a seafarer moving ashore (or with a mixed
    // background, e.g. "programmer + seafarer") can fit a wide range of port /
    // maritime-office roles — operations, logistics, technical, commercial, IT,
    // admin. So we do NOT hard-filter by role here; every shore/port posting
    // passes and scoreRow ranks the best-fitting roles (and region) to the top.
  } else {
    const targets = filter.seaTargets;
    if (targets?.length) {
      const ranks = JSON.parse(row.ranks || '[]');
      if (!ranks.some((r) => inTargets(r, targets))) return false;
    } else if (filter.ranks?.length) {
      const ranks = JSON.parse(row.ranks || '[]');
      if (!ranks.some((r) => filter.ranks.includes(r))) return false;
    }
    if (filter.vessels?.length && !(row.vessel && filter.vessels.includes(row.vessel))) return false;
  }
  // Entry-level: when the "start in rank" filter is on, keep only postings that
  // welcome candidates with no/minimal experience.
  if (filter.entry && !row.entry) return false;
  // Region is NOT a hard filter — seafarers join ships in any region. It only
  // ranks matching-region vacancies higher (scoreRow), so your region shows first.
  return true;
}

export function scoreRow(row, filter) {
  let s = 0;
  const mode = filter.mode || 'sea';
  const regionHit = filter.regions?.length && row.region && filter.regions.includes(row.region);
  if (mode === 'shore') {
    const targets = filter.shoreTargets || [];
    const sr = JSON.parse(row.shore_roles || '[]');
    let best = 0;
    for (const t of targets) if (sr.includes(t.id)) best = Math.max(best, t.weight);
    s += best * 2; // stronger transitions (and explicit choices) rank higher
    if (regionHit) s += 3;
    // No salary scoring on shore: shore pay is structurally lower than sea pay,
    // so a sea salary target must not filter or rank shore jobs.
    return s;
  }
  const targets = filter.seaTargets;
  if (targets?.length) {
    const ranks = JSON.parse(row.ranks || '[]');
    let best = 0;
    for (const t of targets) if (ranks.includes(t.id)) best = Math.max(best, t.weight);
    if (best) {
      s += best * 2;
      // Seniority proximity bonus, anchored on the user's own (explicit) ranks.
      if (filter.ranks?.length) {
        const userTier = Math.max(...filter.ranks.map(rankTier));
        const matched = ranks.filter((r) => filter.ranks.includes(r));
        if (matched.length) {
          const gap = Math.min(...matched.map((r) => Math.abs(rankTier(r) - userTier)));
          s += Math.max(0, 3 - gap);
        }
      }
    }
  } else if (filter.ranks?.length) {
    const ranks = JSON.parse(row.ranks || '[]');
    const matched = ranks.filter((r) => filter.ranks.includes(r));
    if (matched.length) {
      s += 5;
      const userTier = Math.max(...filter.ranks.map(rankTier));
      const gap = Math.min(...matched.map((r) => Math.abs(rankTier(r) - userTier)));
      s += Math.max(0, 3 - gap);
    }
  }
  if (filter.vessels?.length && row.vessel && filter.vessels.includes(row.vessel)) s += 3;
  if (regionHit) s += 3;
  if (filter.salary_min && row.salary && row.salary >= filter.salary_min) s += 2;
  return s;
}

// One-time content reclassification of stored rows: older rows were tagged
// sea/shore by feed only, so onboard contracts leaked into shore. Re-run the
// content classifier and refresh shore_roles to match. Cheap; safe to run on
// every boot (idempotent — only writes when something actually changes).
const _allVacForReclass = db.prepare('SELECT id, title, raw_text, kind, shore_roles FROM vacancies');
const _updKind = db.prepare('UPDATE vacancies SET kind = ?, shore_roles = ? WHERE id = ?');
export function reclassifyKinds() {
  let changed = 0;
  for (const r of _allVacForReclass.all()) {
    const text = `${r.title}\n${r.raw_text}`;
    const kind = classifyKind(text, r.kind || 'sea');
    const shoreRoles = JSON.stringify(kind === 'shore' ? extractShoreRoles(text) : []);
    if (kind !== r.kind || shoreRoles !== (r.shore_roles || '[]')) {
      _updKind.run(kind, shoreRoles, r.id);
      changed++;
    }
  }
  return changed;
}

// Re-extract ranks over stored rows after the taxonomy/aliases grow (e.g. adding
// "First Officer" → chief_officer). UNIONs freshly-matched ranks into each row so
// the new buckets take effect immediately without a paid AI re-tag, and fills a
// missing vessel/region. Free, idempotent — safe to run on every boot.
const _allVacForRanks = db.prepare('SELECT id, title, raw_text, ranks, vessel, region, entry FROM vacancies');
const _updRanksRow = db.prepare('UPDATE vacancies SET ranks = ?, vessel = ?, region = ?, entry = ? WHERE id = ?');
export function reExtractRanks() {
  let changed = 0;
  for (const r of _allVacForRanks.all()) {
    const text = `${r.title}\n${r.raw_text}`;
    const existing = JSON.parse(r.ranks || '[]');
    const merged = [...new Set([...existing, ...extractRanks(text)])];
    const newRanks = JSON.stringify(merged);
    const vessel = r.vessel || extractVessel(text) || null;
    const region = r.region || extractRegion(text) || null;
    const entry = extractEntry(text) ? 1 : 0;
    if (newRanks !== (r.ranks || '[]') || vessel !== r.vessel || region !== r.region || entry !== (r.entry || 0)) {
      _updRanksRow.run(newRanks, vessel, region, entry, r.id);
      changed++;
    }
  }
  return changed;
}

// Remove broad-aggregator (Adzuna/JSearch) rows that aren't actually maritime —
// their keyword matching bleeds in unrelated industries. Curated maritime/port
// feeds are never touched. Idempotent; safe on every boot.
const _apiRowsForPrune = db.prepare("SELECT id, title, raw_text FROM vacancies WHERE source LIKE 'Adzuna%' OR source = 'Google Jobs'");
const _delVacById = db.prepare('DELETE FROM vacancies WHERE id = ?');
export function pruneNonMaritimeApi() {
  let removed = 0;
  for (const r of _apiRowsForPrune.all()) {
    if (!isRelevantShoreJob(`${r.title}\n${r.raw_text}`)) {
      _delVacById.run(r.id);
      removed++;
    }
  }
  return removed;
}

// Anti-scam sweep: drop fake-credential / "buy documents" / pay-to-hire posts that
// slipped in before the gate, plus anything the AI summary itself flagged as a scam.
// Idempotent; safe on every boot.
const _allRowsForScam = db.prepare('SELECT id, title, raw_text, summary FROM vacancies');
const _SCAM_SUMMARY = /\b(scam|fraud|fraudulent)\b|fake\s+(maritime\s+)?(credential|certificate|document|diploma)/i;
export function pruneScam() {
  let removed = 0;
  for (const r of _allRowsForScam.all()) {
    if (looksLikeScam(`${r.title}\n${r.raw_text}`) || _SCAM_SUMMARY.test(r.summary || '')) {
      _delVacById.run(r.id);
      removed++;
    }
  }
  return removed;
}

// ---------- favorites ----------
const _addFav = db.prepare(
  'INSERT OR IGNORE INTO favorites (user_id, vacancy_id) VALUES (?, ?)'
);
const _delFav = db.prepare('DELETE FROM favorites WHERE user_id = ? AND vacancy_id = ?');
const _isFav = db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND vacancy_id = ?');
const _listFav = db.prepare(`
  SELECT v.* FROM favorites f JOIN vacancies v ON v.id = f.vacancy_id
  WHERE f.user_id = ? ORDER BY f.created_at DESC LIMIT 50
`);
export function addFavorite(uid, vid) {
  _addFav.run(uid, vid);
}
export function removeFavorite(uid, vid) {
  _delFav.run(uid, vid);
}
export function isFavorite(uid, vid) {
  return !!_isFav.get(uid, vid);
}
export function listFavorites(uid) {
  return _listFav.all(uid);
}

// ---------- notifications bookkeeping ----------
const _markSent = db.prepare('INSERT OR IGNORE INTO sent (user_id, vacancy_id) VALUES (?, ?)');
const _wasSent = db.prepare('SELECT 1 FROM sent WHERE user_id = ? AND vacancy_id = ?');
export function markSent(uid, vid) {
  _markSent.run(uid, vid);
}
export function wasSent(uid, vid) {
  return !!_wasSent.get(uid, vid);
}
export function subscribedUsers() {
  return db.prepare('SELECT * FROM users WHERE notify = 1').all();
}

// ---------- stats ----------
export function stats() {
  const vac = db.prepare('SELECT COUNT(*) AS n FROM vacancies').get().n;
  const usr = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const sub = db.prepare('SELECT COUNT(*) AS n FROM users WHERE notify = 1').get().n;
  const bySource = db
    .prepare('SELECT source, COUNT(*) AS n FROM vacancies GROUP BY source ORDER BY n DESC')
    .all();
  return { vac, usr, sub, bySource };
}

// ---------- rank statistics ----------
// Live count of how many relevant sea vacancies are currently in the system per
// rank. No salary figures (pay varies wildly by vessel/company/region — an
// "average" is misleading); just an honest, always-fresh count of open jobs.
const _seaRanksForCount = db.prepare(
  "SELECT ranks FROM vacancies WHERE kind = 'sea' AND COALESCE(posted_at, fetched_at) >= datetime('now', '-90 days')"
);
export function rankCounts() {
  const counts = {};
  for (const r of _seaRanksForCount.all()) {
    let ranks;
    try { ranks = JSON.parse(r.ranks || '[]'); } catch { ranks = []; }
    for (const id of ranks) counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

// ---------- CV ----------
const _getCv = db.prepare('SELECT * FROM cv WHERE user_id = ?');
const _upsertCv = db.prepare(`
  INSERT INTO cv (user_id, name, first_name, last_name, nationality, country, summary, years, english, certificates, last_vessels, contacts, shore_summary, raw_text, consent_at, updated_at)
  VALUES (@user_id, @name, @first_name, @last_name, @nationality, @country, @summary, @years, @english, @certificates, @last_vessels, @contacts, @shore_summary, @raw_text, @consent_at, datetime('now'))
  ON CONFLICT(user_id) DO UPDATE SET
    name=@name, first_name=@first_name, last_name=@last_name, nationality=@nationality, country=@country,
    summary=@summary, years=@years, english=@english,
    certificates=@certificates, last_vessels=@last_vessels, contacts=@contacts,
    shore_summary=@shore_summary, raw_text=@raw_text, consent_at=@consent_at, updated_at=datetime('now')
`);
export function getCv(uid) {
  const r = _getCv.get(uid);
  if (!r) return null;
  return {
    name: r.name,
    first_name: r.first_name || '',
    last_name: r.last_name || '',
    nationality: r.nationality || '',
    country: r.country || '',
    consent_at: r.consent_at || null,
    summary: r.summary,
    years: r.years,
    english: r.english,
    certificates: JSON.parse(r.certificates || '[]'),
    last_vessels: JSON.parse(r.last_vessels || '[]'),
    contacts: JSON.parse(r.contacts || '{}'),
    shore_summary: r.shore_summary || '',
    raw_text: r.raw_text,
  };
}
export function saveCv(uid, cv) {
  const first = cv.first_name || '';
  const last = cv.last_name || '';
  // Stamp consent the first time it's given; preserve the original timestamp after.
  const consentAt = cv.consent_at || (cv.consent ? new Date().toISOString() : null);
  _upsertCv.run({
    user_id: uid,
    name: cv.name || [first, last].filter(Boolean).join(' ') || '',
    first_name: first,
    last_name: last,
    nationality: cv.nationality || '',
    country: cv.country || '',
    consent_at: consentAt,
    summary: cv.summary || '',
    years: Number(cv.years) || 0,
    english: cv.english || '',
    certificates: JSON.stringify(cv.certificates || []),
    last_vessels: JSON.stringify(cv.last_vessels || []),
    contacts: JSON.stringify(cv.contacts || {}),
    shore_summary: cv.shore_summary || '',
    raw_text: cv.raw_text || '',
  });
}

// ---------- entitlements (Stars premium) ----------
const _getEnt = db.prepare('SELECT premium_until FROM entitlements WHERE user_id = ?');
const _setEnt = db.prepare(`
  INSERT INTO entitlements (user_id, premium_until) VALUES (?, ?)
  ON CONFLICT(user_id) DO UPDATE SET premium_until = excluded.premium_until
`);
export function isPremium(uid) {
  const r = _getEnt.get(uid);
  return !!(r && r.premium_until && new Date(r.premium_until) > new Date());
}
export function premiumUntil(uid) {
  const r = _getEnt.get(uid);
  return r ? r.premium_until : null;
}
export function grantPremium(uid, days) {
  const base = isPremium(uid) ? new Date(premiumUntil(uid)) : new Date();
  base.setDate(base.getDate() + days);
  _setEnt.run(uid, base.toISOString());
  return base.toISOString();
}
