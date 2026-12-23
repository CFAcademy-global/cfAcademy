// Cloudflare Pages Function: GET /api/news?lang=fr|zh  ->  { source, items: [{ t, u, d }] }
const FEEDS = {
  fr: { name: 'RFI', url: 'https://www.rfi.fr/fr/rss' },
  zh: { name: 'BBC 中文', url: 'https://feeds.bbci.co.uk/zhongwen/simp/rss.xml' }
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function clean(s) {
  return (s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, k) => {
      if (k[0] !== '#') return ENTITIES[k.toLowerCase()] ?? all;
      const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n <= 0x10ffff ? String.fromCodePoint(n) : all;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? clean(m[1]) : '';
}

function reply(body, seconds) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + seconds }
  });
}

export async function onRequestGet({ request }) {
  const lang = new URL(request.url).searchParams.get('lang') === 'zh' ? 'zh' : 'fr';
  const feed = FEEDS[lang];
  try {
    const r = await fetch(feed.url, {
      headers: { 'user-agent': 'cfAcademy-news/1.0', accept: 'application/rss+xml, application/xml' },
      cf: { cacheTtl: 900, cacheEverything: true }
    });
    if (!r.ok) throw new Error('feed ' + r.status);
    const xml = await r.text();
    const items = (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [])
      .map((b) => ({ t: tag(b, 'title'), u: tag(b, 'link'), d: '' }))
      .filter((x) => x.t && /^https?:\/\//i.test(x.u))
      .slice(0, 8);
    return reply({ source: feed.name, items }, 900);
  } catch (e) {
    return reply({ source: feed.name, items: [] }, 60);
  }
}
