// Manual one-shot: pull all sources, store, print stats. No bot token needed.
//   npm run refresh
import './quiet.js';
import { refreshAll } from './sources/index.js';
import { db, stats } from './db.js';

const created = await refreshAll((m) => console.log(m));
console.log(`\nNew vacancies this run: ${created.length}`);
const s = stats();
console.log(`Total vacancies: ${s.vac}`);
console.log('By source:');
for (const row of s.bySource) console.log(`  ${row.source}: ${row.n}`);

// Close SQLite and let the event loop drain naturally. (Calling process.exit()
// here can trip a libuv assertion on Windows while sockets are still closing.)
db.close();
process.exitCode = 0;
