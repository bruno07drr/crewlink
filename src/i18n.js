// UI strings in Ukrainian / English / Russian. Maritime ranks & vessel names
// stay English (see extract.js) — only the bot chrome is translated.

const DICT = {
  uk: {
    welcome:
      '⚓️ <b>CrewLink</b> — бот пошуку роботи для моряків.\n\nЯ збираю вакансії з крюїнгів і Telegram-каналів і даю прямі посилання на джерело. Налаштуй профіль — і я підбиратиму вакансії саме під твою посаду й тип судна.',
    menu_find: '🔎 Знайти вакансії',
    menu_profile: '⚙️ Мій профіль',
    menu_subs: '🔔 Сповіщення',
    menu_saved: '⭐ Збережені',
    menu_lang: '🌐 Мова',
    choose_lang: 'Оберіть мову:',
    lang_set: '✅ Мова: українська',
    profile_title: '⚙️ <b>Твій профіль</b>',
    profile_ranks_label: 'Посади',
    profile_vessels_label: 'Типи суден',
    profile_salary_label: 'Зарплата від',
    profile_none: 'не вказано',
    profile_hint: 'Що ширше профіль — то точніший підбір і сповіщення.',
    btn_edit_ranks: '🎖 Посади',
    btn_edit_vessels: '🚢 Типи суден',
    btn_edit_salary: '💵 Зарплата',
    btn_back: '⬅️ Назад',
    ranks_prompt: 'Обери свої посади (можна кілька), потім «Готово»:',
    vessels_prompt: 'Обери типи суден (можна кілька), потім «Готово»:',
    salary_prompt: 'Мінімальна зарплата на місяць:',
    btn_done: '✅ Готово',
    salary_any: 'Будь-яка',
    subs_on: '🔔 Сповіщення <b>увімкнені</b>.\n\nЯ надсилатиму нові вакансії, що підходять під твій профіль.',
    subs_off: '🔕 Сповіщення <b>вимкнені</b>.\n\nНові вакансії приходити не будуть — шукай вручну через «🔎 Знайти».',
    btn_subs_enable: '🔔 Увімкнути сповіщення',
    btn_subs_disable: '🔕 Вимкнути сповіщення',
    search_empty:
      '😕 Поки нічого не знайшов під твій профіль.\nСпробуй розширити посади/типи суден у «⚙️ Профіль» або зайди пізніше — база оновлюється автоматично.',
    search_header: '🔎 Знайдено вакансій: <b>{n}</b>',
    btn_more: 'Ще ▶️',
    btn_save: '⭐ Зберегти',
    btn_saved: '✅ Збережено',
    btn_source: '🔗 Джерело',
    notify_header: '🔔 <b>Нова вакансія під твій профіль</b>',
    saved_title: '⭐ <b>Збережені вакансії</b>',
    saved_empty: 'Поки немає збережених вакансій. Тисни ⭐ під вакансією, щоб зберегти.',
    toast_saved: '⭐ Збережено',
    toast_unsaved: 'Прибрано зі збережених',
    scam: '⚠️ Ніколи не платіть за працевлаштування. Перевіряйте крюїнг.',
    admin_only: 'Команда лише для адміністратора.',
    refresh_started: '⏳ Оновлюю джерела…',
    refresh_done: '✅ Готово. Нових вакансій: <b>{n}</b>.',
    stats_title: '📊 <b>Статистика</b>',
    help: 'Команди:\n/menu — головне меню\n/find — швидкий пошук\n/help — допомога',
  },
  en: {
    welcome:
      '⚓️ <b>CrewLink</b> — a job-search bot for seafarers.\n\nI gather vacancies from crewing agencies and Telegram channels and give you direct links to the source. Set up your profile and I will match jobs to your rank and vessel type.',
    menu_find: '🔎 Find jobs',
    menu_profile: '⚙️ My profile',
    menu_subs: '🔔 Alerts',
    menu_saved: '⭐ Saved',
    menu_lang: '🌐 Language',
    choose_lang: 'Choose a language:',
    lang_set: '✅ Language: English',
    profile_title: '⚙️ <b>Your profile</b>',
    profile_ranks_label: 'Ranks',
    profile_vessels_label: 'Vessel types',
    profile_salary_label: 'Salary from',
    profile_none: 'not set',
    profile_hint: 'The broader your profile, the better the matches and alerts.',
    btn_edit_ranks: '🎖 Ranks',
    btn_edit_vessels: '🚢 Vessel types',
    btn_edit_salary: '💵 Salary',
    btn_back: '⬅️ Back',
    ranks_prompt: 'Pick your ranks (multiple allowed), then “Done”:',
    vessels_prompt: 'Pick vessel types (multiple allowed), then “Done”:',
    salary_prompt: 'Minimum salary per month:',
    btn_done: '✅ Done',
    salary_any: 'Any',
    subs_on: '🔔 Alerts are <b>ON</b>.\n\nI will send you new vacancies that match your profile.',
    subs_off: '🔕 Alerts are <b>OFF</b>.\n\nNo new vacancies will be pushed — search manually via “🔎 Find”.',
    btn_subs_enable: '🔔 Turn alerts ON',
    btn_subs_disable: '🔕 Turn alerts OFF',
    search_empty:
      '😕 Nothing matches your profile yet.\nTry broadening ranks/vessel types in “⚙️ Profile”, or check back later — the database refreshes automatically.',
    search_header: '🔎 Vacancies found: <b>{n}</b>',
    btn_more: 'More ▶️',
    btn_save: '⭐ Save',
    btn_saved: '✅ Saved',
    btn_source: '🔗 Source',
    notify_header: '🔔 <b>New vacancy matching your profile</b>',
    saved_title: '⭐ <b>Saved vacancies</b>',
    saved_empty: 'No saved vacancies yet. Tap ⭐ under a vacancy to save it.',
    toast_saved: '⭐ Saved',
    toast_unsaved: 'Removed from saved',
    scam: '⚠️ Never pay for a job. Always verify the crewing agency.',
    admin_only: 'Admin command only.',
    refresh_started: '⏳ Refreshing sources…',
    refresh_done: '✅ Done. New vacancies: <b>{n}</b>.',
    stats_title: '📊 <b>Statistics</b>',
    help: 'Commands:\n/menu — main menu\n/find — quick search\n/help — help',
  },
  ru: {
    welcome:
      '⚓️ <b>CrewLink</b> — бот поиска работы для моряков.\n\nЯ собираю вакансии из крюингов и Telegram-каналов и даю прямые ссылки на источник. Настрой профиль — и я буду подбирать вакансии под твою должность и тип судна.',
    menu_find: '🔎 Найти вакансии',
    menu_profile: '⚙️ Мой профиль',
    menu_subs: '🔔 Уведомления',
    menu_saved: '⭐ Сохранённые',
    menu_lang: '🌐 Язык',
    choose_lang: 'Выберите язык:',
    lang_set: '✅ Язык: русский',
    profile_title: '⚙️ <b>Твой профиль</b>',
    profile_ranks_label: 'Должности',
    profile_vessels_label: 'Типы судов',
    profile_salary_label: 'Зарплата от',
    profile_none: 'не указано',
    profile_hint: 'Чем шире профиль — тем точнее подбор и уведомления.',
    btn_edit_ranks: '🎖 Должности',
    btn_edit_vessels: '🚢 Типы судов',
    btn_edit_salary: '💵 Зарплата',
    btn_back: '⬅️ Назад',
    ranks_prompt: 'Выбери свои должности (можно несколько), затем «Готово»:',
    vessels_prompt: 'Выбери типы судов (можно несколько), затем «Готово»:',
    salary_prompt: 'Минимальная зарплата в месяц:',
    btn_done: '✅ Готово',
    salary_any: 'Любая',
    subs_on: '🔔 Уведомления <b>включены</b>.\n\nЯ буду присылать новые вакансии под твой профиль.',
    subs_off: '🔕 Уведомления <b>выключены</b>.\n\nНовые вакансии приходить не будут — ищи вручную через «🔎 Найти».',
    btn_subs_enable: '🔔 Включить уведомления',
    btn_subs_disable: '🔕 Выключить уведомления',
    search_empty:
      '😕 Пока ничего не нашёл под твой профиль.\nПопробуй расширить должности/типы судов в «⚙️ Профиль» или загляни позже — база обновляется автоматически.',
    search_header: '🔎 Найдено вакансий: <b>{n}</b>',
    btn_more: 'Ещё ▶️',
    btn_save: '⭐ Сохранить',
    btn_saved: '✅ Сохранено',
    btn_source: '🔗 Источник',
    notify_header: '🔔 <b>Новая вакансия под твой профиль</b>',
    saved_title: '⭐ <b>Сохранённые вакансии</b>',
    saved_empty: 'Пока нет сохранённых вакансий. Жми ⭐ под вакансией, чтобы сохранить.',
    toast_saved: '⭐ Сохранено',
    toast_unsaved: 'Убрано из сохранённых',
    scam: '⚠️ Никогда не платите за трудоустройство. Проверяйте крюинг.',
    admin_only: 'Команда только для администратора.',
    refresh_started: '⏳ Обновляю источники…',
    refresh_done: '✅ Готово. Новых вакансий: <b>{n}</b>.',
    stats_title: '📊 <b>Статистика</b>',
    help: 'Команды:\n/menu — главное меню\n/find — быстрый поиск\n/help — помощь',
  },
};

export const LANGS = ['uk', 'en', 'ru'];

export function deriveLang(code) {
  const c = (code || '').toLowerCase();
  if (c.startsWith('uk')) return 'uk';
  if (c.startsWith('ru')) return 'ru';
  return 'en';
}

export function t(lang, key, params) {
  const table = DICT[lang] || DICT.en;
  let s = table[key] ?? DICT.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}
