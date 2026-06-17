// Built-in sample vacancies so the bot has something to show even with no
// network / before the first live refresh. Text mimics real postings so the
// rank / vessel / salary extractors light up.
const NOW = Date.now();
const daysAgo = (d) => new Date(NOW - d * 86400000).toISOString();

const SAMPLES = [
  {
    title: 'Master — Oil/Chemical Tanker',
    rawText:
      'Master required for Oil/Chemical Tanker, 25 000 DWT, 2014 built. Salary $11,000/month, contract 3+1 months. Joining ASAP, port Rotterdam. STCW, valid CoC required.',
    days: 0,
  },
  {
    title: 'Chief Engineer — Bulk Carrier',
    rawText:
      'Chief Engineer (C/E) for Bulk Carrier 57,000 DWT, 2010. USD 9,250 per month, 4+1 contract. Joining mid-July, MAN B&W experience preferred.',
    days: 1,
  },
  {
    title: '2nd Officer — Container ship',
    rawText:
      '2nd Officer / 2/O wanted for Container vessel 4500 TEU. $4,800/mo, 6 months contract. ECDIS certificate, good English. Join Singapore.',
    days: 1,
  },
  {
    title: '2nd Engineer — LNG Carrier',
    rawText:
      '2nd Engineer for LNG carrier. Gas tanker experience required. Salary $8,000 month, 4 months on/off. Joining August.',
    days: 2,
  },
  {
    title: 'AB / Able Seaman — General Cargo',
    rawText:
      'Able Seaman (AB) for General Cargo / MPP vessel. $1,900 per month, 6+1 months. STCW, matros documents. Join Hamburg.',
    days: 3,
  },
  {
    title: 'ETO — Cruise / Passenger',
    rawText:
      'ETO (Electro-technical officer) for Passenger / cruise ship. $5,500/month. 4 month contract. High Voltage certificate required.',
    days: 4,
  },
  {
    title: 'Chief Officer — Product Tanker',
    rawText:
      'Chief Officer (C/O) for Product Tanker 50,000 DWT. Salary $7,500 per month, 4+2. DCE/Tanker endorsement. Joining Fujairah.',
    days: 5,
  },
  {
    title: 'Cook — Offshore OSV',
    rawText:
      'Ship Cook for Offshore OSV / PSV. $2,400 month, 5 weeks on/off rotation. Catering experience offshore preferred. Join Aberdeen.',
    days: 6,
  },
];

// Onshore samples — shore-based roles for seafarers moving to land.
const SHORE_SAMPLES = [
  {
    title: 'Technical Superintendent — Tanker fleet (office)',
    rawText:
      'Technical Superintendent for an oil/chemical tanker fleet. Ex-sailing Chief/2nd Engineer welcome. Office-based, occasional vessel visits. Manage maintenance, dry-docks, budgets. Location Hamburg / remote.',
    days: 1,
  },
  {
    title: 'Marine Surveyor / Ship Inspector',
    rawText:
      'Marine Surveyor for cargo and condition surveys. Former deck/engine officers with class or vetting background preferred. Ship inspection, reports. Rotterdam.',
    days: 2,
  },
  {
    title: 'Crewing Manager',
    rawText:
      'Crewing / Manning Manager in a ship management office. Ex-seafarers strongly preferred. Plan crew changes, certificates, compliance. Odessa / remote.',
    days: 3,
  },
  {
    title: 'QHSE / DPA Officer',
    rawText:
      'QHSE and DPA officer for a shipping company. ISM, internal audits, safety. Sailing Master/C/O experience a plus. Shore position.',
    days: 4,
  },
  {
    title: 'Port Engineer',
    rawText:
      'Port Engineer to supervise repairs and maintenance in port. Background as a sailing engineer required. Coordinate with superintendents and yards.',
    days: 5,
  },
  {
    title: 'Maritime Instructor / Simulator Trainer',
    rawText:
      'Instructor / simulator trainer at a maritime training centre. Experienced officers welcome to teach cadets. Lecturer role, shore-based.',
    days: 6,
  },
];

export async function fetchSeed(source) {
  const list = source?.kind === 'shore' ? SHORE_SAMPLES : SAMPLES;
  const prefix = source?.kind === 'shore' ? 'shore-sample' : 'sample';
  return list.map((s, i) => ({
    externalId: `${prefix}-${i + 1}`,
    url: 'https://maritime-union.com/',
    title: s.title,
    rawText: s.rawText,
    postedAt: daysAgo(s.days),
  }));
}
