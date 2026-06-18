const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
const ICON_SUN = '<svg width="17" height="17" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="3.4" stroke="currentColor" stroke-width="1.4"/><path d="M9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.9 3.9l1.4 1.4M12.7 12.7l1.4 1.4M14.1 3.9l-1.4 1.4M5.3 12.7l-1.4 1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const ICON_MOON = '<svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M15 11.2A6.5 6.5 0 0 1 6.8 3 6.5 6.5 0 1 0 15 11.2Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';

// Theme: dark is the brand default (independent of Telegram's scheme). The header
// toggle flips dark/light and the choice persists.
function currentTheme() {
  return localStorage.getItem('cl_theme') || 'dark';
}
const tgAtLeast = (n) => !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(n));

function applyTheme(theme) {
  document.documentElement.classList.toggle('theme-light', theme === 'light');
  const bg = theme === 'light' ? '#F4F5F7' : '#0B1117';
  if (tgAtLeast('6.1')) {
    try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } catch {}
  }
  const tbtn = document.getElementById('themeBtn');
  if (tbtn) tbtn.innerHTML = theme === 'light' ? ICON_MOON : ICON_SUN;
}
applyTheme(currentTheme());

// App-like presentation: fullscreen, no swipe-to-close, safe areas (Bot API 8.0+).
(function appShell() {
  if (tgAtLeast('7.7')) { try { tg.disableVerticalSwipes(); } catch {} }
  if (tgAtLeast('8.0')) {
    try { tg.requestFullscreen(); } catch {}
    const safe = () => {
      const sa = tg.safeAreaInset || {};
      const ca = tg.contentSafeAreaInset || {};
      const root = document.documentElement.style;
      root.setProperty('--safe-top', (sa.top || 0) + (ca.top || 0) + 'px');
      root.setProperty('--safe-bottom', (sa.bottom || 0) + 'px');
    };
    safe();
    tg.onEvent('safeAreaChanged', safe);
    tg.onEvent('contentSafeAreaChanged', safe);
    tg.onEvent('fullscreenChanged', safe);
  }
})();

const initData = tg?.initData || '';
const $ = (id) => document.getElementById(id);
const state = { me: null, lang: 'en', mode: 'sea', sort: 'best', ranks: new Set(), vessels: new Set(), destination: null, lastMatches: null };

// Custom line icons (no emoji) — currentColor so they adapt to button/theme.
const IC = {
  link: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M5.6 8.4 8.4 5.6M5.9 3.6 7.1 2.4a2.3 2.3 0 0 1 3.3 3.3L9.2 6.9M8.1 10.4 6.9 11.6a2.3 2.3 0 0 1-3.3-3.3L4.8 7.1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  send: '<svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M13 1 1 6l4.6 1.6L7.6 12 13 1ZM13 1 5.6 7.6" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linejoin="round"/></svg>',
  mail: '<svg width="12" height="12" viewBox="0 0 14 14" fill="none"><rect x="1.5" y="3" width="11" height="8" rx="1" stroke="currentColor" stroke-width="1.1"/><path d="M2 3.7 7 7.6 12 3.7" stroke="currentColor" stroke-width="1.1"/></svg>',
  phone: '<svg width="12" height="12" viewBox="0 0 14 14" fill="none"><path d="M2.5 2.2 4.6 2l.8 2.3-1.2 1c.5 1.3 1.5 2.3 2.8 2.8l1-1.2 2.3.8-.2 2.1c-.1.4-.4.6-.8.6C5.6 12.6 1.4 8.4 1.4 3.2c0-.4.3-.7.7-.8Z" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>',
};

