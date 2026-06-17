import { Bot, InlineKeyboard } from 'grammy';
import { BOT_TOKEN, ADMIN_IDS, PUBLIC_URL, PREMIUM_DAYS } from './config.js';
import {
  ensureUser,
  getUser,
  setLang,
  setNotify,
  getProfile,
  setRanks,
  setVessels,
  setSalary,
  findVacancies,
  getVacancy,
  addFavorite,
  removeFavorite,
  isFavorite,
  listFavorites,
  stats,
  grantPremium,
} from './db.js';
import { RANKS, VESSELS } from './extract.js';
import { t, deriveLang } from './i18n.js';
import { formatVacancy, vacancyKeyboard, rankLabel, vesselLabel, esc, money } from './render.js';
import { runRefresh } from './scheduler.js';

// Placeholder token keeps grammy from throwing on construction; index.js
// validates the real token and exits with a friendly message if it's missing.
export const bot = new Bot(BOT_TOKEN || 'MISSING:MISSING');

const PAGE = 4;
const SALARY_OPTS = [0, 2000, 3000, 4000, 5000, 6000, 8000, 10000];
const isAdmin = (id) => ADMIN_IDS.includes(id);

// Register/refresh the user on every interaction.
bot.use(async (ctx, next) => {
  if (ctx.from && !ctx.from.is_bot) {
    ensureUser(ctx.from.id, ctx.from.username, deriveLang(ctx.from.language_code));
  }
  await next();
});

const langOf = (ctx) => getUser(ctx.from.id)?.lang || 'uk';

// ---------- screens ----------
function mainMenuKb(lang) {
  // The Mini App is the product; the bot is just the doorway (+ alerts + Stars).
  const kb = new InlineKeyboard();
  if (PUBLIC_URL) {
    kb.webApp(
      '🚀 ' + ({ uk: 'Відкрити CrewLink', en: 'Open CrewLink', ru: 'Открыть CrewLink' }[lang] || 'Open CrewLink'),
      PUBLIC_URL
    ).row();
  }
  kb.text(t(lang, 'menu_lang'), 'menu:lang');
  return kb;
}

function profileText(uid, lang) {
  const p = getProfile(uid);
  const none = t(lang, 'profile_none');
  const ranks = p.ranks.length ? p.ranks.map(rankLabel).join(', ') : none;
  const vessels = p.vessels.length ? p.vessels.map(vesselLabel).join(', ') : none;
  const salary = p.salary_min ? money(p.salary_min) + '/mo' : none;
  return [
    t(lang, 'profile_title'),
    '',
    `🎖 <b>${t(lang, 'profile_ranks_label')}:</b> ${esc(ranks)}`,
    `🚢 <b>${t(lang, 'profile_vessels_label')}:</b> ${esc(vessels)}`,
    `💵 <b>${t(lang, 'profile_salary_label')}:</b> ${esc(salary)}`,
    '',
    `<i>${t(lang, 'profile_hint')}</i>`,
  ].join('\n');
}

function profileKb(lang) {
  return new InlineKeyboard()
    .text(t(lang, 'btn_edit_ranks'), 'prof:ranks')
    .text(t(lang, 'btn_edit_vessels'), 'prof:vessels')
    .row()
    .text(t(lang, 'btn_edit_salary'), 'prof:salary')
    .row()
    .text(t(lang, 'btn_back'), 'menu:home');
}

function multiSelectKb(items, selectedIds, prefix, lang) {
  const sel = new Set(selectedIds);
  const kb = new InlineKeyboard();
  for (let i = 0; i < items.length; i += 2) {
    const a = items[i];
    const b = items[i + 1];
    kb.text((sel.has(a.id) ? '✅ ' : '') + a.label, `${prefix}:${a.id}`);
    if (b) kb.text((sel.has(b.id) ? '✅ ' : '') + b.label, `${prefix}:${b.id}`);
    kb.row();
  }
  kb.text(t(lang, 'btn_done'), 'prof:home');
  return kb;
}

const ranksKb = (uid, lang) => multiSelectKb(RANKS, getProfile(uid).ranks, 'rank', lang);
const vesselsKb = (uid, lang) => multiSelectKb(VESSELS, getProfile(uid).vessels, 'vessel', lang);

function salaryKb(uid, lang) {
  const cur = getProfile(uid).salary_min;
  const kb = new InlineKeyboard();
  SALARY_OPTS.forEach((n, i) => {
    const label = (cur === n ? '✅ ' : '') + (n === 0 ? t(lang, 'salary_any') : '$' + n.toLocaleString('en-US') + '+');
    kb.text(label, `sal:${n}`);
    if (i % 2 === 1) kb.row();
  });
  kb.text(t(lang, 'btn_done'), 'prof:home');
  return kb;
}

function langKb() {
  return new InlineKeyboard()
    .text('🇺🇦 Українська', 'lang:uk')
    .row()
    .text('🇬🇧 English', 'lang:en')
    .row()
    .text('🇷🇺 Русский', 'lang:ru');
}

