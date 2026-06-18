// Maritime vocabulary + extractors. Ranks and vessel types are English
// everywhere (industry standard), so they need no translation. Patterns cover
// English abbreviations plus common RU/UA spellings found in vacancy posts.

// Unicode-aware "word boundary": JS \b is ASCII-only and silently fails on
// Cyrillic, so \b...\b never matched RU/UA terms. Lookarounds on \p{L}\d fix
// that while still protecting Latin abbreviations (e.g. "ab" inside "cab").
const W = (core) => new RegExp(`(?<![\\p{L}\\d])(?:${core})(?![\\p{L}\\d])`, 'iu');

export const RANKS = [
  { id: 'master',          label: 'Master',             re: W('master|captain|кап[іи]тан[а-яёіїє]*') },
  { id: 'chief_officer',   label: 'Chief Officer',      re: W('chief\\s*officer|chief\\s*mate|c\\s*/?\\s*o|ст\\.?\\s*пом[а-яёіїє]*|старпом[а-яёіїє]*') },
  { id: 'second_officer',  label: '2nd Officer',        re: W('2-?nd\\s*officer|second\\s*officer|2\\s*/?\\s*o') },
  { id: 'third_officer',   label: '3rd Officer',        re: W('3-?rd\\s*officer|third\\s*officer|3\\s*/?\\s*o') },
  { id: 'deck_cadet',      label: 'Deck Cadet',         re: W('deck\\s*cadet') },
  { id: 'chief_engineer',  label: 'Chief Engineer',     re: W('chief\\s*engineer|c\\s*/?\\s*e|стармех[а-яёіїє]*|старш[а-яёіїє]*\\s*механ[а-яёіїє]*') },
  { id: 'second_engineer', label: '2nd Engineer',       re: W('2-?nd\\s*engineer|second\\s*engineer|2\\s*/?\\s*e') },
  { id: 'third_engineer',  label: '3rd Engineer',       re: W('3-?rd\\s*engineer|third\\s*engineer|3\\s*/?\\s*e') },
  { id: 'fourth_engineer', label: '4th Engineer',       re: W('4-?th\\s*engineer|fourth\\s*engineer|4\\s*/?\\s*e') },
  { id: 'eto',             label: 'ETO / Electrician',  re: W('eto|electro.?technical|electrician|электрик[а-яёіїє]*|електрик[а-яёіїє]*') },
  { id: 'engine_cadet',    label: 'Engine Cadet',       re: W('engine\\s*cadet') },
  { id: 'bosun',           label: 'Bosun',              re: W('bosun|boatswain|боцман[а-яёіїє]*') },
  { id: 'ab',              label: 'AB (Able Seaman)',   re: W('ab|able\\s*seaman|deckhand|deck\\s*hand|матрос[а-яёіїє]*|палубн[а-яёіїє]*') },
  { id: 'os',              label: 'OS (Ord. Seaman)',   re: W('os|ordinary\\s*seaman') },
  { id: 'fitter',          label: 'Fitter / Welder',    re: W('fitter|welder|токар[а-яёіїє]*') },
  { id: 'oiler',           label: 'Oiler / Motorman',   re: W('oiler|motorman|wiper|моторист[а-яёіїє]*') },
  { id: 'pumpman',         label: 'Pumpman',            re: W('pumpman|pump\\s*man|помпов[а-яёіїє]*') },
  { id: 'cook',            label: 'Cook',               re: W('cook|chef|galley|кок|кух[а-яёіїє]*|повар[а-яёіїє]*|камбуз') },
  { id: 'steward',         label: 'Steward / Catering', re: W('steward(?:ess)?|messman|catering|стюард[а-яёіїє]*|оф[іи]ц[іи]ант[а-яёіїє]*|waiter|bartender|barman|бармен[а-яёіїє]*') },
];

