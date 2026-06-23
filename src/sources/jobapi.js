// Job-aggregator API source. The LEGAL way to surface LinkedIn / Indeed /
// Google-for-Jobs and shore maritime office roles — we query sanctioned APIs
// instead of scraping those sites (which is ToS-violating, bot-blocked, and
// breaks constantly). Each provider is dormant until its key is set in .env.
//
//   adzuna  — free, sustainable board aggregator (best for shore roles).
//   jsearch — Google-for-Jobs (LinkedIn/Indeed/Glassdoor/ZipRecruiter); small
//             free quota, so config runs it on a timer (source.everyMinutes).
import { ADZUNA_APP_ID, ADZUNA_APP_KEY, JSEARCH_KEY } from '../config.js';
import { isRelevantShoreJob } from '../extract.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function getJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Maritime queries skewed to the SHORE gap (sea jobs are already covered by the
// crewing feeds). classifyKind() still decides sea vs shore per posting.
const MARITIME_QUERIES = [
  'marine superintendent', 'technical superintendent', 'marine surveyor',
  'crewing manager', 'fleet manager', 'port captain', 'marine operations', 'ship management',
];

async function fetchAdzuna(source) {
  if (!ADZUNA_APP_ID || !ADZUNA_APP_KEY) return [];
  const countries = source.countries || ['gb'];
  const queries = source.queries || MARITIME_QUERIES;
  const out = [];
  for (const country of countries) {
    for (const what of queries) {
      const url =
        `https://api.adzuna.com/v1/api/jobs/${country}/search/1` +
        `?app_id=${encodeURIComponent(ADZUNA_APP_ID)}&app_key=${encodeURIComponent(ADZUNA_APP_KEY)}` +
        `&what=${encodeURIComponent(what)}&results_per_page=20&content-type=application/json`;
      try {
        const data = await getJson(url);
        for (const j of data.results || []) {
          if (!j.redirect_url) continue;
          const rawText = [j.title, j.company?.display_name, j.location?.display_name, j.description]
            .filter(Boolean).join('\n');
          if (!isRelevantShoreJob(rawText)) continue; // drop unrelated-industry bleed
          out.push({
            externalId: `adzuna:${j.id || j.redirect_url}`,
            url: j.redirect_url,
            title: j.title || what,
            rawText,
            postedAt: j.created || null,
          });
        }
      } catch {
        /* skip this query; other queries still run */
      }
      await sleep(300); // gentle pacing so a burst can't trip a per-minute cap
    }
  }
  return out;
}

async function fetchJSearch(source) {
  if (!JSEARCH_KEY) return [];
  const queries = source.queries || ['marine superintendent', 'crewing manager maritime', 'marine surveyor'];
  const out = [];
  for (const q of queries) {
    const url = `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(q)}&page=1&num_pages=1`;
    try {
      const data = await getJson(url, {
        'X-RapidAPI-Key': JSEARCH_KEY,
        'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
      });
      for (const j of data.data || []) {
        const link = j.job_apply_link || j.job_google_link;
        if (!link) continue;
        const rawText = [
          j.job_title,
          j.employer_name,
          [j.job_city, j.job_country].filter(Boolean).join(', '),
          j.job_description,
        ].filter(Boolean).join('\n');
        if (!isRelevantShoreJob(rawText)) continue; // drop unrelated-industry bleed
        out.push({
          externalId: `jsearch:${j.job_id || link}`,
          url: link,
          title: j.job_title || q,
          rawText,
          postedAt: j.job_posted_at_datetime_utc || null,
        });
      }
    } catch {
      /* skip this query */
    }
  }
  return out;
}

export function fetchJobApi(source) {
  if (source.provider === 'jsearch') return fetchJSearch(source);
  return fetchAdzuna(source);
}
