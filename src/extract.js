// Maritime vocabulary + extractors. Ranks and vessel types are English
// everywhere (industry standard), so they need no translation. Patterns cover
// English abbreviations plus common RU/UA spellings found in vacancy posts.

export const RANKS = [
  { id: 'master',          label: 'Master',             re: /\b(master|captain|кап[іи]тан)\b/i },
  { id: 'chief_officer',   label: 'Chief Officer',      re: /\b(chief\s*officer|chief\s*mate|c\s*\/?\s*o|ст\.?\s*пом|старпом)\b/i },
  { id: 'second_officer',  label: '2nd Officer',        re: /\b(2-?nd\s*officer|second\s*officer|2\s*\/?\s*o)\b/i },
  { id: 'third_officer',   label: '3rd Officer',        re: /\b(3-?rd\s*officer|third\s*officer|3\s*\/?\s*o)\b/i },
  { id: 'deck_cadet',      label: 'Deck Cadet',         re: /\b(deck\s*cadet)\b/i },
  { id: 'chief_engineer',  label: 'Chief Engineer',     re: /\b(chief\s*engineer|c\s*\/?\s*e)\b|стармех|старш[а-яёіїє]*\s*механ[а-яёіїє]*/i },
  { id: 'second_engineer', label: '2nd Engineer',       re: /\b(2-?nd\s*engineer|second\s*engineer|2\s*\/?\s*e)\b/i },
  { id: 'third_engineer',  label: '3rd Engineer',       re: /\b(3-?rd\s*engineer|third\s*engineer|3\s*\/?\s*e)\b/i },
  { id: 'fourth_engineer', label: '4th Engineer',       re: /\b(4-?th\s*engineer|fourth\s*engineer|4\s*\/?\s*e)\b/i },
  { id: 'eto',             label: 'ETO / Electrician',  re: /\b(eto|electro.?technical|electrician|электрик|електрик)\b/i },
  { id: 'engine_cadet',    label: 'Engine Cadet',       re: /\b(engine\s*cadet)\b/i },
  { id: 'bosun',           label: 'Bosun',              re: /\b(bosun|boatswain|боцман)\b/i },
  { id: 'ab',              label: 'AB (Able Seaman)',   re: /\b(ab|able\s*seaman|матрос)\b/i },
  { id: 'os',              label: 'OS (Ord. Seaman)',   re: /\b(os|ordinary\s*seaman)\b/i },
  { id: 'fitter',          label: 'Fitter / Welder',    re: /\b(fitter|welder|токар)\b/i },
  { id: 'oiler',           label: 'Oiler / Motorman',   re: /\b(oiler|motorman|wiper|моторист)\b/i },
  { id: 'pumpman',         label: 'Pumpman',            re: /\b(pumpman|pump\s*man|помпов)\b/i },
  { id: 'cook',            label: 'Cook',               re: /\b(cook|кок|кух)\b/i },
  { id: 'steward',         label: 'Steward / Messman',  re: /\b(steward|messman|стюард)\b/i },
];

// Ordered most-specific first so generic "tanker" doesn't shadow LNG/chemical.
export const VESSELS = [
  { id: 'gas',       label: 'Gas (LNG/LPG)',       re: /\b(lng|lpg|gas\s*carrier|газовоз)\b/i },
  { id: 'chemical',  label: 'Chemical Tanker',     re: /\b(chemical|chem\.?\s*tanker)\b|х[іи]мовоз/i },
  { id: 'oil',       label: 'Oil/Product Tanker',  re: /\b(oil\s*tanker|crude|product\s*tanker|нефтеналив)\b/i },
  { id: 'tanker',    label: 'Tanker',              re: /\b(tanker|танкер)\b/i },
  { id: 'bulk',      label: 'Bulk Carrier',        re: /\b(bulk|bulker|балкер)\b/i },
  { id: 'container', label: 'Container',           re: /\b(container|контейнеровоз)\b/i },
  { id: 'reefer',    label: 'Reefer',              re: /\b(reefer|рефриж)\b/i },
  { id: 'roro',      label: 'RoRo / Car Carrier',  re: /\b(ro-?ro|pctc|car\s*carrier|автовоз)\b/i },
  { id: 'passenger', label: 'Passenger / Cruise',  re: /\b(passenger|cruise|ferry|круиз|паром|пассажир)\b/i },
  { id: 'offshore',  label: 'Offshore (OSV)',      re: /\b(offshore|osv|ahts|psv|platform\s*supply)\b/i },
  { id: 'gencargo',  label: 'General Cargo / MPP',  re: /\b(general\s*cargo|gen\.?\s*cargo|multi-?purpose|mpp|сухогруз)\b/i },
  { id: 'tug',       label: 'Tug',                 re: /\b(tug|буксир)\b/i },
  { id: 'yacht',     label: 'Yacht',               re: /\b(yacht|яхта)\b/i },
];

export const RANK_LABEL = Object.fromEntries(RANKS.map((r) => [r.id, r.label]));
export const VESSEL_LABEL = Object.fromEntries(VESSELS.map((v) => [v.id, v.label]));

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