// ---------- i18n (English is the default/base) ----------
const I18N = {
  en: {
    story_title: 'Tell us about you',
    story_sub: "Tell us about yourself in your own words — rank, experience, vessel types, certificates, contacts. I'll build your CV and match jobs.",
    lbl_name: 'Your name', ph_name: 'e.g. John Smith', ph_first: 'e.g. John', ph_last: 'e.g. Smith',
    lbl_story: 'About you and your experience',
    ph_story: 'e.g.: 2nd Engineer, 6 years on tankers and bulk carrier. MAN B&W. STCW, COC valid. English Marlins 75. Ready from 15 July, want $7000+. Contact @mynick, mail@example.com',
    btn_build: 'Build my CV',
    ai_on: 'AI parsing enabled.', ai_off: 'No AI key set — basic text parsing is used.',
    cv_title: 'Your CV', cv_sub: 'Check and edit. This is used to match jobs.',
    sec_contact: 'CONTACT — REQUIRED (so employers can reply)', sec_pro: 'PROFESSIONAL',
    lbl_first: 'First name', lbl_last: 'Last name', lbl_nationality: 'Nationality',
    lbl_country: 'Country of residence', lbl_phone: 'Phone / WhatsApp / Telegram', lbl_email: 'Email',
    ph_phone: '+380…', t_fill_required: 'Please fill all required contact fields', t_bad_email: 'Enter a valid email',
    lbl_years: 'Experience (years)', lbl_english: 'English', lbl_summary: 'Summary',
    lbl_certs: 'Certificates (comma-separated)', lbl_ranks: 'Ranks', lbl_vessels: 'Vessel types',
    lbl_salary: 'Desired salary from ($/mo)', btn_back: '← Back', btn_save: 'Save & find jobs →',
    m_title: 'Matched for you', mode_sea: 'At sea', mode_shore: 'Ashore', btn_editcv: 'Edit CV',
    list_sea: 'Vacancies', list_shore: 'Shore jobs', free_tail: 'first {n} free', premium_tail: 'Premium',
    btn_source: 'Source', btn_apply: 'Apply',
    dir_head: 'Career directions for you',
    eyebrow_about: 'Step 1 / 2 · About you',
    eyebrow_review: 'Step 2 / 2 · Review',
    ai_hint: 'The more detail (ranks, vessels, engines, ports, certificates), the better the matches. Nothing is shared without your tap.',
    lbl_message: 'Your message',
    why_fits: 'Why this fits', matched_by: 'Found by',
    cert_hint: "To work at sea you'll need STCW Basic Safety Training, a seaman's book and a valid medical — even for bar/catering roles on cruise & passenger ships. Some lines also ask for food-hygiene or crowd-management certificates.",
    fit_rank: 'Matches your rank', fit_role: 'Matches your target role', fit_salary: 'Pay meets your target',
    prof_eyebrow: 'My profile', prof_years: 'years', prof_alerts: 'Alerts', prof_edit: 'Edit profile',
    prof_saved_jobs: 'Saved jobs', prof_none: 'Not set', prof_empty: 'Build your profile to see it here.',
    prof_contact: 'Contact', prof_lang: 'Language', prof_complete: 'Profile complete',
    terms_eyebrow: 'Terms', terms_title: 'Terms & data consent',
    terms_intro: 'By building your profile you agree to the points below. Read them, then tick the box to continue.',
    terms_p1: 'Data you provide (name, nationality, country, contacts and professional details) is processed by CrewLink only to match you with vacancies and to prepare applications you choose to send.',
    terms_p2: 'Your details are shared with a recruiter or employer only when you tap to send an application. We do not sell your data.',
    terms_p3: 'CrewLink is an aggregator: it gathers vacancies from third-party sources and links to the original. We are not the employer or recruiter and do not guarantee the accuracy, availability or legitimacy of any vacancy, nor are we responsible for the actions or decisions of third parties.',
    terms_p4: 'Employment through CrewLink is free. Never pay anyone to get a job and always verify the recruiter independently.',
    terms_p5: 'You may edit or request deletion of your data at any time.',
    terms_consent: 'I agree to the processing of my personal data and accept the Terms.',
    terms_open: 'Read the Terms', t_consent: 'Please accept the Terms to continue',
    pass_eyebrow: '★ CrewLink Pass',
    pass_sub: 'Unlock all matches and get new vacancies daily.',
    sort_new: 'Sort · New', sort_best: 'Best match', sort_newest: 'Newest', sort_pay: 'Top pay',
    days_short: 'days',
    w_title: 'Your next job — at sea or ashore',
    w_sub: 'Maritime vacancies from many sources, matched to you. Browse free — or build your CV for tailored matches and one-tap apply.',
    w_sea_sub: 'Onboard contracts',
    w_shore_sub: 'Move to land',
    how_title: 'How it works',
    w_step1: 'Pick a direction and browse jobs',
    w_step2: 'Build your CV — AI structures it in seconds',
    w_step3: 'Get matched and apply in one tap',
    w_build: 'Build my profile',
    w_build_short: 'Build CV',
    cv_banner: 'Add your profile for tailored matches & one-tap apply.',
    ws_head: 'Search the wider web',
    m_empty: 'No matches in our own feeds right now — try the wider web below.',
    saved_btn: 'Saved', all_btn: '← All jobs', alerts_on: 'Alerts: on', alerts_off: 'Alerts: off',
    lbl_regions: 'Preferred regions (optional)', saved_empty: 'No saved jobs yet. Tap the star on a card.',
    pay_hidden: '{n} more job(s) hidden.', pay_price: '{stars} ⭐ / {days} days', pay_unlock: 'Unlock all jobs',
    ap_title: 'Application ready', ap_sub: 'Review the text and send it to the recruiter.',
    btn_copy: 'Copy', btn_send: 'Open & send', btn_close: 'Close',
    ap_contacts: 'Contacts: ', ap_contact_source: 'Contact is in the source — open the link.',
    t_connect: 'Could not reach the server', t_more_story: 'Tell me a bit more about yourself',
    t_parse_err: 'Parsing failed. Try again.', t_copied: 'Copied', t_copy_manual: 'Copy manually',
    t_only_tg: 'Available inside Telegram only', t_premium_ok: 'Thank you! Premium activated',
    t_pay_failed: 'Payment failed', t_invoice_err: 'Could not create invoice',
    t_apply_err: 'Could not generate the application', t_unlock_first: 'Unlock access to apply', t_error: 'Error',
  },
  uk: {
    story_title: 'Розкажи про себе',
    story_sub: 'Розкажи про себе вільним текстом — посада, стаж, типи суден, сертифікати, контакти. Я зберу твоє CV і підберу вакансії.',
    lbl_name: "Твоє ім'я", ph_name: 'напр. Іван Петренко', ph_first: 'напр. Іван', ph_last: 'напр. Петренко',
    lbl_story: 'Про себе та свій досвід',
    ph_story: 'Напр.: 2nd Engineer, 6 років стажу на танкерах і bulk carrier. MAN B&W. STCW, COC дійсні. Англійська — Marlins 75. Готовий з 15 липня, бажано $7000+. Контакт: @mynick, mail@example.com',
    btn_build: 'Зібрати CV',
    ai_on: 'AI-розбір увімкнено.', ai_off: 'AI-ключ не задано — працює базовий розбір тексту.',
    cv_title: 'Твоє CV', cv_sub: 'Перевір і поправ. Це використовується для підбору вакансій.',
    sec_contact: 'КОНТАКТИ — ОБОВ’ЯЗКОВО (щоб роботодавець міг відповісти)', sec_pro: 'ПРОФЕСІЙНЕ',
    lbl_first: 'Ім’я', lbl_last: 'Прізвище', lbl_nationality: 'Громадянство',
    lbl_country: 'Країна проживання', lbl_phone: 'Телефон / WhatsApp / Telegram', lbl_email: 'Email',
    ph_phone: '+380…', t_fill_required: 'Заповни всі обов’язкові контактні поля', t_bad_email: 'Введи коректний email',
    lbl_years: 'Стаж (років)', lbl_english: 'Англійська', lbl_summary: 'Підсумок',
    lbl_certs: 'Сертифікати (через кому)', lbl_ranks: 'Посади', lbl_vessels: 'Типи суден',
    lbl_salary: 'Бажана зарплата від ($/міс)', btn_back: '← Назад', btn_save: 'Зберегти і знайти роботу →',
    m_title: 'Підбір під тебе', mode_sea: 'У морі', mode_shore: 'На березі', btn_editcv: 'Змінити CV',
    list_sea: 'Вакансії', list_shore: 'Берегові вакансії', free_tail: 'безкоштовно перших {n}', premium_tail: 'Premium',
    btn_source: 'Джерело', btn_apply: 'Подати заявку',
    dir_head: 'Куди можна зійти на берег',
    eyebrow_about: 'Крок 1 / 2 · Про тебе',
    eyebrow_review: 'Крок 2 / 2 · Перевірка',
    ai_hint: 'Що більше деталей (посади, судна, двигуни, порти, сертифікати) — то точніший підбір. Нічого не надсилається без твого дотику.',
    lbl_message: 'Твоє повідомлення',
    why_fits: 'Чому підходить', matched_by: 'Знайдено за',
    cert_hint: 'Щоб вийти в море, потрібні STCW (базова підготовка з безпеки), морська книжка і чинна медкомісія — навіть для бар/кейтеринг-посад на круїзних та пасажирських суднах. Деякі компанії просять сертифікати з харчової гігієни чи управління натовпом.',
    fit_rank: 'Під твою посаду', fit_role: 'Під твою берегову роль', fit_salary: 'Зарплата від твоєї планки',
    prof_eyebrow: 'Мій профіль', prof_years: 'років', prof_alerts: 'Сповіщення', prof_edit: 'Редагувати профіль',
    prof_saved_jobs: 'Збережені', prof_none: 'не вказано', prof_empty: 'Створи профіль, щоб побачити його тут.',
    prof_contact: 'Контакти', prof_lang: 'Мова', prof_complete: 'Профіль заповнено',
    terms_eyebrow: 'Умови', terms_title: 'Умови та згода на обробку даних',
    terms_intro: 'Створюючи профіль, ти погоджуєшся з пунктами нижче. Прочитай їх і постав галочку, щоб продовжити.',
    terms_p1: "Дані, які ти вказуєш (ім'я, громадянство, країна, контакти та професійні відомості), обробляються CrewLink лише для підбору вакансій і підготовки відгуків, які ти сам вирішиш надіслати.",
    terms_p2: 'Твої дані передаються рекрутеру або роботодавцю лише коли ти сам натискаєш «надіслати відгук». Ми не продаємо твої дані.',
    terms_p3: 'CrewLink — агрегатор: збирає вакансії зі сторонніх джерел і дає посилання на оригінал. Ми не є роботодавцем чи рекрутером, не гарантуємо точність, актуальність і достовірність вакансій і не відповідаємо за дії та рішення третіх осіб.',
    terms_p4: 'Працевлаштування через CrewLink безкоштовне. Ніколи не плати за отримання роботи і завжди самостійно перевіряй рекрутера.',
    terms_p5: 'Ти можеш будь-коли змінити або запросити видалення своїх даних.',
    terms_consent: 'Я погоджуюсь на обробку моїх персональних даних і приймаю Умови.',
    terms_open: 'Читати умови', t_consent: 'Прийми умови, щоб продовжити',
    pass_eyebrow: '★ CrewLink Pass',
    pass_sub: 'Відкрий усі збіги та отримуй нові вакансії щодня.',
    sort_new: 'Сорт. · Нові', sort_best: 'Найкращі', sort_newest: 'Найновіші', sort_pay: 'За зарплатою',
    days_short: 'днів',
    w_title: 'Твоя наступна робота — у морі чи на березі',
    w_sub: 'Морські вакансії з багатьох джерел, підібрані під тебе. Дивись безкоштовно — або збери CV для точного підбору та відгуку в один тап.',
    w_sea_sub: 'Контракти на суднах',
    w_shore_sub: 'Перехід на берег',
    how_title: 'Як це працює',
    w_step1: 'Обери напрям і дивись вакансії',
    w_step2: 'Збери CV — AI структурує за секунди',
    w_step3: 'Отримуй збіги і відгукуйся в один тап',
    w_build: 'Зібрати профіль',
    w_build_short: 'Зібрати CV',
    cv_banner: 'Додай профіль — точний підбір і відгук в один тап.',
    ws_head: 'Шукати ширше в інтернеті',
    m_empty: 'Поки немає збігів у наших джерелах — спробуй пошук в інтернеті нижче.',
    saved_btn: 'Збережені', all_btn: '← Усі вакансії', alerts_on: 'Сповіщення: вкл', alerts_off: 'Сповіщення: вимк',
    lbl_regions: 'Бажані регіони (необовʼязково)', saved_empty: 'Поки немає збережених. Тисни зірку на картці.',
    pay_hidden: 'Ще {n} вакансій сховано.', pay_price: '{stars} ⭐ / {days} днів', pay_unlock: 'Відкрити всі вакансії',
    ap_title: 'Заявка готова', ap_sub: 'Перевір текст і надішли рекрутеру.',
    btn_copy: 'Копіювати', btn_send: 'Відкрити і надіслати', btn_close: 'Закрити',
    ap_contacts: 'Контакти: ', ap_contact_source: 'Контакт у джерелі — відкрий посилання.',
    t_connect: 'Не вдалося підключитися до сервера', t_more_story: 'Розкажи трохи більше про себе',
    t_parse_err: 'Помилка розбору. Спробуй ще раз.', t_copied: 'Скопійовано', t_copy_manual: 'Скопіюй вручну',
    t_only_tg: 'Доступно лише всередині Telegram', t_premium_ok: 'Дякуємо! Premium активовано',
    t_pay_failed: 'Оплата не пройшла', t_invoice_err: 'Не вдалося створити рахунок',
    t_apply_err: 'Не вдалося згенерувати заявку', t_unlock_first: 'Відкрий доступ, щоб подати', t_error: 'Помилка',
  },
  ru: {
    story_title: 'Расскажи о себе',
    story_sub: 'Расскажи о себе свободным текстом — должность, стаж, типы судов, сертификаты, контакты. Я соберу твоё CV и подберу вакансии.',
    lbl_name: 'Твоё имя', ph_name: 'напр. Иван Петров', ph_first: 'напр. Иван', ph_last: 'напр. Петров',
    lbl_story: 'О себе и своём опыте',
    ph_story: 'Напр.: 2nd Engineer, 6 лет стажа на танкерах и bulk carrier. MAN B&W. STCW, COC действительны. Английский — Marlins 75. Готов с 15 июля, желательно $7000+. Контакт: @mynick, mail@example.com',
    btn_build: 'Собрать CV',
    ai_on: 'AI-разбор включён.', ai_off: 'AI-ключ не задан — работает базовый разбор текста.',
    cv_title: 'Твоё CV', cv_sub: 'Проверь и поправь. Это используется для подбора вакансий.',
    sec_contact: 'КОНТАКТЫ — ОБЯЗАТЕЛЬНО (чтобы работодатель мог ответить)', sec_pro: 'ПРОФЕССИОНАЛЬНОЕ',
    lbl_first: 'Имя', lbl_last: 'Фамилия', lbl_nationality: 'Гражданство',
    lbl_country: 'Страна проживания', lbl_phone: 'Телефон / WhatsApp / Telegram', lbl_email: 'Email',
    ph_phone: '+380…', t_fill_required: 'Заполни все обязательные контактные поля', t_bad_email: 'Введи корректный email',
    lbl_years: 'Стаж (лет)', lbl_english: 'Английский', lbl_summary: 'Резюме',
    lbl_certs: 'Сертификаты (через запятую)', lbl_ranks: 'Должности', lbl_vessels: 'Типы судов',
    lbl_salary: 'Желаемая зарплата от ($/мес)', btn_back: '← Назад', btn_save: 'Сохранить и найти работу →',
    m_title: 'Подбор под тебя', mode_sea: 'В море', mode_shore: 'На берегу', btn_editcv: 'Изменить CV',
    list_sea: 'Вакансии', list_shore: 'Береговые вакансии', free_tail: 'бесплатно первых {n}', premium_tail: 'Premium',
    btn_source: 'Источник', btn_apply: 'Откликнуться',
    dir_head: 'Куда можно сойти на берег',
    eyebrow_about: 'Шаг 1 / 2 · О тебе',
    eyebrow_review: 'Шаг 2 / 2 · Проверка',
    ai_hint: 'Чем больше деталей (должности, суда, двигатели, порты, сертификаты) — тем точнее подбор. Ничего не отправляется без твоего касания.',
    lbl_message: 'Твоё сообщение',
    why_fits: 'Почему подходит', matched_by: 'Найдено по',
    cert_hint: 'Чтобы выйти в море, нужны STCW (базовая подготовка по безопасности), мореходная книжка и действующая медкомиссия — даже для бар/кейтеринг-должностей на круизных и пассажирских судах. Некоторые компании просят сертификаты по пищевой гигиене или управлению толпой.',
    fit_rank: 'Под твою должность', fit_role: 'Под твою береговую роль', fit_salary: 'Зарплата от твоей планки',
    prof_eyebrow: 'Мой профиль', prof_years: 'лет', prof_alerts: 'Уведомления', prof_edit: 'Редактировать профиль',
    prof_saved_jobs: 'Сохранённые', prof_none: 'не указано', prof_empty: 'Создай профиль, чтобы увидеть его здесь.',
    prof_contact: 'Контакты', prof_lang: 'Язык', prof_complete: 'Профиль заполнен',
    terms_eyebrow: 'Условия', terms_title: 'Условия и согласие на обработку данных',
    terms_intro: 'Создавая профиль, ты соглашаешься с пунктами ниже. Прочитай их и поставь галочку, чтобы продолжить.',
    terms_p1: 'Данные, которые ты указываешь (имя, гражданство, страна, контакты и профессиональные сведения), обрабатываются CrewLink только для подбора вакансий и подготовки откликов, которые ты сам решишь отправить.',
    terms_p2: 'Твои данные передаются рекрутёру или работодателю только когда ты сам нажимаешь «отправить отклик». Мы не продаём твои данные.',
    terms_p3: 'CrewLink — агрегатор: собирает вакансии из сторонних источников и даёт ссылку на оригинал. Мы не являемся работодателем или рекрутёром, не гарантируем точность, актуальность и достоверность вакансий и не отвечаем за действия и решения третьих лиц.',
    terms_p4: 'Трудоустройство через CrewLink бесплатное. Никогда не плати за получение работы и всегда самостоятельно проверяй рекрутёра.',
    terms_p5: 'Ты можешь в любой момент изменить или запросить удаление своих данных.',
    terms_consent: 'Я согласен на обработку моих персональных данных и принимаю Условия.',
    terms_open: 'Читать условия', t_consent: 'Прими условия, чтобы продолжить',
    pass_eyebrow: '★ CrewLink Pass',
    pass_sub: 'Открой все совпадения и получай новые вакансии каждый день.',
    sort_new: 'Сорт. · Новые', sort_best: 'Лучшие', sort_newest: 'Новые', sort_pay: 'По зарплате',
    days_short: 'дней',
    w_title: 'Твоя следующая работа — в море или на берегу',
    w_sub: 'Морские вакансии из многих источников, подобранные под тебя. Смотри бесплатно — или собери CV для точного подбора и отклика в один тап.',
    w_sea_sub: 'Контракты на судах',
    w_shore_sub: 'Переход на берег',
    how_title: 'Как это работает',
    w_step1: 'Выбери направление и смотри вакансии',
    w_step2: 'Собери CV — AI структурирует за секунды',
    w_step3: 'Получай совпадения и откликайся в один тап',
    w_build: 'Собрать профиль',
    w_build_short: 'Собрать CV',
    cv_banner: 'Добавь профиль — точный подбор и отклик в один тап.',
    ws_head: 'Искать шире в интернете',
    m_empty: 'Пока нет совпадений в наших источниках — попробуй поиск в интернете ниже.',
    saved_btn: 'Сохранённые', all_btn: '← Все вакансии', alerts_on: 'Уведомления: вкл', alerts_off: 'Уведомления: выкл',
    lbl_regions: 'Желаемые регионы (необязательно)', saved_empty: 'Пока нет сохранённых. Жми звезду на карточке.',
    pay_hidden: 'Ещё {n} вакансий скрыто.', pay_price: '{stars} ⭐ / {days} дней', pay_unlock: 'Открыть все вакансии',
    ap_title: 'Заявка готова', ap_sub: 'Проверь текст и отправь рекрутёру.',
    btn_copy: 'Копировать', btn_send: 'Открыть и отправить', btn_close: 'Закрыть',
    ap_contacts: 'Контакты: ', ap_contact_source: 'Контакт в источнике — открой ссылку.',
    t_connect: 'Не удалось подключиться к серверу', t_more_story: 'Расскажи чуть больше о себе',
    t_parse_err: 'Ошибка разбора. Попробуй ещё раз.', t_copied: 'Скопировано', t_copy_manual: 'Скопируй вручную',
    t_only_tg: 'Доступно только внутри Telegram', t_premium_ok: 'Спасибо! Premium активирован',
    t_pay_failed: 'Оплата не прошла', t_invoice_err: 'Не удалось создать счёт',
    t_apply_err: 'Не удалось сгенерировать заявку', t_unlock_first: 'Открой доступ, чтобы откликнуться', t_error: 'Ошибка',
  },
};

