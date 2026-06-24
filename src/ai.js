import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC_API_KEY, AI_MODEL } from './config.js';
import {
  RANKS, VESSELS, SHORE_ROLES, REGIONS,
  RANK_LABEL, VESSEL_LABEL, SHORE_LABEL,
  extractRanks, extractVessel, extractVessels, extractSalary, extractShoreRoles, extractRegion,
  deriveShoreTargets, classifyKind, extractEntry, looksLikeScam,
} from './extract.js';
import { extractContacts } from './contacts.js';

const client = ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY }) : null;
export const aiEnabled = !!client;

const RANK_IDS = RANKS.map((r) => r.id);
const VESSEL_IDS = VESSELS.map((v) => v.id);
const SHORE_IDS = SHORE_ROLES.map((r) => r.id);
const REGION_IDS = REGIONS.map((r) => r.id);

// ───────────────────────── AI vacancy understanding ─────────────────────────
// Claude reads each posting once at ingest and returns structured tags, so the
// (free, instant) matcher works on semantic data instead of raw keywords —
// "looking for someone to oversee a fleet" → superintendent, even with no
// keyword. Bounded cost: runs once per posting, the big taxonomy block is
// prompt-cached, and the regex baseline is unioned in so it's never worse and
// still works with no API key.
const TAG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { type: 'string', enum: ['sea', 'shore'], description: 'sea = onboard contract; shore = office/shore-based job.' },
    ranks: { type: 'array', items: { type: 'string', enum: RANK_IDS }, description: 'Onboard ranks the posting hires for (sea jobs).' },
    vessels: { type: 'array', items: { type: 'string', enum: VESSEL_IDS }, description: 'Vessel type(s) involved.' },
    shore_roles: { type: 'array', items: { type: 'string', enum: SHORE_IDS }, description: 'Shore role(s) the posting is for (shore jobs).' },
    region: { type: 'string', enum: [...REGION_IDS, 'none'], description: 'Coarse region, or "none".' },
    entry: { type: 'boolean', description: 'true if the posting welcomes candidates with NO or MINIMAL experience in the rank — a first contract in a position, a step-up ("на повышение"), trainee/cadet, or "no experience required". false if it demands prior experience in that rank.' },
    summary: { type: 'string', description: 'One short plain-English sentence: what this job actually is.' },
    is_scam: { type: 'boolean', description: 'true if this is NOT a real job: a service selling fake/forged certificates, COC, diplomas, seaman books or documents; a "guaranteed job for a fee" offer; or any fraudulent posting. false for a genuine vacancy.' },
  },
  required: ['kind', 'ranks', 'vessels', 'shore_roles', 'region', 'entry', 'summary', 'is_scam'],
};

const TAG_SYSTEM =
  'You read a single maritime job posting and output structured tags. ' +
  "Decide kind from the content: 'sea' for an onboard contract (joining a vessel, contract in months, a rank served on board), " +
  "'shore' for an office / shore-based role. List only the ranks, vessels, and shore roles the posting is genuinely for, " +
  'mapped to the provided id lists. Write one short plain-English sentence describing what the job is. Be faithful — never invent. ' +
  'Set is_scam=true if the posting is not a real vacancy but a service selling fake/forged certificates, COC, diplomas, seaman books or documents, or a "guaranteed job for a fee" / pay-to-be-hired offer.';

const TAG_TAXONOMY =
  `Rank ids: ${RANKS.map((r) => `${r.id} (${r.label})`).join(', ')}\n` +
  `Vessel ids: ${VESSELS.map((v) => `${v.id} (${v.label})`).join(', ')}\n` +
  `Shore role ids: ${SHORE_ROLES.map((r) => `${r.id} (${r.label})`).join(', ')}\n` +
  `Region ids: ${REGIONS.map((r) => `${r.id} (${r.label})`).join(', ')}, none`;

// Deterministic baseline (also the no-API-key path).
function heuristicTags(text) {
  const t = text || '';
  const kind = classifyKind(t, 'sea');
  const vessels = extractVessels(t);
  return {
    kind,
    ranks: extractRanks(t),
    vessels,
    vessel: vessels[0] || extractVessel(t) || null,
    shoreRoles: kind === 'shore' ? extractShoreRoles(t) : [],
    region: extractRegion(t),
    entry: extractEntry(t),
    summary: '',
    is_scam: looksLikeScam(t),
  };
}