// Ordered most-specific first so generic "tanker" doesn't shadow LNG/chemical.
export const VESSELS = [
  { id: 'gas',       label: 'Gas (LNG/LPG)',       re: W('lng|lpg|gas\\s*carrier|газовоз[а-яёіїє]*') },
  { id: 'chemical',  label: 'Chemical Tanker',     re: W('chemical|chem\\.?\\s*tanker|х[іи]мовоз[а-яёіїє]*') },
  { id: 'oil',       label: 'Oil/Product Tanker',  re: W('oil\\s*tanker|crude|product\\s*tanker|нефтеналив[а-яёіїє]*') },
  { id: 'tanker',    label: 'Tanker',              re: W('tanker|танкер[а-яёіїє]*') },
  { id: 'bulk',      label: 'Bulk Carrier',        re: W('bulk|bulker|балкер[а-яёіїє]*') },
  { id: 'container', label: 'Container',           re: W('container|контейнеровоз[а-яёіїє]*') },
  { id: 'reefer',    label: 'Reefer',              re: W('reefer|рефриж[а-яёіїє]*') },
  { id: 'roro',      label: 'RoRo / Car Carrier',  re: W('ro-?ro|pctc|car\\s*carrier|автовоз[а-яёіїє]*') },
  { id: 'passenger', label: 'Passenger / Cruise',  re: W('passenger|cruise|ferry|круиз[а-яёіїє]*|паром[а-яёіїє]*|пас+ажир[а-яёіїє]*') },
  { id: 'offshore',  label: 'Offshore (OSV)',      re: W('offshore|osv|ahts|psv|platform\\s*supply') },
  { id: 'fishing',   label: 'Fishing / Trawler',   re: W('fishing|trawler|seiner|fish\\s*carrier|краболов[а-яёіїє]*|р[иы]болов[а-яёіїє]*|траулер[а-яёіїє]*|сейнер[а-яёіїє]*') },
  { id: 'gencargo',  label: 'General Cargo / MPP',  re: W('general\\s*cargo|gen\\.?\\s*cargo|multi-?purpose|mpp|сухогруз[а-яёіїє]*') },
  { id: 'tug',       label: 'Tug',                 re: W('tug|буксир[а-яёіїє]*') },
  { id: 'yacht',     label: 'Yacht',               re: W('yacht|яхт[а-яёіїє]*') },
];

export const RANK_LABEL = Object.fromEntries(RANKS.map((r) => [r.id, r.label]));
export const VESSEL_LABEL = Object.fromEntries(VESSELS.map((v) => [v.id, v.label]));

// Seniority tier per rank (1 = junior rating/cadet … 5 = master/chief eng).
// Used to order matches around the seafarer's own level.
export const RANK_TIER = {
  master: 5, chief_engineer: 5,
  chief_officer: 4, second_engineer: 4,
  second_officer: 3, third_engineer: 3, eto: 3,
  third_officer: 2, fourth_engineer: 2, bosun: 2, fitter: 2, pumpman: 2, cook: 2,
  deck_cadet: 1, engine_cadet: 1, ab: 1, os: 1, oiler: 1, steward: 1,
};
export const rankTier = (id) => RANK_TIER[id] || 3;

// Coarse joining region, detected from the posting text (best-effort).
export const REGIONS = [
  { id: 'europe',      label: 'Europe',      re: W('europe|european|mediterranean|baltic|north\\s*sea|black\\s*sea|rotterdam|hamburg|antwerp|gibraltar|piraeus|європ|европ|середземн|средиземн|балт|чорн|черн|роттердам|гамбург|одес') },
  { id: 'asia',        label: 'Asia',        re: W('asia|singapore|shanghai|hong\\s*kong|korea|japan|philippines|manila|china|india|азі[яй]|ази[яй]|сінгапур|сингапур|китай|коре[яй]|япон|філіппін|филиппин|індія|индия') },
  { id: 'middle_east', label: 'Middle East', re: W('middle\\s*east|persian\\s*gulf|fujairah|jebel\\s*ali|uae|dubai|qatar|saudi|oman|бл[іи]жн|перс|фуджейра|оае|оаэ|дубай|катар') },
  { id: 'americas',    label: 'Americas',    re: W('usa|united\\s*states|u\\.?s\\.?a|brazil|panama|houston|new\\s*orleans|gulf\\s*of\\s*mexico|америк|сша|бразил|панам|хьюстон') },
  { id: 'africa',      label: 'Africa',      re: W('africa|nigeria|lagos|egypt|suez|south\\s*africa|африк|нігері|нигери|єгипет|египет|суец|суэц') },
];
export const REGION_LABEL = Object.fromEntries(REGIONS.map((r) => [r.id, r.label]));
export function extractRegion(text) {
  const t = text || '';
  const hit = REGIONS.find((r) => r.re.test(t));
  return hit ? hit.id : null;
}

export function extractRanks(text) {
  const t = text || '';
  return RANKS.filter((r) => r.re.test(t)).map((r) => r.id);
}