function t(key, vars) {
  let s = (I18N[state.lang] && I18N[state.lang][key]) ?? I18N.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
  document.querySelectorAll('#langSwitch button').forEach((b) => b.classList.toggle('on', b.dataset.lang === state.lang));
  $('aiNote').textContent = state.me ? (state.me.aiEnabled ? t('ai_on') : t('ai_off')) : '';
  renderSortOptions();
  if (state.me) { setNotifyBtn(); setSavedBtn(state.savedView); }
  if (state.lastMatches && !state.savedView) renderMatches(state.lastMatches); // re-render dynamic strings
}

// Sort selector: Best match (default) / Newest / Top pay.
function renderSortOptions() {
  const sel = $('sortSel');
  if (!sel) return;
  const opts = [['best', 'sort_best'], ['new', 'sort_newest'], ['pay', 'sort_pay']];
  sel.innerHTML = opts.map(([v, k]) => `<option value="${v}">${t(k)}</option>`).join('');
  sel.value = state.sort;
}

// ---------- api ----------
async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', 'x-init-data': initData },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok && res.status !== 402) throw new Error(`${path} ${res.status}`);
  return res.json();
}

let currentScreen = 'screen-story';
const BACK = { 'screen-story': 'screen-welcome', 'screen-cv': 'screen-story', 'screen-matches': 'screen-welcome', 'screen-profile': 'screen-welcome', 'screen-terms': 'screen-cv' };
const inTelegram = !!(tg && tg.initData);

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
  $(id).classList.remove('hidden');
  currentScreen = id;
  const app = $('app'); // #app is the scroll container now (fixed shell)
  if (app) app.scrollTop = 0;
  window.scrollTo(0, 0);
  updateBack();
}
function sheetIsOpen() {
  return !$('sheet').classList.contains('hidden');
}
function updateBack() {
  const need = sheetIsOpen() || !!BACK[currentScreen];
  if (inTelegram && tg.BackButton) {
    need ? tg.BackButton.show() : tg.BackButton.hide();
    $('backBtn').classList.add('hidden');
  } else {
    $('backBtn').classList.toggle('hidden', !need);
  }
}
function goBack() {
  if (sheetIsOpen()) {
    $('sheet').classList.add('hidden');
    updateBack();
    return;
  }
  const dest = BACK[currentScreen];
  if (dest) show(dest);
}
function loading(on) { $('loader').classList.toggle('hidden', !on); }
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2200);
}

