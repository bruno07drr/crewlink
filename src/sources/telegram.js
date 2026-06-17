import { parse } from 'node-html-parser';

// Reads a public channel's web preview (https://t.me/s/<channel>) and turns
// each post into a vacancy candidate. No bot admin rights or userbot needed.
export async function fetchTelegram(source) {
  const url = `https://t.me/s/${source.channel}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CrewLinkBot/0.1)' },
  });
  if (!res.ok) throw new Error(`t.me/${source.channel} HTTP ${res.status}`);
  const html = await res.text();
  const root = parse(html);

  const out = [];
  for (const m of root.querySelectorAll('.tgme_widget_message')) {
    const post = m.getAttribute('data-post'); // e.g. "crewingua/42089"
    if (!post) continue;
    const textEl = m.querySelector('.tgme_widget_message_text');
    const text = textEl ? decodeBlock(textEl.innerHTML) : '';
    if (!text) continue;
    const timeEl = m.querySelector('time');
    const postedAt = timeEl?.getAttribute('datetime') || null;
    const firstLine = text.split('\n').map((l) => l.trim()).find(Boolean) || post;
    out.push({
      externalId: post,
      url: `https://t.me/${post}`,
      title: firstLine.slice(0, 120),
      rawText: text,
      postedAt,
    });
  }
  return out;
}

function decodeBlock(htmlFragment) {
  return String(htmlFragment || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#36;/g, '$')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
