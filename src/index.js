import './quiet.js';
import { BOT_TOKEN, PUBLIC_URL } from './config.js';
import { bot } from './bot.js';
import { createServer } from './server.js';
import { runRefresh, startScheduler } from './scheduler.js';
import { reclassifyKinds } from './db.js';

// Fill vacancies and start the Mini App web server (always — the web UI is
// useful on its own and testable without a bot token).
console.log('Filling vacancies on startup…');
await runRefresh(null, (m) => console.log('[startup]', m));

// Re-tag stored vacancies by content (sea vs shore) so older feed-tagged rows
// stop leaking onboard contracts into the shore list.
const reclassified = reclassifyKinds();
if (reclassified) console.log(`[startup] reclassified ${reclassified} vacancies by content`);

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