function subsKb(uid, lang) {
  const on = getUser(uid).notify;
  return new InlineKeyboard()
    .text(on ? t(lang, 'btn_subs_disable') : t(lang, 'btn_subs_enable'), 'subs:toggle')
    .row()
    .text(t(lang, 'btn_back'), 'menu:home');
}

async function safeEdit(ctx, text, kb) {
  try {
    await ctx.editMessageText(text, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: kb,
    });
  } catch {
    // message unchanged or no longer editable — ignore
  }
}

async function sendResults(ctx, page) {
  const uid = ctx.from.id;
  const lang = langOf(ctx);
  const prof = getProfile(uid);
  const { total, items } = findVacancies(prof, PAGE, page * PAGE);
  if (total === 0) {
    await ctx.reply(t(lang, 'search_empty'));
    return;
  }
  if (page === 0) {
    await ctx.reply(`${t(lang, 'search_header', { n: total })}\n<i>${t(lang, 'scam')}</i>`, {
      parse_mode: 'HTML',
    });
  }
  for (const v of items) {
    await ctx.reply(formatVacancy(v, lang), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: vacancyKeyboard(v, isFavorite(uid, v.id), lang),
    });
  }
  if ((page + 1) * PAGE < total) {
    await ctx.reply('···', {
      reply_markup: new InlineKeyboard().text(t(lang, 'btn_more'), `find:page:${page + 1}`),
    });
  }
}

// ---------- commands ----------
bot.command('start', (ctx) =>
  ctx.reply(t(langOf(ctx), 'welcome'), { parse_mode: 'HTML', reply_markup: mainMenuKb(langOf(ctx)) })
);
bot.command('menu', (ctx) =>
  ctx.reply(t(langOf(ctx), 'welcome'), { parse_mode: 'HTML', reply_markup: mainMenuKb(langOf(ctx)) })
);
bot.command('help', (ctx) => ctx.reply(t(langOf(ctx), 'help')));
bot.command('find', (ctx) => sendResults(ctx, 0));

bot.command('refresh', async (ctx) => {
  const lang = langOf(ctx);
  if (!isAdmin(ctx.from.id)) return ctx.reply(t(lang, 'admin_only'));
  await ctx.reply(t(lang, 'refresh_started'));
  const created = await runRefresh(bot, (m) => console.log('[manual]', m));
  await ctx.reply(t(lang, 'refresh_done', { n: created.length }), { parse_mode: 'HTML' });
});

bot.command('stats', async (ctx) => {
  const lang = langOf(ctx);
  if (!isAdmin(ctx.from.id)) return ctx.reply(t(lang, 'admin_only'));
  const s = stats();
  const lines = [
    t(lang, 'stats_title'),
    '',
    `👥 users: ${s.usr}  (🔔 ${s.sub})`,
    `📋 vacancies: ${s.vac}`,
    '',
    ...s.bySource.map((r) => `• ${esc(r.source)}: ${r.n}`),
  ];
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
});

// ---------- navigation callbacks ----------
bot.callbackQuery('menu:home', async (ctx) => {
  await safeEdit(ctx, t(langOf(ctx), 'welcome'), mainMenuKb(langOf(ctx)));
  await ctx.answerCallbackQuery();
});

bot.callbackQuery('menu:find', async (ctx) => {
  await ctx.answerCallbackQuery();
  await sendResults(ctx, 0);
});
bot.callbackQuery(/^find:page:(\d+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  await sendResults(ctx, Number(ctx.match[1]));
});

bot.callbackQuery('menu:profile', async (ctx) => {
  await safeEdit(ctx, profileText(ctx.from.id, langOf(ctx)), profileKb(langOf(ctx)));
  await ctx.answerCallbackQuery();
});
bot.callbackQuery('prof:home', async (ctx) => {
  await safeEdit(ctx, profileText(ctx.from.id, langOf(ctx)), profileKb(langOf(ctx)));
  await ctx.answerCallbackQuery();
});
bot.callbackQuery('prof:ranks', async (ctx) => {
  await safeEdit(ctx, t(langOf(ctx), 'ranks_prompt'), ranksKb(ctx.from.id, langOf(ctx)));
  await ctx.answerCallbackQuery();
});
bot.callbackQuery('prof:vessels', async (ctx) => {
  await safeEdit(ctx, t(langOf(ctx), 'vessels_prompt'), vesselsKb(ctx.from.id, langOf(ctx)));
  await ctx.answerCallbackQuery();
});
bot.callbackQuery('prof:salary', async (ctx) => {
  await safeEdit(ctx, t(langOf(ctx), 'salary_prompt'), salaryKb(ctx.from.id, langOf(ctx)));
  await ctx.answerCallbackQuery();
});