// ---------- init ----------
async function init() {
  try {
    state.me = await api('/api/me');
  } catch {
    applyI18n();
    toast(t('t_connect'));
    return;
  }
  state.lang = state.me.lang || 'en';
  state.mode = state.me.profile?.mode || 'sea';
  state.hasCv = !!state.me.cv;
  applyI18n();
  setToggle(state.mode);
  $('premiumBadge').classList.add('hidden'); // app is free for everyone right now
  // Always open on the home (welcome) screen, even for returning users.
  if (state.me.cv) renderCvForm(state.me.cv, state.me.profile);
  else if (state.me.name) $('name').value = state.me.name;
  show('screen-welcome');
}

// ---------- CV ----------
function renderChips(containerId, catalog, selectedSet) {
  const c = $(containerId);
  c.innerHTML = '';
  for (const item of catalog) {
    const el = document.createElement('span');
    el.className = 'chip' + (selectedSet.has(item.id) ? ' on' : '');
    el.textContent = item.label;
    el.onclick = () => {
      selectedSet.has(item.id) ? selectedSet.delete(item.id) : selectedSet.add(item.id);
      el.classList.toggle('on');
    };
    c.appendChild(el);
  }
}

function renderCvForm(cv, profile) {
  const c = cv.contacts || {};
  $('cv-first-name').value = cv.first_name || (cv.name || '').trim().split(/\s+/)[0] || '';
  $('cv-last-name').value = cv.last_name || (cv.name || '').trim().split(/\s+/).slice(1).join(' ') || '';
  $('cv-nationality').value = cv.nationality || '';
  $('cv-country').value = cv.country || '';
  $('cv-phone').value = c.phone || (c.telegram ? '@' + c.telegram : '') || '';
  $('cv-email').value = c.email || '';
  $('cv-years').value = cv.years || 0;
  $('cv-english').value = cv.english || '';
  $('cv-summary').value = cv.summary || '';
  $('cv-certs').value = (cv.certificates || []).join(', ');
  $('cv-salary').value = (profile && profile.salary_min) || cv.salary_min || 0;
  state.ranks = new Set((profile && profile.ranks) || cv.ranks || []);
  state.vessels = new Set((profile && profile.vessels) || cv.vessels || []);
  state.regions = new Set((profile && profile.regions) || cv.regions || []);
  renderChips('cv-ranks', state.me.catalog.ranks, state.ranks);
  renderChips('cv-vessels', state.me.catalog.vessels, state.vessels);
  renderChips('cv-regions', state.me.catalog.regions, state.regions);
  // Pre-check consent if it was already given (so editing doesn't re-ask).
  const consent = $('cv-consent');
  if (consent) {
    consent.checked = !!cv.consent_at;
    $('consentRow').classList.remove('invalid');
  }
}