export function extractVessel(text) {
  const t = text || '';
  const hit = VESSELS.find((v) => v.re.test(t));
  return hit ? hit.id : null;
}

// All vessel types mentioned (for a CV, which can span several).
export function extractVessels(text) {
  const t = text || '';
  return VESSELS.filter((v) => v.re.test(t)).map((v) => v.id);
}

// Onshore / shore-based roles a seafarer can transition into. Used for the
// "ashore" career mode: AI maps sea experience to these, and shore vacancies
// are tagged with whichever roles their text matches.
export const SHORE_ROLES = [
  { id: 'superintendent',  label: 'Superintendent',                re: /\b(superintendent|tech(nical)?\s*super|marine\s*super|port\s*super)\b/i },
  { id: 'port_engineer',   label: 'Port Engineer',                 re: /\bport\s*engineer\b/i },
  { id: 'surveyor',        label: 'Marine Surveyor / Inspector',   re: /\b(surveyor|ship\s*inspector|marine\s*inspector|class\s*surveyor|vetting)\b/i },
  { id: 'crewing_manager', label: 'Crewing / Manning Manager',     re: /\b(crewing|manning|crew\s*manager|personnel\s*manager)\b/i },
  { id: 'fleet_manager',   label: 'Fleet / Ship Manager',          re: /\b(fleet\s*manager|ship\s*manager|technical\s*manager|operations\s*manager|marine\s*operations)\b/i },
  { id: 'qhse',            label: 'HSE / QHSE / DPA',               re: /\b(qhse|hse|dpa|safety\s*officer|ism|quality\s*manager)\b/i },
  { id: 'port_agent',      label: 'Port / Ship Agent',             re: /\b(port\s*agent|ship\s*agent|port\s*captain|husbandry)\b/i },
  { id: 'logistics',       label: 'Logistics / Supply Chain',      re: /\b(logistics|supply\s*chain|freight\s*forward|forwarding|warehouse\s*manager)\b/i },
  { id: 'marine_insurance', label: 'Marine Insurance / P&I',       re: /\b(marine\s*insurance|p&i|claims\s*handler|underwrit)\b/i },
  { id: 'instructor',      label: 'Instructor / Trainer',          re: /\b(instructor|trainer|simulator|lecturer|training\s*officer|assessor)\b/i },
  { id: 'naval_architect', label: 'Naval Architect / Designer',    re: /\b(naval\s*architect|design\s*engineer|draughtsman|draftsman)\b/i },
  { id: 'shipbroker',      label: 'Shipbroker / Chartering',       re: /\b(shipbroker|ship\s*broker|charter(ing)?|chartering\s*manager)\b/i },
  { id: 'shore_technician', label: 'Service / Commissioning Eng.', re: /\b(service\s*engineer|commissioning|field\s*engineer|shore\s*technician|maintenance\s*engineer)\b/i },
  { id: 'port_operations', label: 'Port / Terminal Operations',    re: /\b(terminal\s*operat|port\s*operat|stevedore|harbou?r\s*master|cargo\s*operat)\b/i },
];
export const SHORE_LABEL = Object.fromEntries(SHORE_ROLES.map((r) => [r.id, r.label]));

export function extractShoreRoles(text) {
  const t = text || '';
  return SHORE_ROLES.filter((r) => r.re.test(t)).map((r) => r.id);
}

// ───────────────────────── Career-transition matrices ─────────────────────────
// Research-backed (Seaplify / Martide / Marine Insight 2026). Two directions:
//   SEA → SHORE: a seafarer's rank → realistic shore roles they can move into.
//   SHORE → SEA: a shore role → the sea ranks it implies (CoC-aware: roles
//                without a Certificate-of-Competency basis map to nothing).
//
// Weights: primary transition = 2, secondary (possible) = 1. Vessel experience
// adds +1 but only to roles already derived from rank (so a tanker AB doesn't
// suddenly "qualify" as a surveyor). Explicit choices/CV roles get weight 3 in
// the server before these are merged in.

// Shore roles that realistically need a senior officer/engineer (or real sea
// time). Gated below so a junior rating never matches Superintendent/DPA jobs.
export const SENIOR_SHORE = new Set([
  'superintendent', 'port_engineer', 'fleet_manager', 'qhse',
  'surveyor', 'port_agent', 'shipbroker', 'marine_insurance', 'naval_architect',
]);

