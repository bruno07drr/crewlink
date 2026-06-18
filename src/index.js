import './quiet.js';
import { BOT_TOKEN, PUBLIC_URL } from './config.js';
import { bot } from './bot.js';
import { createServer } from './server.js';
import { runRefresh, startScheduler } from './scheduler.js';
import { reclassifyKinds, selectUntagged, updateVacancyTags, untaggedCount } from './db.js';
import { tagVacancy, aiEnabled } from './ai.js';

// Fill vacancies and start the Mini App web server (always — the web UI is
// useful on its own and testable without a bot token).
console.log('Filling vacancies on startup…');
await runRefresh(null, (m) => console.log('[startup]', m));

// Re-tag stored vacancies by content (sea vs shore) so older feed-tagged rows
// stop leaking onboard contracts into the shore list.
const reclassified = reclassifyKinds();
if (reclassified) console.log(`[startup] reclassified ${reclassified} vacancies by content`);

// AI vacancy understanding (background, non-blocking): Claude reads each posting
// once and caches structured tags in the row, so matching runs on semantic data.
// Cheap — once per posting, taxonomy prompt-cached, regex baseline as fallback.
async function tagPass(limit) {
  if (!aiEnabled) return 0;
  let tagged = 0;
  for (const r of selectUntagged(limit)) {
    try {
      updateVacancyTags(r.id, await tagVacancy(`${r.title}\n${r.raw_text}`));
      tagged++;
    } catch {
      /* leave untagged; a later pass retries */
    }
  }
  return tagged;
}
if (aiEnabled) {
  const pending = untaggedCount();
  if (pending) console.log(`[ai] tagging ${pending} vacancies in the background…`);
  // Fire-and-forget initial backfill, then keep newly-fetched postings tagged.
  tagPass(1000).then((n) => n && console.log(`[ai] tagged ${n} vacancies`));
  setInterval(() => {
    tagPass(50).then((n) => n && console.log(`[ai] tagged ${n} new vacancies`));
  }, 5 * 60 * 1000).unref?.();
}

const hasToken = !!BOT_TOKEN;
const server = createServer(hasToken ? bot : null);

if (!hasToken) {
  console.warn('\n⚠️  BOT_TOKEN not set — running the Mini App server only (no Telegram bot).');
  console.warn('   Add BOT_TOKEN to .env to enable the bot, alerts, and Stars payments.\n');
} else {
  startScheduler(bot);

  await bot.api.setMyCommands([
    { command: 'menu', description: 'Menu / Меню' },
    { command: 'find', description: 'Find jobs / Пошук вакансій' },
    { command: 'help', description: 'Help / Допомога' },
  ]);

  // Point the chat's menu button at the Mini App, if a public URL is set.
  if (PUBLIC_URL) {
    try {
      await bot.api.setChatMenuButton({
        menu_button: { type: 'web_app', text: 'CrewLink', web_app: { url: PUBLIC_URL } },
      });
    } catch (e) {
      console.error('setChatMenuButton:', e.message);
    }
  }

  process.once('SIGINT', () => { bot.stop(); server.close(); });
  process.once('SIGTERM', () => { bot.stop(); server.close(); });

  await bot.start({
    onStart: (info) => console.log(`\n⚓️ CrewLink @${info.username} is running. Press Ctrl+C to stop.\n`),
  });
}
