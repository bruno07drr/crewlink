import cron from 'node-cron';
import { REFRESH_MINUTES } from './config.js';
import { refreshAll } from './sources/index.js';
import {
  subscribedUsers,
  getProfile,
  matchesRow,
  wasSent,
  markSent,
} from './db.js';
import { formatVacancy, vacancyKeyboard } from './render.js';
import { t } from './i18n.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Push freshly-created vacancies to subscribers whose profile matches.
async function pushNew(bot, created) {
  if (!created.length) return 0;
  const users = subscribedUsers();
  let sent = 0;
  for (const v of created) {
    for (const u of users) {
      const prof = getProfile(u.id);
      // Don't spam users who haven't told us anything about themselves.
      if (!prof.ranks.length && !prof.vessels.length && !prof.salary_min) continue;
      if (!matchesRow(v, prof)) continue;
      if (wasSent(u.id, v.id)) continue;
      try {
        await bot.api.sendMessage(
          u.id,
          t(u.lang, 'notify_header') + '\n\n' + formatVacancy(v, u.lang),
          {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: vacancyKeyboard(v, false, u.lang),
          }
        );
        markSent(u.id, v.id);
        sent++;
      } catch {
        // user blocked the bot / deleted chat — skip silently
      }
      await sleep(50); // stay well under Telegram rate limits
    }
  }
  return sent;
}

export async function runRefresh(bot, log = () => {}) {
  const created = await refreshAll(log);
  if (bot) {
    const pushed = await pushNew(bot, created);
    if (pushed) log(`→ pushed ${pushed} alerts`);
  }
  return created;
}

export function startScheduler(bot) {
  const min = Math.min(Math.max(Number(REFRESH_MINUTES) || 20, 1), 59);
  cron.schedule(`*/${min} * * * *`, () => {
    runRefresh(bot, (m) => console.log('[refresh]', m)).catch((e) =>
      console.error('[refresh] error', e)
    );
  });
  console.log(`Scheduler: refreshing sources every ${min} min`);
}