function mergeTags(ai, base) {
  const uni = (a, b) => [...new Set([...(a || []), ...(b || [])])];
  const kind = ai.kind === 'sea' || ai.kind === 'shore' ? ai.kind : base.kind;
  const vessels = uni(ai.vessels, base.vessels);
  let shoreRoles = uni(ai.shore_roles, base.shoreRoles);
  if (kind === 'sea') shoreRoles = []; // a sea contract carries no shore-role tags
  return {
    kind,
    ranks: uni(ai.ranks, base.ranks),
    vessels,
    vessel: vessels[0] || base.vessel || null,
    shoreRoles,
    region: ai.region && ai.region !== 'none' ? ai.region : base.region,
    entry: !!(ai.entry || base.entry),
    summary: (ai.summary || base.summary || '').trim(),
    is_scam: !!(ai.is_scam || base.is_scam),
  };
}

export async function tagVacancy(text) {
  const base = heuristicTags(text);
  if (!client) return base;
  try {
    const resp = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 400,
      system: [
        { type: 'text', text: TAG_SYSTEM },
        { type: 'text', text: TAG_TAXONOMY, cache_control: { type: 'ephemeral' } }, // cached across calls
      ],
      output_config: { format: { type: 'json_schema', schema: TAG_SCHEMA } },
      messages: [{ role: 'user', content: `Job posting:\n"""${String(text || '').slice(0, 3000)}"""` }],
    });
    return mergeTags(JSON.parse(firstText(resp)), base);
  } catch (e) {
    console.error('[ai] tagVacancy failed, using heuristic:', e.message);
    return base;
  }
}

// Build "career directions" for shore mode: each target role + ready-made
// job-board searches. Deterministic, so no extra AI call is needed.
export function buildDirections(shoreRoleIds) {
  return (shoreRoleIds || []).map((id) => {
    const label = SHORE_LABEL[id] || id;
    const q = encodeURIComponent(label.replace(/\s*[/(].*$/, '').trim());
    return {
      id,
      label,
      links: {
        linkedin: `https://www.linkedin.com/jobs/search/?keywords=${q}`,
        indeed: `https://www.indeed.com/jobs?q=${q}`,
      },
    };
  });
}

const CV_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    first_name: { type: 'string', description: 'First (given) name if stated, else empty.' },
    last_name: { type: 'string', description: 'Last (family) name / surname if stated, else empty.' },
    nationality: { type: 'string', description: 'Nationality if stated (e.g. Ukrainian), else empty.' },
    country: { type: 'string', description: 'Country of residence if stated, else empty.' },
    summary: { type: 'string', description: 'One-paragraph professional summary, third person.' },
    years: { type: 'integer', description: 'Total years of sea experience.' },
    english: { type: 'string', description: 'English level if stated, else empty.' },
    certificates: { type: 'array', items: { type: 'string' } },
    last_vessels: { type: 'array', items: { type: 'string' }, description: 'Recent vessels/types worked on.' },
    ranks: { type: 'array', items: { type: 'string', enum: RANK_IDS }, description: 'Canonical rank ids the seafarer can fill.' },
    vessels: { type: 'array', items: { type: 'string', enum: VESSEL_IDS }, description: 'Canonical vessel-type ids of experience.' },
    shore_roles: { type: 'array', items: { type: 'string', enum: SHORE_IDS }, description: 'Onshore roles this seafarer could realistically move into, given the experience.' },
    shore_summary: { type: 'string', description: 'One short paragraph: which shore roles fit and why, given the sea experience.' },
    salary_min: { type: 'integer', description: 'Desired minimum USD/month, 0 if not stated.' },
    contacts: {
      type: 'object',
      additionalProperties: false,
      properties: {
        email: { type: 'string' },
        phone: { type: 'string' },
        telegram: { type: 'string' },
      },
      required: ['email', 'phone', 'telegram'],
    },
  },
  required: ['name', 'first_name', 'last_name', 'nationality', 'country', 'summary', 'years', 'english', 'certificates', 'last_vessels', 'ranks', 'vessels', 'shore_roles', 'shore_summary', 'salary_min', 'contacts'],
};

function firstText(resp) {
  const b = (resp.content || []).find((x) => x.type === 'text');
  return b ? b.text : '';
}

// Turn a seafarer's free-text story into a structured CV. Falls back to the
// regex extractors when no API key is configured.
const LANG_NAME = { en: 'English', uk: 'Ukrainian', ru: 'Russian', de: 'German' };