async function buildCv() {
  const text = $('story').value.trim();
  if (text.length < 10) return toast(t('t_more_story'));
  loading(true);
  try {
    const { cv, profile } = await api('/api/cv/extract', { method: 'POST', body: { text, name: $('name').value } });
    state.me.cv = cv;
    if (profile) state.me.profile = profile;
    state.hasCv = true;
    renderCvForm(cv, profile); // pass the extracted profile so rank/vessel chips show (and survive Save)
    show('screen-cv');
  } catch {
    toast(t('t_parse_err'));
  } finally {
    loading(false);
  }
}

async function saveCv() {
  // Required contact/identity fields — an employer must be able to reply.
  const req = {
    'cv-first-name': $('cv-first-name').value.trim(),
    'cv-last-name': $('cv-last-name').value.trim(),
    'cv-nationality': $('cv-nationality').value.trim(),
    'cv-country': $('cv-country').value.trim(),
    'cv-phone': $('cv-phone').value.trim(),
    'cv-email': $('cv-email').value.trim(),
  };
  let missing = false;
  for (const [id, val] of Object.entries(req)) {
    const bad = !val;
    $(id).classList.toggle('invalid', bad);
    if (bad) missing = true;
  }
  if (missing) return toast(t('t_fill_required'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req['cv-email'])) {
    $('cv-email').classList.add('invalid');
    return toast(t('t_bad_email'));
  }
  if (!$('cv-consent').checked) {
    $('consentRow').classList.add('invalid');
    return toast(t('t_consent'));
  }
  const phone = req['cv-phone'];
  const tg = (phone.match(/@([A-Za-z][A-Za-z0-9_]{4,31})/) || [])[1] || state.me.cv?.contacts?.telegram || '';
  const cv = {
    first_name: req['cv-first-name'],
    last_name: req['cv-last-name'],
    name: `${req['cv-first-name']} ${req['cv-last-name']}`.trim(),
    nationality: req['cv-nationality'],
    country: req['cv-country'],
    years: Number($('cv-years').value) || 0,
    english: $('cv-english').value,
    summary: $('cv-summary').value,
    certificates: $('cv-certs').value.split(',').map((s) => s.trim()).filter(Boolean),
    ranks: [...state.ranks],
    vessels: [...state.vessels],
    regions: [...state.regions],
    salary_min: Number($('cv-salary').value) || 0,
    contacts: { email: req['cv-email'], phone, telegram: tg },
    shore_roles: state.me.cv?.shore_roles || [],
    shore_summary: state.me.cv?.shore_summary || '',
    raw_text: state.me.cv?.raw_text || '',
    consent: true,
    consent_at: state.me.cv?.consent_at || undefined,
  };
  loading(true);
  try {
    const r = await api('/api/cv', { method: 'POST', body: { cv } });
    state.me.cv = r.cv;
    state.hasCv = true;
    await loadMatches();
  } finally {
    loading(false);
  }
}