const SEA_TO_SHORE = {
  master:          { primary: ['superintendent', 'surveyor', 'port_agent', 'qhse'], secondary: ['fleet_manager', 'crewing_manager', 'instructor', 'shipbroker', 'marine_insurance'] },
  chief_officer:   { primary: ['superintendent', 'surveyor', 'port_agent', 'qhse'], secondary: ['fleet_manager', 'crewing_manager', 'instructor', 'port_operations'] },
  second_officer:  { primary: ['crewing_manager', 'port_operations', 'surveyor'],   secondary: ['logistics', 'instructor'] },
  third_officer:   { primary: ['crewing_manager', 'port_operations'],               secondary: ['logistics', 'surveyor'] },
  deck_cadet:      { primary: ['port_operations', 'logistics'],                      secondary: ['crewing_manager'] },
  chief_engineer:  { primary: ['superintendent', 'port_engineer', 'fleet_manager', 'qhse'], secondary: ['surveyor', 'shore_technician', 'instructor'] },
  second_engineer: { primary: ['port_engineer', 'superintendent', 'shore_technician'], secondary: ['qhse', 'fleet_manager'] },
  third_engineer:  { primary: ['shore_technician', 'port_engineer'],                 secondary: ['qhse', 'surveyor'] },
  fourth_engineer: { primary: ['shore_technician'],                                  secondary: ['port_engineer'] },
  eto:             { primary: ['shore_technician'],                                  secondary: ['surveyor', 'port_engineer'] },
  engine_cadet:    { primary: ['shore_technician'],                                  secondary: [] },
  bosun:           { primary: ['port_operations', 'crewing_manager'],                secondary: ['surveyor'] },
  ab:              { primary: ['port_operations', 'logistics'],                      secondary: ['crewing_manager'] },
  os:              { primary: ['port_operations', 'logistics'],                      secondary: [] },
  fitter:          { primary: ['shore_technician'],                                  secondary: ['port_engineer'] },
  oiler:           { primary: ['shore_technician'],                                  secondary: [] },
  pumpman:         { primary: ['port_operations', 'shore_technician'],               secondary: [] },
  cook:            { primary: [],                                                    secondary: [] }, // no maritime shore path → web-search only
  steward:         { primary: [],                                                    secondary: [] }, // hospitality ashore isn't maritime — web-search only
};

// Vessel experience nudges certain shore roles (added only to existing targets).
const VESSEL_SHORE_BOOST = {
  gas: ['surveyor', 'port_operations', 'marine_insurance'],
  chemical: ['surveyor', 'port_operations', 'marine_insurance'],
  oil: ['surveyor', 'port_operations', 'marine_insurance'],
  tanker: ['surveyor', 'port_operations', 'marine_insurance'],
  offshore: ['shore_technician', 'surveyor'],
  passenger: ['crewing_manager'],
  container: ['port_operations', 'surveyor', 'logistics'],
  bulk: ['port_operations', 'surveyor', 'logistics'],
  gencargo: ['port_operations', 'logistics'],
  reefer: ['port_operations', 'logistics'],
  roro: ['port_operations', 'logistics'],
  fishing: ['port_operations'],
  tug: ['port_operations'],
  yacht: ['crewing_manager'],
};

// Reverse map: a shore role → sea ranks it can return to. Only roles that imply
// a Certificate of Competency (held by ex-officers/ratings) get a sea path;
// pure-office roles (logistics, insurance, broker, naval architect) map to none
// — you'd need a cadetship, which we don't fabricate.
const SHORE_TO_SEA = {
  superintendent:  ['chief_engineer', 'master'],
  port_engineer:   ['chief_engineer', 'second_engineer'],
  surveyor:        ['master', 'chief_engineer'],
  fleet_manager:   ['master', 'chief_engineer'],
  qhse:            ['master', 'chief_officer', 'chief_engineer'],
  port_agent:      ['master', 'chief_officer'],
  crewing_manager: ['second_officer', 'third_officer'],
  instructor:      ['master', 'chief_engineer'],
  shore_technician: ['fitter', 'oiler', 'eto'],
  port_operations: ['bosun', 'ab'],
  logistics:       [],
  marine_insurance: [],
  shipbroker:      [],
  naval_architect: [],
};