export async function extractCV(text, name = '', lang = 'en') {
  if (!client) return heuristicCV(text, name, lang);
  const langName = LANG_NAME[lang] || 'English';
  const system =
    'You build structured maritime CVs from a seafarer\'s free-text description. ' +
    'Map ranks and vessel types to the provided canonical id lists only. ' +
    'For ranks, include only positions the person has actually held or is clearly qualified for — never add adjacent or junior ranks they did not mention. ' +
    'Also infer shore_roles: onshore jobs this person could realistically move into given their sea experience (even if they did not ask), from the shore id list. ' +
    'Extract first_name, last_name, nationality, and country of residence ONLY if explicitly stated; leave empty otherwise. ' +
    'Never infer nationality or country from the language the text is written in. ' +
    'Be faithful to the text; do not invent certificates or experience. ' +
    `Write the summary and shore_summary in ${langName}.`;
  const allowed =
    `Rank ids: ${RANKS.map((r) => `${r.id} (${r.label})`).join(', ')}\n` +
    `Vessel ids: ${VESSELS.map((v) => `${v.id} (${v.label})`).join(', ')}\n` +
    `Shore role ids: ${SHORE_ROLES.map((r) => `${r.id} (${r.label})`).join(', ')}`;
  try {
    const resp = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 1500,
      system,
      output_config: { format: { type: 'json_schema', schema: CV_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: `${allowed}\n\nSeafarer name (if known): ${name || 'unknown'}\n\nTheir words:\n"""${text}"""`,
        },
      ],
    });
    const cv = JSON.parse(firstText(resp));
    cv.raw_text = text;
    if (name && !cv.name) cv.name = name;
    return mergeHeuristic(cv, text, name, lang);
  } catch (e) {
    console.error('[ai] extractCV failed, using heuristic:', e.message);
    return heuristicCV(text, name);
  }
}

// Draft a short application message to a recruiter for a specific vacancy.
export async function draftApplication(cv, vacancy, lang = 'en') {
  const ranks = JSON.parse(vacancy.ranks || '[]').map((id) => RANK_LABEL[id] || id).join(', ');
  const vessel = vacancy.vessel ? VESSEL_LABEL[vacancy.vessel] || vacancy.vessel : '';
  if (!client) return heuristicMessage(cv, ranks, vessel, lang);
  const langName = { uk: 'Ukrainian', en: 'English', ru: 'Russian', de: 'German' }[lang] || 'English';
  try {
    const resp = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 500,
      system:
        `Write a concise, professional job application message from a seafarer to a crewing recruiter, in ${langName}. ` +
        '4-6 sentences. Mention the position, the seafarer\'s relevant rank/experience and readiness. ' +
        'Polite, direct, no markdown, ready to send as-is. End with the applicant\'s full name and the contact details provided. ' +
        'Use ONLY the applicant details given below. NEVER infer or guess nationality or country of residence — not from the language of this message, not from the phone number, not from the name. ' +
        'Include nationality or residence only if they are explicitly provided below; if absent, omit them entirely (do not write a placeholder, do not invent one).',
      messages: [
        {
          role: 'user',
          content:
            `Vacancy: ${ranks || vacancy.title}${vessel ? ' on ' + vessel : ''}` +
            `${vacancy.salary ? ', ~$' + vacancy.salary + '/mo' : ''}.\n` +
            `Applicant: ${cv.name || 'Seafarer'}, ${cv.years || '?'} yrs experience. ` +
            (cv.nationality ? `Nationality: ${cv.nationality}. ` : '') +
            (cv.country ? `Country of residence: ${cv.country}. ` : '') +
            `Ranks: ${(cv.ranks || []).map((id) => RANK_LABEL[id] || id).join(', ') || 'n/a'}. ` +
            `Summary: ${cv.summary || ''}. ` +
            `Certificates: ${(cv.certificates || []).join(', ') || 'n/a'}. ` +
            `Contacts: ${Object.entries(cv.contacts || {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ') || 'n/a'}.`,
        },
      ],
    });
    return firstText(resp).trim() || heuristicMessage(cv, ranks, vessel, lang);
  } catch (e) {
    console.error('[ai] draftApplication failed, using heuristic:', e.message);
    return heuristicMessage(cv, ranks, vessel, lang);
  }
}

// Union the AI result with the deterministic regex baseline so extraction can
// never do worse than the heuristic (e.g. AI missing "стармех" → chief_engineer).
function mergeHeuristic(cv, text, name, lang) {
  const h = heuristicCV(text, name, lang);
  const uni = (a, b) => [...new Set([...(a || []), ...(b || [])])];
  cv.ranks = uni(cv.ranks, h.ranks);
  cv.vessels = uni(cv.vessels, h.vessels);
  cv.shore_roles = uni(cv.shore_roles, h.shore_roles);
  cv.certificates = uni(cv.certificates, h.certificates);
  cv.salary_min = Number(cv.salary_min) || h.salary_min;
  cv.years = Number(cv.years) || h.years;
  cv.english = cv.english || h.english;
  const c = cv.contacts || {};
  cv.contacts = {
    email: c.email || h.contacts.email || '',
    phone: c.phone || h.contacts.phone || '',
    telegram: String(c.telegram || h.contacts.telegram || '').replace(/^@/, ''),
  };
  if (!cv.shore_summary) cv.shore_summary = h.shore_summary;
  // Identity fields: split a full name into first/last if the model didn't.
  if (!cv.first_name && (cv.name || name)) {
    const parts = String(cv.name || name).trim().split(/\s+/);
    cv.first_name = parts[0] || '';
    if (!cv.last_name) cv.last_name = parts.slice(1).join(' ') || '';
  }
  cv.first_name = cv.first_name || '';
  cv.last_name = cv.last_name || '';
  cv.nationality = cv.nationality || '';
  cv.country = cv.country || '';
  return cv;
}

