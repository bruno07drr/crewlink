import './quiet.js';
import { BOT_TOKEN, PUBLIC_URL } from './config.js';
import { bot } from './bot.js';
import { createServer } from './server.js';
import { runRefresh, startScheduler } from './scheduler.js';
import { reclassifyKinds, reExtractRanks, pruneNonMaritimeApi, pruneScam, selectUntagged, updateVacancyTags, untaggedCount } from './db.js';
import { tagVacancy, aiEnabled } from './ai.js';

// Start the Mini App web server IMMEDIATELY so the port is reachable in <1s; the
// heavy initial data refresh runs in the BACKGROUND. (Blocking the listen on a
// long refresh made the watchdog think the server was down and spawn duplicate
// node processes → Telegram 409 conflicts.)
const hasToken = !!BOT_TOKEN;
const server = createServer(hasToken ? bot : null);
console.log(`Mini App server on http://localhost:${process.env.PORT || 8080} — filling vacancies in the background…`);

// Refresh sources, then reclassify / re-extract / prune — all non-blocking.
(async () => {
  await runRefresh(null, (m) => console.log('[startup]', m));
  const reclassified = reclassifyKinds();
  if (reclassified) console.log(`[startup] reclassified ${reclassified} vacancies by content`);
  const reranked = reExtractRanks();
  if (reranked) console.log(`[startup] re-extracted ranks on ${reranked} vacancies`);
  const pruned = pruneNonMaritimeApi();
  if (pruned) console.log(`[startup] pruned ${pruned} non-maritime API vacancies`);
  const descammed = pruneScam();
  if (descammed) console.log(`[startup] pruned ${descammed} scam / fake-credential vacancies`);
})().catch((e) => console.error('[startup] background refresh failed:', e.message));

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

  // Bot profile copy shown before the user taps Start (description) and in the
  // bot's profile / chat list (short_description). Maritime-wide, not just
  // "for seafarers". Localized; the default (no language_code) is the fallback.
  const DESCRIPTIONS = {
    default: 'Jobs across the whole maritime world — at sea, in port, and ashore. Vessel contracts, port & terminal work, shore-based roles, offshore and catering, gathered from many sources and matched to you. Tell it about yourself and it builds your profile and finds roles that fit.',
    ru: 'Работа во всей морской сфере — в море, в порту и на берегу. Контракты на суда, портовая и терминальная работа, береговые должности, офшор и кейтеринг из многих источников, подобранные под тебя. Расскажи о себе — соберёт профиль и найдёт подходящие вакансии.',
    uk: 'Робота в усій морській сфері — у морі, в порту й на березі. Контракти на судна, портова й термінальна робота, берегові посади, офшор і кейтеринг з багатьох джерел, підібрані під тебе. Розкажи про себе — складе профіль і знайде відповідні вакансії.',
  };
  const SHORT = {
    default: 'Maritime jobs — at sea, in port & ashore. AI builds your profile and matches roles.',
    ru: 'Работа в морской сфере — в море, в порту и на берегу. ИИ соберёт профиль и подберёт вакансии.',
    uk: 'Робота в морській сфері — у морі, в порту й на березі. ШІ складе профіль і підбере вакансії.',
  };
  // Use the raw API so language_code is sent verbatim (the typed helper drops it).
  const setDesc = (description, language_code) =>
    bot.api.raw.setMyDescription(language_code ? { description, language_code } : { description });
  const setShort = (short_description, language_code) =>
    bot.api.raw.setMyShortDescription(language_code ? { short_description, language_code } : { short_description });
  try {
    for (const [lang, text] of Object.entries(DESCRIPTIONS)) await setDesc(text, lang === 'default' ? undefined : lang);
    for (const [lang, text] of Object.entries(SHORT)) await setShort(text, lang === 'default' ? undefined : lang);
  } catch (e) {
    console.error('setMyDescription:', e.message);
  }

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