// ---------- matches ----------
async function loadMatches() {
  state.savedView = false;
  setSavedBtn(false);
  loading(true);
  try {
    const data = await api(`/api/matches?sort=${encodeURIComponent(state.sort)}`);
    state.lastMatches = data;
    renderMatches(data);
    show('screen-matches');
  } finally {
    loading(false);
  }
}

function setToggle(mode) {
  document.querySelectorAll('#modeToggle button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
}

const ICON_CHART = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1 12 L4 8 L7 10 L10 5 L13 6" stroke="var(--accent)" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_LOCK = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><rect x="2.5" y="5.5" width="7" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><path d="M4 5.5V3.5A2 2 0 0 1 8 3.5V5.5" stroke="currentColor" stroke-width="1.2"/></svg>';
const ICON_GLOBE = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="5.5" stroke="var(--accent)" stroke-width="1.2"/><path d="M1.5 7h11M7 1.5c1.7 1.6 2.5 3.5 2.5 5.5S8.7 10.9 7 12.5C5.3 10.9 4.5 9 4.5 7S5.3 3.1 7 1.5Z" stroke="var(--accent)" stroke-width="1.1"/></svg>';
const ICON_STAR = (f) =>
  f
    ? '<svg width="18" height="18" viewBox="0 0 20 20" fill="var(--accent)"><path d="M10 1.6l2.5 5.1 5.6.8-4.1 4 1 5.6L10 14.5 5 19.1l1-5.6L1.9 9.5l5.6-.8z"/></svg>'
    : '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M10 1.6l2.5 5.1 5.6.8-4.1 4 1 5.6L10 14.5 5 19.1l1-5.6L1.9 9.5l5.6-.8z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';

function renderWebSearch(data) {
  const el = $('webSearch');
  if (!data.webSearch || !data.webSearch.length) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.classList.remove('hidden');
  el.innerHTML =
    `<div class="ws-head">${ICON_GLOBE}${t('ws_head')}</div>` +
    `<div class="ws-links">` +
    data.webSearch.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${escapeHtml(s.name)}</a>`).join('') +
    `</div>`;
}

function renderDirections(data) {
  const d = $('directions');
  if (data.mode !== 'shore' || !(data.directions && data.directions.length)) {
    d.classList.add('hidden');
    d.innerHTML = '';
    return;
  }
  d.classList.remove('hidden');
  d.innerHTML =
    `<div class="dir-head">${ICON_CHART}${t('dir_head')}</div>` +
    (data.shoreSummary ? `<p class="dir-summary">${escapeHtml(data.shoreSummary)}</p>` : '') +
    data.directions
      .map(
        (r) =>
          `<div class="dir"><span>${escapeHtml(r.label)}</span><span class="dir-links"><a href="${r.links.linkedin}" target="_blank" rel="noopener">LinkedIn</a><a href="${r.links.indeed}" target="_blank" rel="noopener">Indeed</a></span></div>`
      )
      .join('');
}

function vacancyCard(m) {
  const chips = [];
  if (m.vessel) chips.push(`<span class="vchip">${escapeHtml(m.vessel)}</span>`);
  if (m.region) chips.push(`<span class="vchip">${escapeHtml(m.region)}</span>`);
  const vchips = chips.length ? `<div class="vchips">${chips.join('')}</div>` : '';
  const salary = m.salary ? `<div class="salary">$${m.salary.toLocaleString('en-US')}<small>/ MO</small></div>` : '';
  const summary = m.summary ? `<p class="vsum">${escapeHtml(m.summary)}</p>` : '';
  const matched = (m.matched && m.matched.length)
    ? `<p class="matched"><span class="matched-lbl">${t('matched_by')}:</span> ${m.matched.map(escapeHtml).join(' · ')}</p>`
    : '';
  const star = m.locked ? '' : `<button class="save-btn${m.saved ? ' on' : ''}" data-id="${m.id}" aria-label="Save">${ICON_STAR(m.saved)}</button>`;
  const card = document.createElement('div');
  card.className = 'card' + (m.locked ? ' locked' : '');
  card.innerHTML =
    `
    <div class="card-body">
      <div class="card-top">
        <div><h3>${escapeHtml(m.title)}</h3>${vchips}</div>
        ${salary}
      </div>
      ${matched}
      ${summary}
      <div class="meta-row">
        <span class="posted">${m.posted ? escapeHtml(m.posted) : ''}</span>
        ${m.source ? `<span class="source-tag">${escapeHtml(m.source)}</span>` : ''}
      </div>
      <div class="actions">
        <a class="src" href="${m.url || '#'}" target="_blank" rel="noopener">${IC.link}${t('btn_source')}</a>
        <button class="apply" data-id="${m.id}">${IC.send}${t('btn_apply')}</button>
        ${star}
      </div>
    </div>` +
    (m.locked ? `<div class="scrim"><span class="lock-pill">${ICON_LOCK}LOCKED</span></div>` : '');
  return card;
}

function bindCardActions(list) {
  list.querySelectorAll('.card:not(.locked) .apply').forEach((b) => (b.onclick = () => apply(Number(b.dataset.id))));
  list.querySelectorAll('.save-btn').forEach((b) => (b.onclick = () => toggleSave(b)));
}

async function toggleSave(btn) {
  const id = Number(btn.dataset.id);
  const wantSave = !btn.classList.contains('on');
  try {
    const r = await api('/api/save', { method: 'POST', body: { vacancyId: id, save: wantSave } });
    btn.classList.toggle('on', r.saved);
    btn.innerHTML = ICON_STAR(r.saved);
  } catch {
    toast(t('t_error'));
  }
}

function setSavedBtn(active) {
  const b = $('savedBtn');
  b.classList.toggle('on', active);
  b.textContent = active ? t('all_btn') : t('saved_btn');
}
function setNotifyBtn() {
  const on = !!state.me?.notify;
  const b = $('notifyBtn');
  b.classList.toggle('on', on);
  b.textContent = on ? t('alerts_on') : t('alerts_off');
}

async function loadSaved() {
  state.savedView = true;
  setSavedBtn(true);
  loading(true);
  try {
    const { items } = await api('/api/saved');
    show('screen-matches');
    $('cvBanner').classList.add('hidden');
    $('certHint').classList.add('hidden');
    $('directions').classList.add('hidden');
    $('webSearch').classList.add('hidden');
    const pw = $('paywall');
    if (pw) pw.classList.add('hidden');
    $('matchMeta').textContent = `${t('saved_btn')}: ${items.length}`;
    const list = $('matchList');
    list.innerHTML = items.length ? '' : `<div class="empty-note">${t('saved_empty')}</div>`;
    for (const m of items) list.appendChild(vacancyCard(m));
    bindCardActions(list);
  } finally {
    loading(false);
  }
}

function renderMatches(data) {
  setToggle(data.mode || 'sea');
  $('cvBanner').classList.toggle('hidden', !!state.hasCv);
  const ch = $('certHint');
  ch.classList.toggle('hidden', !data.certHint);
  if (data.certHint) ch.textContent = t('cert_hint');
  renderDirections(data);
  renderWebSearch(data);
  const listLabel = data.mode === 'shore' ? t('list_shore') : t('list_sea');
  $('matchMeta').innerHTML = `<span>${listLabel} · ${data.total}</span>`;
  const list = $('matchList');
  list.innerHTML = '';
  if (!data.items.length) list.innerHTML = `<div class="empty-note">${t('m_empty')}</div>`;
  let hasLocked = false;
  for (const m of data.items) {
    if (m.locked) hasLocked = true;
    const card = vacancyCard(m);
    if (m.locked) card.querySelector('.scrim').onclick = pay;
    list.appendChild(card);
  }
  bindCardActions(list);

  const pw = $('paywall') || createPaywall();
  if (hasLocked) {
    pw.classList.remove('hidden');
    const headline = t('pay_hidden', { n: data.total - data.freeMatches }).replace(/^🔒\s*/, '');
    pw.innerHTML = `
      <div class="pw-top">
        <div>
          <div class="pass-eyebrow">${t('pass_eyebrow')}</div>
          <h3>${headline}</h3>
          <div class="pw-sub">${t('pass_sub')}</div>
        </div>
        <div class="price">${state.me.premiumStars}★<small>/ ${state.me.premiumDays} ${t('days_short')}</small></div>
      </div>
      <button class="primary" id="unlock">${t('pay_unlock')}</button>`;
    $('unlock').onclick = pay;
  } else {
    pw.classList.add('hidden');
  }
}

function createPaywall() {
  const pw = document.createElement('div');
  pw.id = 'paywall';
  pw.className = 'paywall hidden';
  $('matchList').after(pw);
  return pw;
}

// ---------- apply ----------
async function apply(id) {
  if (!state.hasCv) { toast(t('w_build')); show('screen-story'); return; }
  loading(true);
  try {
    const r = await api('/api/apply', { method: 'POST', body: { vacancyId: id } });
    if (r.error === 'locked') { toast(t('t_unlock_first')); return; }
    $('applyText').value = r.message;
    state.destination = r.destination;
    const c = r.contacts || {};
    const parts = [
      c.telegram && `${IC.send}@${escapeHtml(c.telegram)}`,
      c.email && `${IC.mail}${escapeHtml(c.email)}`,
      c.phone && `${IC.phone}${escapeHtml(c.phone)}`,
    ].filter(Boolean);
    $('applyContacts').innerHTML = parts.length
      ? parts.join('<i class="sep">·</i>')
      : `<span class="muted">${t('ap_contact_source')}</span>`;
    $('sheet').classList.remove('hidden');
    updateBack();
  } catch {
    toast(t('t_apply_err'));
  } finally {
    loading(false);
  }
}

function sendApply() {
  const d = state.destination;
  if (!d) return;
  if (d.kind === 'telegram' && tg?.openTelegramLink) tg.openTelegramLink(d.url);
  else if (tg?.openLink) tg.openLink(d.url);
  else window.open(d.url, '_blank');
}

async function copyApply() {
  try {
    await navigator.clipboard.writeText($('applyText').value);
    toast(t('t_copied'));
  } catch {
    toast(t('t_copy_manual'));
  }
}

// ---------- payments (Telegram Stars) ----------
async function pay() {
  if (!tg?.openInvoice) { toast(t('t_only_tg')); return; }
  loading(true);
  try {
    const { link } = await api('/api/pay', { method: 'POST', body: {} });
    loading(false);
    tg.openInvoice(link, async (status) => {
      if (status === 'paid') {
        toast(t('t_premium_ok'));
        state.me = await api('/api/me');
        $('premiumBadge').classList.remove('hidden');
        loadMatches();
      } else if (status === 'failed') {
        toast(t('t_pay_failed'));
      }
    });
  } catch {
    loading(false);
    toast(t('t_invoice_err'));
  }
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

// ---------- language ----------
async function setLang(lang) {
  state.lang = lang;
  applyI18n();
  try { await api('/api/lang', { method: 'POST', body: { lang } }); } catch {}
}

// ---------- my profile ----------
async function renderProfile() {
  const me = state.me || {};
  const cv = me.cv || {};
  const p = me.profile || { ranks: [], vessels: [], regions: [], salary_min: 0 };
  const lmap = (cat) => Object.fromEntries((cat || []).map((x) => [x.id, x.label]));
  const rankL = lmap(me.catalog?.ranks);
  const vesL = lmap(me.catalog?.vessels);
  const regL = lmap(me.catalog?.regions);

  const fullName = (cv.name || [cv.first_name, cv.last_name].filter(Boolean).join(' ') || '').trim();
  $('prof-name').textContent = fullName || t('prof_none');
  $('prof-avatar').textContent = (fullName || '?').charAt(0).toUpperCase() || '?';
  const origin = [cv.nationality, cv.country].filter(Boolean).join(' · ');
  $('prof-origin').textContent = origin;
  $('prof-origin').style.display = origin ? '' : 'none';

  $('prof-years').textContent = cv.years || 0;
  $('prof-alerts').textContent = me.notify ? 'On' : 'Off';
  $('prof-saved').textContent = '…';
  api('/api/saved').then((s) => ($('prof-saved').textContent = (s.items || []).length)).catch(() => ($('prof-saved').textContent = 0));

  const c = cv.contacts || {};
  const row = (label, val) => (val ? `<div class="prow"><span>${escapeHtml(label)}</span><b>${escapeHtml(val)}</b></div>` : '');
  const contact = [
    row('Email', c.email),
    row(t('lbl_phone').split('/')[0].trim(), c.phone),
    c.telegram ? row('Telegram', '@' + String(c.telegram).replace(/^@/, '')) : '',
  ].filter(Boolean).join('');
  $('prof-contact').innerHTML = contact || `<div class="prow"><span>${t('prof_none')}</span></div>`;

  const pro = [
    cv.english ? row(t('lbl_english'), cv.english) : '',
    p.salary_min ? row(t('lbl_salary').replace(/\s*\(.*$/, ''), '$' + p.salary_min + '/mo') : '',
    (cv.certificates || []).length ? row(t('lbl_certs').replace(/\s*\(.*$/, ''), cv.certificates.join(', ')) : '',
  ].filter(Boolean).join('');
  $('prof-pro').innerHTML = pro;

  const chips = (ids, map) =>
    (ids || []).length
      ? (ids).map((id) => `<span class="chip read">${escapeHtml(map[id] || id)}</span>`).join('')
      : `<span class="muted-note">${t('prof_none')}</span>`;
  $('prof-ranks').innerHTML = chips(p.ranks, rankL);
  $('prof-vessels').innerHTML = chips(p.vessels, vesL);
  $('prof-regions').innerHTML = chips(p.regions, regL);
  $('prof-regions-wrap').style.display = (p.regions || []).length ? '' : 'none';
}

// ---------- wiring ----------
$('buildCv').onclick = buildCv;
$('saveCv').onclick = saveCv;
$('profileBtn').onclick = async () => {
  if (currentScreen !== 'screen-profile') BACK['screen-profile'] = currentScreen;
  await renderProfile();
  show('screen-profile');
};
$('editProfile').onclick = () => {
  if (state.hasCv) { renderCvForm(state.me.cv || {}, state.me.profile); show('screen-cv'); }
  else show('screen-story');
};
$('profSaved').onclick = () => loadSaved();
$('termsLink').onclick = (e) => { e.preventDefault(); show('screen-terms'); };
$('termsBack').onclick = () => show('screen-cv');

const storyEl = $('story');
const storyCount = $('storyCount');
if (storyEl && storyCount) {
  const upd = () => (storyCount.textContent = `${storyEl.value.length} / 2000`);
  storyEl.addEventListener('input', upd);
  upd();
}
$('backToStory').onclick = () => show('screen-story');
$('editCv').onclick = () => show(state.hasCv ? 'screen-cv' : 'screen-story');

document.querySelectorAll('#screen-welcome .dir-card').forEach((b) => {
  b.onclick = async () => {
    state.mode = b.dataset.mode;
    setToggle(state.mode);
    try { await api('/api/mode', { method: 'POST', body: { mode: state.mode } }); } catch {}
    await loadMatches();
  };
});
$('buildProfileBtn').onclick = () => show('screen-story');
$('bannerBuild').onclick = () => show('screen-story');
$('closeSheet').onclick = () => { $('sheet').classList.add('hidden'); updateBack(); };
$('backBtn').onclick = goBack;
if (tg?.BackButton) tg.BackButton.onClick(goBack);
$('copyApply').onclick = copyApply;
$('sendApply').onclick = sendApply;

document.querySelectorAll('#langSwitch button').forEach((b) => (b.onclick = () => setLang(b.dataset.lang)));

$('themeBtn').onclick = () => {
  const next = currentTheme() === 'light' ? 'dark' : 'light';
  localStorage.setItem('cl_theme', next);
  applyTheme(next);
};

$('savedBtn').onclick = () => (state.savedView ? loadMatches() : loadSaved());
$('sortSel').onchange = (e) => { state.sort = e.target.value; loadMatches(); };
$('notifyBtn').onclick = async () => {
  const on = !state.me?.notify;
  try {
    await api('/api/notify', { method: 'POST', body: { on } });
    state.me.notify = on;
    setNotifyBtn();
  } catch {
    toast(t('t_error'));
  }
};

// Tapping the logo / wordmark returns to the home (welcome) screen.
document.querySelector('.brand').addEventListener('click', (e) => {
  if (e.target.closest('#backBtn')) return; // the back button has its own action
  state.savedView = false;
  show('screen-welcome');
});

document.querySelectorAll('#modeToggle button').forEach((b) => {
  b.onclick = async () => {
    const mode = b.dataset.mode;
    setToggle(mode);
    state.mode = mode;
    try {
      await api('/api/mode', { method: 'POST', body: { mode } });
      await loadMatches();
    } catch {
      toast(t('t_error'));
    }
  };
});

// External links (job-board searches, vacancy sources) open via Telegram in-app.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="http"]');
  if (a && tg?.openLink) {
    e.preventDefault();
    tg.openLink(a.href);
  }
});

init();