// ---------- heuristic fallbacks (no API key) ----------
function heuristicCV(text, name, lang = 'en') {
  const t = text || '';
  const yearsM = t.match(/(\d{1,2})\s*(?:\+|\s)?\s*(?:years?|yrs?|лет|год[аиов]?|рок[иуів]+)/i);
  const certs = [];
  for (const c of ['STCW', 'COC', 'CoC', 'GMDSS', 'DCE', 'High Voltage', 'Tanker endorsement', 'ECDIS', 'BOSIET']) {
    if (new RegExp(`\\b${c}\\b`, 'i').test(t)) certs.push(c);
  }
  let english = '';
  const em = t.match(/english[^.]*?(fluent|good|intermediate|advanced|marlins?\s*\d+|basic)/i);
  if (em) english = em[1];
  const ranks = extractRanks(t);
  const vessels = extractVessels(t);
  const years = yearsM ? Number(yearsM[1]) : 0;
  const shoreRoles = suggestShoreRoles(ranks, t, vessels, years);
  const nameParts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return {
    name: name || '',
    first_name: nameParts[0] || '',
    last_name: nameParts.slice(1).join(' ') || '',
    nationality: '',
    country: '',
    summary: t.replace(/\s+/g, ' ').trim().slice(0, 240),
    years,
    english,
    certificates: [...new Set(certs)],
    last_vessels: [],
    ranks,
    vessels,
    shore_roles: shoreRoles,
    shore_summary: shoreRoles.length ? shoreSummaryText(lang, shoreRoles) : '',
    salary_min: extractSalary(t),
    contacts: extractContacts(t),
    raw_text: t,
  };
}

function shoreSummaryText(lang, ids) {
  const roles = ids.map((id) => SHORE_LABEL[id]).join(', ');
  const tpl = {
    en: `Based on your sea experience, these shore roles fit: ${roles}.`,
    uk: `На основі морського досвіду підходять берегові ролі: ${roles}.`,
    ru: `На основе морского опыта подходят береговые роли: ${roles}.`,
  };
  return tpl[lang] || tpl.en;
}

// Map sailing ranks to plausible shore roles via the shared transition matrix
// (used when no API key is set, and merged with the AI result otherwise).
// Honours the seniority gate, so a junior rating won't get senior shore roles.
function suggestShoreRoles(ranks, text, vessels = [], years = 0) {
  const set = new Set(extractShoreRoles(text)); // anything explicitly mentioned
  for (const role of deriveShoreTargets({ ranks, vessels, years }).keys()) set.add(role);
  return [...set];
}

function heuristicMessage(cv, ranks, vessel, lang) {
  const pos = ranks || 'the advertised position';
  const where = vessel ? ` (${vessel})` : '';
  const yrs = cv.years ? ` with ${cv.years} years of sea experience` : '';
  const name = cv.name || 'A seafarer';
  const tail = Object.entries(cv.contacts || {})
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  const en = `Dear Sir/Madam,\n\nI would like to apply for ${pos}${where}. My name is ${name}${yrs}. ${cv.summary || ''}\n\nI am ready to join and can provide all documents on request. ${tail ? 'Contacts: ' + tail + '.' : ''}\n\nBest regards,\n${name}`;
  const ru = `Здравствуйте,\n\nХочу подать заявку на позицию ${pos}${where}. Меня зовут ${name}${cv.years ? ', стаж ' + cv.years + ' лет' : ''}. ${cv.summary || ''}\n\nГотов приступить, документы предоставлю по запросу. ${tail ? 'Контакты: ' + tail + '.' : ''}\n\nС уважением,\n${name}`;
  const uk = `Доброго дня,\n\nХочу подати заявку на позицію ${pos}${where}. Мене звати ${name}${cv.years ? ', стаж ' + cv.years + ' років' : ''}. ${cv.summary || ''}\n\nГотовий приступити, документи надам за запитом. ${tail ? 'Контакти: ' + tail + '.' : ''}\n\nЗ повагою,\n${name}`;
  return { uk, en, ru }[lang] || en;
}
