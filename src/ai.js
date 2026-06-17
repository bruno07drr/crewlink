import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC_API_KEY, AI_MODEL } from './config.js';
import {
  RANKS, VESSELS, SHORE_ROLES,
  RANK_LABEL, VESSEL_LABEL, SHORE_LABEL,
  extractRanks, extractVessel, extractVessels, extractSalary, extractShoreRoles,
} from './extract.js';
import { extractContacts } from './contacts.js';

const client = ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY }) : null;
export const aiEnabled = !!client;

const RANK_IDS = RANKS.map((r) => r.id);
const VESSEL_IDS = VESSELS.map((v) => v.id);
const SHORE_IDS = SHORE_ROLES.map((r) => r.id);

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
  required: ['name', 'summary', 'years', 'english', 'certificates', 'last_vessels', 'ranks', 'vessels', 'shore_roles', 'shore_summary', 'salary_min', 'contacts'],
};

function firstText(resp) {
  const b = (resp.content || []).find((x) => x.type === 'text');
  return b ? b.text : '';
}

// Turn a seafarer's free-text story into a structured CV. Falls back to the
// regex extractors when no API key is configured.
const LANG_NAME = { en: 'English', uk: 'Ukrainian', ru: 'Russian' };

export async function extractCV(text, name = '', lang = 'en') {
  if (!client) return heuristicCV(text, name, lang);
  const langName = LANG_NAME[lang] || 'English';
  const system =
    'You build structured maritime CVs from a seafarer\'s free-text description. ' +
    'Map ranks and vessel types to the provided canonical id lists only. ' +
    'For ranks, include only positions the person has actually held or is clearly qualified for — never add adjacent or junior ranks they did not mention. ' +
    'Also infer shore_roles: onshore jobs this person could realistically move into given their sea experience (even if they did not ask), from the shore id list. ' +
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
  const langName = { uk: 'Ukrainian', en: 'English', ru: 'Russian' }[lang] || 'English';
  try {
    const resp = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 500,
      system:
        `Write a concise, professional job application message from a seafarer to a crewing recruiter, in ${langName}. ` +
        '4-6 sentences. Mention the position, the seafarer\'s relevant rank/experience and readiness. ' +
        'Polite, direct, no markdown, ready to send as-is. End with the contact details if provided.',
      messages: [
        {
          role: 'user',
          content:
            `Vacancy: ${ranks || vacancy.title}${vessel ? ' on ' + vessel : ''}` +
            `${vacancy.salary ? ', ~$' + vacancy.salary + '/mo' : ''}.\n` +
            `Applicant: ${cv.name || 'Seafarer'}, ${cv.years || '?'} yrs experience. ` +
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
  const shoreRoles = suggestShoreRoles(ranks, t);
  return {
    name: name || '',
    summary: t.replace(/\s+/g, ' ').trim().slice(0, 240),
    years: yearsM ? Number(yearsM[1]) : 0,
    english,
    certificates: [...new Set(certs)],
    last_vessels: [],
    ranks,
    vessels: extractVessels(t),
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

// Map sailing ranks to plausible shore roles (used when no API key is set).
function suggestShoreRoles(ranks, text) {
  const set = new Set(extractShoreRoles(text)); // anything explicitly mentioned
  const eng = ranks.some((r) => /engineer|eto|fitter|oiler|pumpman/.test(r));
  const deck = ranks.some((r) => /master|officer|bosun|ab|os|cadet/.test(r));
  if (eng) ['superintendent', 'port_engineer', 'shore_technician', 'qhse'].forEach((x) => set.add(x));
  if (deck) ['superintendent', 'surveyor', 'port_agent', 'crewing_manager'].forEach((x) => set.add(x));
  ['crewing_manager', 'instructor'].forEach((x) => set.add(x));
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
