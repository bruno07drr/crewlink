import Parser from 'rss-parser';

const parser = new Parser({
  timeout: 15000,
  headers: { 'User-Agent': 'CrewLinkBot/0.1 (+https://t.me)' },
});

function stripHtml(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#36;/g, '$')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function fetchRss(source) {
  const feed = await parser.parseURL(source.url);
  return (feed.items || []).map((it) => {
    const body = stripHtml(it.contentSnippet || it.content || it.summary || it['content:encoded'] || '');
    const title = (it.title || '').trim() || body.slice(0, 80);
    let postedAt = null;
    if (it.isoDate) postedAt = it.isoDate;
    else if (it.pubDate) {
      const d = new Date(it.pubDate);
      if (!isNaN(d)) postedAt = d.toISOString();
    }
    return {
      externalId: it.guid || it.link || title,
      url: it.link || source.url,
      title,
      rawText: body,
      postedAt,
    };
  });
}
