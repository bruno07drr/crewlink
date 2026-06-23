import Parser from 'rss-parser';

// Use a realistic browser User-Agent + Accept: many job boards (WordPress
// security plugins / Cloudflare) 403 unknown bot UAs, so a plain bot string
// silently loses feeds. This is a public RSS endpoint either way.
const parser = new Parser({
  timeout: 15000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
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