bot.callbackQuery(/^rank:(.+)$/, async (ctx) => {
  const uid = ctx.from.id;
  const id = ctx.match[1];
  const set = new Set(getProfile(uid).ranks);
  set.has(id) ? set.delete(id) : set.add(id);
  setRanks(uid, [...set]);
  try {
    await ctx.editMessageReplyMarkup({ reply_markup: ranksKb(uid, langOf(ctx)) });
  } catch {}
  await ctx.answerCallbackQuery();
});
bot.callbackQuery(/^vessel:(.+)$/, async (ctx) => {
  const uid = ctx.from.id;
  const id = ctx.match[1];
  const set = new Set(getProfile(uid).vessels);
  set.has(id) ? set.delete(id) : set.add(id);
  setVessels(uid, [...set]);
  try {
    await ctx.editMessageReplyMarkup({ reply_markup: vesselsKb(uid, langOf(ctx)) });
  } catch {}
  await ctx.answerCallbackQuery();
});
bot.callbackQuery(/^sal:(\d+)$/, async (ctx) => {
  setSalary(ctx.from.id, Number(ctx.match[1]));
  await safeEdit(ctx, profileText(ctx.from.id, langOf(ctx)), profileKb(langOf(ctx)));
  await ctx.answerCallbackQuery();
});

// ---------- alerts ----------
bot.callbackQuery('menu:subs', async (ctx) => {
  const lang = langOf(ctx);
  const text = getUser(ctx.from.id).notify ? t(lang, 'subs_on') : t(lang, 'subs_off');
  await safeEdit(ctx, text, subsKb(ctx.from.id, lang));
  await ctx.answerCallbackQuery();
});
bot.callbackQuery('subs:toggle', async (ctx) => {
  const uid = ctx.from.id;
  setNotify(uid, getUser(uid).notify ? 0 : 1);
  const lang = langOf(ctx);
  const text = getUser(uid).notify ? t(lang, 'subs_on') : t(lang, 'subs_off');
  await safeEdit(ctx, text, subsKb(uid, lang));
  await ctx.answerCallbackQuery();
});

// ---------- saved ----------
bot.callbackQuery('menu:saved', async (ctx) => {
  await ctx.answerCallbackQuery();
  const uid = ctx.from.id;
  const lang = langOf(ctx);
  const favs = listFavorites(uid);
  if (!favs.length) {
    await ctx.reply(t(lang, 'saved_empty'));
    return;
  }
  await ctx.reply(t(lang, 'saved_title'), { parse_mode: 'HTML' });
  for (const v of favs) {
    await ctx.reply(formatVacancy(v, lang), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: vacancyKeyboard(v, true, lang),
    });
  }
});
bot.callbackQuery(/^save:(\d+)$/, async (ctx) => {
  const uid = ctx.from.id;
  const vid = Number(ctx.match[1]);
  addFavorite(uid, vid);
  const v = getVacancy(vid);
  if (v) {
    try {
      await ctx.editMessageReplyMarkup({ reply_markup: vacancyKeyboard(v, true, langOf(ctx)) });
    } catch {}
  }
  await ctx.answerCallbackQuery({ text: t(langOf(ctx), 'toast_saved') });
});
bot.callbackQuery(/^unsave:(\d+)$/, async (ctx) => {
  const uid = ctx.from.id;
  const vid = Number(ctx.match[1]);
  removeFavorite(uid, vid);
  const v = getVacancy(vid);
  if (v) {
    try {
      await ctx.editMessageReplyMarkup({ reply_markup: vacancyKeyboard(v, false, langOf(ctx)) });
    } catch {}
  }
  await ctx.answerCallbackQuery({ text: t(langOf(ctx), 'toast_unsaved') });
});

// ---------- language ----------
bot.callbackQuery('menu:lang', async (ctx) => {
  await safeEdit(ctx, t(langOf(ctx), 'choose_lang'), langKb());
  await ctx.answerCallbackQuery();
});
bot.callbackQuery(/^lang:(uk|en|ru)$/, async (ctx) => {
  const lang = ctx.match[1];
  setLang(ctx.from.id, lang);
  await ctx.answerCallbackQuery({ text: t(lang, 'lang_set') });
  await safeEdit(ctx, t(lang, 'welcome'), mainMenuKb(lang));
});

// ---------- Telegram Stars payments ----------
bot.on('pre_checkout_query', async (ctx) => {
  try {
    await ctx.answerPreCheckoutQuery(true);
  } catch {}
});
bot.on('message:successful_payment', async (ctx) => {
  const payload = ctx.message.successful_payment.invoice_payload || '';
  const days = Number(payload.split(':')[1]) || PREMIUM_DAYS;
  grantPremium(ctx.from.id, days);
  const lang = langOf(ctx);
  const msg =
    {
      uk: `✅ Premium активовано на ${days} днів. Дякуємо! Відкрий застосунок — усі вакансії розблоковано.`,
      en: `✅ Premium activated for ${days} days. Thank you! Open the app — all vacancies unlocked.`,
      ru: `✅ Premium активирован на ${days} дней. Спасибо! Открой приложение — все вакансии разблокированы.`,
    }[lang] || 'Premium activated.';
  await ctx.reply(msg);
});

bot.catch((err) => {
  console.error('Bot error:', err.error?.message || err.error || err);
});
