import { InlineKeyboard } from 'grammy';
import { RANK_LABEL, VESSEL_LABEL } from './extract.js';
import { t } from './i18n.js';

export const rankLabel = (id) => RANK_LABEL[id] || id;
export const vesselLabel = (id) => VESSEL_LABEL[id] || id;

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function money(n) {
  return n ? '$' + Number(n).toLocaleString('en-US') : '';
}

function cleanSnippet(text, max = 220) {
  const s = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= max) return s;
  return s.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

export function formatVacancy(v, lang) {
  const ranks = JSON.parse(v.ranks || '[]').map(rankLabel);
  const head = ranks.length ? ranks.join(', ') : v.title;
  const lines = [`⚓️ <b>${esc(head)}</b>`];

  const meta = [];
  if (v.vessel) meta.push('🚢 ' + esc(vesselLabel(v.vessel)));
  if (v.salary) meta.push('💵 ' + money(v.salary) + '/mo');
  if (meta.length) lines.push(meta.join('    '));

  const snippet = cleanSnippet(v.raw_text || v.title);
  if (snippet && snippet !== head) lines.push(esc(snippet));

  const foot = [];
  if (v.posted_at) foot.push('🗓 ' + String(v.posted_at).slice(0, 10));
  foot.push('📡 ' + esc(v.source));
  lines.push('<i>' + foot.join('  ·  ') + '</i>');

  return lines.join('\n');
}

export function vacancyKeyboard(v, isFav, lang) {
  const kb = new InlineKeyboard();
  const url = /^https?:\/\//i.test(v.url) ? v.url : `https://${v.url}`;
  kb.url(t(lang, 'btn_source'), url);
  kb.text(isFav ? t(lang, 'btn_saved') : t(lang, 'btn_save'), (isFav ? 'unsave:' : 'save:') + v.id);
  return kb;
}