// SEA → SHORE: given a seafarer's profile, return Map(shoreRoleId → weight).
// Senior shore roles are gated unless the user is a senior officer/engineer
// (rank tier ≥ 4) or has ≥ 5 years at sea.
export function deriveShoreTargets({ ranks = [], vessels = [], years = 0 } = {}) {
  const map = new Map();
  const userTier = ranks.length ? Math.max(...ranks.map(rankTier)) : 0;
  const senior = userTier >= 4 || years >= 5;
  const add = (role, w) => {
    if (SENIOR_SHORE.has(role) && !senior) return; // seniority gate
    if ((map.get(role) || 0) < w) map.set(role, w);
  };
  for (const r of ranks) {
    const m = SEA_TO_SHORE[r];
    if (!m) continue;
    for (const role of m.primary) add(role, 2);
    for (const role of m.secondary) add(role, 1);
  }
  // Vessel boost only strengthens roles already on the list.
  for (const v of vessels) {
    for (const role of VESSEL_SHORE_BOOST[v] || []) {
      if (map.has(role)) map.set(role, map.get(role) + 1);
    }
  }
  return map;
}

// SHORE → SEA: given shore roles, return Map(seaRankId → weight).
export function deriveSeaTargets({ shoreRoles = [] } = {}) {
  const map = new Map();
  for (const sr of shoreRoles) {
    for (const rank of SHORE_TO_SEA[sr] || []) {
      if ((map.get(rank) || 0) < 2) map.set(rank, 2);
    }
  }
  return map;
}

// Which of the user's sea ranks led to a given shore role (for "Master → …").
export function shoreFromRank(role, ranks = []) {
  return ranks.find((r) => {
    const m = SEA_TO_SHORE[r];
    return m && (m.primary.includes(role) || m.secondary.includes(role));
  }) || null;
}
// Which shore role led to a given sea rank (reverse, for "… → AB").
export function seaFromShore(rank, shoreRoles = []) {
  return shoreRoles.find((sr) => (SHORE_TO_SEA[sr] || []).includes(rank)) || null;
}

// ───────────────────────── Content-based sea/shore classifier ─────────────────
// A vacancy's kind must follow its CONTENT, not the feed it came from — a
// "careers" feed still carries plenty of onboard contracts. Onboard signals win
// (join/sign-on/contract months/rotation); office signals + shore-role keywords
// mark a true shore job. Falls back to the source hint when ambiguous.
const SEA_SIGNAL = /(?:on\s*board|onboard|sign[\s-]*on|joining\b|join\s+(?:the\s+)?(?:vessel|ship|crew)|crew\s*change|\b\d{1,2}\s*(?:\+\/-\s*\d\s*)?months?\s*(?:contract|on\s*board|on\/off|rotation)|\brotation\b|embark|sea\s*time|joining\s*date)/i;
const SHORE_SIGNAL = /(?:shore[\s-]*based|office[\s-]*based|based\s+in\b|head\s*office|\bashore\b|monday\s*to\s*friday|9\s*to\s*5|permanent\s+(?:shore|office|position|role)|relocation\s+package|hybrid\b|fully\s+remote)/i;

export function classifyKind(text, fallback = 'sea') {
  const t = text || '';
  const seaHit = SEA_SIGNAL.test(t);
  const shoreRoles = extractShoreRoles(t);
  const shoreHit = SHORE_SIGNAL.test(t);
  const hasRankVessel = extractRanks(t).length > 0 || !!extractVessel(t);
  // A clear onboard-contract posting is a sea job, whatever feed it came from.
  if (seaHit && hasRankVessel && shoreRoles.length === 0) return 'sea';
  // An office/shore-role posting with no onboard signal is a shore job.
  if (shoreRoles.length > 0 && !seaHit) return 'shore';
  if (shoreHit && !seaHit) return 'shore';
  return fallback;
}

export function extractSalary(text) {
  const t = text || '';
  let max = 0;
  // Currency-before form ("$9,250", "USD 9.250") OR currency-after form
  // ("9250 USD"). The after-form forbids a trailing "." so a build year like
  // "…DWT, 2010. USD 9,250…" can't masquerade as a salary and swallow the USD.
  const re = /(?:\$|usd|eur|€)\s*([\d][\d.,]{2,7})|\b([\d][\d,]{2,6})\s*(?:\$|usd|€)/gi;
  let m;
  while ((m = re.exec(t))) {
    const num = (m[1] || m[2] || '').replace(/[.,\s]/g, '');
    const val = parseInt(num, 10);
    if (val >= 400 && val <= 60000 && val > max) max = val;
  }
  return max;
}
