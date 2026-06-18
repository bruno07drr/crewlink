import { SOURCES, MAX_AGE_DAYS } from '../config.js';
import { upsertVacancy } from '../db.js';
import { extractRanks, extractVessel, extractSalary, extractShoreRoles, extractRegion, classifyKind } from '../extract.js';
import { fetchRss } from './rss.js';
import { fetchTelegram } from './telegram.js';
import { fetchSeed } from './seed.js';

function fetchSource(s) {
  if (s.type === 'rss') return fetchRss(s);
  if (s.type === 'telegram') return fetchTelegram(s);
  if (s.type === 'seed') return fetchSeed(s);
  return Promise.resolve([]);
}

// Pulls every configured source, normalizes items, stores new ones.
// Returns the array of freshly-inserted vacancy rows. `log` is optional.
export async function refreshAll(log = () => {}) {
  const created = [];
  for (const s of SOURCES) {
    try {
      const items = await fetchSource(s);
      let added = 0;
      for (const it of items) {
        if (!it || !it.externalId || !it.url) continue;
        // Skip stale postings so results stay actual.
        if (it.postedAt) {
          const d = new Date(it.postedAt);
          if (!isNaN(d) && Date.now() - d.getTime() > MAX_AGE_DAYS * 86400000) continue;
        }
        const text = `${it.title}\n${it.rawText}`;
        // Classify by content, not by feed: onboard contracts in a "careers"
        // feed are still sea jobs, and office roles anywhere are shore.
        const kind = classifyKind(text, s.kind === 'shore' ? 'shore' : 'sea');
        const ranks = extractRanks(text);
        const vessel = extractVessel(text);
        const salary = extractSalary(text);
        const shoreRoles = kind === 'shore' ? extractShoreRoles(text) : [];
        const region = extractRegion(text);
        // Sea: skip non-vacancy noise (ads, invite links) with no rank/vessel/salary.
        // Shore: keep all listings (they come from curated onshore feeds).
        if (kind === 'sea' && !ranks.length && !vessel && !salary) continue;
        const row = upsertVacancy({
          source: s.name,
          externalId: String(it.externalId),
          url: it.url,
          title: it.title || 'Vacancy',
          rawText: it.rawText || '',
          ranks,
          vessel,
          salary,
          postedAt: it.postedAt,
          kind,
          shoreRoles,
          region,
        });
        if (row) {
          created.push(row);
          added++;
        }
      }
      log(`✓ ${s.name}: ${items.length} items, ${added} new`);
    } catch (e) {
      log(`✗ ${s.name}: ${e.message}`);
    }
  }
  return created;
}
